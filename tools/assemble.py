"""Assemble the offline film from the sources and baked textures."""
import argparse
import base64
import json
import os
from pathlib import Path
from tempfile import NamedTemporaryFile

root = Path(__file__).resolve().parents[1]
src = root / 'src'
parts = ('geometry', 'local-sky', 'atmosphere', 'carriage', 'countryside', 'tunnel',
         'reflections', 'shaders', 'renderer', 'software', 'ui')


def image_tag(key, filename):
    path = src / filename
    mime = {'.jpg':'jpeg', '.webp':'webp'}[path.suffix]
    data = base64.b64encode(path.read_bytes()).decode('ascii')
    return f'<img id="{key}" alt="" hidden src="data:image/{mime};base64,{data}">'


parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--wallpaper-dir', type=Path, help='Build or update the Hifuu-Train web wallpaper in this directory')
args = parser.parse_args()
if args.wallpaper_dir:
    folder = args.wallpaper_dir.resolve()
    manifest = folder / 'project.json'
    if manifest.exists():
        project = json.loads(manifest.read_text(encoding='utf-8-sig'))
        if project.get('type') != 'web' or project.get('file') != 'index.html':
            parser.error('Unexpected existing wallpaper project')
    else:
        if folder.exists() and (not folder.is_dir() or any(folder.iterdir())):
            parser.error('Choose an empty directory for a new wallpaper')
        project = dict(title='秘封的列车旅行', type='web', file='index.html', preview='preview.jpg')
    preview = (folder / project.get('preview', 'preview.jpg')).resolve()
    if not preview.exists() and not preview.is_relative_to(folder):
        parser.error('The preview must be inside the wallpaper directory')

presets = json.loads((src / 'sky-presets.json').read_text(encoding='utf-8'))
images = {'cabin':'cabin.webp', 'starfield':'starfield.webp'}
for preset in presets:
    key = preset['id']
    images[key+'-panorama'] = 'horizon.jpg' if key == 'pink_sky' else key+'.jpg'
    images[key+'-layers'] = 'sky-layers.webp' if key == 'pink_sky' else key+'-layers.webp'
    images[key+'-ground'] = key+'-ground.webp'

html = (src / 'page.html').read_text(encoding='utf-8')
html = html.replace('@@PRESETS@@', json.dumps(presets,ensure_ascii=False,separators=(',', ':')))
html = html.replace('@@SKY_IMAGES@@', '\n'.join(image_tag(k,v) for k,v in images.items()))
html = html.replace('/*@@SOURCES@@*/', '\n'.join((src / (p + '.js')).read_text(encoding='utf-8') for p in parts))
if args.wallpaper_dir:
    folder.mkdir(parents=True, exist_ok=True)
dest = root / 'dist' / 'index.html'
dest.parent.mkdir(exist_ok=True)
dest.write_bytes(html.encode('utf-8'))
print(f'{dest.name}   {dest.stat().st_size:,} bytes')

if args.wallpaper_dir:
    properties = project.setdefault('general', {}).setdefault('properties', {})
    options = [
        dict(label='跟随本地时间', value='auto'),
        *(dict(label=p['label'], value=p['id']) for p in presets)
    ]
    value = properties.get('sky', {}).get('value')
    if value not in [option['value'] for option in options]:
        value = 'auto'
    properties['sky'] = dict(type='combo', text='天空', order=0, value=value, options=options)
    files = {
        'index.html': html.replace('<html lang="zh-CN">', '<html lang="zh-CN" class="wallpaper">', 1).encode('utf-8'),
        'project.json': (json.dumps(project, ensure_ascii=False, indent=2)+'\n').encode('utf-8')
    }
    if not preview.exists():
        preview.parent.mkdir(parents=True, exist_ok=True)
        files[preview.relative_to(folder)] = (src / 'preview.jpg').read_bytes()
    for name, data in files.items():
        with NamedTemporaryFile(dir=folder, delete=False) as temp:
            temp.write(data)
        try:
            os.replace(temp.name, folder / name)
        finally:
            Path(temp.name).unlink(missing_ok=True)
    print(f'Wallpaper ready: {folder}')
