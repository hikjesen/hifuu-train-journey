"""Assemble the offline film from the sources and baked textures."""
import base64
import json
from pathlib import Path

root = Path(__file__).resolve().parents[1]
src = root / 'src'
parts = ('geometry', 'local-sky', 'atmosphere', 'carriage', 'countryside', 'tunnel',
         'reflections', 'shaders', 'renderer', 'software', 'ui')
presets = json.loads((root / 'docs/sky-cycle/wallpaper-presets.json').read_text())
images = {'cabin':'cabin.webp', 'starfield':'starfield.webp'}
for preset in presets:
    key = preset['id']
    images[key+'-panorama'] = 'horizon.jpg' if key == 'pink_sky' else key+'.jpg'
    images[key+'-layers'] = 'sky-layers.webp' if key == 'pink_sky' else key+'-layers.webp'
    images[key+'-ground'] = key+'-ground.webp'


def image_tag(key, filename):
    path = src / filename
    mime = {'.jpg':'jpeg', '.webp':'webp', '.png':'png'}[path.suffix]
    data = base64.b64encode(path.read_bytes()).decode('ascii')
    return f'<img id="{key}" alt="" hidden src="data:image/{mime};base64,{data}">'


html = (src / 'page.html').read_text()
html = html.replace('@@PRESETS@@', json.dumps(presets,ensure_ascii=False,separators=(',', ':')))
html = html.replace('@@SKY_IMAGES@@', '\n'.join(image_tag(k,v) for k,v in images.items()))
html = html.replace('/*@@SOURCES@@*/', '\n'.join((src / (p + '.js')).read_text() for p in parts))
dest = root / 'dist' / 'index.html'
dest.parent.mkdir(exist_ok=True)
dest.write_text(html)
print(f'{dest.name}   {dest.stat().st_size:,} bytes')
