"""Bake an unoccluded celestial hemisphere. The runtime applies cloud and terrain transmission."""
import json
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
W, H = 4096, 1024
BAND_NORMAL = (-.40, .862, .309)


def latitude(x, y, z):
    return np.arcsin(np.clip(BAND_NORMAL[0]*x + BAND_NORMAL[1]*y + BAND_NORMAL[2]*z, -1, 1))


def bake(preset):
    rng = np.random.default_rng(0x18bc7e53)
    lattice = rng.random((96, 96, 96), dtype=np.float32)

    def noise(x, y, z, freq):
        coords = [c*freq+48 for c in (x,y,z)]
        base = [np.floor(c).astype(np.int32) for c in coords]
        frac = [c-i for c,i in zip(coords,base)]
        weights = [f*f*(3-2*f) for f in frac]
        value = 0
        for i in (0,1):
            for j in (0,1):
                for k in (0,1):
                    weight = ((weights[0] if i else 1-weights[0]) *
                              (weights[1] if j else 1-weights[1]) *
                              (weights[2] if k else 1-weights[2]))
                    value += weight*lattice[(base[0]+i)%96,(base[1]+j)%96,(base[2]+k)%96]
        return value

    plate = np.zeros((H,W,3), dtype=np.float32)
    az = ((np.arange(W)+.5)/W-.5)*2*np.pi
    for start in range(0,H,48):
        end = min(start+48,H)
        el = (1-(np.arange(start,end)[:,None]+.5)/H)*np.pi/2
        x, y, z = np.sin(az)*np.cos(el), np.sin(el), -np.cos(az)*np.cos(el)
        lat = latitude(x,y,z)
        coarse, medium, fine = (noise(x,y,z,f) for f in (12,38,100))
        dust = lat + .012 + .083*(coarse-.5) + .018*(medium-.5)
        lane = np.exp(-(dust/.031)**2)
        band = np.exp(-(lat/.14)**2)
        grain = np.maximum(0, .43*coarse+.32*medium+.25*fine-.13)
        energy = (band*(20+122*grain**1.55)*(1-.91*lane) +
                  5*np.exp(-(lat/.33)**2)*coarse)*preset['galaxy_gain']
        plate[start:end] = energy[:,:,None]*np.array([.72,.81,1])

    # Equal-solid-angle positions and longitude-wrapped, latitude-correct point spread.
    tints = np.array([[.81,.89,1],[.94,.97,1],[1,.90,.75],[.77,.85,1]])
    for i in range(20000):
        az, h = rng.uniform(-np.pi,np.pi), rng.random()
        el, c = np.arcsin(h), np.sqrt(1-h*h)
        lat = latitude(np.sin(az)*c,h,-np.cos(az)*c)
        brightness, tint = rng.random()**4.4, tints[rng.integers(len(tints))]
        if i >= 6800 and abs(lat) > .13:
            continue
        cx,cy = (az/(2*np.pi)+.5)*W-.5,(1-2*el/np.pi)*H-.5
        sigma = .48 + .66*brightness
        spread = min(15, int(np.ceil(3*sigma/max(.10,c))))
        xs = np.arange(int(cx)-spread,int(cx)+spread+1)
        ys = np.arange(max(0,int(cy)-4),min(H,int(cy)+6))
        r2 = ((xs-cx)*c)**2+(ys[:,None]-cy)**2
        kernel = np.exp(-r2/(2*sigma**2)) + .06*brightness*np.exp(-r2/5)
        power = (12+217*brightness)*(1 if i < 6800 else .60)*min(1,h/.13)*preset['star_gain']
        plate[ys[:,None],xs%W] += (power*kernel[:,:,None])*tint
    image = Image.fromarray(np.clip(plate+.5,0,255).astype(np.uint8))
    image.save(ROOT/'src/starfield.webp', lossless=True, method=6)


if __name__ == '__main__':
    presets = json.loads((ROOT/'docs/sky-cycle/wallpaper-presets.json').read_text())
    bake(next(p for p in presets if p['id']=='starry_night'))
