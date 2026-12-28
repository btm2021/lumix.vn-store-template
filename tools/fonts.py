#!/usr/bin/env python3
"""Fonts of the store (FONTS.md). People fill fonts/fonts.json; fonts/<id>/ holds <key>-<style>.ttf and LICENSE.txt.
  python3 -I -B tools/fonts.py build [id ...]             # measure the TTFs: write fonts/<id>/meta.json (what push sends) + preview.png
  python3 -I -B tools/fonts.py check [id ...]             # same rules, write nothing: meta.json must match fonts.json and the TTFs
  python3 -I -B tools/fonts.py push [--dry-run] [id ...]  # check, then POST /v1/resources; versions the store has are skipped
An id on the command line goes without "font/". The rules on the values are the Worker's own checkResource, run with node (>= 22).
Account: LUMIX_STORE_EMAIL + LUMIX_STORE_PASSWORD, a store account with the publish right (RULES.md); later versions of a font only by its first publisher. New TTFs: static files, at most 2 MiB (cut unused scripts with fontTools.subset if the license allows it)."""
import json, math, os, re, subprocess, sys, unicodedata, urllib.error, urllib.request, uuid
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from fontTools.pens.boundsPen import BoundsPen
from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
FONTS = ROOT / 'fonts'
API = os.environ.get('LUMIX_TEMPLATE_API', 'https://template.lumix.vn')
AUTH = os.environ.get('LUMIX_TEMPLATE_AUTH', 'https://dmipwxcbmtqxtubdezqa.supabase.co')
AUTH_KEY = 'sb_publishable_96k5QPLJfbnybz4iOl8MMQ_iiYHrSp-'  # public
VN = ''.join(unicodedata.normalize('NFC', v + chr(t)) for v in 'aăâeêioôơuưy' for t in (0x300, 0x301, 0x303, 0x309, 0x323)) + 'ăâêôơưđ'
VN += VN.upper()
MARKS = '₫•·–—…×°&%→★●'
STYLE = re.compile(r'[1-9]00i?')
HEP, RONG = 0.8, 1.08  # width: mean capital advance / cap height of the style nearest to 700 (Roboto 0.90, Oswald 0.66, Unbounded 1.19)
CAP = 300              # stem is measured on capitals this many pixels high

key = lambda name: re.sub(r'[^A-Za-z0-9]', '', name)
weight = lambda s: int(s.rstrip('i'))
folder = lambda i: FONTS / i.removeprefix('font/')


def runs(a):
    """For every ink pixel, the length of the horizontal run of ink it is in."""
    out, n = np.zeros(a.shape, int), np.zeros(len(a), int)
    for x in range(a.shape[1]):
        n = (n + 1) * a[:, x]
        out[:, x] = n
    for x in range(a.shape[1] - 2, -1, -1):
        out[:, x] = np.where(a[:, x] & a[:, x + 1], out[:, x + 1], out[:, x])
    return out

def ink(font, c):
    x0, y0, x1, y1 = map(int, font.getbbox(c))
    im = Image.new('L', (x1 - x0 + 4, y1 - y0 + 4))
    ImageDraw.Draw(im).text((2 - x0, 2 - y0), c, fill=255, font=font)
    return np.array(im) > 127

def measure(path):
    """-> ({cap, advance, stem}, characters of VN it lacks, characters of MARKS it lacks)"""
    t = TTFont(path)
    cm, glyphs, em = t.getBestCmap(), t.getGlyphSet(), t['head'].unitsPerEm
    pen = BoundsPen(glyphs)
    glyphs[cm[ord('H')]].draw(pen)
    cap = (pen.bounds[3] - pen.bounds[1]) / em
    adv = sum(t['hmtx'][cm[c]][0] for c in range(ord('A'), ord('Z') + 1)) / 26 / em / cap
    # Thickness at a pixel = its shorter run (across, down). Each pixel weighs 1/thickness, so a thin bar counts by its length, not its area;
    # the thinnest tenth is dropped as tips and corners.
    font = ImageFont.truetype(str(path), round(CAP / cap))
    v = np.sort(np.concatenate([np.minimum(runs(a), runs(a.T).T)[a] for a in (ink(font, c) for c in 'AEHNOTRSaenot')]))
    w = np.cumsum(1 / v)
    stem = float(v[np.searchsorted(w, w[-1] * .1)]) / CAP
    return ({'cap': round(cap, 4), 'advance': round(adv, 4), 'stem': round(stem, 4)},
            [c for c in VN if ord(c) not in cm], [c for c in MARKS if ord(c) not in cm])

def twins(path):
    """Pairs of Vietnamese letters drawn alike, not counting a letter and its own capital: the font only claims to have them."""
    font, seen, bad = ImageFont.truetype(str(path), 100), {}, []
    for c in VN + 'aeiouydAEIOUYD':
        im = Image.new('L', (260, 260))
        ImageDraw.Draw(im).text((60, 170), c, font=font, fill=255, anchor='ls')
        o = seen.setdefault(im.tobytes(), c)
        if o.lower() != c.lower():
            bad.append(o + c)
    return bad

def preview(paths):
    """960x320: a Vietnamese line in the heaviest upright style, a smaller one with digits in the lightest."""
    up = [p for p in paths if not p.stem.endswith('i')] or paths
    im = Image.new('RGB', (960, 320), '#0d0f14')
    d = ImageDraw.Draw(im)
    for p, text, y, size, fill in ((up[-1], 'Phở Đêm Hà Nội', 166, 120, '#ffffff'), (up[0], 'Quý khách ghé, giá từ 59.000', 256, 56, '#ffb02e')):
        f = ImageFont.truetype(str(p), size)
        x0, y0, x1, y1 = d.textbbox((0, 0), text, font=f, anchor='ls')
        f = ImageFont.truetype(str(p), int(size * min(1.6, 864 / (x1 - x0), (130 if size > 60 else 64) / -y0)))
        x0, _, x1, _ = d.textbbox((0, 0), text, font=f, anchor='ls')
        d.text((480 - (x0 + x1) / 2, y), text, font=f, fill=fill, anchor='ls')
    return im

def make(human):
    """-> (meta to send, preview image, errors, warnings) of one font"""
    d, k = folder(human['id']), key(human['name'])
    paths = sorted(d.glob('*.ttf'), key=lambda p: (p.stem.endswith('i'), p.stem))
    bad = [f'{p.name}: name must be {k}-<weight>[i].ttf' for p in paths if not STYLE.fullmatch(p.stem.removeprefix(k + '-'))]
    bad += [f'{p.name}: larger than 2 MiB' for p in paths if p.stat().st_size > 2 << 20]
    if not (d / 'LICENSE.txt').exists():
        bad.append('LICENSE.txt: missing')
    if bad or not paths:
        return None, None, bad or ['no TTF'], []
    styles, missing, warn = [], set(), []
    for p in paths:
        m, vn, marks = measure(p)
        styles.append({'style': p.stem.removeprefix(k + '-'), **m})
        missing.update(marks)
        if vn:
            bad.append(f'{p.name}: lacks {"".join(vn)}')
        t = twins(p)
        (bad if any(x.islower() for x in t) else warn).extend([f'{p.name}: same drawing for {" ".join(t)}'] if t else [])
    main = min(styles, key=lambda s: (s['style'].endswith('i'), abs(weight(s['style']) - 700)))['advance']
    return ({'kind': 'font', **human, 'vietnamese': True, 'missing': [c for c in MARKS if c in missing],
             'width': 'hep' if main < HEP else 'rong' if main >= RONG else 'vua', 'styles': styles}, preview(paths), bad, warn)

def rules(metas):
    """The Worker's checkResource on every meta: [None | 'tones: ...']"""
    js = f"import {{ checkResource }} from {json.dumps((ROOT / 'worker/src/index.js').as_uri())};" + \
        "let s = ''; for await (const c of process.stdin) s += c; console.log(JSON.stringify(JSON.parse(s).map(checkResource)));"
    r = subprocess.run(['node', '--input-type=module', '-e', js], input=json.dumps(metas), capture_output=True, text=True)
    if r.returncode:
        raise SystemExit('node: ' + r.stderr)
    return json.loads(r.stdout)

def run(ids, write):
    """Measure, check, and (write) save. Stops when any rule is broken. -> {id: meta}"""
    every = json.loads((FONTS / 'fonts.json').read_text(encoding='utf-8'))
    known = {f['id'] for f in every}
    ids = ['font/' + i.removeprefix('font/') for i in ids]
    bad = [f'{i}: not in fonts.json' for i in ids if i not in known]
    bad += [f'{d.name}: folder without an entry in fonts.json' for d in FONTS.iterdir() if d.is_dir() and 'font/' + d.name not in known]
    names = {}
    for f in every:
        bad += [f'{f["id"]}: pairs: no font {p}' for p in f['pairs'] if p not in known]
        for n in {x.lower() for x in [key(f['name']), *f['alias']]}:
            if names.setdefault(n, f['id']) != f['id']:
                bad.append(f'{f["id"]}: alias: {n} already names {names[n]}')
    some = [f for f in every if not ids or f['id'] in ids]
    with ProcessPoolExecutor() as ex:
        made = list(ex.map(make, some))
    for f, (meta, _, errs, warn) in zip(some, made):
        bad += [f'{f["id"]}: {e}' for e in errs]
        for w in warn:
            print(f'warning {f["id"]}: {w}')
    ok = [(m, im) for m, im, _, _ in made if m]
    bad += [f'{m["id"]}: {e}' for (m, _), e in zip(ok, rules([m for m, _ in ok])) if e]
    for m, im in ok:
        d = folder(m['id'])
        text = json.dumps(m, ensure_ascii=False, indent=1) + '\n'
        if write and not bad:
            (d / 'meta.json').write_text(text, encoding='utf-8')
            im.save(d / 'preview.png', optimize=True)
        elif not write:
            if not (d / 'meta.json').exists() or (d / 'meta.json').read_text(encoding='utf-8') != text:
                bad.append(f'{m["id"]}: meta.json is old: run build')
            if not (d / 'preview.png').exists() or Image.open(d / 'preview.png').size != (960, 320):
                bad.append(f'{m["id"]}: preview.png: missing or not 960x320')
    if bad:
        raise SystemExit('\n'.join(bad))
    metas = {m['id']: m for m, _ in ok}
    print(f'{len(metas)} fonts, {sum(len(m["styles"]) for m in metas.values())} styles, '
          f'{sum(p.stat().st_size for i in metas for p in folder(i).glob("*.ttf")) / 1e6:.1f} MB of TTF ok')
    return metas

def sign_in():
    email, pw = os.environ.get('LUMIX_STORE_EMAIL'), os.environ.get('LUMIX_STORE_PASSWORD')
    if not email or not pw:
        raise SystemExit('set LUMIX_STORE_EMAIL and LUMIX_STORE_PASSWORD')
    req = urllib.request.Request(AUTH + '/auth/v1/token?grant_type=password', data=json.dumps({'email': email, 'password': pw}).encode(),
                                 headers={'apikey': AUTH_KEY, 'Content-Type': 'application/json', 'User-Agent': 'lumix-template-push'})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return json.load(r)['access_token']
    except urllib.error.HTTPError as e:
        raise SystemExit(f'sign-in: HTTP {e.code} {e.read().decode(errors="replace")[:200]}')

def post(path, tok, fields, files):
    """Multipart POST to the store. fields {name: text}, files [(name, path)] -> (status, body text)"""
    b = uuid.uuid4().hex
    parts = [f'--{b}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n'.encode() + v.encode() + b'\r\n' for k, v in fields.items()]
    for n, p in files:
        parts.append(f'--{b}\r\nContent-Disposition: form-data; name="{n}"; filename="{n}"\r\nContent-Type: application/octet-stream\r\n\r\n'.encode()
                     + p.read_bytes() + b'\r\n')
    body = b''.join(parts) + f'--{b}--\r\n'.encode()
    req = urllib.request.Request(API + path, data=body, method='POST', headers={
        'Authorization': 'Bearer ' + tok, 'Content-Type': f'multipart/form-data; boundary={b}', 'User-Agent': 'lumix-template-push'})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return r.status, r.read().decode()
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode(errors='replace')

def push(metas, dry):
    tok = None if dry else sign_in()
    have = set()
    if not dry:
        with urllib.request.urlopen(urllib.request.Request(API + '/v1/resources?kind=font&per=500', headers={'User-Agent': 'lumix-template-push'}), timeout=60) as r:
            have = {(f['id'], f['version']) for f in json.load(r)['items']}
    failed = 0
    for i, m in metas.items():
        files = [(p.name, p) for p in sorted(folder(i).iterdir()) if p.suffix == '.ttf' or p.name in ('preview.png', 'LICENSE.txt')]
        if dry:
            print(f'{i}@{m["version"]}: ' + ', '.join(f'{n} {p.stat().st_size}' for n, p in files))
            continue
        if (i, m['version']) in have:
            continue
        status, answer = post('/v1/resources', tok, {'meta': json.dumps(m, ensure_ascii=False)}, files)
        if status == 201:
            print(f'ok {i}@{m["version"]}')
        elif status == 200:
            a = json.loads(answer)
            print(f'{i}@{m["version"]}: the store has these TTFs as {a["id"]}@{a["version"]}')
        else:
            failed += 1
            print(f'{i}: HTTP {status} {answer[:200]}')
            if status in (401, 403):
                break  # the account, not the font
    if failed:
        raise SystemExit(f'{failed} fonts not pushed')

def selftest():
    a = np.zeros((40, 60), bool)
    a[5:35, 10:16] = a[20:23, 10:50] = True  # a stem 6 wide, a bar 3 high
    t = np.minimum(runs(a), runs(a.T).T)
    assert t[6, 12] == 6 and t[21, 40] == 3 and t[0, 0] == 0
    assert len(set(VN)) == 134 and key('M PLUS 1p') == 'MPLUS1p' and weight('900i') == 900 and math.ceil(1 / .03) == 34

def main():
    cmd, *args = sys.argv[1:] or ['']
    ids = [a for a in args if a != '--dry-run']
    if cmd not in ('build', 'check', 'push') or any(a.startswith('-') for a in ids):
        raise SystemExit(__doc__)
    selftest()
    metas = run(ids, cmd == 'build')
    if cmd == 'push':
        push(metas, '--dry-run' in args)

if __name__ == '__main__':
    main()
