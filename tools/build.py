#!/usr/bin/env python3
"""Build every templates/<slug>/scene.dom with the card 1.7.4 compiler, check it on the card runtime (dpv_play, twice,
no cutoffs, same hashes), check meta.json + scene-<i>.png against the hard rules (RULES.md), write scene.pdp + scene.dpv
next to it and regenerate registry.json.

  python3 -I -B tools/build.py [slug ...]        # build + check + registry
  python3 -I -B tools/build.py --check           # check only, write nothing
Env: LUMIX_CR (compiler-runtime, default ~/Desktop/lumix.compiler-runtime), LUMIX_ROOT (dir holding lumix.dom-lib)."""
import hashlib, json, os, re, subprocess, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CR = Path(os.environ.get('LUMIX_CR', Path.home() / 'Desktop/lumix.compiler-runtime'))
PLAY = CR / 'v2/build/dpv_play'
SEQ = '0,500,1000,2000,4000,8000'

# ---- hard rules (RULES.md); template.lumix.vn checks the same and answers 400 naming the rule ----
INDUSTRIES = ('cafe', 'nha-hang', 'ban-le', 'dien-thoai', 'thoi-trang', 'my-pham', 'y-te', 'giao-duc', 'tai-chinh',
              'bat-dong-san', 'su-kien', 'le-tet', 'thong-tin', 'khac')
SECTION_TITLES = ('Dùng cho ai', 'Tuỳ biến', 'Thông số kỹ thuật', 'Lưu ý khi dùng')
META_KEYS = ('slug', 'version', 'title', 'description', 'industry', 'tags', 'about', 'scenes', 'sections')
TAG = re.compile(r'[a-z0-9]+(-[a-z0-9]+)*')
MAX_FILE = 2 << 20
# F: assets/ pushed with the template (see RULES.md F). The server also takes .png; push.py leaves them out (not needed to build).
ASSET_PATH = re.compile(r'assets/([A-Za-z0-9._-]+/){0,3}[A-Za-z0-9._-]+')
ASSET_PUSH_EXT = ('.ttf', '.bin', '.txt')
MAX_ASSETS, MAX_ASSETS_TOTAL = 40, 6 << 20
TTF_MAGIC = (b'\0\1\0\0', b'true', b'OTTO')


def _str(v, lo, hi):
    return isinstance(v, str) and v.strip() == v and lo <= len(v) <= hi


def check_meta(m):
    """None if meta follows rules A-D, else 'A.title: ...' (rule letter + field), as the server says it."""
    if not isinstance(m, dict):
        return 'meta: object required'
    for k in m:
        if k not in META_KEYS:
            return f'E.{k}: not accepted (set by the server or unknown)'
    if not isinstance(m.get('slug'), str) or not re.fullmatch(r'[a-z0-9][a-z0-9-]{0,63}', m['slug']):
        return 'slug: a-z 0-9 -, 1..64'
    if 'version' in m and not (isinstance(m['version'], str) and re.fullmatch(r'\d+\.\d+\.\d+', m['version'])):
        return 'version: x.y.z'
    if not _str(m.get('title'), 4, 60):
        return 'A.title: 4..60 characters, no outer spaces'
    d = m.get('description')
    if not _str(d, 20, 160):
        return 'A.description: 20..160 characters, no outer spaces'
    if not re.search(r'[.!?…]$', d) or re.search(r'[.!?…]\s', d) or '\n' in d:
        return 'A.description: exactly one sentence (ends with . ! ? …, no other sentence end)'
    if m.get('industry') not in INDUSTRIES:
        return 'A.industry: one of ' + ', '.join(INDUSTRIES)
    t = m.get('tags')
    if not isinstance(t, list) or not 1 <= len(t) <= 8:
        return 'A.tags: 1..8 tags'
    if not all(isinstance(x, str) and len(x) <= 32 and TAG.fullmatch(x) for x in t):
        return 'A.tags: lowercase a-z 0-9, words joined by -'
    if len(set(t)) != len(t):
        return 'A.tags: duplicate tag'
    a = m.get('about')
    if not isinstance(a, str):
        return 'B.about: string required'
    paras = [p.strip() for p in re.split(r'\n[ \t]*\n', a)]
    if not 2 <= len(paras) <= 4 or not all(paras):
        return 'B.about: 2..4 paragraphs separated by one blank line'
    if not 300 <= len(a.strip()) <= 1500:
        return f'B.about: 300..1500 characters (got {len(a.strip())})'
    sc = m.get('scenes')
    if not isinstance(sc, list) or not 1 <= len(sc) <= 8:
        return 'C.scenes: 1..8 scenes'
    for i, s in enumerate(sc):
        at = f'C.scenes[{i}]'
        if not isinstance(s, dict) or set(s) - {'title', 'body', 'ms'}:
            return at + ': {title, body, ms} only'
        if not _str(s.get('title'), 2, 40):
            return at + '.title: 2..40 characters'
        if not _str(s.get('body'), 40, 300):
            return at + '.body: 40..300 characters (what it shows + effects)'
        ms = s.get('ms')
        if not isinstance(ms, int) or isinstance(ms, bool) or not 1000 <= ms <= 60000:
            return at + '.ms: integer 1000..60000'
    se = m.get('sections')
    if not isinstance(se, list) or len(se) != 4:
        return 'D.sections: exactly 4 blocks: ' + ' / '.join(SECTION_TITLES)
    for i, s in enumerate(se):
        at = f'D.sections[{i}]'
        if not isinstance(s, dict) or set(s) - {'title', 'body'}:
            return at + ': {title, body} only'
        if s.get('title') != SECTION_TITLES[i]:
            return f'{at}.title: must be "{SECTION_TITLES[i]}"'
        if not _str(s.get('body'), 80, 800):
            return at + '.body: 80..800 characters'
    return None


def check_images(d, n):
    """None if d holds exactly scene-1..n.png (PNG, 3:1 IHDR, <= 2 MiB) and no other image, else 'C.<file>: ...'."""
    want = {f'scene-{i}.png' for i in range(1, n + 1)}
    for p in sorted(d.glob('*.png')):
        if p.name not in want:
            return f'C.{p.name}: file not accepted (only scene-1..{n}.png)'
    for f in sorted(want):
        p = d / f
        if not p.is_file():
            return f'C.{f}: required (one image per scene)'
        b = p.read_bytes()
        if len(b) > MAX_FILE:
            return f'C.{f}: larger than 2 MiB'
        if b[:8] != b'\x89PNG\r\n\x1a\n' or b[12:16] != b'IHDR':
            return f'C.{f}: not a PNG'
        w, h = int.from_bytes(b[16:20], 'big'), int.from_bytes(b[20:24], 'big')
        if not h or w != 3 * h:
            return f'C.{f}: must be 3:1 (got {w}x{h})'
    return None


def asset_files(d):
    """[(name, path)] of what push.py sends from templates/<slug>/assets: .ttf .bin .txt, name = 'assets/' + relative path."""
    a = d / 'assets'
    return sorted(('assets/' + p.relative_to(a).as_posix(), p) for p in a.rglob('*') if p.is_file() and p.suffix in ASSET_PUSH_EXT) if a.is_dir() else []


def check_assets(d):
    """None if the assets to push follow rule F (same as the server), else 'F.<name>: ...'."""
    fs = asset_files(d)
    if len(fs) > MAX_ASSETS:
        return f'F.assets: at most {MAX_ASSETS} files (got {len(fs)})'
    total = 0
    for n, p in fs:
        if not ASSET_PATH.fullmatch(n) or any(s in ('.', '..') for s in n.split('/')):
            return f'F.{n}: path must be assets/<up to 3 dirs>/<file>, characters A-Za-z0-9._-, no . or .. segment'
        b = p.read_bytes()
        total += len(b)
        if len(b) > MAX_FILE:
            return f'F.{n}: larger than 2 MiB'
        if n.endswith('.ttf') and b[:4] not in TTF_MAGIC:
            return f'F.{n}: not a TrueType/OpenType font'
    if total > MAX_ASSETS_TOTAL:
        return f'F.assets: at most 6 MiB in total (got {total})'
    return None


def check_template(d):
    """meta.json of templates/<slug> after the rules, or SystemExit naming the broken rule."""
    meta = json.loads((d / 'meta.json').read_text(encoding='utf-8'))
    e = check_meta(meta) or (meta['slug'] != d.name and 'slug: must equal the directory name') or check_images(d, len(meta['scenes'])) or check_assets(d)
    if e:
        raise SystemExit(f'{d.name}: {e}')
    return meta


def sh(*a, **k):
    return subprocess.run([str(x) for x in a], capture_output=True, text=True, **k)

def run_play(pdp, dpv):
    r = sh(PLAY, pdp, dpv if dpv.exists() else '-', '--seq', SEQ)
    if r.returncode:
        raise SystemExit(f'dpv_play failed: {pdp}\n{r.stdout}{r.stderr}')
    if re.search(r'cutoffs [1-9]', r.stdout):
        raise SystemExit(f'budget cutoffs: {pdp}\n{r.stdout}')
    return r.stdout

def build(slug, out, write):
    d = ROOT / 'templates' / slug
    meta = check_template(d)
    base = out / slug
    r = sh(sys.executable, '-I', '-B', CR / 'v2/compiler/dom2pdp.py', d / 'scene.dom', '-o', base, '--embed')
    if r.returncode:
        raise SystemExit(f'{slug}: compiler refused\n{r.stdout}{r.stderr}')
    pdp, dpv = base.with_suffix('.pdp'), base.with_suffix('.dpv')
    if run_play(pdp, dpv) != run_play(pdp, dpv):
        raise SystemExit(f'{slug}: two runs differ')
    files = {'scene.dom': (d / 'scene.dom').read_bytes(), 'scene.pdp': pdp.read_bytes()}
    if dpv.exists():
        files['scene.dpv'] = dpv.read_bytes()
    if write:
        for n in ('scene.pdp', 'scene.dpv'):
            if n in files: (d / n).write_bytes(files[n])
            elif (d / n).exists(): (d / n).unlink()
    for i in range(1, len(meta['scenes']) + 1):
        files[f'scene-{i}.png'] = (d / f'scene-{i}.png').read_bytes()
    print(f'ok {slug}: {len(meta["scenes"])} scenes, .pdp {len(files["scene.pdp"])} B' + (f', .dpv {len(files["scene.dpv"])} B' if 'scene.dpv' in files else ''))
    ver = meta.get('version', '1.0.0')
    return {'slug': slug, 'version': ver, 'tag': f'{slug}@{ver}', 'title': meta['title'], 'description': meta['description'],
            'industry': meta['industry'], 'tags': meta['tags'], 'size': '2x3', 'w': 192, 'h': 64, 'scenes_n': len(meta['scenes']),
            'loop_ms': sum(s['ms'] for s in meta['scenes']), 'path': f'templates/{slug}',
            'files': {n: {'sha256': hashlib.sha256(b).hexdigest(), 'bytes': len(b)} for n, b in sorted(files.items())}}

def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    write = '--check' not in sys.argv
    slugs = args or sorted(p.name for p in (ROOT / 'templates').iterdir() if (p / 'scene.dom').exists())
    with tempfile.TemporaryDirectory() as t:
        rows = [build(s, Path(t), write) for s in slugs]
    if write:
        reg = ROOT / 'registry.json'
        old = {r['slug']: r for r in json.loads(reg.read_text(encoding='utf-8')).get('templates', [])}
        old.update({r['slug']: r for r in rows})
        compiler = sh('git', '-C', CR, 'rev-parse', 'HEAD').stdout.strip()
        reg.write_text(json.dumps({'version': 1, 'compiler': compiler, 'runtime': 'flux-1.7.4',
                                   'templates': sorted(old.values(), key=lambda r: r['slug'])}, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print(f'{len(rows)} templates ok')

if __name__ == '__main__':
    main()
