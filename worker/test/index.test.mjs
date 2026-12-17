// node --test worker/test  (Node >= 22.5 for node:sqlite)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import worker from '../src/index.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCHEMA = readFileSync(join(HERE, '..', 'schema.sql'), 'utf8');
const TOKEN = 'test-token';
const BASE = 'https://template.lumix.vn';

function mockD1(db) {
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => (db.prepare(sql).run(...args), { success: true }),
    exec: () => db.prepare(sql).run(...args),
  });
  return {
    prepare: (sql) => stmt(sql),
    batch: async (ss) => {
      db.exec('BEGIN');
      try { for (const s of ss) s.exec(); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; }
    },
  };
}

function mockR2() {
  const m = new Map();
  return {
    m,
    put: async (k, buf, opts) => { m.set(k, { buf: new Uint8Array(buf), opts }); },
    get: async (k) => (m.has(k) ? { body: m.get(k).buf, httpEtag: '"e"' } : null),
  };
}

function makeEnv() {
  const db = new DatabaseSync(':memory:');
  db.exec(SCHEMA);
  return { db, env: { DB: mockD1(db), FILES: mockR2(), PUSH_TOKEN: TOKEN } };
}

function pdp({ len = 256, magic = 'LPDP', ver = 5, hdr = 144, fsize = len } = {}) {
  const u = new Uint8Array(len);
  const dv = new DataView(u.buffer);
  for (let i = 0; i < 4; i++) u[i] = magic.charCodeAt(i);
  dv.setUint16(8, ver, true);
  dv.setUint16(10, hdr, true);
  dv.setUint32(12, fsize, true);
  return u;
}

const META = { slug: 'demo-tet', title: 'Chúc mừng năm mới', description: 'Pháo hoa đỏ vàng', tags: ['lpdp-v5', 'tet'], size: '2x3', w: 192, h: 64, compiler: 'abc123' };

function pushReq({ meta = META, token = TOKEN, files = {}, omit = [] } = {}) {
  const fd = new FormData();
  if (meta !== undefined) fd.set('meta', typeof meta === 'string' ? meta : JSON.stringify(meta));
  const all = { 'scene.dom': new TextEncoder().encode('<div>x</div>'), 'scene.pdp': pdp(), ...files };
  for (const [k, v] of Object.entries(all)) if (!omit.includes(k)) fd.set(k, new Blob([v]), k);
  const headers = token === null ? {} : { Authorization: 'Bearer ' + token };
  return new Request(BASE + '/v1/push', { method: 'POST', body: fd, headers });
}

const call = (env, req) => worker.fetch(typeof req === 'string' ? new Request(BASE + req) : req, env);
const body = async (r) => r.json();

test('push validation errors', async () => {
  const { env } = makeEnv();
  const cases = [
    [pushReq({ token: null }), 401],
    [pushReq({ token: 'wrong' }), 401],
    [pushReq({ meta: '{bad' }), 400],
    [pushReq({ meta: { ...META, slug: 'Bad_Slug' } }), 400],
    [pushReq({ meta: { ...META, slug: '-x' } }), 400],
    [pushReq({ meta: { ...META, tags: ['tet'] } }), 400],
    [pushReq({ meta: { ...META, version: '1.0' } }), 400],
    [pushReq({ meta: { ...META, size: 'big' } }), 400],
    [pushReq({ meta: { ...META, w: 0 } }), 400],
    [pushReq({ meta: { ...META, title: '' } }), 400],
    [pushReq({ meta: { ...META, compiler: undefined } }), 400],
    [pushReq({ omit: ['scene.dom'] }), 400],
    [pushReq({ omit: ['scene.pdp'] }), 400],
    [pushReq({ files: { 'scene.pdp': pdp({ magic: 'PDPL' }) } }), 400],
    [pushReq({ files: { 'scene.pdp': pdp({ ver: 4 }) } }), 400],
    [pushReq({ files: { 'scene.pdp': pdp({ hdr: 128 }) } }), 400],
    [pushReq({ files: { 'scene.pdp': pdp({ fsize: 250 }) } }), 400],
    [pushReq({ files: { 'scene.pdp': pdp({ fsize: 512 }) } }), 400],
    [pushReq({ files: { 'scene.pdp': pdp({ fsize: 140 }) } }), 400],
    [pushReq({ files: { 'scene.pdp': pdp({ len: 100 }) } }), 400],
    [pushReq({ files: { 'scene.dpv': new Uint8Array(2 * 1024 * 1024 + 1) } }), 413],
  ];
  for (const [req, want] of cases) {
    const r = await call(env, req);
    assert.equal(r.status, want, JSON.stringify(await r.json()));
  }
  assert.equal(env.FILES.m.size, 0);
});

test('push, versions, get, file, search', async () => {
  const { env } = makeEnv();
  let r = await call(env, pushReq());
  assert.equal(r.status, 201);
  let e = await body(r);
  assert.equal(e.version, '1.0.0');
  assert.equal(e.files['scene.pdp'].bytes, 256);
  assert.match(e.files['scene.pdp'].sha256, /^[0-9a-f]{64}$/);
  assert.equal(e.files['scene.pdp'].url, BASE + '/f/demo-tet/1.0.0/scene.pdp');

  r = await call(env, pushReq({ files: { 'preview.png': new Uint8Array([137, 80, 78, 71]) } }));
  assert.equal(r.status, 201);
  assert.equal((await body(r)).version, '1.0.1');
  r = await call(env, pushReq({ meta: { ...META, version: '1.0.1' } }));
  assert.equal(r.status, 409);
  r = await call(env, pushReq({ meta: { ...META, version: '2.0.0', title: 'Tết mới' } }));
  assert.equal(r.status, 201);
  r = await call(env, pushReq({ meta: { ...META, version: '1.5.0', title: 'Older' } }));
  assert.equal(r.status, 201);
  r = await call(env, pushReq({ meta: { ...META, slug: 'menu-cafe', title: 'Menu cà phê', description: 'Bảng giá', tags: ['lpdp-v5', 'menu'], size: '1x2', w: 128, h: 32 } }));
  assert.equal(r.status, 201);

  r = await call(env, '/v1/t/demo-tet');
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('Access-Control-Allow-Origin'), '*');
  e = await body(r);
  assert.equal(e.version, '2.0.0');
  assert.equal(e.title, 'Tết mới');
  assert.deepEqual(e.versions, ['2.0.0', '1.5.0', '1.0.1', '1.0.0']);
  assert.equal(e.compiler, 'abc123');
  e = await body(await call(env, '/v1/t/demo-tet@1.0.1'));
  assert.equal(e.version, '1.0.1');
  assert.ok(e.files['preview.png']);
  for (const p of ['/v1/t/nope', '/v1/t/demo-tet@9.9.9', '/v1/t/demo-tet@x', '/v1/t/BAD']) {
    r = await call(env, p);
    assert.equal(r.status, 404, p);
    assert.ok((await body(r)).error);
  }

  r = await call(env, '/f/demo-tet/1.0.1/preview.png');
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('Content-Type'), 'image/png');
  assert.equal(r.headers.get('Cache-Control'), 'public, max-age=31536000, immutable');
  assert.equal(r.headers.get('Access-Control-Allow-Origin'), '*');
  assert.deepEqual(new Uint8Array(await r.arrayBuffer()), new Uint8Array([137, 80, 78, 71]));
  r = await call(env, '/f/demo-tet/1.0.0/scene.dom');
  assert.equal(r.headers.get('Content-Type'), 'text/plain; charset=utf-8');
  assert.equal(await r.text(), '<div>x</div>');
  r = await call(env, '/f/demo-tet/1.0.0/scene.pdp');
  assert.equal(r.headers.get('Content-Type'), 'application/octet-stream');
  assert.equal((await call(env, '/f/demo-tet/1.0.0/preview.png')).status, 404);
  assert.equal((await call(env, '/f/demo-tet/1.0.0/meta.json')).status, 404);
  assert.equal((await call(env, '/f/demo-tet/1.0.0/..%2Fx')).status, 404);

  let s = await body(await call(env, '/v1/search'));
  assert.equal(s.total, 2);
  assert.equal(s.per, 48);
  assert.deepEqual(s.items.map((i) => i.slug), ['menu-cafe', 'demo-tet']);
  assert.equal(s.items[0].preview, null);
  s = await body(await call(env, '/v1/search?q=tet'));
  assert.deepEqual(s.items.map((i) => i.slug), ['demo-tet']);
  assert.equal(s.items[0].version, '2.0.0');
  assert.deepEqual(s.items[0].tags, ['lpdp-v5', 'tet']);
  s = await body(await call(env, '/v1/search?q=ca%20ph'));
  assert.deepEqual(s.items.map((i) => i.slug), ['menu-cafe']);
  s = await body(await call(env, '/v1/search?q=Older'));
  assert.equal(s.total, 0);
  s = await body(await call(env, '/v1/search?q=%22%20OR%20*'));
  assert.equal(s.total, 0);
  s = await body(await call(env, '/v1/search?tags=lpdp-v5,menu'));
  assert.deepEqual(s.items.map((i) => i.slug), ['menu-cafe']);
  s = await body(await call(env, '/v1/search?size=2x3'));
  assert.deepEqual(s.items.map((i) => i.slug), ['demo-tet']);
  s = await body(await call(env, '/v1/search?per=1&page=2'));
  assert.equal(s.total, 2);
  assert.deepEqual(s.items.map((i) => i.slug), ['demo-tet']);
  s = await body(await call(env, '/v1/search?per=1000'));
  assert.equal(s.per, 100);

  r = await call(env, new Request(BASE + '/v1/search', { method: 'OPTIONS' }));
  assert.equal(r.status, 204);
  assert.equal(r.headers.get('Access-Control-Allow-Origin'), '*');
  assert.equal((await call(env, '/nope')).status, 404);
  // preview URL for latest version with preview
  await call(env, pushReq({ meta: { ...META, version: '2.1.0' }, files: { 'preview.png': new Uint8Array([1]) } }));
  s = await body(await call(env, '/v1/search?q=tet'));
  assert.equal(s.items[0].preview, BASE + '/f/demo-tet/2.1.0/preview.png');
});

test('tools/import.py output loads into schema', () => {
  const out = mkdtempSync(join(tmpdir(), 'lmx-tpl-'));
  execFileSync('python3', ['-I', '-B', join(HERE, '..', 'tools', 'import.py'), '--out', out]);
  const { db, env } = makeEnv();
  db.exec(readFileSync(join(out, 'import.sql'), 'utf8'));
  const reg = JSON.parse(readFileSync(join(HERE, '..', '..', 'registry.json'), 'utf8'));
  const n = reg.templates.length;
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM templates').get().n, n);
  const up = readFileSync(join(out, 'upload.tsv'), 'utf8').trim().split('\n');
  assert.ok(up.length >= 2 * n);
  for (const l of up) assert.match(l, /^templates\/[a-z0-9-]+\/\d+\.\d+\.\d+\/[a-z.]+\t\//);
  return call(env, '/v1/search?q=chuc%20mung').then((r) => r.json()).then((s) => assert.ok(s.total >= 1));
});
