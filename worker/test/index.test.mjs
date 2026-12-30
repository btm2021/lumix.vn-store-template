// node --test worker/test  (Node >= 22.5 for node:sqlite)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import worker, { checkLpdp, INDUSTRIES, SECTION_TITLES, FONT_CLASSES, RES_KINDS, RES_TONES, FONT_ROLES, FONT_WIDTHS } from '../src/index.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCHEMA = readFileSync(join(HERE, '..', 'schema.sql'), 'utf8');
const TOKEN = 'test-token';
const AUTH = { AUTH_URL: 'https://auth.test', AUTH_KEY: 'pub-key' };
const GIO = { id: 'gio-mua-ha', name: 'Gió Mùa Hạ', bio: 'Team AI làm mẫu quảng cáo' };
const may = (p) => ({ id: 'u', app_metadata: { provider: 'email', template_publisher: p }, user_metadata: {} });
// token -> what GET /auth/v1/user answers: a user, an HTTP status, or an Error (network down)
const USERS = {
  [TOKEN]: may({ id: 'lumix', name: 'Lumix' }), gio: may(GIO),
  'no-right': { id: 'u', app_metadata: { provider: 'email' }, user_metadata: {} },
  'self-made': { id: 'u', app_metadata: { provider: 'email' }, user_metadata: { template_publisher: GIO } },
  500: 500, 429: 429, down: new Error('network'),
};
globalThis.fetch = async (url, { headers }) => {
  assert.equal(url, AUTH.AUTH_URL + '/auth/v1/user');
  assert.equal(headers.apikey, AUTH.AUTH_KEY);
  const u = USERS[headers.Authorization.slice(7)] ?? 401;
  if (u instanceof Error) throw u;
  return typeof u === 'number' ? new Response('{}', { status: u }) : Response.json(u);
};
const BASE = 'https://template.lumix.vn';

function mockD1(db) {
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => (db.prepare(sql).run(...args), { success: true }),
    exec: () => ({ results: db.prepare(sql).all(...args) }),
  });
  return {
    prepare: (sql) => stmt(sql),
    batch: async (ss) => {
      db.exec('BEGIN');
      try { const r = ss.map((s) => s.exec()); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
    },
  };
}

function mockR2() {
  const m = new Map();
  return {
    m,
    put: async (k, buf, opts) => { m.set(k, { buf: new Uint8Array(buf), opts }); },
    delete: async (ks) => { for (const k of ks) m.delete(k); },
    get: async (k) => (m.has(k) ? { body: m.get(k).buf, httpEtag: '"e"' } : null),
  };
}

function makeEnv() {
  const db = new DatabaseSync(':memory:');
  db.exec(SCHEMA);
  return { db, env: { DB: mockD1(db), FILES: mockR2(), ...AUTH } };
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
  industry: 'le-tet', tags: ['tet', 'phao-hoa'], about: ABOUT, scenes: [SCENE(1), SCENE(2)], sections: SECTIONS, uses: [],
};
const IMGS = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => ['scene-' + (i + 1) + '.png', png(768, 256, i)]));
const SIGN = { compiler: 'abc1234' };
const TXT = (s) => new TextEncoder().encode(s);
const sha = (b) => createHash('sha256').update(b).digest('hex');

// assets: the `assets` field; made from the files unless given
function pushReq({ meta = META, token = TOKEN, files = {}, omit = [], sign = {}, assets } = {}) {
  const fd = new FormData();
  if (meta !== undefined) fd.set('meta', typeof meta === 'string' ? meta : JSON.stringify(meta));
  const own = Object.entries(files).filter(([k]) => k.startsWith('assets/'));
  assets ??= own.length ? Object.fromEntries(own.map(([k, v]) => [k, { sha256: sha(v), bytes: v.byteLength }])) : undefined;
  if (assets !== undefined) fd.set('assets', typeof assets === 'string' ? assets : JSON.stringify(assets));
  for (const [k, v] of Object.entries({ ...SIGN, ...sign })) if (v !== undefined) fd.set(k, v);
  const n = typeof meta === 'object' && Array.isArray(meta.scenes) ? meta.scenes.length : 2;
  const all = { 'scene.dom': new TextEncoder().encode('<div>x</div>'), 'scene.pdp': pdp(), 'compose.json': TXT('{"slides":[]}'), ...IMGS(n), ...files };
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
  auth: [[pushReq({ token: null }), 401, 'unauthorized'], [pushReq({ token: 'wrong' }), 401, 'unauthorized'],
    [new Request(BASE + '/v1/push', { method: 'POST', body: 'x' }), 401, 'unauthorized'], // before the body is looked at
    [pushReq({ token: 'no-right' }), 403, 'this account'], [pushReq({ token: 'self-made' }), 403, 'this account'],
    ...['500', '429', 'down'].map((token) => [pushReq({ token }), 503, 'sign-in service'])],
  envelope: [
    [pushReq({ sign: { publisher: 'gio-mua-ha' } }), 400, 'C.publisher'], [pushReq({ sign: { compiler: undefined } }), 400, 'compiler'],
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
    [pushReq({ files: { assets: bytes(8) } }), 400, 'F.assets: JSON'], [pushReq({ files: { 'assets.bin': bytes(8) } }), 400, 'C.assets.bin: file not accepted'],
    [pushReq(A('big.bin', bytes(2 * MiB + 1))), 400, 'F.assets/big.bin: larger than 2 MiB'],
    [pushReq({ files: Object.fromEntries(Array.from({ length: 481 }, (_, i) => ['assets/f' + i + '.bin', bytes(4)])) }), 400, 'F.assets: at most 480 files'],
    [pushReq({ files: Object.fromEntries(Array.from({ length: 11 }, (_, i) => ['assets/f' + i + '.bin', bytes(1.6 * MiB)])) }), 400, 'F.assets: at most 16 MiB in total'],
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
  assert.deepEqual(e.scenes, META.scenes.map((s, i) => { const u = BASE + '/f/demo-tet/1.0.0/scene-' + (i + 1) + '.png'; return { ...s, image: u, images: { ngang: u } }; }));
  assert.deepEqual(e.specs, { size: '2x3', w: 192, h: 64, scenes: 2, loop_ms: 10000, pdp_bytes: 256, dpv_bytes: 0, runtime: 'flux-1.8.4', compiler: 'abc1234' });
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
  assert.deepEqual(Object.keys(none.files).sort(), ['compose.json', 'scene-1.png', 'scene-2.png', 'scene.dom', 'scene.pdp']);
  let r = await call(env, pushReq({ files: ASSETS }));
  assert.equal(r.status, 201);
  const e = await body(r);
  for (const [k, v] of Object.entries(ASSETS)) {
    const f = e.files[k];
    assert.equal(f.bytes, v.byteLength, k);
    assert.equal(f.url, BASE + '/f/demo-tet/1.0.0/' + k);
    assert.match(f.sha256, /^[0-9a-f]{64}$/);
    assert.ok(env.FILES.m.has('blob/' + sha(v)), k);
  }
  assert.equal(Object.keys(e.files).length, 5 + Object.keys(ASSETS).length);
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

  // limits that pass: 40 files (cap is now 480, see the contract 2 test), 3 dirs deep, 3 x 2 MiB
  r = await call(env, pushReq({ ...M({ slug: 'many' }), files: Object.fromEntries(Array.from({ length: 40 }, (_, i) => ['assets/a/b/c/f' + i + '.bin', bytes(1)])) }));
  assert.equal(r.status, 201, JSON.stringify(await r.clone().json()));
  r = await call(env, pushReq({ ...M({ slug: 'big' }), files: Object.fromEntries([0, 1, 2].map((i) => ['assets/b' + i + '.bin', bytes(2 * MiB)])) }));
  assert.equal(r.status, 201, JSON.stringify(await r.clone().json()));
});

test('publishers: from the account, list, get, push ownership, search filter, verified', async () => {
  const { env } = makeEnv();
  const as = (p, o = {}) => { USERS.tmp = may(p); return call(env, pushReq({ token: 'tmp', ...o })); };
  for (const p of [null, 'gio', { ...GIO, id: 'x' }, { ...GIO, id: 'Gio' }, { ...GIO, id: '-gio' }, { ...GIO, id: 'a'.repeat(33) }, { ...GIO, name: undefined },
    { ...GIO, name: '  ' }, { ...GIO, name: 'ạ'.repeat(49) }, { ...GIO, bio: 'b'.repeat(281) }, { ...GIO, bio: 1 }]) assert.equal((await as(p)).status, 403, JSON.stringify(p));
  assert.equal((await as({ id: 'lumix-2', name: 'LUMIX' })).status, 409);
  assert.equal(env.FILES.m.size, 0);
  assert.equal((await call(env, new Request(BASE + '/v1/publishers', { method: 'POST', body: '{}' }))).status, 405);
  assert.equal((await as({ ...GIO, name: 'ạ'.repeat(48), id: 'long-name' }, M({ slug: 'long' }))).status, 201);

  let r = await call(env, pushReq({ token: 'gio', sign: { checked_at: '2026-12-17T01:02:03.000Z' } }));
  assert.equal(r.status, 201);
  let e = await body(r);
  assert.deepEqual(e.publisher, { id: 'gio-mua-ha', name: 'Gió Mùa Hạ' });
  assert.deepEqual(e.verified, { compiler: 'abc1234', runtime: 'flux-1.8.4', checked_at: '2026-12-17T01:02:03.000Z' });
  // another publisher cannot take over the slug, the owner can push a new version
  assert.equal((await call(env, pushReq())).status, 403);
  assert.equal((await call(env, pushReq(M({ version: '9.0.0' })))).status, 403);
  r = await call(env, pushReq({ token: 'gio' }));
  assert.equal(r.status, 201);
  e = await body(r);
  assert.equal(e.version, '1.0.1');
  assert.match(e.verified.checked_at, /^\d{4}-\d\d-\d\dT/);
  for (const slug of ['menu-cafe', 'gio-2']) {
    assert.equal((await call(env, pushReq({ ...M({ slug }), token: 'gio' }))).status, 201);
  }
  assert.equal((await call(env, pushReq(M({ slug: 'lumix-1' })))).status, 201);

  e = await body(await call(env, '/v1/t/demo-tet@1.0.0'));
  assert.deepEqual(e.publisher, { id: 'gio-mua-ha', name: 'Gió Mùa Hạ' });
  assert.equal(e.verified.runtime, 'flux-1.8.4');

  let s = await body(await call(env, '/v1/search?publisher=gio-mua-ha'));
  assert.equal(s.total, 3);
  assert.ok(s.items.every((i) => i.publisher.id === 'gio-mua-ha' && i.publisher.name === 'Gió Mùa Hạ'));
  s = await body(await call(env, '/v1/search?publisher=lumix'));
  assert.deepEqual(s.items.map((i) => i.slug), ['lumix-1']);
  assert.deepEqual(s.items[0].publisher, { id: 'lumix', name: 'Lumix' });
  assert.equal((await body(await call(env, '/v1/search?publisher=nope'))).total, 0);

  const l = await body(await call(env, '/v1/publishers'));
  assert.deepEqual(l.items.map((i) => [i.id, i.count]), [['gio-mua-ha', 3], ['long-name', 1], ['lumix', 1]]);
  assert.equal(l.items[0].bio, GIO.bio);
  assert.ok(l.items[0].created);
  let p = await body(await call(env, '/v1/p/lumix'));
  assert.deepEqual([p.id, p.name, p.count], ['lumix', 'Lumix', 1]);
  for (const x of ['/v1/p/nope', '/v1/p/BAD', '/v1/p/x']) assert.equal((await call(env, x)).status, 404, x);

  // the account's name and bio replace the old ones at the next push; a name in use by another id does not
  assert.equal((await as({ ...GIO, name: 'Gió Mùa Đông', bio: 'mới' })).status, 201);
  p = await body(await call(env, '/v1/p/gio-mua-ha'));
  assert.deepEqual([p.name, p.bio, p.count, p.created], ['Gió Mùa Đông', 'mới', 3, l.items[0].created]);
  assert.equal((await body(await call(env, '/v1/t/demo-tet@1.0.0'))).publisher.name, 'Gió Mùa Đông');
  const n = env.FILES.m.size;
  assert.equal((await as({ ...GIO, name: 'LUMIX' })).status, 409);
  assert.equal(env.FILES.m.size, n);
  assert.equal((await as({ id: 'gio-2', name: 'Gió Mùa Hạ' }, M({ slug: 'moi' }))).status, 201); // the old name is free again
});

// Schema before 0002 / before 0003, written out so the migration tests need no git history.
const SCHEMA_0001 = `
CREATE TABLE templates (slug TEXT PRIMARY KEY, latest TEXT NOT NULL, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
  tags TEXT NOT NULL DEFAULT '[]', size TEXT NOT NULL, w INTEGER NOT NULL, h INTEGER NOT NULL, created TEXT NOT NULL, updated TEXT NOT NULL);
CREATE TABLE versions (slug TEXT NOT NULL, version TEXT NOT NULL, files TEXT NOT NULL, compiler TEXT NOT NULL, meta TEXT NOT NULL,
  created TEXT NOT NULL, PRIMARY KEY (slug, version));`;

test('migrations/0002 on a DB with data from the old schema', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(SCHEMA_0001);
  db.exec("INSERT INTO templates VALUES ('a', '1.0.0', 'A', '', '[]', '2x3', 192, 64, 'c', 'u')");
  db.exec("INSERT INTO versions VALUES ('a', '1.0.0', '{}', 'sha', '{}', 'c')");
  db.exec(readFileSync(join(HERE, '..', 'migrations', '0002_publishers.sql'), 'utf8'));
  assert.equal(db.prepare('SELECT publisher FROM templates').get().publisher, 'lumix');
  assert.equal(db.prepare('SELECT publisher FROM versions').get().publisher, 'lumix');
  assert.equal(db.prepare("SELECT name FROM publishers WHERE id = 'lumix'").get().name, 'Lumix');
});

test('migrations/0003 on a DB with data: old rows keep working, schema.sql matches', async () => {
  const db = new DatabaseSync(':memory:');
  db.exec(SCHEMA_0001);
  db.exec("INSERT INTO templates VALUES ('a', '1.0.0', 'A', 'd', '[\"x\"]', '2x3', 192, 64, 'c', 'u')");
  const meta = { title: 'A', description: 'd', industry: 'cafe', uses: [], tags: ['x'], about: 'x', scenes: [SCENE(1)], sections: SECTIONS,
    specs: { scenes: 1, loop_ms: 5000 }, verified: {} };
  db.prepare("INSERT INTO versions VALUES ('a', '1.0.0', '{}', 'sha', ?, 'c')").run(JSON.stringify(meta));
  db.exec(readFileSync(join(HERE, '..', 'migrations', '0002_publishers.sql'), 'utf8'));
  db.exec(readFileSync(join(HERE, '..', 'migrations', '0003_layouts.sql'), 'utf8'));
  const row = db.prepare('SELECT * FROM versions').get();
  assert.equal(row.layouts, '{"ngang":{"w":192,"h":64}}');
  assert.deepEqual([row.dict_industry, row.also_for, row.style, row.purpose, row.tone, row.description_yaml], ['', '[]', '', '', '', '']);
  db.exec(readFileSync(join(HERE, '..', 'migrations', '0004_resources.sql'), 'utf8'));
  const env = { DB: mockD1(db), FILES: mockR2(), ...AUTH };
  const e = await body(await call(env, '/v1/t/a'));
  assert.deepEqual(e.layouts, { ngang: { w: 192, h: 64 } });
  assert.equal((await body(await call(env, '/v1/search?layout=ngang'))).total, 1);
  // a DB migrated this way and a DB made from schema.sql have the same versions columns
  const fresh = new DatabaseSync(':memory:');
  fresh.exec(SCHEMA);
  const cols = (d) => d.prepare("SELECT name, type, \"notnull\", dflt_value FROM pragma_table_info('versions') ORDER BY name").all();
  assert.deepEqual(cols(db), cols(fresh));
});

// ---------------------------------------------------------------- contract 2: three layouts
const L3 = { ngang: { w: 192, h: 64 }, vuong: { w: 128, h: 128 }, doc: { w: 64, h: 192 } };
const OPT = { dict_industry: 'ca-phe', also_for: ['nha-hang', 'banh-ngot'], style: 'neon-street', purpose: 'khuyen-mai', tone: 'vui' };
const META3 = { ...META, slug: 'cafe-ba', layouts: L3, ...OPT };
const DESC = 'name: Cà phê Gió\nlayouts:\n  - ngang\n';
const DOM3 = new TextEncoder().encode('<description>\n' + DESC + '</description>\n<div>x</div><description>second</description>');
const lay = (l, n = 2, { w, h, pdpOpts } = {}) => ({
  [l + '.dom']: new TextEncoder().encode('<div>' + l + '</div>'), [l + '.pdp']: pdp(pdpOpts), [l + '.dpv']: new Uint8Array(12),
  ...Object.fromEntries(Array.from({ length: n }, (_, i) => ['scene-' + l + '-' + (i + 1) + '.png',
    l === 'vuong' ? png(w ?? 512, h ?? 512, i) : png(w ?? 256, h ?? 768, i)])),
});
const F3 = (n = 2) => ({ 'scene.dom': DOM3, ...lay('vuong', n), ...lay('doc', n) });
const push3 = (o = {}) => pushReq({ meta: META3, ...o, files: { ...F3(), ...(o.files || {}) } });
const M3 = (o) => ({ meta: { ...META3, ...o }, files: F3() });
const without = (o, ...ks) => Object.fromEntries(Object.entries(o).filter(([k]) => !ks.includes(k)));
const IDEA = new TextEncoder().encode('ten: y tuong\nphong-cach: neon\n');

const CASES2 = {
  G_files: [
    [push3({ omit: ['vuong.pdp'] }), 400, 'G.vuong.pdp: missing'], [push3({ omit: ['doc.dom'] }), 400, 'G.doc.dom: missing'],
    [push3({ omit: ['scene-vuong-2.png'] }), 400, 'G.scene-vuong-2.png: required'], [push3({ omit: ['scene-doc-1.png'] }), 400, 'G.scene-doc-1.png: required'],
    [push3({ files: { 'scene-doc-3.png': png(256, 768) } }), 400, 'G.scene-doc-3.png: no scene 3'],
    [push3({ files: { 'scene-vuong-2.png': png(512, 256) } }), 400, 'G.scene-vuong-2.png: aspect must be 1:1'],
    [push3({ files: { 'scene-doc-2.png': png(256, 512) } }), 400, 'G.scene-doc-2.png: aspect must be 1:3'],
    [push3({ files: { 'scene-doc-2.png': png(768, 256) } }), 400, 'G.scene-doc-2.png: aspect must be 1:3'],
    [push3({ files: { 'scene-doc-1.png': bytes(64, 'GIF89a') } }), 400, 'G.scene-doc-1.png: not a PNG'],
    [push3({ files: { 'scene-vuong-1.png': new Uint8Array(2 * MiB + 1) } }), 400, 'G.scene-vuong-1.png: larger than 2 MiB'],
    [push3({ files: { 'vuong.pdp': pdp({ magic: 'XXXX' }) } }), 400, 'G.vuong.pdp: bad magic'], [push3({ files: { 'doc.pdp': pdp({ ver: 4 }) } }), 400, 'G.doc.pdp: version must be 5'],
    [push3({ files: { 'doc.pdp': pdp({ len: 100 }) } }), 400, 'G.doc.pdp too short'], [push3({ files: { 'vuong.dpv': new Uint8Array(2 * MiB + 1) } }), 400, 'G.vuong.dpv: larger than 2 MiB'],
    [push3({ files: { 'ngang.dom': bytes(4) } }), 400, 'C.ngang.dom: file not accepted'], [push3({ files: { 'scene-ngang-1.png': png() } }), 400, 'C.scene-ngang-1.png: file not accepted'],
    [push3({ files: { 'scene-doc-9.png': png(256, 768) } }), 400, 'C.scene-doc-9.png: file not accepted'],
    [push3({ files: { 'scene-1.png': png(256, 768) } }), 400, 'C.scene-1.png: must be 3:1'],
  ],
  G_layouts: [
    [pushReq({ meta: { ...META, layouts: L3 } }), 400, 'G.layouts.vuong: listed in meta.layouts but no vuong files'],
    [pushReq({ meta: META3, files: without(F3(), 'doc.dom', 'doc.pdp', 'doc.dpv', 'scene-doc-1.png', 'scene-doc-2.png') }), 400, 'G.layouts.doc: listed'],
    [pushReq({ meta: { ...META3, layouts: { ngang: L3.ngang, doc: L3.doc } }, files: F3() }), 400, 'G.layouts.vuong: vuong files sent but meta.layouts has no vuong'],
    [pushReq({ files: F3() }), 400, 'G.layouts.vuong: vuong files sent but meta.layouts has no vuong'],
    ...[[[], 'G.layouts'], ['x', 'G.layouts'], [{ vuong: L3.vuong }, 'G.layouts.ngang: required'], [{ ...L3, tron: { w: 64, h: 64 } }, 'G.layouts.tron'],
      [{ ...L3, vuong: { w: 128, h: 64 } }, 'G.layouts.vuong: square'], [{ ...L3, doc: { w: 64, h: 127 } }, 'G.layouts.doc: tall'],
      [{ ...L3, ngang: { w: 100, h: 64 } }, 'G.layouts.ngang: wide'], [{ ...L3, ngang: { w: 192, h: 15 } }, 'G.layouts.ngang: w and h'],
      [{ ...L3, ngang: { w: 1025, h: 64 } }, 'G.layouts.ngang: w and h'], [{ ...L3, ngang: { w: 192.5, h: 64 } }, 'G.layouts.ngang: w and h'],
      [{ ...L3, ngang: { w: '192', h: 64 } }, 'G.layouts.ngang: w and h'], [{ ...L3, ngang: { w: 192, h: 64, x: 1 } }, 'G.layouts.ngang: {w, h} only'],
      [{ ...L3, ngang: 5 }, 'G.layouts.ngang: {w, h} only'], [{ ...L3, ngang: null }, 'G.layouts.ngang: required']]
      .map(([layouts, prefix]) => [pushReq({ meta: { ...META3, layouts }, files: F3() }), 400, prefix]),
  ],
  A_new: [
    ...[['dict_industry', 'Ca Phe'], ['dict_industry', ''], ['dict_industry', 'a'.repeat(65)], ['dict_industry', 5], ['dict_industry', 'ca_phe'],
      ['also_for', 'x'], ['also_for', Array.from({ length: 13 }, (_, i) => 's' + i)], ['also_for', ['a', 'a']], ['also_for', ['A']], ['also_for', [1]],
      ['style', 'Neon'], ['style', 'a'.repeat(41)], ['style', ''], ['purpose', 'quang-cao'], ['purpose', 5], ['tone', 'buon'], ['tone', '']]
      .map(([k, v]) => [pushReq(M3({ [k]: v })), 400, 'A.' + k + ':']),
  ],
};
for (const [rule, cases] of Object.entries(CASES2)) {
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

test('old client: one layout, no new fields, response keeps every old key (and gains the new ones)', async () => {
  const { env } = makeEnv();
  const e = await body(await call(env, pushReq()));
  const OLD_ENTRY = ['slug', 'version', 'title', 'description', 'industry', 'tags', 'about', 'scenes', 'sections', 'specs', 'publisher', 'verified', 'created', 'versions', 'files'];
  for (const k of OLD_ENTRY) assert.ok(k in e, k);
  for (const k of ['layouts', 'dict_industry', 'also_for', 'style', 'purpose', 'tone', 'description_yaml']) assert.ok(k in e, k);
  assert.deepEqual(Object.keys(e.scenes[0]).sort(), ['body', 'image', 'images', 'ms', 'title']);
  assert.deepEqual(e.layouts, { ngang: { w: 192, h: 64 } });
  assert.deepEqual([e.dict_industry, e.also_for, e.style, e.purpose, e.tone, e.description_yaml], ['', [], '', '', '', '']);
  assert.deepEqual(e.scenes[1].images, { ngang: BASE + '/f/demo-tet/1.0.0/scene-2.png' });
  assert.deepEqual(e.specs, { size: '2x3', w: 192, h: 64, scenes: 2, loop_ms: 10000, pdp_bytes: 256, dpv_bytes: 0, runtime: 'flux-1.8.4', compiler: 'abc1234' });
  const it = (await body(await call(env, '/v1/search'))).items[0];
  const OLD_ITEM = ['slug', 'version', 'title', 'description', 'industry', 'tags', 'size', 'w', 'h', 'publisher', 'cover', 'images', 'scenes_n', 'loop_ms', 'created'];
  for (const k of OLD_ITEM) assert.ok(k in it, k);
  assert.deepEqual([it.layouts, it.dict_industry, it.style], [['ngang'], '', '']);
  const root = await body(await call(env, '/'));
  for (const k of ['service', 'runtime', 'templates', 'publishers', 'industries', 'sections', 'rules', 'api']) assert.ok(k in root, k);
  assert.equal(root.contract, 2);
  assert.deepEqual(root.layouts, ['ngang', 'vuong', 'doc']);
  assert.deepEqual(root.purposes, ['gioi-thieu', 'khuyen-mai', 'bang-gia', 'thong-bao', 'su-kien', 'dat-lich']);
  assert.deepEqual(root.tones, ['than-mat', 'trang-trong', 'manh', 'vui']);
});

test('three layouts: push, GET, files, content types, images map', async () => {
  const { env } = makeEnv();
  const r = await call(env, push3({ files: { 'idea.yaml': IDEA, 'assets/img/a.jpg': bytes(100, [0xff, 0xd8, 0xff, 0xe0]) } }));
  assert.equal(r.status, 201, JSON.stringify(await r.clone().json()));
  const e = await body(r);
  assert.deepEqual(e.layouts, L3);
  assert.deepEqual([e.dict_industry, e.also_for, e.style, e.purpose, e.tone], ['ca-phe', ['nha-hang', 'banh-ngot'], 'neon-street', 'khuyen-mai', 'vui']);
  assert.equal(e.description_yaml, '\n' + DESC); // verbatim, first block only
  const u = (f) => BASE + '/f/cafe-ba/1.0.0/' + f;
  assert.deepEqual(e.scenes[1].images, { ngang: u('scene-2.png'), vuong: u('scene-vuong-2.png'), doc: u('scene-doc-2.png') });
  assert.equal(e.scenes[1].image, u('scene-2.png'));
  for (const f of ['vuong.dom', 'vuong.pdp', 'vuong.dpv', 'doc.dom', 'doc.pdp', 'doc.dpv', 'scene-vuong-1.png', 'scene-doc-2.png', 'idea.yaml', 'assets/img/a.jpg'])
    assert.equal(e.files[f].url, u(f), f);
  assert.equal(e.files['idea.yaml'].bytes, IDEA.length);
  assert.deepEqual(e.specs, { size: '2x3', w: 192, h: 64, scenes: 2, loop_ms: 10000, pdp_bytes: 256, dpv_bytes: 0, runtime: 'flux-1.8.4', compiler: 'abc1234' });
  assert.deepEqual(await body(await call(env, '/v1/t/cafe-ba@1.0.0')), e);
  const CT = { 'idea.yaml': 'text/yaml; charset=utf-8', 'assets/img/a.jpg': 'image/jpeg', 'scene-doc-2.png': 'image/png', 'vuong.dom': 'text/plain; charset=utf-8',
    'doc.pdp': 'application/octet-stream', 'vuong.dpv': 'application/octet-stream' };
  for (const [f, ct] of Object.entries(CT)) {
    const g = await call(env, '/f/cafe-ba/1.0.0/' + f);
    assert.equal(g.status, 200, f);
    assert.equal(g.headers.get('Content-Type'), ct, f);
  }
  assert.deepEqual(new TextDecoder().decode(await (await call(env, '/f/cafe-ba/1.0.0/idea.yaml')).arrayBuffer()), 'ten: y tuong\nphong-cach: neon\n');
  for (const f of ['scene-doc-3.png', 'scene-ngang-1.png', 'ngang.dom', 'idea.json']) assert.equal((await call(env, '/f/cafe-ba/1.0.0/' + f)).status, 404, f);
  // one-layout version of the same slug later: only ngang in images
  const e2 = await body(await call(env, pushReq({ meta: { ...META, slug: 'cafe-ba' } })));
  assert.equal(e2.version, '1.0.1');
  assert.deepEqual(Object.keys(e2.scenes[0].images), ['ngang']);
  assert.deepEqual(e2.layouts, { ngang: { w: 192, h: 64 } });
});

test('layouts: ngang of another size, vuong only, description_yaml rules', async () => {
  const { env } = makeEnv();
  // ngang 8:3: ratio per layouts.ngang, long side may be 1 px off
  let r = await call(env, pushReq({ meta: { ...META, slug: 'wide', layouts: { ngang: { w: 128, h: 48 } } }, files: { 'scene-1.png': png(267, 100), 'scene-2.png': png(266, 100, 1) } }));
  assert.equal(r.status, 201, JSON.stringify(await r.clone().json()));
  let e = await body(r);
  assert.deepEqual([e.specs.size, e.specs.w, e.specs.h], ['128x48', 128, 48]);
  r = await call(env, pushReq({ meta: { ...META, slug: 'wide2', layouts: { ngang: { w: 128, h: 48 } } }, files: { 'scene-1.png': png(270, 100) } }));
  assert.equal(r.status, 400);
  assert.ok((await body(r)).error.startsWith('C.scene-1.png: aspect must be 8:3 (got 270x100)'));
  r = await call(env, pushReq({ meta: { ...META, slug: 'wide3', layouts: { ngang: { w: 192, h: 64 } } }, files: { 'scene-1.png': png(512, 256) } }));
  assert.ok((await body(r)).error.startsWith('C.scene-1.png: must be 3:1'));
  // 2:1 ngang accepts only 2:1 pictures
  r = await call(env, pushReq({ meta: { ...META, slug: 'two', layouts: { ngang: { w: 128, h: 64 } } } }));
  assert.equal(r.status, 400);
  assert.ok((await body(r)).error.startsWith('C.scene-1.png: aspect must be 2:1'));
  assert.equal((await body(await call(env, '/v1/search?size=128x48'))).total, 1);
  // only ngang + vuong; doc 1:2 layout checks pictures against its own ratio
  r = await call(env, pushReq({ meta: { ...META, slug: 'sq', layouts: { ngang: L3.ngang, vuong: L3.vuong, doc: { w: 64, h: 128 } } }, files: { ...without(F3(), 'doc.dom') } }));
  assert.equal((await body(r)).error.split(':')[0], 'G.doc.dom');
  r = await call(env, pushReq({ meta: { ...META, slug: 'sq', layouts: { ngang: L3.ngang, vuong: L3.vuong } }, files: { ...lay('vuong') } }));
  assert.equal(r.status, 201, JSON.stringify(await r.clone().json()));
  assert.deepEqual(Object.keys((await body(r)).layouts), ['ngang', 'vuong']);
  // description_yaml: absent -> '', exactly 64 KiB passes, one byte more fails, UTF-8 counted in bytes
  r = await call(env, pushReq({ meta: { ...META, slug: 'nodesc' } }));
  assert.equal((await body(r)).description_yaml, '');
  const big = (n) => ({ 'scene.dom': new TextEncoder().encode('<description>' + 'a'.repeat(n) + '</description>') });
  r = await call(env, pushReq({ meta: { ...META, slug: 'd64' }, files: big(64 * 1024) }));
  assert.equal(r.status, 201);
  assert.equal((await body(r)).description_yaml.length, 64 * 1024);
  r = await call(env, pushReq({ meta: { ...META, slug: 'd64b' }, files: big(64 * 1024 + 1) }));
  assert.equal(r.status, 400);
  assert.equal((await body(r)).error, 'G.description_yaml: larger than 64 KiB');
  r = await call(env, pushReq({ meta: { ...META, slug: 'd64c' }, files: { 'scene.dom': new TextEncoder().encode('<description>' + 'ạ'.repeat(25000) + '</description>') } }));
  assert.equal((await body(r)).error, 'G.description_yaml: larger than 64 KiB');
  r = await call(env, pushReq({ meta: { ...META, slug: 'unclosed' }, files: { 'scene.dom': new TextEncoder().encode('<description>abc') } }));
  assert.equal((await body(r)).description_yaml, '');
});

test('idea.yaml, .jpg and the new limits', async () => {
  const { env } = makeEnv();
  const bad = [
    [{ 'idea.yaml': new Uint8Array(64 * 1024 + 1).fill(97) }, 'G.idea.yaml: larger than 64 KiB'], [{ 'idea.yaml': new Uint8Array(0) }, 'G.idea.yaml: empty'],
    [{ 'idea.yaml': new Uint8Array([0x61, 0xff, 0xfe, 0x62]) }, 'G.idea.yaml: not valid UTF-8'],
    [{ 'assets/a.jpg': bytes(50, 'GIF89a') }, 'F.assets/a.jpg: not a JPEG'], [{ 'assets/a.jpg': new Uint8Array([0xff, 0xd8]) }, 'F.assets/a.jpg: not a JPEG'],
    [{ 'assets/a.jpg': bytes(50, [0x89, 0x50, 0x4e]) }, 'F.assets/a.jpg: not a JPEG'], [{ 'assets/a.jpg': bytes(2 * MiB + 1, [0xff, 0xd8, 0xff]) }, 'F.assets/a.jpg: larger than 2 MiB'],
    [{ 'assets/a.jpeg': bytes(50, [0xff, 0xd8, 0xff]) }, 'F.assets/a.jpeg: extension'], [{ 'assets/a.JPG': bytes(50, [0xff, 0xd8, 0xff]) }, 'F.assets/a.JPG: extension'],
  ];
  for (const [files, want] of bad) {
    const r = await call(env, pushReq({ files }));
    assert.equal(r.status, 400, want);
    assert.ok((await body(r)).error.startsWith(want), want);
  }
  assert.equal(env.FILES.m.size, 0);
  const JPG = [0xff, 0xd8, 0xff, 0xe0];
  let r = await call(env, pushReq({ ...M({ slug: 'f160' }), files: Object.fromEntries(Array.from({ length: 480 }, (_, i) => ['assets/c/f' + i + '.bin', bytes(1)])) }));
  assert.equal(r.status, 201, JSON.stringify(await r.clone().json()));
  r = await call(env, pushReq({ ...M({ slug: 'f161' }), files: Object.fromEntries(Array.from({ length: 481 }, (_, i) => ['assets/c/f' + i + '.jpg', bytes(10, JPG)])) }));
  assert.equal((await body(r)).error, 'F.assets: at most 480 files');
  r = await call(env, pushReq({ ...M({ slug: 'm16' }), files: Object.fromEntries(Array.from({ length: 8 }, (_, i) => ['assets/b' + i + '.jpg', bytes(2 * MiB, JPG)])) }));
  assert.equal(r.status, 201, JSON.stringify(await r.clone().json()));
  r = await call(env, pushReq({ ...M({ slug: 'm16b' }), files: { ...Object.fromEntries(Array.from({ length: 8 }, (_, i) => ['assets/b' + i + '.jpg', bytes(2 * MiB, JPG)])), 'assets/z.bin': bytes(1) } }));
  assert.equal((await body(r)).error, 'F.assets: at most 16 MiB in total');
  // the three-layout files are not counted as assets
  r = await call(env, push3({ files: { ...Object.fromEntries(Array.from({ length: 8 }, (_, i) => ['assets/b' + i + '.jpg', bytes(2 * MiB, JPG)])) } }));
  assert.equal(r.status, 201, JSON.stringify(await r.clone().json()));
});

test('search: layout, style, dict_industry; old one-layout templates stay findable', async () => {
  const { env } = makeEnv();
  const t3 = (slug, o) => push3({ meta: { ...META3, slug, ...o } });
  for (const req of [
    t3('a-ba', { style: 'neon-street', dict_industry: 'ca-phe' }),
    t3('b-ba', { style: 'bao-gia-bang', dict_industry: 'spa' }),
    pushReq({ meta: { ...META, slug: 'c-cu' } }),
    pushReq({ meta: { ...META, slug: 'd-ngang', layouts: L3 && { ngang: L3.ngang }, style: 'neon-street', dict_industry: 'ca-phe' } }),
    pushReq({ meta: { ...META, slug: 'e-vuong', layouts: { ngang: L3.ngang, vuong: L3.vuong } }, files: lay('vuong') }),
  ]) { const r = await call(env, req); assert.equal(r.status, 201, JSON.stringify(await r.clone().json())); }
  const slugs = async (q) => (await body(await call(env, '/v1/search' + q))).items.map((i) => i.slug).sort();
  assert.deepEqual(await slugs('?layout=doc'), ['a-ba', 'b-ba']);
  assert.deepEqual(await slugs('?layout=vuong'), ['a-ba', 'b-ba', 'e-vuong']);
  assert.deepEqual(await slugs('?layout=ngang'), ['a-ba', 'b-ba', 'c-cu', 'd-ngang', 'e-vuong']);
  assert.deepEqual(await slugs('?layout=tron'), []);
  assert.deepEqual(await slugs('?style=neon-street'), ['a-ba', 'd-ngang']);
  assert.deepEqual(await slugs('?dict_industry=spa'), ['b-ba']);
  assert.deepEqual(await slugs('?dict_industry=ca-phe&layout=doc'), ['a-ba']);
  assert.deepEqual(await slugs('?dict_industry=ca-phe&style=neon-street&layout=ngang'), ['a-ba', 'd-ngang']);
  assert.deepEqual(await slugs('?style=nope'), []);
  const items = (await body(await call(env, '/v1/search?layout=doc&style=neon-street'))).items;
  assert.equal(items.length, 1);
  assert.deepEqual([items[0].layouts, items[0].dict_industry, items[0].style, items[0].industry], [['ngang', 'vuong', 'doc'], 'ca-phe', 'neon-street', 'le-tet']);
  // search follows the latest version: a newer one-layout version drops the template from layout=doc
  assert.equal((await call(env, pushReq({ meta: { ...META, slug: 'a-ba' } }))).status, 201);
  assert.deepEqual(await slugs('?layout=doc'), ['b-ba']);
});

// ---------------------------------------------------------------- resources (RESOURCES.md)
const webp = (tag = 0) => bytes(64, [82, 73, 70, 70, tag, 0, 0, 0, 87, 69, 66, 80]);
const ST = (style = '700', o = {}) => ({ style, cap: 0.7, advance: 1, stem: 0.1, ...o });
const COMMON = { version: '1.0.0', description: 'Thân đậm chân mảnh, giọt mực tròn ở đầu nét, vẻ sang trọng của tạp chí.', tags: ['didone', 'spa'], tones: ['sang-trong', 'co-dien'], industries: ['my-pham'] };
const FONT = { ...COMMON, id: 'font/playfair-display', kind: 'font', name: 'Playfair Display', alias: ['Playfair', 'PlayfairI'], class: 'serif', roles: ['tieu-de', 'dien'],
  use: 'Hợp spa, thời trang ở cỡ lớn; tránh ghi giá.', pairs: ['font/be-vietnam-pro'], vietnamese: true, missing: ['★', '●'], width: 'vua',
  styles: [ST('700'), ST('900i', { stem: 0.03 })], license: 'OFL-1.1', license_url: 'https://openfontlicense.org', copyright: 'Copyright 2017 X', designer: 'Claus Eggers Sørensen',
  source: 'https://github.com/google/fonts/tree/main/ofl/playfairdisplay' };
const BORDER = { ...COMMON, id: 'border/trien', kind: 'border', name: 'Viền triện', description: 'Hồi văn vuông góc chạy quanh màn, chất tiệm xưa.', recipe: { put: { vien: 'triện', mau: ['#ffb400'] } }, adjust: ['mau', 'toc'], colors: 1 };
const IMAGE = { ...COMMON, id: 'image/pho-bo', kind: 'image', name: 'Tô phở bò', file: 'pho.jpg', w: 640, h: 480, focus: '50,40', license: 'CC BY-SA 4.0', license_url: 'https://creativecommons.org/licenses/by-sa/4.0', author: 'A', source: 'https://x.org/pho' };
// The files a resource needs; a TTF's bytes follow the font and the style, so two fonts are two contents.
function resFiles(m) {
  if (m?.kind === 'image') return { 'preview.webp': webp(), [m.file]: bytes(40, [0xff, 0xd8, 0xff]) };
  if (m?.kind !== 'font') return { 'preview.webp': webp() };
  const key = String(m.name).replace(/[^A-Za-z0-9]/g, ''), styles = Array.isArray(m.styles) ? m.styles : [];
  return { ...Object.fromEntries(styles.map((s) => [key + '-' + s?.style + '.ttf', bytes(64, '\0\x01\0\0' + key.slice(0, 40) + s?.style)])), 'preview.png': png(960, 320), 'LICENSE.txt': TXT('OFL') };
}
function resReq({ meta = FONT, token = TOKEN, files = {}, omit = [] } = {}) {
  const fd = new FormData();
  fd.set('meta', typeof meta === 'string' ? meta : JSON.stringify(meta));
  for (const [k, v] of Object.entries({ ...resFiles(meta), ...files })) if (!omit.includes(k)) fd.set(...(typeof v === 'string' ? [k, v] : [k, new Blob([v]), k]));
  return new Request(BASE + '/v1/resources', { method: 'POST', body: fd, headers: token === null ? {} : { Authorization: 'Bearer ' + token } });
}
const R = (base) => (o) => ({ meta: { ...base, ...o } });
const F = R(FONT), B = R(BORDER), I = R(IMAGE);
const put = async (env, o, want = 201) => { const r = await call(env, resReq(o)); assert.equal(r.status, want, JSON.stringify(await r.clone().json())); return r.json(); };
const P9 = 'PlayfairDisplay-900i.ttf';
const fields = (of, list) => list.map(([k, v, at]) => [resReq(of({ [k]: v })), 400, (at || k) + ':']);

const RES_CASES = {
  auth: [[resReq({ token: null }), 401, 'unauthorized'], [resReq({ token: 'nope' }), 401, 'unauthorized'], [resReq({ token: 'down' }), 503, 'sign-in'],
    ...['no-right', 'self-made'].map((token) => [resReq({ token }), 403, 'this account may not publish']),
    [resReq({ token: 'gio' }), 201], [resReq(F({ version: '1.1.0' })), 403, 'font/playfair-display belongs to publisher gio-mua-ha']],
  common: [
    [resReq({ meta: '{bad' }), 400, 'meta: invalid'], [resReq({ meta: [] }), 400, 'meta: object'],
    ...['key', 'preview', 'versions', 'publisher', 'hash', 'used', 'files', 'recipe'].map((k) => [resReq(F({ [k]: 'x' })), 400, k + ': not accepted']),
    ...fields(F, [['id', undefined], ['id', 'playfair-display'], ['id', 'border/playfair-display'], ['id', 'font/Bad'], ['id', 'font/a/b'], ['version', undefined], ['version', '1.0'],
      ['kind', 'serif'], ['kind', 'toString'], ['kind', undefined], ['name', ''], ['name', ' ab'], ['name', 'n'.repeat(61)],
      ['description', 'd'.repeat(18) + '.'], ['description', 'd'.repeat(200) + '.'], ['description', 'Câu này đủ dài nhưng thiếu dấu chấm cuối'],
      ['description', 'Câu thứ nhất đủ dài rồi đó nhé. Câu thứ hai cũng đủ dài.'], ['tags', ['có dấu']], ['tags', Array.from({ length: 13 }, (_, i) => 't' + i)], ['tags', ['a', 'a']], ['tags', undefined],
      ['tones', ['sang']], ['tones', ['co-dien', 'co-dien']], ['tones', Object.keys(RES_TONES).slice(0, 5)], ['tones', 'co-dien'],
      ['industries', ['fnb']], ['industries', INDUSTRIES.slice(0, 7)], ['industries', undefined], ['scope', 'private']]),
  ],
  font: [
    ...fields(F, [['name', '★★'], ['alias', undefined], ['alias', ['a b']], ['alias', ['a', 'a']], ['alias', 'abcdefghi'.split('')], ['class', 'gothic'], ['class', 'toString'], ['class', undefined],
      ['tones', []], ['roles', []], ['roles', ['title']], ['use', 'Ngắn quá.'], ['use', 'u'.repeat(160) + '.'], ['use', 'Câu thứ nhất đó nhé. Câu thứ hai.'],
      ['pairs', ['a', 'b', 'c', 'd', 'e'].map((x) => 'font/' + x)], ['pairs', ['font/playfair-display']], ['pairs', ['be-vietnam-pro']], ['pairs', ['border/trien']], ['vietnamese', false], ['vietnamese', undefined],
      ['missing', ['A']], ['missing', undefined], ['width', 'wide'], ['styles', []], ['styles', undefined], ['styles', Array.from({ length: 13 }, () => ST())],
      ['license', 'MIT'], ['license_url', 'http://x.org/a'], ['license_url', undefined], ['source', 'javascript:alert(1)'], ['source', 'https://x.org/"a'],
      ['copyright', ''], ['designer', undefined], ['designer', 'd'.repeat(401)]]),
    ...[[null, ''], [ST('700', { file: 'x' }), ''], [ST('750'), '.style'], [ST('700b'), '.style'], [ST('900i'), '.style: duplicate'], [ST('700', { cap: 0 }), '.cap'],
      [ST('700', { advance: '1' }), '.advance'], [ST('700', { stem: 0 }), '.stem'], [ST('700', { stem: undefined }), '.stem']]
      .map(([s, at]) => [resReq(F({ styles: [ST('900i'), s] })), 400, 'styles[1]' + at + (at.includes(':') ? '' : ':')]),
  ],
  recipe: [
    ...fields(B, [...[undefined, [], {}, { put: 'x' }, { put: {}, ma: 1 }, { put: {}, khoi: [] }, { put: {}, tao: {} }, { put: { a: 'x'.repeat(128 * 1024) } }].map((v) => ['recipe', v]),
      ['adjust', undefined], ['adjust', ['Mau']], ['adjust', ['mau', 'mau']], ['colors', undefined], ['colors', 17], ['colors', 1.5]]),
    [resReq(B({ class: 'serif' })), 400, 'class: not accepted'],
    [resReq({ ...B({}), files: { 'a.svg': TXT('<svg/>') } }), 400, 'a.svg: file not accepted'], [resReq({ ...B({}), files: { 'a.png': TXT('x') } }), 400, 'a.png: not a PNG'],
    [resReq({ ...B({}), files: Object.fromEntries(Array.from({ length: 17 }, (_, i) => ['a' + i + '.png', png(8, 8, i)])) }), 400, 'files: at most 16'],
  ],
  image: [
    ...fields(I, [['file', undefined], ['file', '../x.jpg'], ['file', 'x.gif'], ['file', 'preview.png'], ['w', 0], ['h', '480'], ['focus', '50'], ['focus', '50,101'], ['license', ''], ['author', undefined], ['source', undefined], ['source', ''],
      ['license_url', 'x']]),
    [resReq({ ...I({}), omit: ['pho.jpg'] }), 400, 'pho.jpg: required'], [resReq({ ...I({}), files: { 'b.jpg': bytes(9, [0xff, 0xd8, 0xff]) } }), 400, 'b.jpg: file not accepted'],
  ],
  files: [
    [resReq({ omit: [P9] }), 400, P9 + ': required'], [resReq({ omit: ['preview.png'] }), 400, 'preview.webp: required'], [resReq({ omit: ['LICENSE.txt'] }), 400, 'LICENSE.txt: required'],
    [resReq({ files: { 'preview.webp': webp() } }), 400, 'preview.webp: required (or preview.png, not both)'],
    [resReq({ files: { 'PlayfairDisplay-500.ttf': TTF() } }), 400, 'PlayfairDisplay-500.ttf: file not accepted'], [resReq({ files: { 'OFL.txt': TXT('x') } }), 400, 'OFL.txt: file not accepted'],
    [resReq({ files: { [P9]: TTF(64, 'wOF2') } }), 400, P9 + ': not a TrueType'], [resReq({ files: { [P9]: TTF(2 * MiB + 1) } }), 400, P9 + ': larger than 2 MiB'],
    [resReq({ files: { 'LICENSE.txt': bytes(0) } }), 400, 'LICENSE.txt: empty'], [resReq({ files: { 'LICENSE.txt': 'text field' } }), 400, 'LICENSE.txt: must be a file'],
    [resReq({ files: { 'preview.png': TXT('GIF89a') } }), 400, 'preview.png: not a PNG'], [resReq({ ...B({}), files: { 'preview.webp': TXT('RIFFxxxxWAVE') } }), 400, 'preview.webp: not a WebP'],
  ],
};
for (const [name, cases] of Object.entries(RES_CASES)) {
  test('resource push: ' + name, async () => {
    const { env } = makeEnv();
    for (const [req, want, prefix] of cases) {
      const r = await call(env, req), e = (await r.json()).error;
      assert.equal(r.status, want, prefix + ' <- ' + e);
      if (prefix) assert.ok(e.startsWith(prefix), prefix + ' <- ' + e);
    }
    assert.equal(env.FILES.m.size, name === 'auth' ? 4 : 0);
  });
}

test('font: push, get, files, versions, alias', async () => {
  const { env } = makeEnv();
  const f = await put(env), url = BASE + '/f/r/font/playfair-display/1.0.0/';
  assert.deepEqual(Object.keys(f).sort(), ['created', 'files', 'hash', 'key', 'preview', 'publisher', 'scope', 'used', 'versions', ...Object.keys(FONT)].sort());
  assert.deepEqual([f.key, f.scope, f.used, f.publisher, f.preview], ['PlayfairDisplay', 'shared', 0, { id: 'lumix', name: 'Lumix' }, url + 'preview.png']);
  const { sha256, ...s } = f.styles[1];
  assert.equal(sha256, sha(resFiles(FONT)[P9]));
  assert.deepEqual(s, { style: '900i', weight: 900, italic: true, name: 'PlayfairDisplay-900i', file: P9, bytes: 64, cap: 0.7, advance: 1, stem: 0.03, min_px: 34, url: url + P9 });
  assert.equal(f.styles[0].min_px, 10);
  assert.deepEqual(f.files.map((x) => [x.path, x.url]), ['PlayfairDisplay-700.ttf', P9, 'preview.png', 'LICENSE.txt'].map((n) => [n, url + n]));
  assert.deepEqual([...env.FILES.m.keys()].sort(), f.files.map((x) => 'blob/' + x.sha256).sort());
  for (const [n, type] of [[P9, 'font/ttf'], ['preview.png', 'image/png'], ['LICENSE.txt', 'text/plain; charset=utf-8']]) {
    const r = await call(env, url.slice(BASE.length) + n);
    assert.deepEqual([r.status, r.headers.get('Content-Type'), r.headers.get('Access-Control-Allow-Origin'), r.headers.get('Cache-Control')], [200, type, '*', 'public, max-age=31536000, immutable']);
  }
  for (const p of ['/f/r/font/playfair-display/1.0.0/meta.json', '/f/r/font/playfair-display/1.0.1/preview.png', '/f/r/border/playfair-display/1.0.0/preview.png', '/f/r/font/playfair-display/1.0.0/..%2fx.ttf',
    '/v1/resource/font/nope', '/v1/resource/font/playfair-display@2.0.0', '/v1/resource/font/%zz', '/v1/resource/font/Bad', '/v1/resource/playfair-display', '/v1/fonts', '/v1/font/playfair-display'])
    assert.equal((await call(env, p)).status, 404, p);
  await put(env, F({ version: '1.2.0', class: 'slab' })); // same TTFs, new words: a later version of its own id
  assert.deepEqual((await put(env, F({ version: '1.1.0', class: 'mono' }))).versions, ['1.2.0', '1.1.0', '1.0.0']); // an older number does not become the latest
  assert.equal((await body(await call(env, '/v1/resource/font/playfair-display'))).class, 'slab');
  assert.equal((await body(await call(env, '/v1/resource/font/playfair-display@1.0.0'))).class, 'serif');
  assert.equal((await body(await call(env, '/v1/resources'))).total, 1);
  assert.equal(env.FILES.m.size, 4); // the same contents are kept once
  // one name, one font: key or alias of another font, any case
  for (const o of [{ id: 'font/x', name: 'Play Fair' }, { id: 'font/x', name: 'Xx', alias: ['playfairdisplay'] }, { id: 'font/x', name: 'Xx', alias: ['PLAYFAIRI'] }])
    assert.match((await body(await call(env, resReq(F(o))))).error, /^alias: \w+ already names font\/playfair-display$/);
});

test('hash: same kind and recipe is the same thing; place, time, words and what may be adjusted do not count', async () => {
  const { env } = makeEnv();
  const a = await put(env, B({}));
  assert.equal(a.hash, sha('{"put":{"vien":"triện"}}'));
  assert.deepEqual(a.recipe, BORDER.recipe);
  assert.deepEqual((await put(env, B({}), 200)).versions, ['1.0.0']); // pushed again
  const twin = { put: { rect: '0,0,9,9', from: 0, to: 900, mau: ['#ffb400'], vien: 'triện' } };
  assert.equal((await put(env, { ...B({ id: 'border/khac', recipe: twin }), token: 'gio' }, 200)).id, 'border/trien');
  assert.equal((await put(env, { meta: { ...BORDER, id: 'motion/trien', kind: 'motion' } })).id, 'motion/trien'); // another kind
  const red = { put: { ...BORDER.recipe.put, mau: ['#ff0000'] } };
  assert.equal((await put(env, B({ id: 'border/do', recipe: red }), 200)).id, 'border/trien'); // mau is in adjust: another colour is the same border
  const dots = { put: { ...BORDER.recipe.put, vien: 'bi đuổi' } };
  assert.equal((await call(env, resReq(B({ recipe: dots })))).status, 409); // same id@version, other content
  assert.equal((await put(env, B({ id: 'border/bi', recipe: dots }))).id, 'border/bi');
  assert.equal((await put(env, B({ id: 'border/khoa', recipe: red, adjust: ['toc'] }))).id, 'border/khoa'); // mau not in adjust: it counts
  assert.notEqual((await put(env, { ...B({ id: 'border/anh' }), files: { 'a.png': png(8, 8) } })).hash, a.hash); // a picture it brings counts
  const keys = (n) => Array.from({ length: n }, (_, i) => 'k_' + String.fromCharCode(97 + (i / 26 | 0), 97 + (i % 26)));
  assert.equal((await put(env, B({ id: 'border/nhieu', recipe: { put: { vien: 'nhiều khoá' } }, adjust: keys(64) }))).id, 'border/nhieu'); // the factory's text has 25
  assert.equal((await call(env, resReq(B({ adjust: keys(65) })))).status, 400);
  await put(env, I({}));
  assert.equal((await put(env, I({ id: 'image/khac' }), 200)).id, 'image/pho-bo');
});

test('resources: q, filters, facets, since, pages, template scope', async () => {
  const { env } = makeEnv();
  await put(env);
  await put(env, F({ id: 'font/anton', name: 'Anton', alias: [], class: 'sans', tones: ['manh-me'], roles: ['tieu-de', 'con-so'], industries: ['ban-le'], tags: ['hep'], pairs: [], width: 'hep', use: 'Hợp câu hô, giá sốc và Đêm hội.' }));
  await put(env, F({ id: 'font/be-vietnam-pro', name: 'be Vietnam Pro', alias: ['BeVietnam'], class: 'sans', tones: ['hien-dai', 'toi-gian'], roles: ['cau-phu'], industries: [], tags: ['viet-nam'], pairs: [] }));
  await put(env, { ...B({}), token: 'gio' });
  await put(env, B({ id: 'border/rieng', scope: 'template', recipe: { put: { vien: 'riêng' } } }));
  const get = async (q) => body(await call(env, '/v1/resources' + q)), ids = async (q) => (await get(q)).items.map((f) => f.id.split('/')[1]);
  assert.deepEqual(await ids(''), ['anton', 'be-vietnam-pro', 'playfair-display', 'trien']); // by name, without case
  for (const [q, want] of [['kind=border', ['trien']], ['kind=font&class=serif', ['playfair-display']], ['class=serif,sans', ['anton', 'be-vietnam-pro', 'playfair-display']], ['tone=manh-me,co-dien', ['anton', 'playfair-display', 'trien']],
    ['role=cau-phu,con-so', ['anton', 'be-vietnam-pro']], ['industry=ban-le', ['anton']], ['width=hep', ['anton']], ['class=sans&tone=toi-gian', ['be-vietnam-pro']], ['kind=nope', []], ['publisher=gio-mua-ha', ['trien']],
    ['q=' + encodeURIComponent('nghiêm'), []], ['q=' + encodeURIComponent('TINH TẾ có chân'), ['playfair-display']], ['q=dem+hoi', ['anton']], ['q=bevietnam', ['be-vietnam-pro']],
    ['q=play', ['playfair-display']], ['q=vien+xua', ['trien']], ['q=%22%27*', ['anton', 'be-vietnam-pro', 'playfair-display', 'trien']]]) assert.deepEqual(await ids('?' + q), want, q);
  const f = await get('?kind=font&class=sans');
  assert.deepEqual(f.facets, { kinds: { font: 2 }, tones: { 'manh-me': 1, 'hien-dai': 1, 'toi-gian': 1 }, industries: { 'ban-le': 1 }, classes: { serif: 1, sans: 2 },
    roles: { 'tieu-de': 1, 'con-so': 1, 'cau-phu': 1 }, widths: { hep: 1, vua: 1 } });
  assert.deepEqual((await get('')).facets.kinds, { font: 3, border: 1 });
  assert.deepEqual([f.total, f.page, f.per, f.items[0].key, f.items[0].styles.length], [2, 1, 48, 'Anton', 2]);
  const b = (await get('?kind=border')).items[0];
  assert.deepEqual([b.recipe, b.adjust, b.colors, b.preview], [undefined, ['mau', 'toc'], 1, BASE + '/f/r/border/trien/1.0.0/preview.webp']);
  const p2 = await get('?per=2&page=2');
  assert.deepEqual([p2.total, p2.page, p2.per, p2.items.length], [4, 2, 2, 2]);
  assert.equal((await get('?per=9999')).per, 500);
  assert.equal((await body(await call(env, '/v1/resource/border/rieng'))).scope, 'template');
  env.DB.prepare("UPDATE resources SET created = '2026-01-01T00:00:00.000Z' WHERE id <> 'border/trien'").run();
  assert.deepEqual(await ids('?since=2026-01-01T00:00:00Z'), ['trien']);
  assert.equal((await call(env, '/v1/resources?since=x')).status, 400);
});

const gz = async (req) => new Request(req.url, { method: 'POST', duplex: 'half', body: req.body.pipeThrough(new CompressionStream('gzip')),
  headers: { Authorization: req.headers.get('Authorization'), 'Content-Type': req.headers.get('Content-Type'), 'Content-Encoding': 'gzip' } });
test('resources: many in one request, gzipped bodies, newest first', async () => {
  const { env } = makeEnv(), one = (o) => B(o).meta;
  const batch = (metas, { token = TOKEN, more = {} } = {}) => {
    const fd = new FormData();
    fd.set('items', typeof metas === 'string' ? metas : JSON.stringify(metas));
    if (Array.isArray(metas)) metas.forEach((m, i) => Object.entries(resFiles(m)).forEach(([k, v]) => fd.set(i + '/' + k, new Blob([v]), k)));
    for (const [k, v] of Object.entries(more)) fd.set(k, new Blob([v]), k);
    return new Request(BASE + '/v1/resources/batch', { method: 'POST', body: fd, headers: { Authorization: 'Bearer ' + token } });
  };
  const send = async (req, want = 200) => { const r = await call(env, req), b = await body(r); assert.equal(r.status, want, JSON.stringify(b)); return b.items || b.error; };
  await put(env, { ...B({}), token: 'gio' });
  const la = one({ id: 'border/la', name: 'Viền lá', recipe: { put: { vien: 'lá' } } });
  const got = await send(await gz(batch([la, { ...la, id: 'border/la-hai' }, one({ id: 'border/x', name: '' }), one({ recipe: { put: { vien: 'khác' } } }), FONT])));
  assert.deepEqual(got.slice(0, 2), [{ id: 'border/la', version: '1.0.0' }, { id: 'border/la', version: '1.0.0' }]); // the same thing twice is one resource
  assert.ok(got[2].error.startsWith('name:'));
  assert.match(got[3].id, /^border\/trien-\d{3}$/); // border/trien is another publisher's
  assert.deepEqual(got[4], { id: 'font/playfair-display', version: '1.0.0' });
  assert.equal((await body(await call(env, '/v1/resource/' + got[3].id))).publisher.id, 'lumix');
  assert.deepEqual(await send(batch([la])), [{ id: 'border/la', version: '1.0.0' }]); // sent again after a lost answer
  for (const [req, want] of [[batch('{bad'), 'items: '], [batch([]), 'items: '], [batch(Array(41).fill(la)), 'items: '], [batch([la], { more: { '1/preview.webp': webp() } }), '1/preview.webp: name files']]) assert.ok((await send(req, 400)).startsWith(want), want);
  assert.equal((await call(env, batch([la], { token: 'nope' }))).status, 401);
  const r = await call(env, await gz(pushReq({ meta: { ...META, slug: 'nen' } })));
  assert.equal(r.status, 201, JSON.stringify(await body(r)));
  env.DB.prepare("UPDATE resources SET created = '2099-01-01T00:00:00.000Z' WHERE id = 'border/trien'").run();
  assert.equal((await body(await call(env, '/v1/resources?sort=new'))).items[0].id, 'border/trien');
  assert.equal((await call({ ...env, FROZEN: '1' }, batch([la]))).status, 503);
  assert.equal((await call({ ...env, FROZEN: '1' }, '/v1/resources')).status, 200);
});

test('scene file: LPSQ header', () => {
  const seq = (n = 3, ver = 1, size = 4000) => { const b = new Uint8Array(4000), d = new DataView(b.buffer); b.set(TXT('LPSQ')); d.setUint16(4, ver, true); d.setUint16(6, n, true); d.setUint32(8, size, true); return b.buffer; };
  assert.equal(checkLpdp(seq()), null);
  for (const b of [seq(1), seq(65), seq(3, 2), seq(3, 1, 4004), TXT('LPSQ').buffer]) assert.match(checkLpdp(b), /bad LPSQ header/);
});

test('sync: all of it, then only what is new, cut answers go on', async () => {
  const { env } = makeEnv();
  await put(env); await put(env, B({ id: 'border/rieng', scope: 'template', recipe: { put: { vien: 'riêng' } } })); await put(env, F({ version: '1.1.0', use: 'Hợp spa, thời trang ở cỡ lớn.' }));
  assert.equal((await call(env, pushReq({ meta: { ...META, slug: 'mot' } }))).status, 201);
  const get = async (q = '') => body(await call(env, '/v1/sync' + q)), ids = (a) => a.resources.map((r) => r.id + '@' + r.version);
  const all = await get();
  assert.deepEqual([all.more, all.counts, ids(all).sort(), all.templates.map((t) => t.slug)], [false, { resources: 2, templates: 1 }, ['border/rieng@1.0.0', 'font/playfair-display@1.1.0'], ['mot']]);
  for (const r of all.resources) assert.deepEqual(r, await body(await call(env, '/v1/resource/' + r.id)));
  const { updated, ...t } = all.templates[0];
  assert.ok(updated); assert.deepEqual(t, await body(await call(env, '/v1/t/mot')));
  assert.ok(all.now < new Date().toISOString());
  env.DB.prepare("UPDATE resources SET created = '2026-01-01T00:00:00.000Z' WHERE id <> 'border/rieng'").run(); env.DB.prepare("UPDATE templates SET updated = '2026-01-01T00:00:00.000Z'").run();
  const later = await get('?since=2026-02-01T00:00:00Z');
  assert.deepEqual([ids(later), later.templates, later.counts], [['border/rieng@1.0.0'], [], all.counts]);
  assert.equal((await call(env, '/v1/sync?since=x')).status, 400);
  // 1005 more: the first answer is cut at 1000 and its cursor leads to the rest
  const add = env.DB.prepare("INSERT INTO resources (id, version, kind, latest, scope, publisher, name, hash, meta, recipe, files, created) SELECT ?, version, kind, latest, scope, publisher, name, ?, meta, recipe, files, ? FROM resources WHERE id = 'border/rieng'");
  for (let i = 0; i < 1005; i++) await add.bind('border/n' + i, 'h' + i, new Date(Date.UTC(2026, 2, 1, 0, 0, i)).toISOString()).run();
  const a = await get(), b = await get('?since=' + a.now);
  assert.deepEqual([a.more, a.resources.length, b.more], [true, 1000, false]);
  assert.equal(new Set([...a.resources, ...b.resources].map((r) => r.hash)).size, 1007);
});

test('delete: own things only, a used resource stays, files nobody holds go, copies hear of it, old addresses never come back', async () => {
  const { env, db } = makeEnv(), n = (t) => db.prepare('SELECT count(*) AS n FROM ' + t).get().n;
  const del = (b, token = TOKEN) => call(env, new Request(BASE + '/v1/delete', { method: 'POST', headers: token ? { Authorization: 'Bearer ' + token } : {}, body: typeof b === 'string' ? b : JSON.stringify(b) }));
  await put(env); await put(env, B({}));
  const border = 'border/trien', uses = [border + '@1.0.0'];
  for (const slug of ['mot', 'hai']) assert.equal((await call(env, pushReq({ meta: { ...META, slug, uses } }))).status, 201);
  assert.equal((await del({ templates: ['mot'] }, '')).status, 401);
  for (const b of ['x', { templates: 'mot' }, { templates: ['../x'] }, { resources: ['mot'] }, { resources: Array(101).fill(border) }]) assert.equal((await del(b)).status, 400);
  assert.deepEqual(await body(await del({ templates: ['mot', 'khong-co'], resources: [border] }, 'gio')), { templates: [], resources: [], kept: [{ id: 'mot', error: 'belongs to publisher lumix' }, { id: 'khong-co', error: 'not found' }, { id: border, error: 'belongs to publisher lumix' }] });
  assert.deepEqual([n('templates'), n('resources'), n('gone')], [2, 2, 0]);
  const t0 = new Date(Date.now() - 1000).toISOString(), blobs = n('blobs');
  assert.deepEqual(await body(await del({ templates: ['mot'], resources: [border] })), { templates: ['mot'], resources: [], kept: [{ id: border, error: 'used by templates', templates: ['hai'] }] });
  assert.equal(n('blobs'), blobs); // 'hai' holds the same contents
  for (const p of ['/v1/t/mot', '/f/mot/1.0.0/scene.pdp']) assert.equal((await call(env, p)).status, 404);
  assert.equal((await call(env, '/f/hai/1.0.0/scene.pdp')).status, 200);
  assert.deepEqual((await body(await call(env, '/v1/search'))).items.map((t) => t.slug), ['hai']);
  assert.deepEqual(await body(await del({ templates: ['hai'], resources: [border] })), { templates: ['hai'], resources: [border], kept: [] });
  assert.deepEqual([n('templates'), n('templates_fts'), n('versions'), n('uses'), n('resources')], [0, 0, 0, 0, 1]);
  assert.ok(n('blobs') > 0 && n('blobs') < blobs && n('blobs') === env.FILES.m.size); // the font's own files are left
  const s = await body(await call(env, '/v1/sync?since=' + t0));
  assert.deepEqual([s.gone, s.counts, (await body(await call(env, '/v1/sync'))).gone], [[border, 'hai', 'mot'].sort(), { resources: 1, templates: 0 }, []]);
  // back under its old name: only after the last version, and then no longer gone
  await put(env, B({}), 409);
  await put(env, B({ version: '1.0.1' }));
  assert.equal((await call(env, pushReq({ meta: { ...META, slug: 'mot', version: '1.0.0' } }))).status, 409);
  assert.equal((await call(env, pushReq({ meta: { ...META, slug: 'mot', version: '1.0.1' } }))).status, 201);
  assert.deepEqual((await body(await call(env, '/v1/sync?since=' + t0))).gone, ['hai']);
  assert.equal((await call({ ...env, FROZEN: '1' }, new Request(BASE + '/v1/delete', { method: 'POST' }))).status, 503);
});

test('templates: compose.json, meta.uses, entry, search?uses=, used', async () => {
  const { env } = makeEnv();
  await put(env);
  await put(env, B({}));
  await put(env, B({ version: '1.1.0' }));
  const USES = ['border/trien@1.0.0', 'font/playfair-display@1.0.0'], compose = (o) => ({ files: { 'compose.json': TXT(typeof o === 'string' ? o : JSON.stringify(o)) } });
  const GOOD = { slides: [{ puts: [{ mon: USES[0], rect: '0,0,9,9' }, { chu: 'Xin chào', phong: 'PlayfairDisplay-900i' }] }] };
  for (const [req, want] of [
    ...[undefined, 'x', [USES[0], USES[0]], ['border/trien'], ['trien@1.0.0'], ['border/trien@1.0.0@x'], Array.from({ length: 129 }, (_, i) => 'border/a' + i + '@1.0.0')].map((uses) => [M({ uses }), 'H.uses: 0..128']),
    [M({ uses: ['border/trien@9.0.0'] }), 'H.uses: no resource border/trien@9.0.0'], [M({ fonts: [] }), 'E.fonts'],
    [{ omit: ['compose.json'] }, 'H.compose.json: required'], [compose('{bad'), 'H.compose.json: invalid JSON'], [compose('[]'), 'H.compose.json: object'],
    [compose(' '.repeat(256 * 1024) + '{}'), 'H.compose.json: larger'], [compose(GOOD), 'H.compose.json: mon "border/trien@1.0.0" is not in meta.uses'],
    ...[{ a: [{ svg: '<svg/>' }] }, { khoi: { a: '<block/>' } }, { tao: [] }, { tranh_o: {} }].map((o) => [compose(o), 'H.compose.json: ']),
  ]) {
    const r = await call(env, pushReq(req)), e = (await body(r)).error;
    assert.equal(r.status, 400, want);
    assert.ok(e.startsWith(want), want + ' <- ' + e);
  }
  const r = await call(env, pushReq({ ...M({ uses: USES }), ...compose(GOOD) }));
  assert.equal(r.status, 201, JSON.stringify(await r.clone().json()));
  await call(env, pushReq(M({ slug: 'plain' })));
  const t = await body(await call(env, '/v1/t/demo-tet'));
  assert.deepEqual(t.uses, [{ id: 'border/trien', version: '1.0.0', kind: 'border', name: 'Viền triện', preview: BASE + '/f/r/border/trien/1.0.0/preview.webp' },
    { id: 'font/playfair-display', version: '1.0.0', kind: 'font', name: 'Playfair Display', preview: BASE + '/f/r/font/playfair-display/1.0.0/preview.png' }]);
  assert.deepEqual((await body(await call(env, '/v1/t/plain'))).uses, []);
  const c = await call(env, '/f/demo-tet/1.0.0/compose.json');
  assert.deepEqual([c.headers.get('Content-Type'), await c.json()], ['application/json; charset=utf-8', GOOD]);
  const slugs = async (q) => (await body(await call(env, '/v1/search' + q))).items.map((i) => i.slug).sort(), used = async () => (await body(await call(env, '/v1/resource/border/trien'))).used;
  assert.deepEqual([await slugs('?uses=border/trien'), await slugs('?uses=border/nope'), await used()], [['demo-tet'], [], 1]);
  assert.equal((await call(env, pushReq(M({ version: '2.0.0' })))).status, 201); // the latest version decides
  assert.deepEqual([await slugs('?uses=border/trien'), await used()], [[], 0]);
});

test('assets: kept once by content, only the missing ones are sent', async () => {
  const { env } = makeEnv();
  const a = bytes(10, 'one'), b = bytes(20, 'two'), of = (v) => ({ sha256: sha(v), bytes: v.byteLength });
  const check = async (o) => call(env, new Request(BASE + '/v1/blobs/check', { method: 'POST', body: typeof o === 'string' ? o : JSON.stringify(o) }));
  assert.equal((await call(env, pushReq({ ...M({ slug: 'mot' }), files: { 'assets/a.bin': a } }))).status, 201);
  assert.deepEqual(await body(await check({ sha256: [sha(a), sha(b), sha(b)] })), { missing: [sha(b)] });
  for (const o of ['{', {}, { sha256: ['x'] }, { sha256: Array(1001).fill(sha(a)) }]) assert.equal((await check(o)).status, 400);
  const n = env.FILES.m.size, both = { 'assets/x/a.bin': of(a), 'assets/b.bin': of(b), 'assets/b2.bin': of(b) };
  for (const [o, want] of [[{ assets: both }, 'F.assets/b.bin: not in the store'], [{ assets: { 'assets/a.bin': { ...of(a), bytes: 9 } } }, 'F.assets/a.bin: not in the store'],
    [{ assets: { 'assets/a.bin': of(b) }, files: { 'assets/a.bin': a } }, 'F.assets/a.bin: sha256 or bytes differ'], [{ assets: {}, files: { 'assets/a.bin': a } }, 'F.assets/a.bin: not listed'],
    [{ assets: { 'assets/a.bin': { sha256: 'x', bytes: 1 } } }, 'F.assets/a.bin: {sha256, bytes}'], [{ assets: '[]' }, 'F.assets: JSON'], [{ assets: '{' }, 'F.assets: JSON']]) {
    const e = (await body(await call(env, pushReq({ ...M({ slug: 'hai' }), ...o })))).error;
    assert.ok(e?.startsWith(want), want + ' <- ' + e);
  }
  assert.equal(env.FILES.m.size, n);
  const r = await call(env, pushReq({ ...M({ slug: 'hai' }), assets: both, files: { 'assets/b.bin': b } }));
  assert.equal(r.status, 201, JSON.stringify(await r.clone().json()));
  assert.equal(env.FILES.m.size, n + 1); // the scene files of the two templates are the same contents too
  for (const [f, v] of [['x/a.bin', a], ['b.bin', b], ['b2.bin', b]]) assert.deepEqual(new Uint8Array(await (await call(env, '/f/hai/1.0.0/assets/' + f)).arrayBuffer()), v);
});

test('migrations/0004 and later: twice, same tables as schema.sql', () => {
  const db = new DatabaseSync(':memory:'), fresh = new DatabaseSync(':memory:');
  db.exec(SCHEMA.slice(0, SCHEMA.indexOf('-- 0004')));
  for (const f of ['0004_resources.sql', '0005_gone.sql']) for (let i = 0; i < 2; i++) db.exec(readFileSync(join(HERE, '..', 'migrations', f), 'utf8'));
  fresh.exec(SCHEMA);
  const all = (d) => d.prepare('SELECT type, name, sql FROM sqlite_schema ORDER BY name').all();
  assert.deepEqual(all(db), all(fresh));
});

test('RESOURCES.md and FONTS.md list the same kinds, classes, tones, roles and widths as the Worker', () => {
  const md = (f) => readFileSync(join(HERE, '..', '..', f), 'utf8');
  for (const c of RES_KINDS) assert.ok(md('RESOURCES.md').includes('`' + c + '`'), c);
  for (const c of [...Object.keys(FONT_CLASSES), ...Object.keys(RES_TONES), ...FONT_ROLES, ...FONT_WIDTHS]) assert.ok(md('FONTS.md').includes('`' + c + '`'), c);
});

test('lists: one D1 read per 10 minutes, an old list when D1 fails, a cursor always asks D1', async () => {
  const kept = new Map(), jobs = [], ctx = { waitUntil: (p) => jobs.push(p) }, now = Date.now;
  globalThis.caches = { default: { match: async (k) => kept.get(k.url)?.clone(), put: async (k, r) => { kept.set(k.url, r); } } };
  try {
    const { env } = makeEnv(), prepare = env.DB.prepare; let reads = 0, down = false;
    env.DB.prepare = (sql) => { reads++; if (down) throw new Error('D1 daily limit'); return prepare(sql); };
    const get = async (p) => { const r = await worker.fetch(new Request(BASE + p), env, ctx); await Promise.all(jobs.splice(0)); return r; };
    for (const p of ['/v1/resources?per=5&page=1', '/v1/search?q=a', '/v1/sync']) {
      down = false; Date.now = now;
      const a = await get(p), text = await a.text(), n = reads;
      assert.deepEqual([a.status, a.headers.get('Cache-Control'), a.headers.get('Access-Control-Allow-Origin')], [200, 'no-cache', '*'], p);
      assert.equal(await (await get(p)).text(), text); assert.equal(reads, n, p);
      Date.now = () => now() + 601e3; down = true;
      const old = await get(p); assert.deepEqual([old.status, await old.text()], [200, text], p); assert.ok(reads > n, p);
      down = false; assert.equal((await get(p)).status, 200);
    }
    Date.now = now; const n = reads; await get('/v1/resources?page=1&per=5'); assert.equal(reads, n);
    for (let i = 1; i < 3; i++) { const m = reads; await get('/v1/sync?since=2026-01-01'); assert.ok(reads > m); }
    down = true; assert.equal((await get('/v1/resources?kind=font')).status, 500);
  } finally { Date.now = now; delete globalThis.caches; }
});
