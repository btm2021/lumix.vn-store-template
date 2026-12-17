#!/usr/bin/env python3
"""Push templates/<slug>/ (built by tools/build.py) to template.lumix.vn /v1/push.
meta.json is sent whole (about, sections: 4 blocks, ...); files: scene.dom/.pdp/.dpv, preview.png, clip.png, shot-*.png.
Token: env LUMIX_TEMPLATE_TOKEN or macOS Keychain (security -s lumix-templates-push -a lumix); never printed.
  python3 -I -B tools/push.py [slug ...]"""
import json, os, subprocess, sys, urllib.request, urllib.error, uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
API = os.environ.get('LUMIX_TEMPLATE_API', 'https://template.lumix.vn')

def token():
    t = os.environ.get('LUMIX_TEMPLATE_TOKEN')
    return t or subprocess.run(['security', 'find-generic-password', '-s', 'lumix-templates-push', '-a', 'lumix', '-w'],
                               capture_output=True, text=True, check=True).stdout.strip()

def push(slug, tok, compiler):
    d = ROOT / 'templates' / slug
    meta = json.loads((d / 'meta.json').read_text(encoding='utf-8'))
    meta.setdefault('compiler', compiler)
    meta.setdefault('publisher', 'lumix')
    meta.setdefault('runtime', 'flux-1.7.4')
    b = uuid.uuid4().hex
    parts = [f'--{b}\r\nContent-Disposition: form-data; name="meta"\r\n\r\n'.encode() + json.dumps(meta).encode() + b'\r\n']
    shots = sorted((p.name for p in d.glob('shot-*.png')), key=lambda n: int(n[5:-4]) if n[5:-4].isdigit() else 0)
    for n in ['scene.dom', 'scene.pdp', 'scene.dpv', 'preview.png', 'clip.png'] + shots:
        if (d / n).exists():
            parts.append(f'--{b}\r\nContent-Disposition: form-data; name="{n}"; filename="{n}"\r\nContent-Type: application/octet-stream\r\n\r\n'.encode()
                         + (d / n).read_bytes() + b'\r\n')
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
    reg = json.loads((ROOT / 'registry.json').read_text(encoding='utf-8'))
    slugs = sys.argv[1:] or [t['slug'] for t in reg['templates']]
    tok = token()
    for s in slugs:
        push(s, tok, reg.get('compiler', ''))

if __name__ == '__main__':
    main()
