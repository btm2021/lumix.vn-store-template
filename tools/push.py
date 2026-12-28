#!/usr/bin/env python3
"""Push templates/<slug>/ (built by tools/build.py) to template.lumix.vn /v1/push.
Checks meta.json + scene-<i>.png against the hard rules first (tools/build.py check_template, RULES.md); sends meta.json
as is, the envelope (compiler sha, checked_at) as separate fields, files scene.dom/.pdp/.dpv + scene-1..N.png
+ assets/ (.ttf .bin .jpg .txt: what scene.dom needs to be compiled again, RULES.md F; .png under assets/ are not sent).
--dry-run: check and list the files with sizes, no sign-in, no request.
Account: env LUMIX_STORE_EMAIL + LUMIX_STORE_PASSWORD (store account with the publish right); the account is the publisher.
  python3 -I -B tools/push.py [--dry-run] slug [slug ...]"""
import datetime, json, os, sys, urllib.request, urllib.error, uuid
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build import check_template, asset_files  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
API = os.environ.get('LUMIX_TEMPLATE_API', 'https://template.lumix.vn')
AUTH = os.environ.get('LUMIX_TEMPLATE_AUTH', 'https://dmipwxcbmtqxtubdezqa.supabase.co')
AUTH_KEY = 'sb_publishable_96k5QPLJfbnybz4iOl8MMQ_iiYHrSp-'  # public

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

def send_files(d, meta):
    """[(field name, path)] of one template: scene files, one image per scene, assets."""
    names = ['scene.dom', 'scene.pdp', 'scene.dpv'] + [f'scene-{i}.png' for i in range(1, len(meta['scenes']) + 1)]
    return [(n, d / n) for n in names if (d / n).exists()] + asset_files(d)

def push(slug, tok, compiler):
    d = ROOT / 'templates' / slug
    meta = check_template(d)
    b = uuid.uuid4().hex
    fields = {'meta': json.dumps(meta, ensure_ascii=False), 'compiler': compiler,
              'checked_at': datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds')}
    parts = [f'--{b}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n'.encode() + v.encode() + b'\r\n' for k, v in fields.items()]
    for n, p in send_files(d, meta):
        parts.append(f'--{b}\r\nContent-Disposition: form-data; name="{n}"; filename="{n}"\r\nContent-Type: application/octet-stream\r\n\r\n'.encode()
                     + p.read_bytes() + b'\r\n')
    body = b''.join(parts) + f'--{b}--\r\n'.encode()
    req = urllib.request.Request(API + '/v1/push', data=body, method='POST', headers={
        'Authorization': 'Bearer ' + tok, 'Content-Type': f'multipart/form-data; boundary={b}', 'User-Agent': 'lumix-template-push'})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            e = json.load(r)
            print(f'ok {slug}@{e["version"]}')
    except urllib.error.HTTPError as e:
        print(f'{slug}: HTTP {e.code} {e.read().decode(errors="replace")[:200]}')

def main():
    slugs = [a for a in sys.argv[1:] if a != '--dry-run']
    if not slugs:
        raise SystemExit(__doc__)
    reg = json.loads((ROOT / 'registry.json').read_text(encoding='utf-8'))
    for s in slugs:
        meta = check_template(ROOT / 'templates' / s)  # all slugs pass the rules before the first request
        if '--dry-run' in sys.argv:
            fs = send_files(ROOT / 'templates' / s, meta)
            a = [p for n, p in fs if n.startswith('assets/')]
            print(f'{s}: {len(fs)} files, {sum(p.stat().st_size for _, p in fs)} B ({len(a)} assets, {sum(p.stat().st_size for p in a)} B)')
            for n, p in fs:
                print(f'  {p.stat().st_size:>9}  {n}')
    if '--dry-run' in sys.argv:
        return
    tok = sign_in()
    for s in slugs:
        push(s, tok, reg.get('compiler', ''))

if __name__ == '__main__':
    main()
