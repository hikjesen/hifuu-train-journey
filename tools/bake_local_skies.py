"""Bake the dawn and night panoramas and optical layers from the shared route presets."""
import json
import subprocess
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / 'src'
PRESETS = json.loads((ROOT / 'docs/sky-cycle/wallpaper-presets.json').read_text())
PALETTE = ('zenith', 'solar_horizon', 'opposite_horizon', 'sunlit_cloud', 'cloud_shadow', 'snow_lit')


def main():
    with tempfile.TemporaryDirectory() as tmp:
        work = Path(tmp)
        exe = work / 'panorama'
        subprocess.run(['c++', '-std=c++17', '-O3', '-fopenmp',
                        ROOT / 'tools/generate_panorama.cpp', '-o', exe], check=True)
        for p in PRESETS:
            if p['id'] == 'pink_sky':
                continue
            ppm, pam = work / 'horizon.ppm', work / 'layers.pam'
            subprocess.run([exe, '5120', ppm, pam, p['id'], str(p['sun_az_deg']),
                            str(p['sun_alt_deg']), *(p['palette'][k] for k in PALETTE)], check=True)
            subprocess.run(['magick', ppm, '-sampling-factor', '1x1', '-quality', '93',
                            SRC / (p['id'] + '.jpg')], check=True)
            subprocess.run(['magick', pam, '-define', 'webp:lossless=true', '-define',
                            'webp:exact=true', SRC / (p['id'] + '-layers.webp')], check=True)


if __name__ == '__main__':
    main()
