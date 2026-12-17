#!/usr/bin/env python3
"""Build every templates/<slug>/scene.dom with the card 1.7.4 compiler, check it on the card runtime (dpv_play, twice,
no cutoffs, same hashes), write scene.pdp + scene.dpv next to it and regenerate registry.json.

  python3 -I -B tools/build.py [slug ...]        # build + check + registry
  python3 -I -B tools/build.py --check           # check only, write nothing
Env: LUMIX_CR (compiler-runtime, default ~/Desktop/lumix.compiler-runtime), LUMIX_ROOT (dir holding lumix.dom-lib)."""
import hashlib, json, os, re, subprocess, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CR = Path(os.environ.get('LUMIX_CR', Path.home() / 'Desktop/lumix.compiler-runtime'))
PLAY = CR / 'v2/build/dpv_play'
SEQ = '0,500,1000,2000,4000,8000'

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
    meta = json.loads((d / 'meta.json').read_text(encoding='utf-8'))
    assert meta['slug'] == slug and meta.get('w') == 192 and meta.get('h') == 64 and 'lpdp-v5' in meta.get('tags', []), f'{slug}: meta.json'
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
    for n in ('preview.png',):
        if (d / n).exists(): files[n] = (d / n).read_bytes()
    print(f'ok {slug}: .pdp {len(files["scene.pdp"])} B' + (f', .dpv {len(files["scene.dpv"])} B' if 'scene.dpv' in files else ''))
    ver = meta.get('version', '1.0.0')
    return {'slug': slug, 'version': ver, 'tag': f'{slug}@{ver}', 'title': meta['title'], 'description': meta.get('description', ''),
            'tags': meta['tags'], 'size': meta.get('size', '2x3'), 'w': 192, 'h': 64, 'path': f'templates/{slug}',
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
