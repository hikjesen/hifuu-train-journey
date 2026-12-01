"""Bake the BSC5 sprite catalog and the two skyUV bands from NASA SVS 4851.

Requires numpy, scipy, Pillow and ffmpeg (for OpenEXR). Input files stay offline.
"""
import base64
import json
from pathlib import Path
import re
import subprocess

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates

ROOT = Path(__file__).resolve().parents[1]
INPUT = ROOT / "tools/_astro_tmp"
CATALOG = ROOT / "src/atmos/stars_data.js"
ATLAS = ROOT / "src/starfield.webp"
W, H = 2048, 512
# Daisetsuzan, 142.8 E. Use the scene's specified local sidereal time directly.
LAT, LST, WINDOW = np.deg2rad([43.7, 21.75 * 15, 250])
EAST = np.array([-np.sin(LST), np.cos(LST), 0])
MERIDIAN = np.array([np.cos(LST), np.sin(LST), 0])
POLE = np.array([0, 0, 1])
NORTH = POLE * np.cos(LAT) - MERIDIAN * np.sin(LAT)
UP = MERIDIAN * np.cos(LAT) + POLE * np.sin(LAT)
# Each row is one world axis in J2000 coordinates. Transpose gives the inverse.
WORLD = np.array([EAST * np.cos(WINDOW) - NORTH * np.sin(WINDOW), UP,
                  -NORTH * np.cos(WINDOW) - EAST * np.sin(WINDOW)])


def equatorial(ra, dec):
    ra, dec = np.deg2rad([ra, dec])
    return np.array([np.cos(dec) * np.cos(ra), np.cos(dec) * np.sin(ra), np.sin(dec)])


def sexagesimal(value):
    a, m, s = map(float, re.findall(r"\d+(?:\.\d+)?", value))
    degrees = a + m / 60 + s / 3600
    return -degrees if value.lstrip().startswith("-") else degrees


# Approximate intrinsic colors along the stellar temperature sequence.
TEMPERATURE = [2500, 3200, 3700, 4400, 5200, 5800, 6500, 7500, 8200,
               9700, 12000, 18000, 30000, 50000]
COLOR_INDEX = [2.0, 1.65, 1.48, 1.12, .80, .65, .43, .23, .16,
               .00, -.10, -.20, -.30, -.34]


def read_stars():
    stars = []
    for row in json.loads((INPUT / "bsc5_raw.json").read_bytes()):
        if row.get("V") is None or not str(row["V"]).strip():
            continue
        mag = float(row["V"])
        if not np.isfinite(mag) or mag > 6.15:
            continue
        vec = WORLD @ equatorial(15 * sexagesimal(row["RA"]), sexagesimal(row["Dec"]))
        if vec[1] <= -.05:
            continue
        bv = row.get("B-V")
        if bv is None or bv == "":
            temp = float(row.get("K") or 0)
            bv = np.interp(temp, TEMPERATURE, COLOR_INDEX) if temp > 0 else .4
        stars.append((vec, mag, float(bv)))
        if row.get("N") in ("Vega", "Altair", "Deneb"):
            report(row["N"], vec)
    return stars


def report(name, direction):
    x, y, z = direction
    az = np.rad2deg(WINDOW + np.arctan2(x, -z)) % 360
    el = np.rad2deg(np.arcsin(y))
    print(f"{name:16s} ({x:+.5f}, {y:+.5f}, {z:+.5f})  az={az:.2f}  el={el:+.2f}")


def catalog_js(stars):
    record = np.dtype([("dir", "<i2", 3), ("mag", "u1"), ("bv", "u1")])
    packed = np.empty(len(stars), dtype=record)
    directions, magnitudes, colors = map(np.asarray, zip(*stars))
    packed["dir"] = np.rint(np.clip(directions, -1, 1) * 32767)
    packed["mag"] = np.rint(np.clip((magnitudes + 1.5) / 8, 0, 1) * 255)
    packed["bv"] = np.rint(np.clip((colors + .4) / 2.4, 0, 1) * 255)
    data = base64.b64encode(packed.tobytes()).decode("ascii")
    return f'const STAR_CATALOG = {{ count: {len(stars)}, data: "{data}" }};\n'


def load_milky_way():
    exr = INPUT / "milkyway_2020_4k.exr"
    if exr.is_file():
        try:
            raw = subprocess.run(
                ["ffmpeg", "-v", "error", "-xerror", "-i", str(exr), "-frames:v", "1",
                 "-pix_fmt", "gbrpf32le", "-f", "rawvideo", "pipe:1"],
                check=True, capture_output=True,
            ).stdout
            planes = np.frombuffer(raw, "<f4").reshape(3, 2048, 4096)
            if not np.isfinite(planes).all():
                raise ValueError("non-finite EXR pixels")
            print(f"Using {exr.name}, 4096 x 2048 linear RGB")
            return planes[[2, 0, 1]].transpose(1, 2, 0)
        except (OSError, subprocess.CalledProcessError, ValueError) as error:
            print(f"EXR decode failed ({error}), using print JPEG")
    jpg = INPUT / "milkyway_2020_4k_print.jpg"
    with Image.open(jpg) as image:
        rgb = np.asarray(image.convert("RGB"), dtype=np.float32) / 255
    print(f"Using {jpg.name}, {rgb.shape[1]} x {rgb.shape[0]}")
    linear = np.where(rgb <= .04045, rgb / 12.92, ((rgb + .055) / 1.055) ** 2.4)
    softened = gaussian_filter(linear, (.6, .6, 0), mode=("nearest", "wrap", "nearest"))
    return softened + .25 * (softened - gaussian_filter(softened, (1.6, 1.6, 0),
                                                        mode=("nearest", "wrap", "nearest")))


def fade(elevation):
    t = np.clip(elevation / np.deg2rad(7), 0, 1)
    return t * t * (3 - 2 * t)


def galaxy_band(source):
    sh, sw = source.shape[:2]
    # Source centers are at half-pixels. Extend the RA seam for interpolation.
    source = np.pad(source, ((0, 0), (1, 1), (0, 0)), mode="wrap")
    az = ((np.arange(W) + .5) / W - .5) * 2 * np.pi
    el = np.linspace(np.pi / 2, 0, H)[:, None]
    rgb = np.zeros((H, W, 3), dtype=np.float32)
    # Integrate each projected footprint before grading the linear HDR image.
    for dx in (-.25, .25):
        a = az + dx * 2 * np.pi / W
        for dy in (-.25, .25):
            e = el + dy * np.pi / (2 * (H - 1))
            e[[0, -1]] = el[[0, -1]]
            x, y, z = np.sin(a) * np.cos(e), np.sin(e), -np.cos(a) * np.cos(e)
            eqx, eqy, eqz = (i*x + j*y + k*z for i, j, k in WORLD.T)
            ra = np.arctan2(eqy, eqx)
            dec = np.arcsin(np.clip(eqz, -1, 1))
            sx = (.5 - ra / (2 * np.pi)) % 1 * sw + .5
            sy = (.5 - dec / np.pi) * sh - .5
            for c in range(3):
                rgb[:, :, c] += .25 * map_coordinates(
                    source[:, :, c], (sy, sx), order=1, mode="nearest")
    luminance = np.maximum(rgb @ np.array([.2126, .7152, .0722], dtype=np.float32), 0)
    # Preserve measured dust contrast and tint the brighter, redder clouds gently.
    light = 208 * np.maximum(luminance - .002, 0) ** .61
    warmth = np.clip((rgb[:, :, 0] - rgb[:, :, 2]) / (.035 + luminance), 0, 1)
    tint = np.array([.76, .80, 1.0]) + warmth[:, :, None] * [.32, .14, -.12]
    return (light[:, :, None] * tint * fade(el)[:, :, None]).astype(np.float32)


def reflection_band(galaxy, stars):
    band = gaussian_filter(galaxy, (1.1, 1.1, 0), mode=("nearest", "wrap", "nearest"))
    step = np.pi / (2 * (H - 1))
    elevations = np.linspace(np.pi / 2, 0, H)
    for (x, y, z), mag, bv in stars:
        if y <= 0:
            continue
        el, az = np.arcsin(y), np.arctan2(x, -z)
        flux = 10 ** (-.22 * (mag - 1))
        sigma = np.deg2rad(.115 + .060 * np.sqrt(flux))
        radius = 4 * sigma
        cy = (np.pi / 2 - el) / step
        cx = (.5 + az / (2 * np.pi)) * W - .5
        rows = np.arange(max(0, int(np.ceil(cy - radius / step))),
                         min(H, int(np.floor(cy + radius / step)) + 1))
        if el + radius >= np.pi / 2:
            cols = np.arange(W)
        else:
            extent = np.arcsin(np.sin(radius) / np.cos(el)) * W / (2 * np.pi)
            cols = np.arange(int(np.ceil(cx - extent)), int(np.floor(cx + extent)) + 1)
        # Squared chord distance gives a rotationally symmetric Gaussian on the sky.
        e = elevations[rows, None]
        hav = np.sin((e - el) / 2)**2 + np.cos(e) * np.cos(el) * np.sin((cols - cx)*np.pi/W)**2
        kernel = np.exp(-2 * hav / sigma**2)
        tint = [np.interp(bv, [-.32, 0, .65, 1.5, 2.0], channel) for channel in
                ([.66, .83, 1, 1, 1], [.77, .88, .95, .77, .66], [1, 1, .87, .56, .42])]
        power = min(205, 90 * flux) * fade(el)
        band[rows[:, None], cols % W] += (power * kernel[:, :, None]) * tint
    return band


def bake():
    stars = read_stars()
    report("Galactic center", WORLD @ equatorial(266.25, -29))
    galaxy = galaxy_band(load_milky_way())
    atlas = np.concatenate((galaxy, reflection_band(galaxy, stars)))
    image = Image.fromarray(np.rint(np.clip(atlas, 0, 255)).astype(np.uint8))
    image.save(ATLAS, quality=95, method=6)
    CATALOG.write_bytes(catalog_js(stars).encode("ascii"))
    print(f"{CATALOG.name}: {len(stars)} stars, {CATALOG.stat().st_size:,} bytes")
    print(f"{ATLAS.name}: {image.size}, {ATLAS.stat().st_size:,} bytes")


if __name__ == "__main__":
    bake()
