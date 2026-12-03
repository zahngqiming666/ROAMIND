"""Build the distributable WeChat project without the optional example notebook."""

import argparse
import hashlib
import io
import json
import posixpath
import re
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo


SCRIPT_DIR = Path(__file__).resolve().parent
APP_DIR = SCRIPT_DIR.parent / 'miniprogram'
TEMPLATES = SCRIPT_DIR / 'wechat-production'
OLD_PACKAGE = 'pages/example-book'
PHOTO_PACKAGE = 'pages/travel-photos'
EXCLUDED_MODULES = {'utils/example-book-data.js', 'utils/example-book.js', 'utils/product-mode.js'}
DESTINATIONS = {'lake': ('蓝月谷', '丽江'), 'shaxi': ('沙溪古镇', '大理'), 'mountain': ('玉龙雪山', '丽江')}


def release_text(text):
    # Keep generated source bytes consistent across Windows, macOS and Linux.
    return text.replace('\r\n', '\n').replace('\n', '\r\n').encode('utf-8')


def formatted_json(obj):
    return json.dumps(obj, indent=2, ensure_ascii=False)


def replace_once(text, previous, updated):
    if text.count(previous) != 1:
        raise ValueError(f'Expected one occurrence of {previous!r}. Review the production transform.')
    return text.replace(previous, updated, 1)


def collect_application():
    files = {}
    for source in sorted(APP_DIR.rglob('*')):
        rel = source.relative_to(APP_DIR)
        if not source.is_file() or any(part.startswith('.') or part == 'node_modules' for part in rel.parts):
            continue
        if source.suffix.lower() in {'.pem', '.key', '.p12', '.pfx'}:
            continue
        name = rel.as_posix()
        if name.startswith('folio/art/') or name == 'components/edition-home/erhai.jpg':
            continue
        if name in {'folio/seed.js','folio/sound.js','folio-tapes/live.js','folio-tapes/video.js'}:
            files[name] = b'module.exports = null;\n'
            continue
        if name == 'utils/edition-preview.js':
            files[name] = b'module.exports = false;\n'
            continue
        if source.name == 'project.private.config.json' or name in EXCLUDED_MODULES:
            continue
        if name.startswith(OLD_PACKAGE + '/'):
            if not name.startswith(OLD_PACKAGE + '/service-mood/'):
                continue
            name = PHOTO_PACKAGE + name[len(OLD_PACKAGE):]
        files[name] = source.read_bytes()
    return files


def destination_credits():
    module = (APP_DIR / 'utils/example-book-data.js').read_text(encoding='utf-8')
    records = json.loads(module.split('module.exports = ', 1)[1].strip().removesuffix(';'))['moments']
    photos = {row['id']: row['photo'] for row in records}
    credits = []
    for key, (title, city) in DESTINATIONS.items():
        photo = photos[key]
        credits.append(dict(id=key, title=title, city=city, image=photo['mini'], author=photo['author'],
                            license=photo['license'], source=photo['source'], licenseUrl=photo['license_url']))
    return credits


def production_tours(source):
    first = source.index('const guideTitles')
    last = source.index('module.exports=', first)
    output = source[:first] + source[last:]
    edits = [
        ("const credits=require('./example-book-data').moments;", "const destinations=require('./destination-photos');"),
        ('tourStories:stories,destinations,guideCredits:false', 'destinations'),
        (' togglePhotoCredits(){this.setData({guideCredits:!this.data.guideCredits});},',
         " openPhotoCredits(){wx.navigateTo({url:'/pages/travel-photos/credits'});},"),
        (' copyPhotoSource(e){const entry=destinations.find(d=>d.id===e.currentTarget.dataset.id);if(entry)wx.setClipboardData({data:entry.source});},\n', ''),
        ("   const chosen=id==='all'?stories:stories.filter(m=>m.id===id);\n", ''),
        ('tourCategory:id,tourStories:chosen,destination:', 'tourCategory:id,destination:'),
    ]
    for old, new in edits:
        output = replace_once(output, old, new)
    return output


def production_tour_template(source):
    source = replace_once(source, 'bindtap="togglePhotoCredits"', 'bindtap="openPhotoCredits"')
    source = replace_once(source, "{{guideCredits?'收起署名':'摄影署名'}}", '摄影署名')
    first = source.index('<view wx:if="{{guideCredits}}"')
    last = source.index('<view class="destination-head guide-head"', first)
    return source[:first] + source[last:]


def production_home(source):
    source, count = re.subn(r'<navigator wx:if="\{\{demoEnabled\}\}"[^>]*>.*?</navigator>', '', source, flags=re.S)
    if count == 0:
        raise ValueError('Missing opt-in notebook links in the home template.')
    return replace_once(source, '<view wx:else class="book-empty-shelf">', '<view class="book-empty-shelf">')


def production_app_config(source):
    config = json.loads(source)
    package = next(p for p in config['subPackages'] if p['root'] == OLD_PACKAGE)
    package.update(root=PHOTO_PACKAGE, pages=['credits'])
    for rule in config.get('preloadRule', {}).values():
        rule['packages'] = [PHOTO_PACKAGE if name == OLD_PACKAGE else name for name in rule['packages']]
    return formatted_json(config) + '\n'


def build_files():
    files = collect_application()

    def edit(name, transform):
        source = files[name].decode('utf-8').replace('\r\n', '\n')
        result = transform(source)
        if result == source:
            raise ValueError(f'{name}: production transform did not match the source.')
        files[name] = release_text(result)

    edit('utils/tour-categories.js', production_tours)
    edit('pages/tours/tours.wxml', production_tour_template)
    edit('pages/journey/journey.wxml', production_home)
    edit('pages/services/services.wxml', lambda source: source.replace(OLD_PACKAGE + '/', PHOTO_PACKAGE + '/'))
    edit('utils/appearance.js', lambda source: re.sub(
        r'function registerPage\(definition\)\{.*?\n\}',
        'function registerPage(definition){return Page(withAppearance(definition))}', source, count=1, flags=re.S))
    edit('styles/travel-categories.wxss', lambda source: source.replace(
        '.guide-head>view,.guide-demo{', '.guide-head>view{').replace('.guide-demo{color:var(--ui-accent,#934137)}', ''))
    edit('app.js', lambda source: replace_once(source, '  onShow() {',
         "  onPageNotFound() { wx.switchTab({url:'/pages/journey/journey'}); },\n  onShow() {"))
    edit('app.json', production_app_config)
    credits = destination_credits()
    files['utils/destination-photos.js'] = release_text('module.exports = ' + formatted_json(credits) + ';\n')
    for ext in ('js', 'json', 'wxml', 'wxss'):
        name = 'credits.' + ext
        files[PHOTO_PACKAGE + '/' + name] = release_text((TEMPLATES / name).read_text(encoding='utf-8'))
    validate_app(files)
    contents = {'miniprogram/' + key: value for key, value in files.items()}
    contents['正式包使用说明.md'] = release_text((TEMPLATES / 'release-readme.md').read_text(encoding='utf-8'))
    entries = [f"## {p['title']}\n\n摄影 {p['author']}。移动端按版位缩放与裁切展示。"
               f"[原始作品]({p['source']}) · [{p['license']}]({p['licenseUrl']})" for p in credits]
    contents['摄影署名.md'] = release_text('# 目的地摄影来源\n\n' + '\n\n'.join(entries) + '\n')
    return contents


def validate_app(files):
    for name, content in files.items():
        if OLD_PACKAGE in name or name in EXCLUDED_MODULES or name.endswith('project.private.config.json'):
            raise ValueError(f'Unexpected development file {name}')
        if name.endswith(('.js', '.wxml', '.wxss', '.json', '.md')):
            text = content.decode('utf-8')
            for marker in ('example-book', 'demoEnabled', 'roamind-local-demo', 'guide-demo', 'tourStories', 'privateNote', '示例手账'):
                if marker in text:
                    raise ValueError(f'{name} still references {marker}')
        if name.endswith('.js'):
            for rel in re.findall(r"""\brequire\(['"](\.{1,2}/[^'"]+)['"]\)""", text):
                target = posixpath.normpath(posixpath.join(posixpath.dirname(name), rel))
                if target not in files and target + '.js' not in files:
                    raise ValueError(f'{name} requires missing module {target}')
    config = json.loads(files['app.json'])
    routes = config['pages'] + [p['root'] + '/' + page for p in config['subPackages'] for page in p['pages']]
    if len(routes) != len(set(routes)):
        raise ValueError('Found a duplicate page route.')
    for route in routes:
        for ext in ('js', 'json', 'wxml', 'wxss'):
            if route + '.' + ext not in files:
                raise ValueError(f'Missing page source {route}.{ext}')


def archive(files):
    data = io.BytesIO()
    with ZipFile(data, 'w') as package:
        for name, content in sorted(files.items()):
            entry = ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0))
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            package.writestr(entry, content, compress_type=ZIP_DEFLATED, compresslevel=9)
    data.seek(0)
    with ZipFile(data) as package:
        for name, content in files.items():
            if package.read(name) != content:
                raise ValueError(f'Archive verification failed for {name}')
    return data.getvalue()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, required=True, help='A new .zip path outside miniprogram/.')
    args = parser.parse_args()
    output = args.output.resolve()
    if output.suffix.lower() != '.zip' or output.is_relative_to(APP_DIR):
        parser.error('Choose a .zip path outside miniprogram/.')
    if output.exists():
        parser.error(f'File already exists: {output}')
    content = archive(build_files())
    output.parent.mkdir(parents=True, exist_ok=True)
    with output.open('xb') as handle:
        try:
            handle.write(content)
            handle.flush()
        except OSError:
            handle.close()
            output.unlink(missing_ok=True)
            raise
    print(f'{output}\n{len(content)} bytes\nSHA-256 {hashlib.sha256(content).hexdigest()}')


if __name__ == '__main__':
    main()
