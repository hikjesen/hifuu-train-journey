"""Assemble the offline film from the sources and baked textures."""
import argparse
import base64
import json
import os
from pathlib import Path
from tempfile import NamedTemporaryFile

root = Path(__file__).resolve().parents[1]
src = root / 'src'
parts = sorted((src / 'config').glob('*.js'))
parts.extend(src / 'core' / (name + '.js') for name in ('math', 'geometry', 'webgl', 'frame'))
for module in ('atmos', 'terrain', 'vegetation', 'cabin', 'glass', 'post'):
    parts.extend(sorted((src / module).glob('*.js')))
parts.extend(src / 'core' / (name + '.js') for name in ('engine', 'ui'))


def image_url(filename):
    path = src / filename
    mime = {'.jpg':'jpeg', '.webp':'webp'}[path.suffix]
    data = base64.b64encode(path.read_bytes()).decode('ascii')
    return f'data:image/{mime};base64,{data}'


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
images = {'starfield':'starfield.webp'}
for preset in presets:
    key = preset['id']
    images[key+'-panorama'] = 'horizon.jpg' if key == 'pink_sky' else key+'.jpg'
    images[key+'-layers'] = 'sky-layers.webp' if key == 'pink_sky' else key+'-layers.webp'
    images[key+'-ground'] = key+'-ground.webp'

html = (src / 'page.html').read_text(encoding='utf-8')
html = html.replace('@@PRESETS@@', json.dumps(presets,ensure_ascii=False,separators=(',', ':')))
html = html.replace('@@FALLBACK_IMG@@', image_url('preview.jpg'))
html = html.replace('@@SKY_IMAGES@@', '\n'.join(f'<img id="{k}" alt="" hidden src="{image_url(v)}">' for k,v in images.items()))
html = html.replace('/*@@SOURCES@@*/', '\n'.join(p.read_text(encoding='utf-8') for p in parts))
if args.wallpaper_dir:
    folder.mkdir(parents=True, exist_ok=True)
dest = root / 'dist' / 'index.html'
dest.parent.mkdir(exist_ok=True)
dest.write_bytes(html.encode('utf-8'))
print(f'{dest.name}   {dest.stat().st_size:,} bytes')

if args.wallpaper_dir:
    properties = project.setdefault('general', {}).setdefault('properties', {})
    options = [
        dict(label='跟随系统时间', value='auto'),
        *(dict(label=f"{p['label']}（{p['startLocalHour']:02d}:00–{p['endLocalHour']:02d}:00）", value=p['id']) for p in presets)
    ]
    value = properties.get('sky', {}).get('value')
    if value not in [option['value'] for option in options]:
        value = 'auto'
    properties['sky'] = dict(type='combo', text='时段与天空', order=0, value=value, options=options)
    views = [dict(label=label, value=key) for key,label in
             [('window','正对主窗'), ('left','左侧座'), ('right','右侧座')]]
    view = properties.get('view', {}).get('value')
    properties['view'] = dict(type='combo', text='视角', order=1, options=views,
                              value=view if view in [v['value'] for v in views] else 'window')
    parallax = properties.get('parallax', {}).get('value')
    properties['parallax'] = dict(type='bool', text='鼠标微调视角', order=2,
                                  value=parallax if isinstance(parallax, bool) else True)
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
