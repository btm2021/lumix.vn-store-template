// node --test worker/test  (Node >= 22.5 for node:sqlite)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import worker, { INDUSTRIES, SECTION_TITLES } from '../src/index.js';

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

const SIG = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
// PNG with IHDR w x h (default 768x256 = 3:1); tag changes the bytes.
function png(w = 768, h = 256, tag = 0) {
  const u = new Uint8Array(8 + 25 + 13 + tag + 12);
  u.set(SIG);
  const dv = new DataView(u.buffer);
  dv.setUint32(8, 13); u.set([73, 72, 68, 82], 12); dv.setUint32(16, w); dv.setUint32(20, h);
  dv.setUint32(33, 1 + tag); u.set([73, 68, 65, 84], 37);
  return u;
}
const P = (n) => 'Đoạn ' + n + ' giới thiệu mẫu cho bảng LED, nói rõ cảnh nào hiện gì và dùng ở đâu. '.repeat(3).trim();
const ABOUT = P(1) + '\n\n' + P(2);
const SCENE = (i) => ({ title: 'Cảnh ' + i, body: 'Cảnh số ' + i + ' hiện tên quán, chữ nảy vào từng ký tự rồi đổi màu.', ms: 5000 });
const SECTIONS = SECTION_TITLES.map((title) => ({ title, body: title + ': ' + 'nội dung khối này đủ dài để qua luật tám mươi ký tự. '.repeat(2).trim() }));
const META = {
  slug: 'demo-tet', title: 'Chúc mừng năm mới', description: 'Pháo hoa đỏ vàng nổ trên nền đêm cùng lời chúc năm mới.',
  industry: 'le-tet', tags: ['tet', 'phao-hoa'], about: ABOUT, scenes: [SCENE(1), SCENE(2)], sections: SECTIONS,
};
const IMGS = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => ['scene-' + (i + 1) + '.png', png(768, 256, i)]));
const SIGN = { publisher: 'lumix', compiler: 'abc1234' };

function pushReq({ meta = META, token = TOKEN, files = {}, omit = [], sign = {} } = {}) {
  const fd = new FormData();
  if (meta !== undefined) fd.set('meta', typeof meta === 'string' ? meta : JSON.stringify(meta));
  for (const [k, v] of Object.entries({ ...SIGN, ...sign })) if (v !== undefined) fd.set(k, v);
  const n = typeof meta === 'object' && Array.isArray(meta.scenes) ? meta.scenes.length : 2;
  const all = { 'scene.dom': new TextEncoder().encode('<div>x</div>'), 'scene.pdp': pdp(), ...IMGS(n), ...files };
  for (const [k, v] of Object.entries(all)) if (!omit.includes(k)) fd.set(k, new Blob([v]), k);
  const headers = token === null ? {} : { Authorization: 'Bearer ' + token };
  return new Request(BASE + '/v1/push', { method: 'POST', body: fd, headers });
}

const call = (env, req) => worker.fetch(typeof req === 'string' ? new Request(BASE + req) : req, env);
const body = async (r) => r.json();
const M = (o) => ({ meta: { ...META, ...o } });
const sec = (i, o) => SECTIONS.map((s, j) => (j === i ? { ...s, ...o } : s));
const scn = (i, o) => META.scenes.map((s, j) => (j === i ? { ...s, ...o } : s));

// F: assets/. bytes(n, head) = n bytes starting with head (ASCII string or byte array).
const bytes = (n, head = '') => { const u = new Uint8Array(n); u.set((typeof head === 'string' ? [...head].map((c) => c.charCodeAt(0)) : head).slice(0, n)); return u; };
const TTF = (n = 64, magic = '\0\x01\0\0') => bytes(n, magic);
const A = (name, data = bytes(8)) => ({ files: { ['assets/' + name]: data } });
const MiB = 1024 * 1024;

// [request, status, error must start with]
const CASES = {
  auth: [[pushReq({ token: null }), 401, 'unauthorized'], [pushReq({ token: 'wrong' }), 401, 'unauthorized']],
  envelope: [
    [pushReq({ sign: { publisher: undefined } }), 400, 'publisher'], [pushReq({ sign: { publisher: 'Bad Pub' } }), 400, 'publisher'],
    [pushReq({ sign: { publisher: 'ghost' } }), 404, 'publisher ghost'], [pushReq({ sign: { compiler: undefined } }), 400, 'compiler'],
    [pushReq({ sign: { compiler: 'not a sha' } }), 400, 'compiler'], [pushReq({ sign: { checked_at: 'yesterday' } }), 400, 'checked_at'],
    [pushReq({ meta: '{bad' }), 400, 'meta'], [pushReq({ meta: [] }), 400, 'meta'],
    [pushReq(M({ slug: 'Bad_Slug' })), 400, 'slug'], [pushReq(M({ slug: '-x' })), 400, 'slug'], [pushReq(M({ version: '1.0' })), 400, 'version'],
  ],
  A: [
    [pushReq(M({ title: 'abc' })), 400, 'A.title'], [pushReq(M({ title: 't'.repeat(61) })), 400, 'A.title'],
    [pushReq(M({ title: ' Chúc mừng ' })), 400, 'A.title'], [pushReq(M({ title: undefined })), 400, 'A.title'],
    [pushReq(M({ description: 'Quá ngắn chưa đủ.' })), 400, 'A.description'], [pushReq(M({ description: 'd'.repeat(160) + '.' })), 400, 'A.description'],
    [pushReq(M({ description: 'Câu thứ nhất đủ dài rồi đó. Câu thứ hai cũng vậy.' })), 400, 'A.description'],
    [pushReq(M({ description: 'Một câu đủ dài nhưng không có dấu chấm cuối' })), 400, 'A.description'],
    [pushReq(M({ industry: undefined })), 400, 'A.industry'], [pushReq(M({ industry: 'fnb' })), 400, 'A.industry'],
    [pushReq(M({ tags: [] })), 400, 'A.tags'], [pushReq(M({ tags: 'a b c d e f g h i'.split(' ') })), 400, 'A.tags'],
    [pushReq(M({ tags: ['Tet'] })), 400, 'A.tags'], [pushReq(M({ tags: ['tết'] })), 400, 'A.tags'], [pushReq(M({ tags: ['a_b'] })), 400, 'A.tags'],
    [pushReq(M({ tags: ['-a'] })), 400, 'A.tags'], [pushReq(M({ tags: ['a--b'] })), 400, 'A.tags'], [pushReq(M({ tags: ['tet', 'tet'] })), 400, 'A.tags'],
  ],
  B: [
    [pushReq(M({ about: undefined })), 400, 'B.about'], [pushReq(M({ about: P(1) + ' ' + P(2) })), 400, 'B.about'],
    [pushReq(M({ about: [1, 2, 3, 4, 5].map(() => 'Đoạn ngắn đủ chữ để cộng lại hơn ba trăm ký tự trong năm đoạn văn.').join('\n\n') })), 400, 'B.about'],
    [pushReq(M({ about: 'Ngắn.\n\nCũng ngắn.' })), 400, 'B.about'], [pushReq(M({ about: P(1).repeat(6) + '\n\n' + P(2).repeat(6) })), 400, 'B.about'],
    [pushReq(M({ about: P(1) + '\n\n\n\n' + P(2) })), 400, 'B.about'],
  ],
  C: [
    [pushReq(M({ scenes: [] })), 400, 'C.scenes'], [pushReq(M({ scenes: undefined })), 400, 'C.scenes'],
    [pushReq(M({ scenes: Array.from({ length: 9 }, (_, i) => SCENE(i)) })), 400, 'C.scenes'],
    [pushReq(M({ scenes: scn(1, { title: 'x' }) })), 400, 'C.scenes[1].title'], [pushReq(M({ scenes: scn(0, { body: 'b'.repeat(39) }) })), 400, 'C.scenes[0].body'],
    [pushReq(M({ scenes: scn(0, { body: 'b'.repeat(301) }) })), 400, 'C.scenes[0].body'], [pushReq(M({ scenes: scn(0, { ms: 999 }) })), 400, 'C.scenes[0].ms'],
    [pushReq(M({ scenes: scn(0, { ms: 60001 }) })), 400, 'C.scenes[0].ms'], [pushReq(M({ scenes: scn(0, { ms: 1500.5 }) })), 400, 'C.scenes[0].ms'],
    [pushReq(M({ scenes: scn(0, { ms: '5000' }) })), 400, 'C.scenes[0].ms'], [pushReq(M({ scenes: scn(0, { at_ms: 2500 }) })), 400, 'C.scenes[0]'],
    [pushReq({ omit: ['scene-2.png'] }), 400, 'C.scene-2.png'], [pushReq({ files: { 'scene-3.png': png() } }), 400, 'C.scene-3.png'],
    [pushReq({ files: { 'scene-9.png': png() } }), 400, 'C.scene-9.png'],
    [pushReq({ files: { 'scene-1.png': new TextEncoder().encode('GIF89a..........................') } }), 400, 'C.scene-1.png: not a PNG'],
    [pushReq({ files: { 'scene-1.png': png(512, 256) } }), 400, 'C.scene-1.png: must be 3:1'],
    [pushReq({ files: { 'scene-2.png': png(192, 64).subarray(0, 20) } }), 400, 'C.scene-2.png'],
    [pushReq({ files: { 'scene-1.png': new Uint8Array(2 * 1024 * 1024 + 1) } }), 400, 'scene-1.png: larger'],
    ...['preview.png', 'clip.png', 'shot-1.png', 'meta.json'].map((f) => [pushReq({ files: { [f]: png() } }), 400, 'C.' + f + ': file not accepted']),
    [pushReq({ omit: ['scene.dom'] }), 400, 'scene.dom'], [pushReq({ omit: ['scene.pdp'] }), 400, 'scene.pdp'],
    [pushReq({ files: { 'scene.pdp': pdp({ magic: 'PDPL' }) } }), 400, 'scene.pdp'], [pushReq({ files: { 'scene.pdp': pdp({ ver: 4 }) } }), 400, 'scene.pdp'],
    [pushReq({ files: { 'scene.pdp': pdp({ hdr: 128 }) } }), 400, 'scene.pdp'], [pushReq({ files: { 'scene.pdp': pdp({ fsize: 250 }) } }), 400, 'scene.pdp'],
    [pushReq({ files: { 'scene.pdp': pdp({ fsize: 512 }) } }), 400, 'scene.pdp'], [pushReq({ files: { 'scene.pdp': pdp({ len: 100 }) } }), 400, 'scene.pdp'],
    [pushReq({ files: { 'scene.dpv': new Uint8Array(2 * 1024 * 1024 + 1) } }), 400, 'scene.dpv'],
  ],
  D: [
    [pushReq(M({ sections: undefined })), 400, 'D.sections'], [pushReq(M({ sections: SECTIONS.slice(0, 3) })), 400, 'D.sections'],
    [pushReq(M({ sections: [...SECTIONS, SECTIONS[0]] })), 400, 'D.sections'],
    [pushReq(M({ sections: [SECTIONS[1], SECTIONS[0], SECTIONS[2], SECTIONS[3]] })), 400, 'D.sections[0].title'],
    [pushReq(M({ sections: sec(2, { title: 'Thông số & lưu ý' }) })), 400, 'D.sections[2].title'],
    [pushReq(M({ sections: sec(3, { body: 'b'.repeat(79) }) })), 400, 'D.sections[3].body'],
    [pushReq(M({ sections: sec(3, { body: 'b'.repeat(801) }) })), 400, 'D.sections[3].body'],
    [pushReq(M({ sections: sec(1, { extra: 1 }) })), 400, 'D.sections[1]'], [pushReq(M({ sections: [null, ...SECTIONS.slice(1)] })), 400, 'D.sections[0]'],
  ],
  F: [
    ...['x.exe', 'x', 'fonts/x.otf', 'x.TTF', 'x.dom', 'x.json'].map((n) => [pushReq(A(n)), 400, 'F.assets/' + n + ': extension']),
    ...['../x.bin', 'a/../x.bin', './x.bin', 'a/./x.bin', '../../x.bin'].map((n) => [pushReq(A(n)), 400, 'F.assets/' + n + ': path']),
    ...['a/b/c/d/x.bin', 'a b.bin', 'é.bin', 'a//x.bin', 'a%2fx.bin', '.bin/', ''].map((n) => [pushReq(A(n)), 400, 'F.assets/' + n + ': path']),
    [pushReq({ files: { assets: bytes(8) } }), 400, 'C.assets: file not accepted'], [pushReq({ files: { 'assets.bin': bytes(8) } }), 400, 'C.assets.bin: file not accepted'],
    [pushReq(A('big.bin', bytes(2 * MiB + 1))), 400, 'F.assets/big.bin: larger than 2 MiB'],
    [pushReq({ files: Object.fromEntries(Array.from({ length: 41 }, (_, i) => ['assets/f' + i + '.bin', bytes(4)])) }), 400, 'F.assets: at most 40 files'],
    [pushReq({ files: Object.fromEntries(Array.from({ length: 4 }, (_, i) => ['assets/f' + i + '.bin', bytes(1.6 * MiB)])) }), 400, 'F.assets: at most 6 MiB in total'],
    [pushReq(A('a.ttf', TTF(64, 'abcd'))), 400, 'F.assets/a.ttf: not a TrueType/OpenType font'], [pushReq(A('a.ttf', TTF(3))), 400, 'F.assets/a.ttf: not a TrueType'],
    [pushReq(A('a.ttf', bytes(0))), 400, 'F.assets/a.ttf: not a TrueType'], [pushReq(A('a.ttf', TTF(64, '\0\x01\0\x01'))), 400, 'F.assets/a.ttf: not a TrueType'],
    [pushReq(A('a.png', bytes(64, 'GIF89a'))), 400, 'F.assets/a.png: not a PNG'], [pushReq(A('a.png', bytes(5, SIG))), 400, 'F.assets/a.png: not a PNG'],
    [pushReq(A('a.png', SIG.subarray(0, 7))), 400, 'F.assets/a.png: not a PNG'],
  ],
  E: ['size', 'w', 'h', 'runtime', 'compiler', 'publisher', 'verified', 'specs', 'checked_at', 'scenes_n', 'loop_ms', 'about2']
    .map((k) => [pushReq(M({ [k]: k === 'w' ? 192 : 'x' })), 400, 'E.' + k]),
};

for (const [rule, cases] of Object.entries(CASES)) {
  test('push rule ' + rule, async () => {
    const { env } = makeEnv();
    for (const [req, want, prefix] of cases) {
      const r = await call(env, req);
      const e = (await r.json()).error;
      assert.equal(r.status, want, e);
      assert.ok(e.startsWith(prefix), prefix + ' <- ' + e);
    }
    assert.equal(env.FILES.m.size, 0);
  });
}

test('rule edges that pass: 1 scene, 8 tags, 4 paragraphs, limits', async () => {
  const { env } = makeEnv();
  const ok = [
    { scenes: [SCENE(1)] }, { tags: 'a b c d e f g h'.split(' ') }, { title: 'Tết!' }, { description: 'Hai mươi ký tự đúng!' }, { description: 'Một câu có số 1.250.000đ và 192×64 vẫn là một câu…' },
    { about: [1, 2, 3, 4].map(P).join('\n\n') }, { scenes: scn(0, { ms: 1000 }) }, { scenes: scn(1, { ms: 60000 }) },
    { sections: sec(0, { body: 'b'.repeat(80) }) }, { sections: sec(3, { body: 'b'.repeat(800) }) },
  ];
  for (const [i, o] of ok.entries()) {
    const r = await call(env, pushReq({ meta: { ...META, slug: 'edge-' + i, ...o } }));
    assert.equal(r.status, 201, i + ' ' + JSON.stringify(await r.json()));
  }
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
  assert.equal(e.industry, 'le-tet');
  assert.deepEqual(e.sections, SECTIONS);
  assert.deepEqual(e.scenes, META.scenes.map((s, i) => ({ ...s, image: BASE + '/f/demo-tet/1.0.0/scene-' + (i + 1) + '.png' })));
  assert.deepEqual(e.specs, { size: '2x3', w: 192, h: 64, scenes: 2, loop_ms: 10000, pdp_bytes: 256, dpv_bytes: 0, runtime: 'flux-1.7.4', compiler: 'abc1234' });
  assert.deepEqual(e.publisher, { id: 'lumix', name: 'Lumix' });
  assert.equal(e.verified.compiler, 'abc1234');
  for (const k of ['images', 'clip', 'preview', 'cover']) assert.equal(e[k], undefined, k);

  const SIX = { ...META, scenes: [1, 2, 3, 4, 5, 6].map(SCENE) };
  r = await call(env, pushReq({ meta: SIX, files: { 'scene.dpv': new Uint8Array(40) } }));
  assert.equal(r.status, 201);
  e = await body(r);
  assert.equal(e.version, '1.0.1');
  assert.equal(e.specs.loop_ms, 30000);
  assert.equal(e.specs.dpv_bytes, 40);
  r = await call(env, pushReq(M({ version: '1.0.1' })));
  assert.equal(r.status, 409);
  r = await call(env, pushReq(M({ version: '2.0.0', title: 'Tết mới đến' })));
  assert.equal(r.status, 201);
  r = await call(env, pushReq(M({ version: '1.5.0', title: 'Older' })));
  assert.equal(r.status, 201);
  r = await call(env, pushReq(M({ slug: 'menu-cafe', title: 'Menu cà phê', description: 'Bảng giá cà phê, trà và bánh cho quầy gọi món.', industry: 'cafe', tags: ['menu'] })));
  assert.equal(r.status, 201);

  r = await call(env, '/v1/t/demo-tet');
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('Access-Control-Allow-Origin'), '*');
  e = await body(r);
  assert.equal(e.version, '2.0.0');
  assert.equal(e.title, 'Tết mới đến');
  assert.deepEqual(e.versions, ['2.0.0', '1.5.0', '1.0.1', '1.0.0']);
  e = await body(await call(env, '/v1/t/demo-tet@1.0.1'));
  assert.equal(e.scenes.length, 6);
  assert.equal(e.scenes[5].image, BASE + '/f/demo-tet/1.0.1/scene-6.png');
  for (const p of ['/v1/t/nope', '/v1/t/demo-tet@9.9.9', '/v1/t/demo-tet@x', '/v1/t/BAD']) {
    r = await call(env, p);
    assert.equal(r.status, 404, p);
    assert.ok((await body(r)).error);
  }

  r = await call(env, '/f/demo-tet/1.0.1/scene-6.png');
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('Content-Type'), 'image/png');
  assert.equal(r.headers.get('Cache-Control'), 'public, max-age=31536000, immutable');
  assert.deepEqual(new Uint8Array(await r.arrayBuffer()), png(768, 256, 5));
  r = await call(env, '/f/demo-tet/1.0.0/scene.dom');
  assert.equal(r.headers.get('Content-Type'), 'text/plain; charset=utf-8');
  assert.equal(await r.text(), '<div>x</div>');
  for (const f of ['scene-3.png', 'scene-9.png', 'preview.png', 'clip.png', 'shot-1.png', 'meta.json', '..%2Fx'])
    assert.equal((await call(env, '/f/demo-tet/1.0.0/' + f)).status, 404, f);

  let s = await body(await call(env, '/v1/search'));
  assert.equal(s.total, 2);
  assert.equal(s.per, 48);
  assert.deepEqual(s.items.map((i) => i.slug), ['menu-cafe', 'demo-tet']);
  const it = s.items[0];
  assert.equal(it.cover, BASE + '/f/menu-cafe/1.0.0/scene-1.png');
  assert.deepEqual(it.images, [1, 2].map((i) => BASE + '/f/menu-cafe/1.0.0/scene-' + i + '.png'));
  assert.deepEqual([it.scenes_n, it.loop_ms, it.industry, it.size, it.w, it.h], [2, 10000, 'cafe', '2x3', 192, 64]);
  for (const k of ['about', 'clip', 'preview', 'scenes', 'sections']) assert.equal(it[k], undefined, k);
  s = await body(await call(env, '/v1/search?q=tet'));
  assert.deepEqual(s.items.map((i) => i.slug), ['demo-tet']);
  assert.equal(s.items[0].version, '2.0.0');
  s = await body(await call(env, '/v1/search?q=ca%20ph'));
  assert.deepEqual(s.items.map((i) => i.slug), ['menu-cafe']);
  assert.equal((await body(await call(env, '/v1/search?q=Older'))).total, 0);
  assert.equal((await body(await call(env, '/v1/search?q=%22%20OR%20*'))).total, 0);
  s = await body(await call(env, '/v1/search?tags=menu'));
  assert.deepEqual(s.items.map((i) => i.slug), ['menu-cafe']);
  s = await body(await call(env, '/v1/search?industry=le-tet'));
  assert.deepEqual(s.items.map((i) => i.slug), ['demo-tet']);
  assert.equal((await body(await call(env, '/v1/search?industry=y-te'))).total, 0);
  assert.equal((await body(await call(env, '/v1/search?size=2x3'))).total, 2);
  s = await body(await call(env, '/v1/search?per=1&page=2'));
  assert.deepEqual(s.items.map((i) => i.slug), ['demo-tet']);
  assert.equal((await body(await call(env, '/v1/search?per=1000'))).per, 100);

  r = await call(env, new Request(BASE + '/v1/search', { method: 'OPTIONS' }));
  assert.equal(r.status, 204);
  assert.equal((await call(env, '/nope')).status, 404);
  // search follows the latest version; images capped at 4
  assert.equal((await call(env, pushReq({ meta: { ...SIX, version: '2.1.0' } }))).status, 201);
  s = await body(await call(env, '/v1/search?q=tet'));
  assert.equal(s.items[0].cover, BASE + '/f/demo-tet/2.1.0/scene-1.png');
  assert.equal(s.items[0].images.length, 4);
  assert.deepEqual([s.items[0].scenes_n, s.items[0].loop_ms], [6, 30000]);

  const root = await body(await call(env, '/'));
  assert.deepEqual(root.industries, INDUSTRIES);
  assert.deepEqual(root.sections, SECTION_TITLES);
  assert.equal(INDUSTRIES.length, 14);
});

test('assets: push, files in /v1/t, /f/.../assets/..., limits that pass, absent assets', async () => {
  const { env } = makeEnv();
  const ASSETS = {
    'assets/fonts/coiny/Coiny-Regular.ttf': TTF(300), 'assets/fonts/a/b/c.ttf': TTF(10, 'true'), 'assets/o.ttf': TTF(10, 'OTTO'),
    'assets/hai-ly.bin': bytes(1000, 'LBIN'), 'assets/img/x.png': png(10, 7), 'assets/fonts/coiny/OFL.txt': new TextEncoder().encode('SIL Open Font License'),
  };
  const none = await body(await call(env, pushReq(M({ slug: 'no-assets' }))));
  assert.deepEqual(Object.keys(none.files).sort(), ['scene-1.png', 'scene-2.png', 'scene.dom', 'scene.pdp']);
  let r = await call(env, pushReq({ files: ASSETS }));
  assert.equal(r.status, 201);
  const e = await body(r);
  for (const [k, v] of Object.entries(ASSETS)) {
    const f = e.files[k];
    assert.equal(f.bytes, v.byteLength, k);
    assert.equal(f.url, BASE + '/f/demo-tet/1.0.0/' + k);
    assert.match(f.sha256, /^[0-9a-f]{64}$/);
    assert.ok(env.FILES.m.has('templates/demo-tet/1.0.0/' + k), k);
  }
  assert.equal(Object.keys(e.files).length, 4 + Object.keys(ASSETS).length);
  assert.deepEqual(e.specs, { ...none.specs, compiler: 'abc1234' }); // assets are not in specs
  assert.deepEqual((await body(await call(env, '/v1/t/demo-tet@1.0.0'))).files, e.files);

  for (const [k, v] of Object.entries(ASSETS)) {
    r = await call(env, '/f/demo-tet/1.0.0/' + k);
    assert.equal(r.status, 200, k);
    assert.equal(r.headers.get('Content-Type'), k.endsWith('.ttf') ? 'font/ttf' : k.endsWith('.png') ? 'image/png' : k.endsWith('.txt') ? 'text/plain; charset=utf-8' : 'application/octet-stream');
    assert.equal(r.headers.get('Cache-Control'), 'public, max-age=31536000, immutable');
    assert.equal(r.headers.get('Access-Control-Allow-Origin'), '*');
    assert.equal(r.headers.get('ETag'), '"e"');
    assert.deepEqual(new Uint8Array(await r.arrayBuffer()), v, k);
  }
  for (const p of ['/f/demo-tet/1.0.0/assets/nope.bin', '/f/demo-tet/1.0.1/assets/hai-ly.bin', '/f/other/1.0.0/assets/hai-ly.bin', '/f/demo-tet/1.0.0/assets/',
    '/f/demo-tet/1.0.0/assets', '/f/demo-tet/1.0.0/assets/x.exe', '/f/demo-tet/1.0.0/assets/%2e%2e/hai-ly.bin', '/f/demo-tet/1.0.0/assets/..%2Fscene.pdp',
    '/f/demo-tet/1.0.0/assets/a b.bin', '/f/demo-tet/1.0.0/assets/a/b/c/d/x.bin', '/f/demo-tet/1.0.0/assets//hai-ly.bin', '/f/demo-tet/1.0.0/assets/fonts/coiny/', '/f/demo-tet/x/assets/hai-ly.bin',
    '/f/demo-tet/1.0.0/xassets/hai-ly.bin'])
    assert.equal((await call(env, p)).status, 404, p);
  assert.equal((await call(env, '/f/no-assets/1.0.0/assets/hai-ly.bin')).status, 404);
  assert.ok((await body(await call(env, '/'))).api.includes('/f/<slug>/<version>/assets/<path>'));

  // limits that pass: 40 files, 3 dirs deep, 3 x 2 MiB = 6 MiB
  r = await call(env, pushReq({ ...M({ slug: 'many' }), files: Object.fromEntries(Array.from({ length: 40 }, (_, i) => ['assets/a/b/c/f' + i + '.bin', bytes(1)])) }));
  assert.equal(r.status, 201, JSON.stringify(await r.clone().json()));
  r = await call(env, pushReq({ ...M({ slug: 'big' }), files: Object.fromEntries([0, 1, 2].map((i) => ['assets/b' + i + '.bin', bytes(2 * MiB)])) }));
  assert.equal(r.status, 201, JSON.stringify(await r.clone().json()));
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

  r = await call(env, pushReq({ sign: { publisher: 'gio-mua-ha', checked_at: '2026-12-17T01:02:03.000Z' } }));
  assert.equal(r.status, 201);
  let e = await body(r);
  assert.deepEqual(e.publisher, { id: 'gio-mua-ha', name: 'Gió Mùa Hạ' });
  assert.deepEqual(e.verified, { compiler: 'abc1234', runtime: 'flux-1.7.4', checked_at: '2026-12-17T01:02:03.000Z' });
  // another publisher cannot take over the slug, the owner can push a new version
  assert.equal((await call(env, pushReq())).status, 403);
  assert.equal((await call(env, pushReq(M({ version: '9.0.0' })))).status, 403);
  r = await call(env, pushReq({ sign: { publisher: 'gio-mua-ha' } }));
  assert.equal(r.status, 201);
  e = await body(r);
  assert.equal(e.version, '1.0.1');
  assert.match(e.verified.checked_at, /^\d{4}-\d\d-\d\dT/);
  for (const slug of ['menu-cafe', 'gio-2']) {
    assert.equal((await call(env, pushReq({ ...M({ slug }), sign: { publisher: 'gio-mua-ha' } }))).status, 201);
  }
  assert.equal((await call(env, pushReq(M({ slug: 'lumix-1' })))).status, 201);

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
