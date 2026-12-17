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

const chunk = (type, len = 0) => { const u = new Uint8Array(12 + len); new DataView(u.buffer).setUint32(0, len); for (let i = 0; i < 4; i++) u[4 + i] = type.charCodeAt(i); return u; };
const cat = (...a) => { const u = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let o = 0; for (const x of a) { u.set(x, o); o += x.length; } return u; };
const SIG = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
const png = (tag = 0) => cat(SIG, chunk('IHDR', 13), chunk('IDAT', 1 + tag), chunk('IEND'));
const apng = () => cat(SIG, chunk('IHDR', 13), chunk('acTL', 8), chunk('IDAT', 1), chunk('IEND'));
const IMGS = { 'preview.png': png(), 'clip.png': apng(), 'shot-1.png': png(1), 'shot-2.png': png(2), 'shot-3.png': png(3) };
const SECTIONS = ['Dùng cho ai', 'Nội dung từng cảnh', 'Tuỳ biến', 'Thông số & lưu ý'].map((title) => ({ title, body: title + ': chi tiết.' }));
const META = { slug: 'demo-tet', title: 'Chúc mừng năm mới', description: 'Pháo hoa đỏ vàng', about: 'Đoạn một.\n\nĐoạn hai.', sections: SECTIONS, tags: ['lpdp-v5', 'tet'], size: '2x3', w: 192, h: 64, compiler: 'abc123', publisher: 'lumix', runtime: 'flux-1.7.4' };

function pushReq({ meta = META, token = TOKEN, files = {}, omit = [] } = {}) {
  const fd = new FormData();
  if (meta !== undefined) fd.set('meta', typeof meta === 'string' ? meta : JSON.stringify(meta));
  const all = { 'scene.dom': new TextEncoder().encode('<div>x</div>'), 'scene.pdp': pdp(), ...IMGS, ...files };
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
    [pushReq({ meta: { ...META, publisher: undefined } }), 400],
    [pushReq({ meta: { ...META, publisher: 'Bad Pub' } }), 400],
    [pushReq({ meta: { ...META, publisher: 'ghost' } }), 404],
    [pushReq({ meta: { ...META, runtime: undefined } }), 400],
    [pushReq({ meta: { ...META, runtime: 'flux-1.7.3' } }), 400],
    [pushReq({ meta: { ...META, checked_at: 'yesterday' } }), 400],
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
    // full-template contract: description, about, 4 sections, fixed 2x3 192x64, images
    [pushReq({ meta: { ...META, description: '' } }), 400],
    [pushReq({ meta: { ...META, description: 'd'.repeat(201) } }), 400],
    [pushReq({ meta: { ...META, about: undefined } }), 400],
    [pushReq({ meta: { ...META, about: '  ' } }), 400],
    [pushReq({ meta: { ...META, about: 'a'.repeat(4001) } }), 400],
    [pushReq({ meta: { ...META, sections: undefined } }), 400],
    [pushReq({ meta: { ...META, sections: SECTIONS.slice(0, 3) } }), 400],
    [pushReq({ meta: { ...META, sections: [...SECTIONS, SECTIONS[0]] } }), 400],
    [pushReq({ meta: { ...META, sections: [...SECTIONS.slice(0, 3), { title: '', body: 'x' }] } }), 400],
    [pushReq({ meta: { ...META, sections: [...SECTIONS.slice(0, 3), { title: 't'.repeat(61), body: 'x' }] } }), 400],
    [pushReq({ meta: { ...META, sections: [...SECTIONS.slice(0, 3), { title: 't', body: 'b'.repeat(1201) }] } }), 400],
    [pushReq({ meta: { ...META, sections: [...SECTIONS.slice(0, 3), { title: 't' }] } }), 400],
    [pushReq({ meta: { ...META, sections: [...SECTIONS.slice(0, 3), null] } }), 400],
    [pushReq({ meta: { ...META, size: '1x2', w: 128, h: 32 } }), 400],
    [pushReq({ meta: { ...META, w: 128 } }), 400],
    [pushReq({ omit: ['preview.png'] }), 400],
    [pushReq({ omit: ['clip.png'] }), 400],
    [pushReq({ omit: ['shot-3.png'] }), 400],
    [pushReq({ omit: ['shot-2.png'], files: { 'shot-4.png': png() } }), 400],
    [pushReq({ files: { 'preview.png': new Uint8Array([137, 80, 78, 71]) } }), 400],
    [pushReq({ files: { 'shot-2.png': new TextEncoder().encode('GIF89a......') } }), 400],
    [pushReq({ files: { 'clip.png': png() } }), 400],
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

  assert.equal(e.about, META.about);
  assert.deepEqual(e.sections, SECTIONS);
  assert.deepEqual(e.images, ['preview.png', 'shot-1.png', 'shot-2.png', 'shot-3.png'].map((f) => BASE + '/f/demo-tet/1.0.0/' + f));
  assert.equal(e.clip, BASE + '/f/demo-tet/1.0.0/clip.png');

  const SIX = { 'shot-4.png': png(4), 'shot-5.png': png(5), 'shot-6.png': png(6) };
  r = await call(env, pushReq({ files: SIX }));
  assert.equal(r.status, 201);
  assert.equal((await body(r)).version, '1.0.1');
  r = await call(env, pushReq({ meta: { ...META, version: '1.0.1' } }));
  assert.equal(r.status, 409);
  r = await call(env, pushReq({ meta: { ...META, version: '2.0.0', title: 'Tết mới' } }));
  assert.equal(r.status, 201);
  r = await call(env, pushReq({ meta: { ...META, version: '1.5.0', title: 'Older' } }));
  assert.equal(r.status, 201);
  r = await call(env, pushReq({ meta: { ...META, slug: 'menu-cafe', title: 'Menu cà phê', description: 'Bảng giá', tags: ['lpdp-v5', 'menu'] } }));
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
  assert.equal(e.images.length, 7);
  assert.ok(e.files['shot-6.png']);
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
  assert.deepEqual(new Uint8Array(await r.arrayBuffer()), png());
  r = await call(env, '/f/demo-tet/1.0.1/shot-6.png');
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('Content-Type'), 'image/png');
  r = await call(env, '/f/demo-tet/1.0.0/scene.dom');
  assert.equal(r.headers.get('Content-Type'), 'text/plain; charset=utf-8');
  assert.equal(await r.text(), '<div>x</div>');
  r = await call(env, '/f/demo-tet/1.0.0/scene.pdp');
  assert.equal(r.headers.get('Content-Type'), 'application/octet-stream');
  assert.equal((await call(env, '/f/demo-tet/1.0.0/shot-6.png')).status, 404);
  assert.equal((await call(env, '/f/demo-tet/1.0.0/shot-7.png')).status, 404);
  assert.equal((await call(env, '/f/demo-tet/1.0.0/meta.json')).status, 404);
  assert.equal((await call(env, '/f/demo-tet/1.0.0/..%2Fx')).status, 404);

  let s = await body(await call(env, '/v1/search'));
  assert.equal(s.total, 2);
  assert.equal(s.per, 48);
  assert.deepEqual(s.items.map((i) => i.slug), ['menu-cafe', 'demo-tet']);
  assert.equal(s.items[0].preview, BASE + '/f/menu-cafe/1.0.0/preview.png');
  assert.deepEqual(s.items[0].images, ['preview.png', 'shot-1.png', 'shot-2.png', 'shot-3.png'].map((f) => BASE + '/f/menu-cafe/1.0.0/' + f));
  assert.equal(s.items[0].clip, BASE + '/f/menu-cafe/1.0.0/clip.png');
  assert.equal(s.items[0].about, undefined);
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
  assert.equal(s.total, 2);
  s = await body(await call(env, '/v1/search?size=1x2'));
  assert.equal(s.total, 0);
  s = await body(await call(env, '/v1/search?per=1&page=2'));
  assert.equal(s.total, 2);
  assert.deepEqual(s.items.map((i) => i.slug), ['demo-tet']);
  s = await body(await call(env, '/v1/search?per=1000'));
  assert.equal(s.per, 100);

  r = await call(env, new Request(BASE + '/v1/search', { method: 'OPTIONS' }));
  assert.equal(r.status, 204);
  assert.equal(r.headers.get('Access-Control-Allow-Origin'), '*');
  assert.equal((await call(env, '/nope')).status, 404);
  // search follows the latest version; images capped at 4 (preview + 3 shots)
  assert.equal((await call(env, pushReq({ meta: { ...META, version: '2.1.0' }, files: SIX }))).status, 201);
  s = await body(await call(env, '/v1/search?q=tet'));
  assert.equal(s.items[0].preview, BASE + '/f/demo-tet/2.1.0/preview.png');
  assert.deepEqual(s.items[0].images, ['preview.png', 'shot-1.png', 'shot-2.png', 'shot-3.png'].map((f) => BASE + '/f/demo-tet/2.1.0/' + f));
  assert.equal(s.items[0].clip, BASE + '/f/demo-tet/2.1.0/clip.png');
  assert.equal((await body(await call(env, '/v1/t/demo-tet'))).images.length, 7);
});

const pubReq = (b, token = TOKEN) => new Request(BASE + '/v1/publishers', {
  method: 'POST', body: typeof b === 'string' ? b : JSON.stringify(b), headers: token ? { Authorization: 'Bearer ' + token } : {},
});

test('publishers: create, list, get, push ownership, search filter, verified', async () => {
  const { env } = makeEnv();
  const GIO = { id: 'gio-mua-ha', name: 'Gió Mùa Hạ', bio: 'Team AI làm mẫu quảng cáo' };
  for (const [req, want] of [
    [pubReq(GIO, null), 401], [pubReq(GIO, 'wrong'), 401], [pubReq('{bad'), 400],
    [pubReq({ ...GIO, id: 'x' }), 400], [pubReq({ ...GIO, id: 'Gio' }), 400], [pubReq({ ...GIO, id: '-gio' }), 400],
    [pubReq({ ...GIO, id: 'a'.repeat(33) }), 400], [pubReq({ ...GIO, name: '  ' }), 400],
    [pubReq({ ...GIO, name: 'ạ'.repeat(49) }), 400], [pubReq({ ...GIO, bio: 'b'.repeat(281) }), 400],
  ]) assert.equal((await call(env, req)).status, want);
  let r = await call(env, pubReq({ ...GIO, name: 'ạ'.repeat(48), id: 'long-name' }));
  assert.equal(r.status, 201);
  r = await call(env, pubReq(GIO));
  assert.equal(r.status, 201);
  let p = await body(r);
  assert.equal(p.name, 'Gió Mùa Hạ');
  assert.equal(p.count, 0);
  assert.equal((await call(env, pubReq({ ...GIO, name: 'Khác' }))).status, 409);
  assert.equal((await call(env, pubReq({ ...GIO, id: 'gio-2', name: 'GIÓ MÙA HẠ' }))).status, 409);
  assert.equal((await call(env, pubReq({ ...GIO, id: 'lumix-2', name: 'LUMIX' }))).status, 409);

  r = await call(env, pushReq({ meta: { ...META, publisher: 'gio-mua-ha', checked_at: '2026-12-17T01:02:03.000Z' } }));
  assert.equal(r.status, 201);
  let e = await body(r);
  assert.deepEqual(e.publisher, { id: 'gio-mua-ha', name: 'Gió Mùa Hạ' });
  assert.deepEqual(e.verified, { compiler: 'abc123', runtime: 'flux-1.7.4', checked_at: '2026-12-17T01:02:03.000Z' });
  // another publisher cannot take over the slug, the owner can push a new version
  assert.equal((await call(env, pushReq({ meta: { ...META, publisher: 'lumix' } }))).status, 403);
  assert.equal((await call(env, pushReq({ meta: { ...META, publisher: 'lumix', version: '9.0.0' } }))).status, 403);
  r = await call(env, pushReq({ meta: { ...META, publisher: 'gio-mua-ha' } }));
  assert.equal(r.status, 201);
  e = await body(r);
  assert.equal(e.version, '1.0.1');
  assert.match(e.verified.checked_at, /^\d{4}-\d\d-\d\dT/);
  for (const slug of ['menu-cafe', 'gio-2']) {
    assert.equal((await call(env, pushReq({ meta: { ...META, slug, publisher: 'gio-mua-ha' } }))).status, 201);
  }
  assert.equal((await call(env, pushReq({ meta: { ...META, slug: 'lumix-1' } }))).status, 201);

  e = await body(await call(env, '/v1/t/demo-tet@1.0.0'));
  assert.deepEqual(e.publisher, { id: 'gio-mua-ha', name: 'Gió Mùa Hạ' });
  assert.equal(e.verified.runtime, 'flux-1.7.4');

  let s = await body(await call(env, '/v1/search?publisher=gio-mua-ha'));
  assert.equal(s.total, 3);
  assert.ok(s.items.every((i) => i.publisher.id === 'gio-mua-ha' && i.publisher.name === 'Gió Mùa Hạ'));
  s = await body(await call(env, '/v1/search?publisher=lumix'));
  assert.deepEqual(s.items.map((i) => i.slug), ['lumix-1']);
  assert.deepEqual(s.items[0].publisher, { id: 'lumix', name: 'Lumix' });
  assert.equal((await body(await call(env, '/v1/search?publisher=nope'))).total, 0);

  const l = await body(await call(env, '/v1/publishers'));
  assert.deepEqual(l.items.map((i) => [i.id, i.count]), [['gio-mua-ha', 3], ['lumix', 1], ['long-name', 0]]);
  assert.equal(l.items[0].bio, GIO.bio);
  assert.ok(l.items[0].created);
  p = await body(await call(env, '/v1/p/lumix'));
  assert.deepEqual([p.id, p.name, p.count], ['lumix', 'Lumix', 1]);
  for (const x of ['/v1/p/nope', '/v1/p/BAD', '/v1/p/x']) assert.equal((await call(env, x)).status, 404, x);
});

test('migrations/0002 on a DB with data from the old schema', () => {
  const old = execFileSync('git', ['-C', HERE, 'show', '5e8f20e:worker/schema.sql'], { encoding: 'utf8' });
  const db = new DatabaseSync(':memory:');
  db.exec(old);
  db.exec("INSERT INTO templates VALUES ('a', '1.0.0', 'A', '', '[]', '2x3', 192, 64, 'c', 'u')");
  db.exec("INSERT INTO versions VALUES ('a', '1.0.0', '{}', 'sha', '{}', 'c')");
  db.exec(readFileSync(join(HERE, '..', 'migrations', '0002_publishers.sql'), 'utf8'));
  assert.equal(db.prepare('SELECT publisher FROM templates').get().publisher, 'lumix');
  assert.equal(db.prepare('SELECT publisher FROM versions').get().publisher, 'lumix');
  assert.equal(db.prepare("SELECT name FROM publishers WHERE id = 'lumix'").get().name, 'Lumix');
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
