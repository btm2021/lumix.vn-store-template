// node --test worker/test  (Node >= 22.13 for node:sqlite). The Worker talks to a real lumix-storedb over HTTP on 127.0.0.1; sign-in, R2 and the edge cache are fakes.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { gunzipSync } from 'node:zlib';
import { createServer } from 'node:http';
import worker, { checkLpdp, FONT_ROLES, FONT_WIDTHS } from '../src/index.js';
import { INDUSTRIES, SECTION_TITLES, FONT_CLASSES, RES_KINDS, RES_TONES, d1, read } from '../src/read.js';
import { DatabaseSync } from 'node:sqlite';
import { openDb, serve } from '../../server/main.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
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
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  if (url.startsWith('http://127.0.0.1:')) return realFetch(url, init);
  const { headers } = init;
  assert.equal(url, AUTH.AUTH_URL + '/auth/v1/user');
  assert.equal(headers.apikey, AUTH.AUTH_KEY);
  const u = USERS[headers.Authorization.slice(7)] ?? 401;
  if (u instanceof Error) throw u;
  return typeof u === 'number' ? new Response('{}', { status: u }) : Response.json(u);
};
const BASE = 'https://store.lumix.vn';

function mockR2() {
  const m = new Map();
  return {
    m,
    put: async (k, v, opts) => { m.set(k, { buf: new Uint8Array(await new Response(v).arrayBuffer()), opts }); },
    delete: async (ks) => { for (const k of ks) m.delete(k); },
    get: async (k) => (m.has(k) ? { body: m.get(k).buf, httpEtag: '"e"' } : null),
  };
}

// The edge cache: forgets everything unless a test turns it on.
const edgeCache = { on: false, m: new Map(),
  match: async (k) => edgeCache.on ? edgeCache.m.get(k)?.clone() : undefined, delete: async (k) => edgeCache.m.delete(k),
  put: async (k, r) => { const b = r.body && await r.arrayBuffer(); if (edgeCache.on) edgeCache.m.set(k, new Response(b, r)); } };
globalThis.caches = { default: edgeCache };
const jobs = [], CTX = { waitUntil: (p) => jobs.push(p) };

const KEY = 'k'.repeat(40), TMP = mkdtempSync(join(tmpdir(), 'storedb-')), open = [];
after(() => { for (const s of open) s.close(); rmSync(TMP, { recursive: true }); });
async function makeEnv() {
  const file = join(TMP, open.length + '.db'), s = await serve({ file, key: KEY });
  open.push(s);
  return { s, db: s.db, file, env: { STOREDB_URL: 'http://127.0.0.1:' + s.port, STOREDB_KEY: KEY, FILES: mockR2(), BACKUP: mockR2(), ...AUTH } };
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

const call = async (env, req) => { const r = await worker.fetch(typeof req === 'string' ? new Request(BASE + req) : req, env, CTX); await Promise.all(jobs.splice(0)); return r; };
const B_ = (data) => 'https://store-cdn.lumix.vn/blob/' + sha(data); // files come straight from R2 (contract section 5)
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
    const { env } = await makeEnv();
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
  const { env } = await makeEnv();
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
  const { env } = await makeEnv();
  let r = await call(env, pushReq());
  assert.equal(r.status, 201);
  let e = await body(r);
  assert.equal(e.version, '1.0.0');
  assert.equal(e.files['scene.pdp'].bytes, 256);
  assert.match(e.files['scene.pdp'].sha256, /^[0-9a-f]{64}$/);
  assert.equal(e.files['scene.pdp'].url, B_(pdp(), 'scene.pdp'));
  assert.equal(e.about, META.about);
  assert.equal(e.industry, 'le-tet');
  assert.deepEqual(e.sections, SECTIONS);
  assert.deepEqual(e.scenes, META.scenes.map((s, i) => { const u = B_(png(768, 256, i), 'scene-' + (i + 1) + '.png'); return { ...s, image: u, images: { ngang: u } }; }));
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
  const two = (await body(r)).rev;
  r = await call(env, pushReq(M({ version: '1.5.0', title: 'Older' })));
  assert.equal(r.status, 201);
  assert.ok((await body(r)).rev > two); // the list of versions is part of /v1/t: kept answers must go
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
  assert.equal(e.scenes[5].image, B_(png(768, 256, 5), 'scene-6.png'));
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
  assert.equal(it.cover, B_(png(), 'scene-1.png'));
  assert.deepEqual(it.images, [1, 2].map((i) => B_(png(768, 256, i - 1), 'scene-' + i + '.png')));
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
  assert.equal(s.items[0].cover, B_(png(), 'scene-1.png'));
  assert.equal(s.items[0].images.length, 4);
  assert.deepEqual([s.items[0].scenes_n, s.items[0].loop_ms], [6, 30000]);

  const root = await body(await call(env, '/v1'));
  assert.deepEqual(root.industries, INDUSTRIES);
  assert.deepEqual(root.sections, SECTION_TITLES);
  assert.equal(INDUSTRIES.length, 14);
});

test('assets: push, files in /v1/t, /f/.../assets/..., limits that pass, absent assets', async () => {
  const { env } = await makeEnv();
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
    assert.equal(f.url, B_(v, k.split('/').pop()));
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
  assert.ok((await body(await call(env, '/v1'))).api.includes('/f/<slug>/<version>/assets/<path>'));

  // limits that pass: 40 files (cap is now 480, see the contract 2 test), 3 dirs deep, 3 x 2 MiB
  r = await call(env, pushReq({ ...M({ slug: 'many' }), files: Object.fromEntries(Array.from({ length: 40 }, (_, i) => ['assets/a/b/c/f' + i + '.bin', bytes(1)])) }));
  assert.equal(r.status, 201, JSON.stringify(await r.clone().json()));
  r = await call(env, pushReq({ ...M({ slug: 'big' }), files: Object.fromEntries([0, 1, 2].map((i) => ['assets/b' + i + '.bin', bytes(2 * MiB)])) }));
  assert.equal(r.status, 201, JSON.stringify(await r.clone().json()));
});

test('publishers: from the account, list, get, push ownership, search filter, verified', async () => {
  const { env } = await makeEnv();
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
    const { env } = await makeEnv();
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
  const { env } = await makeEnv();
  const e = await body(await call(env, pushReq()));
  const OLD_ENTRY = ['slug', 'version', 'title', 'description', 'industry', 'tags', 'about', 'scenes', 'sections', 'specs', 'publisher', 'verified', 'created', 'versions', 'files'];
  for (const k of OLD_ENTRY) assert.ok(k in e, k);
  for (const k of ['layouts', 'dict_industry', 'also_for', 'style', 'purpose', 'tone', 'description_yaml']) assert.ok(k in e, k);
  assert.deepEqual(Object.keys(e.scenes[0]).sort(), ['body', 'image', 'images', 'ms', 'title']);
  assert.deepEqual(e.layouts, { ngang: { w: 192, h: 64 } });
  assert.deepEqual([e.dict_industry, e.also_for, e.style, e.purpose, e.tone, e.description_yaml], ['', [], '', '', '', '']);
  assert.deepEqual(e.scenes[1].images, { ngang: B_(png(768, 256, 1), 'scene-2.png') });
  assert.deepEqual(e.specs, { size: '2x3', w: 192, h: 64, scenes: 2, loop_ms: 10000, pdp_bytes: 256, dpv_bytes: 0, runtime: 'flux-1.8.4', compiler: 'abc1234' });
  const it = (await body(await call(env, '/v1/search'))).items[0];
  const OLD_ITEM = ['slug', 'version', 'title', 'description', 'industry', 'tags', 'size', 'w', 'h', 'publisher', 'cover', 'images', 'scenes_n', 'loop_ms', 'created'];
  for (const k of OLD_ITEM) assert.ok(k in it, k);
  assert.deepEqual([it.layouts, it.dict_industry, it.style], [['ngang'], '', '']);
  const root = await body(await call(env, '/v1'));
  for (const k of ['service', 'runtime', 'templates', 'publishers', 'industries', 'sections', 'rules', 'api']) assert.ok(k in root, k);
  assert.equal(root.contract, 2);
  assert.deepEqual(root.layouts, ['ngang', 'vuong', 'doc']);
  assert.deepEqual(root.purposes, ['gioi-thieu', 'khuyen-mai', 'bang-gia', 'thong-bao', 'su-kien', 'dat-lich']);
  assert.deepEqual(root.tones, ['than-mat', 'trang-trong', 'manh', 'vui']);
});

test('three layouts: push, GET, files, content types, images map', async () => {
  const { env } = await makeEnv();
  const r = await call(env, push3({ files: { 'idea.yaml': IDEA, 'assets/img/a.jpg': bytes(100, [0xff, 0xd8, 0xff, 0xe0]) } }));
  assert.equal(r.status, 201, JSON.stringify(await r.clone().json()));
  const e = await body(r);
  assert.deepEqual(e.layouts, L3);
  assert.deepEqual([e.dict_industry, e.also_for, e.style, e.purpose, e.tone], ['ca-phe', ['nha-hang', 'banh-ngot'], 'neon-street', 'khuyen-mai', 'vui']);
  assert.equal(e.description_yaml, '\n' + DESC); // verbatim, first block only
  const sent = { ...IMGS(2), ...F3(), 'idea.yaml': IDEA, 'assets/img/a.jpg': bytes(100, [0xff, 0xd8, 0xff, 0xe0]) }, u = (f) => B_(sent[f], f.split('/').pop());
  assert.deepEqual(e.scenes[1].images, { ngang: u('scene-2.png'), vuong: u('scene-vuong-2.png'), doc: u('scene-doc-2.png') });
  assert.equal(e.scenes[1].image, u('scene-2.png'));
  for (const f of ['vuong.dom', 'vuong.pdp', 'vuong.dpv', 'doc.dom', 'doc.pdp', 'doc.dpv', 'scene-vuong-1.png', 'scene-doc-2.png', 'idea.yaml', 'assets/img/a.jpg'])
    assert.equal(e.files[f].url, u(f), f);
  assert.equal(e.files['idea.yaml'].bytes, IDEA.length);
  assert.deepEqual(e.specs, { size: '2x3', w: 192, h: 64, scenes: 2, loop_ms: 10000, pdp_bytes: 256, dpv_bytes: 0, runtime: 'flux-1.8.4', compiler: 'abc1234' });
  assert.deepEqual({ rev: e.rev, ...await body(await call(env, '/v1/t/cafe-ba@1.0.0')) }, e);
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
  const { env } = await makeEnv();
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
  const { env } = await makeEnv();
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
  const { env } = await makeEnv();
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
    const { env } = await makeEnv();
    for (const [req, want, prefix] of cases) {
      const r = await call(env, req), e = (await r.json()).error;
      assert.equal(r.status, want, prefix + ' <- ' + e);
      if (prefix) assert.ok(e.startsWith(prefix), prefix + ' <- ' + e);
    }
    assert.equal(env.FILES.m.size, name === 'auth' ? 4 : 0);
  });
}

test('font: push, get, files, versions, alias', async () => {
  const { env } = await makeEnv();
  const f = await put(env), url = BASE + '/f/r/font/playfair-display/1.0.0/', at = (n) => B_(resFiles(FONT)[n], n);
  assert.deepEqual(Object.keys(f).sort(), ['created', 'files', 'hash', 'key', 'preview', 'publisher', 'rev', 'scope', 'used', 'versions', ...Object.keys(FONT)].sort());
  assert.deepEqual([f.key, f.scope, f.used, f.publisher, f.preview], ['PlayfairDisplay', 'shared', 0, { id: 'lumix', name: 'Lumix' }, at('preview.png')]);
  const { sha256, ...s } = f.styles[1];
  assert.equal(sha256, sha(resFiles(FONT)[P9]));
  assert.deepEqual(s, { style: '900i', weight: 900, italic: true, name: 'PlayfairDisplay-900i', file: P9, bytes: 64, cap: 0.7, advance: 1, stem: 0.03, min_px: 34, url: at(P9) });
  assert.equal(f.styles[0].min_px, 10);
  assert.deepEqual(f.files.map((x) => [x.path, x.url]), ['PlayfairDisplay-700.ttf', P9, 'preview.png', 'LICENSE.txt'].map((n) => [n, at(n)]));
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
  const { env } = await makeEnv();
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
  const { env, db } = await makeEnv();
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
  assert.deepEqual([b.recipe, b.adjust, b.colors, b.preview], [undefined, ['mau', 'toc'], 1, B_(webp(), 'preview.webp')]);
  const p2 = await get('?per=2&page=2');
  assert.deepEqual([p2.total, p2.page, p2.per, p2.items.length], [4, 2, 2, 2]);
  assert.equal((await get('?per=9999')).per, 500);
  assert.equal((await body(await call(env, '/v1/resource/border/rieng'))).scope, 'template');
  db.prepare("UPDATE resources SET created = '2026-01-01T00:00:00.000Z' WHERE id <> 'border/trien'").run();
  assert.deepEqual(await ids('?since=2026-01-01T00:00:00Z'), ['trien']);
  assert.equal((await call(env, '/v1/resources?since=x')).status, 400);
});

const gz = async (req) => new Request(req.url, { method: 'POST', duplex: 'half', body: req.body.pipeThrough(new CompressionStream('gzip')),
  headers: { Authorization: req.headers.get('Authorization'), 'Content-Type': req.headers.get('Content-Type'), 'Content-Encoding': 'gzip' } });
test('resources: many in one request, gzipped bodies, newest first', async () => {
  const { env, db } = await makeEnv(), one = (o) => B(o).meta;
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
  db.prepare("UPDATE resources SET created = '2099-01-01T00:00:00.000Z' WHERE id = 'border/trien'").run();
  assert.equal((await body(await call(env, '/v1/resources?sort=new'))).items[0].id, 'border/trien');
});

test('scene file: LPSQ header', () => {
  const seq = (n = 3, ver = 1, size = 4000) => { const b = new Uint8Array(4000), d = new DataView(b.buffer); b.set(TXT('LPSQ')); d.setUint16(4, ver, true); d.setUint16(6, n, true); d.setUint32(8, size, true); return b.buffer; };
  assert.equal(checkLpdp(seq()), null);
  for (const b of [seq(1), seq(65), seq(3, 2), seq(3, 1, 4004), TXT('LPSQ').buffer]) assert.match(checkLpdp(b), /bad LPSQ header/);
});

test('sync: all of it, then only what changed since a rev', async () => {
  const { env, db } = await makeEnv();
  const get = async (q = '') => body(await call(env, '/v1/sync' + q)), ids = (a) => a.resources.map((r) => r.id + '@' + r.version), rev = async () => (await body(await call(env, '/v1/rev'))).rev;
  assert.deepEqual(await get(), { rev: 0, full: true, counts: { resources: 0, templates: 0 }, resources: [], templates: [], gone: [] });
  const first = await put(env); assert.equal(first.rev, await rev());
  await put(env, B({ id: 'border/rieng', scope: 'template', recipe: { put: { vien: 'riêng' } } })); await put(env, F({ version: '1.1.0', use: 'Hợp spa, thời trang ở cỡ lớn.' }));
  const pushed = await body(await call(env, pushReq({ meta: { ...META, slug: 'mot' } }))), r0 = await rev();
  assert.equal(pushed.rev, r0);
  const all = await get();
  assert.deepEqual([all.rev, all.full, all.counts, ids(all), all.templates.map((t) => t.slug), all.gone], [r0, true, { resources: 2, templates: 1 }, ['border/rieng@1.0.0', 'font/playfair-display@1.1.0'], ['mot'], []]);
  for (const r of all.resources) assert.deepEqual(r, await body(await call(env, '/v1/resource/' + r.id)));
  // a template = /v1/t/<slug> without description_yaml, updated, and what else a line of /v1/search has; for a key both have (created, layouts) /v1/t decides
  const line = (await body(await call(env, '/v1/search'))).items[0], { description_yaml, ...one } = await body(await call(env, '/v1/t/mot'));
  assert.equal(description_yaml, '');
  assert.deepEqual(all.templates[0], { ...line, ...one, updated: db.prepare('SELECT updated FROM templates').get().updated });
  assert.deepEqual([await get('?rev=0'), await get('?rev=' + (r0 + 1))], [all, all]); // a rev the store never reached
  assert.deepEqual(await get('?rev=' + r0), { rev: r0, full: false, counts: all.counts, resources: [], templates: [], gone: [] });
  for (const q of ['x', '-1', '1.5']) assert.equal((await call(env, '/v1/sync?rev=' + q)).status, 400);
  // the same thing pushed again changes nothing; a new version, a deletion and a publisher's new name do
  await put(env, B({ id: 'border/khac', recipe: { put: { vien: 'riêng' } } }), 200); assert.equal(await rev(), r0);
  await put(env, B({ id: 'border/moi', recipe: { put: { vien: 'mới' } } }));
  let d = await get('?rev=' + r0); assert.deepEqual([d.full, ids(d), d.templates, d.gone, d.counts], [false, ['border/moi@1.0.0'], [], [], { resources: 3, templates: 1 }]);
  await call(env, new Request(BASE + '/v1/delete', { method: 'POST', headers: { Authorization: 'Bearer ' + TOKEN }, body: JSON.stringify({ templates: ['mot'], resources: ['border/moi'] }) }));
  d = await get('?rev=' + r0); assert.deepEqual([ids(d), d.templates, d.gone, d.counts], [[], [], ['border/moi', 'mot'], { resources: 2, templates: 0 }]);
  USERS.tmp = may({ id: 'lumix', name: 'Lumix Mới' });
  await put(env, { ...B({ id: 'border/moi', version: '1.0.1' }), token: 'tmp' });
  const d2 = await get('?rev=' + d.rev); assert.deepEqual([ids(d2), d2.resources.map((r) => r.publisher.name), d2.gone], [['border/moi@1.0.1', 'border/rieng@1.0.0', 'font/playfair-display@1.1.0'], Array(3).fill('Lumix Mới'), []]);
  // one row a thing, rev only grows
  assert.equal(db.prepare('SELECT count(*) AS n FROM changes').get().n, 4);
  // more than a page of each
  const add = db.prepare("INSERT INTO resources (id, version, kind, latest, scope, publisher, name, hash, meta, recipe, files, created) SELECT ?, version, kind, latest, scope, publisher, name, ?, meta, recipe, files, created FROM resources WHERE id = 'border/rieng'");
  for (let i = 0; i < 1005; i++) add.run('border/n' + i, 'h' + i);
  const a = await get(), b = await get('?rev=' + d2.rev);
  assert.deepEqual([a.full, new Set(a.resources.map((r) => r.hash)).size, b.full, b.resources.length, b.rev], [true, 1008, false, 1005, a.rev]);
});

test('delete: own things only, a used resource stays, files nobody holds go, copies hear of it, old addresses never come back', async () => {
  const { env, db } = await makeEnv(), rest = async (r) => { const { rev, ...o } = await r.json(); assert.equal(typeof rev, 'number'); return o; }, n = (t) => db.prepare('SELECT count(*) AS n FROM ' + t).get().n;
  const del = (b, token = TOKEN) => call(env, new Request(BASE + '/v1/delete', { method: 'POST', headers: token ? { Authorization: 'Bearer ' + token } : {}, body: typeof b === 'string' ? b : JSON.stringify(b) }));
  await put(env); await put(env, B({}));
  const border = 'border/trien', uses = [border + '@1.0.0'];
  for (const slug of ['mot', 'hai']) assert.equal((await call(env, pushReq({ meta: { ...META, slug, uses } }))).status, 201);
  assert.equal((await del({ templates: ['mot'] }, '')).status, 401);
  for (const b of ['x', { templates: 'mot' }, { templates: ['../x'] }, { resources: ['mot'] }, { resources: Array(101).fill(border) }]) assert.equal((await del(b)).status, 400);
  assert.deepEqual(await rest(await del({ templates: ['mot', 'khong-co'], resources: [border] }, 'gio')), { templates: [], resources: [], kept: [{ id: 'mot', error: 'belongs to publisher lumix' }, { id: 'khong-co', error: 'not found' }, { id: border, error: 'belongs to publisher lumix' }] });
  assert.deepEqual([n('templates'), n('resources'), n('gone')], [2, 2, 0]);
  const t0 = (await body(await call(env, '/v1/rev'))).rev, blobs = n('blobs');
  assert.deepEqual(await rest(await del({ templates: ['mot'], resources: [border] })), { templates: ['mot'], resources: [], kept: [{ id: border, error: 'used by templates', templates: ['hai'] }] });
  assert.equal(n('blobs'), blobs); // 'hai' holds the same contents
  for (const p of ['/v1/t/mot', '/f/mot/1.0.0/scene.pdp']) assert.equal((await call(env, p)).status, 404);
  assert.equal((await call(env, '/f/hai/1.0.0/scene.pdp')).status, 200);
  assert.deepEqual((await body(await call(env, '/v1/search'))).items.map((t) => t.slug), ['hai']);
  assert.deepEqual(await rest(await del({ templates: ['hai'], resources: [border] })), { templates: ['hai'], resources: [border], kept: [] });
  assert.deepEqual([n('templates'), n('templates_fts'), n('versions'), n('uses'), n('resources')], [0, 0, 0, 0, 1]);
  assert.ok(n('blobs') > 0 && n('blobs') < blobs && n('blobs') === env.FILES.m.size); // the font's own files are left
  const s = await body(await call(env, '/v1/sync?rev=' + t0));
  assert.deepEqual([s.gone, s.counts, (await body(await call(env, '/v1/sync'))).gone], [[border, 'hai', 'mot'].sort(), { resources: 1, templates: 0 }, []]);
  // back under its old name: only after the last version, and then no longer gone
  await put(env, B({}), 409);
  await put(env, B({ version: '1.0.1' }));
  assert.equal((await call(env, pushReq({ meta: { ...META, slug: 'mot', version: '1.0.0' } }))).status, 409);
  assert.equal((await call(env, pushReq({ meta: { ...META, slug: 'mot', version: '1.0.1' } }))).status, 201);
  assert.deepEqual((await body(await call(env, '/v1/sync?rev=' + t0))).gone, ['hai']);
});

test('templates: compose.json, meta.uses, entry, search?uses=, used', async () => {
  const { env } = await makeEnv();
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
  assert.deepEqual(t.uses, [{ id: 'border/trien', version: '1.0.0', kind: 'border', name: 'Viền triện', preview: B_(webp(), 'preview.webp') },
    { id: 'font/playfair-display', version: '1.0.0', kind: 'font', name: 'Playfair Display', preview: B_(resFiles(FONT)['preview.png'], 'preview.png') }]);
  assert.deepEqual((await body(await call(env, '/v1/t/plain'))).uses, []);
  const c = await call(env, '/f/demo-tet/1.0.0/compose.json');
  assert.deepEqual([c.headers.get('Content-Type'), await c.json()], ['application/json; charset=utf-8', GOOD]);
  const slugs = async (q) => (await body(await call(env, '/v1/search' + q))).items.map((i) => i.slug).sort(), used = async () => (await body(await call(env, '/v1/resource/border/trien'))).used;
  assert.deepEqual([await slugs('?uses=border/trien'), await slugs('?uses=border/nope'), await used()], [['demo-tet'], [], 1]);
  assert.equal((await call(env, pushReq(M({ version: '2.0.0' })))).status, 201); // the latest version decides
  assert.deepEqual([await slugs('?uses=border/trien'), await used()], [[], 0]);
});

test('assets: kept once by content, only the missing ones are sent', async () => {
  const { env } = await makeEnv();
  const a = bytes(10, 'one'), b = bytes(20, 'two'), of = (v) => ({ sha256: sha(v), bytes: v.byteLength });
  const check = async (o) => call(env, new Request(BASE + '/v1/blobs/check', { method: 'POST', body: typeof o === 'string' ? o : JSON.stringify(o) }));
  assert.equal((await call(env, pushReq({ ...M({ slug: 'mot' }), files: { 'assets/a.bin': a } }))).status, 201);
  assert.deepEqual((await body(await check({ sha256: [sha(a), sha(b), sha(b)] }))).missing, [sha(b)]);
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

test('RESOURCES.md and FONTS.md list the same kinds, classes, tones, roles and widths as the Worker', () => {
  const md = (f) => readFileSync(join(HERE, '..', '..', f), 'utf8');
  for (const c of RES_KINDS) assert.ok(md('RESOURCES.md').includes('`' + c + '`'), c);
  for (const c of [...Object.keys(FONT_CLASSES), ...Object.keys(RES_TONES), ...FONT_ROLES, ...FONT_WIDTHS]) assert.ok(md('FONTS.md').includes('`' + c + '`'), c);
});

test('edge cache: one question a rev, a kept answer while the VPS is away, tags', async () => {
  const { env } = await makeEnv(), now = Date.now, fetch = globalThis.fetch; let asked = [], down = false;
  globalThis.fetch = async (url, o) => { if (url.startsWith(env.STOREDB_URL)) { asked.push(url.slice(env.STOREDB_URL.length)); if (down) throw new Error('no route to the VPS'); } return fetch(url, o); };
  edgeCache.on = true; edgeCache.m.clear();
  const get = async (p, h = {}) => { asked = []; const r = await call(env, new Request(BASE + p, { headers: h })); return { status: r.status, text: await r.text(), tag: r.headers.get('ETag'), cc: r.headers.get('Cache-Control'), cors: r.headers.get('Access-Control-Allow-Origin') }; };
  try {
    assert.equal((await call(env, pushReq())).status, 201);
    const P = ['/v1/sync?rev=0', '/v1/resources?per=5&page=1', '/v1/search?q=tet', '/v1/t/demo-tet'], old = {};
    const rev = await get('/v1/rev'); assert.deepEqual([rev.status, rev.cc, rev.cors, asked], [200, 'no-cache', '*', ['/v1/rev']]);
    assert.equal(rev.tag, '"' + JSON.parse(rev.text).rev + '"');
    for (const p of P) {
      old[p] = await get(p); assert.deepEqual([old[p].status, old[p].tag, asked.length], [200, rev.tag, 1], p);
      assert.deepEqual(await get(p), old[p]); assert.deepEqual(asked, [], p);
      for (const t of [rev.tag, 'W/' + rev.tag]) { const r = await get(p, { 'If-None-Match': t }); assert.deepEqual([r.status, r.text, r.tag], [304, '', rev.tag]); }
    }
    assert.equal((await get('/v1/resources?page=1&per=5')).status, 200); assert.deepEqual(asked, []); // the order of the parameters does not matter
    Date.now = () => now() + 31e3; await get(P[0]); assert.deepEqual(asked, ['/v1/rev']); // same rev: only that question
    assert.equal((await call(env, pushReq(M({ slug: 'hai' })))).status, 201); // the publisher's location sees it at once
    const two = await get(P[0]); assert.deepEqual([JSON.parse(two.text).templates.length, asked], [2, ['/v1/rev', P[0]]]);
    assert.notEqual(two.tag, rev.tag);
    // away: the last answers go on, what was never asked is a 503, a file by content needs no VPS, publishing says so
    down = true; Date.now = () => now() + 90e3;
    assert.deepEqual(await get(P[0]), two); assert.deepEqual(asked, ['/v1/rev']);
    assert.deepEqual([(await get(P[2])).text, asked], [old[P[2]].text, [P[2]]]); // of the rev before, better than nothing
    const no = await get('/v1/publishers'); assert.equal(no.status, 503); assert.ok(JSON.parse(no.text).error);
    assert.equal((await get('/b/' + sha(pdp()) + '/scene.pdp')).status, 200); assert.deepEqual(asked, []);
    assert.equal((await get('/f/demo-tet/1.0.0/scene.pdp')).status, 503);
    assert.equal((await call(env, pushReq(M({ slug: 'ba' })))).status, 503);
    // back: a file under its old address asks once
    down = false; assert.equal((await get('/f/demo-tet/1.0.0/scene.pdp')).status, 200); assert.deepEqual(asked, ['/sql']);
    down = true; assert.equal((await get('/f/demo-tet/1.0.0/scene.pdp')).status, 200); assert.deepEqual(asked, []);
    down = false; edgeCache.m.clear(); assert.equal((await get('/v1/nope')).status, 404); // an answer, not an outage
  } finally { Date.now = now; globalThis.fetch = fetch; edgeCache.on = false; edgeCache.m.clear(); }
});

test('/b: by content only, type from the name', async () => {
  const { env } = await makeEnv(); await put(env);
  const at = '/b/' + sha(resFiles(FONT)[P9]) + '/', r = await call(env, at + P9);
  assert.deepEqual([r.status, r.headers.get('Content-Type'), r.headers.get('Cache-Control'), r.headers.get('X-Content-Type-Options')], [200, 'font/ttf', 'public, max-age=31536000, immutable', 'nosniff']);
  for (const p of ['/b/' + 'a'.repeat(64) + '/x.png', '/b/x/x.png', at, at + 'a/b.png', '/b/' + sha('x').toUpperCase() + '/x.png']) assert.equal((await call(env, p)).status, 404, p);
});

test('publishing asks the VPS at most three times', async () => {
  const { env } = await makeEnv(), fetch = globalThis.fetch; let n = 0;
  globalThis.fetch = (url, o) => { if (url.startsWith(env.STOREDB_URL)) n++; return fetch(url, o); };
  try {
    const metas = Array.from({ length: 40 }, (_, i) => B({ id: 'border/v' + i, recipe: { put: { vien: 'v' + i } } }).meta), fd = new FormData();
    fd.set('items', JSON.stringify(metas)); metas.forEach((m, i) => fd.set(i + '/preview.webp', new Blob([webp()]), 'x'));
    const r = await body(await call(env, new Request(BASE + '/v1/resources/batch', { method: 'POST', body: fd, headers: { Authorization: 'Bearer ' + TOKEN } })));
    assert.deepEqual([r.items.filter((x) => x.id).length, n], [40, 2]);
    n = 0; assert.equal((await call(env, pushReq(M({ uses: ['border/v1@1.0.0'] })))).status, 201); assert.equal(n, 3);
  } finally { globalThis.fetch = fetch; }
});

test('lumix-storedb: key, /healthz, /sql in one transaction, gzip', async () => {
  const { s, db } = await makeEnv(), at = 'http://127.0.0.1:' + s.port, auth = { Authorization: 'Bearer ' + KEY };
  assert.deepEqual(await body(await realFetch(at + '/healthz')), { ok: true, rev: 0, resources: 0, templates: 0 });
  for (const h of [{}, { Authorization: 'Bearer ' + KEY + 'x' }]) for (const p of ['/v1/rev', '/sql', '/nope']) assert.equal((await realFetch(at + p, { headers: h })).status, 401);
  const sql = async (...batch) => { const r = await realFetch(at + '/sql', { method: 'POST', headers: auth, body: JSON.stringify({ batch: batch.map(([sql, ...args]) => ({ sql, args })) }) }); return [r.status, await r.json()]; };
  const ins = ['INSERT INTO publishers (id, name, name_key, created) VALUES (?, ?, ?, ?)', 'gio', 'Gió', 'gió', 'c'];
  assert.deepEqual(await sql(ins, ['SELECT name FROM publishers WHERE id = ?', 'gio']), [200, { rev: 0, results: [{ rows: [] }, { rows: [{ name: 'Gió' }] }] }]);
  const [st, e] = await sql(['DELETE FROM publishers'], ['SELECT nope']); assert.equal(st, 400); assert.match(e.error, /nope/);
  assert.equal(db.prepare('SELECT count(*) AS n FROM publishers').get().n, 2); // nothing of a failed batch stays
  assert.equal((await sql(['SELECT 1']))[0], 200);
  assert.equal((await realFetch(at + '/sql', { method: 'POST', headers: auth, body: '{' })).status, 400);
  assert.equal((await realFetch(at + '/sql', { method: 'POST', headers: auth, body: new Uint8Array(17 * MiB) }).catch(() => ({ status: 413 }))).status, 413);
  for (const [enc, want] of [['gzip', 'gzip'], ['identity', null]]) {
    const r = await realFetch(at + '/v1/sync', { headers: { ...auth, 'Accept-Encoding': enc, 'X-Store-Origin': BASE } });
    assert.deepEqual([r.headers.get('Content-Encoding'), r.headers.get('X-Rev'), (await r.json()).full], [want, '0', true]);
  }
});

const sh = promisify(execFile);
test('tools/nap-blobs.mjs: contents R2 already has are not sent again', async () => {
  const { env, db } = await makeEnv(), list = join(TMP, 'r2.json'), a = bytes(9, 'nine');
  const run = (l, key = KEY) => { writeFileSync(list, JSON.stringify(l)); return sh(process.execPath, [join(HERE, '..', '..', 'tools', 'nap-blobs.mjs'), list], { env: { STOREDB_KEY: key, STOREDB_URL: env.STOREDB_URL } }); };
  const many = Array.from({ length: 6000 }, (_, i) => ({ key: 'blob/' + sha('x' + i), size: i })), other = [{ key: 'backup/store-1.db.gz', size: 5 }, { key: 'blob/short', size: 1 }, { key: 'blob/' + sha(a).toUpperCase(), size: 1 }];
  for (let i = 0; i < 2; i++) assert.equal((await run([{ key: 'blob/' + sha(a), size: 9, etag: 'e' }, ...many, ...other])).stdout, '6001 contents, 3 other keys left out\n');
  assert.deepEqual({ ...db.prepare('SELECT count(*) AS n, max(bytes) AS top FROM blobs').get() }, { n: 6001, top: 5999 });
  await assert.rejects(run([{ key: 'blob/' + sha(a) }]), /size must be/); await assert.rejects(run(many, 'z'.repeat(40)), /\/sql 401/);
  const r = await call(env, pushReq({ assets: { 'assets/a.bin': { sha256: sha(a), bytes: 9 } } })); assert.equal(r.status, 201, JSON.stringify(await r.json()));
});

test('an empty store answers every address', async () => {
  const { env, db } = await makeEnv(), get = async (p) => { const r = await call(env, p); return [r.status, await body(r)]; };
  const page = { total: 0, page: 1, per: 48, items: [] };
  assert.deepEqual(await get('/v1/rev'), [200, { rev: 0 }]);
  for (const q of ['', '?rev=0', '?rev=7']) assert.deepEqual(await get('/v1/sync' + q), [200, { rev: 0, full: true, counts: { resources: 0, templates: 0 }, resources: [], templates: [], gone: [] }]);
  for (const q of ['', '?q=cafe&tags=a&uses=border/x&layout=doc']) assert.deepEqual(await get('/v1/search' + q), [200, page]);
  const [st, { facets, ...list }] = await get('/v1/resources?q=x&kind=font'); assert.deepEqual([st, list, facets.kinds], [200, page, {}]);
  assert.deepEqual((await get('/v1/publishers'))[1].items.map((p) => [p.id, p.count]), [['lumix', 0]]);
  const [, home] = await get('/v1'); assert.deepEqual([home.templates, home.resources], [0, 0]);
  for (const p of ['/v1/t/x', '/v1/resource/font/x', '/v1/p/x', '/f/x/1.0.0/scene.pdp', '/f/r/font/x/1.0.0/preview.png', '/b/' + sha('x') + '/x.png', '/v1/x', '/x']) assert.equal((await get(p))[0], 404, p);
  const post = (p, b) => call(env, new Request(BASE + p, { method: 'POST', body: JSON.stringify(b), headers: { Authorization: 'Bearer ' + TOKEN } }));
  assert.deepEqual(await body(await post('/v1/blobs/check', { sha256: [sha('x')] })), { missing: [sha('x')], rev: 0 });
  assert.deepEqual(await body(await post('/v1/delete', { templates: ['x'], resources: [] })), { templates: [], resources: [], kept: [{ id: 'x', error: 'not found' }] , rev: 0 });
  assert.equal(db.prepare('SELECT count(*) AS n FROM changes').get().n, 0);
});

test('a browser of any origin may read every answer', async () => {
  const { env } = await makeEnv(), off = { ...env, STOREDB_URL: 'http://127.0.0.1:1' };
  const pre = await call(env, new Request(BASE + '/v1/push', { method: 'OPTIONS' })); assert.equal(pre.status, 204);
  assert.match(pre.headers.get('Access-Control-Allow-Methods'), /POST/); assert.match(pre.headers.get('Access-Control-Allow-Headers'), /Authorization/); // "*" leaves that one out
  for (const [e, req, want] of [[env, pushReq(), 201], [env, pushReq({ token: 'x' }), 401], [env, pushReq({ token: 'no-right' }), 403], [env, pushReq({ meta: '{' }), 400], [env, pushReq(M({ version: '1.0.0' })), 409],
    [env, '/v1/rev', 200], [env, '/v1/sync', 200], [env, '/v1/sync?rev=x', 400], [env, '/v1/nope', 404], [env, '/f/demo-tet/1.0.0/scene.pdp', 200], [env, '/b/x', 404],
    [env, new Request(BASE + '/v1/x', { method: 'PUT' }), 405], [off, '/v1/sync', 503], [off, pushReq(), 503]]) {
    const r = await call(e, req); assert.deepEqual([r.status, r.headers.get('Access-Control-Allow-Origin'), r.headers.get('Access-Control-Expose-Headers')], [want, '*', 'ETag'], req.url || req);
  }
  const r = await call(env, new Request(BASE + '/v1/rev', { headers: { 'If-None-Match': (await call(env, '/v1/rev')).headers.get('ETag') } })); assert.deepEqual([r.status, r.headers.get('Access-Control-Allow-Origin')], [304, '*']);
});

test('store.db: a file of its own that answers as the server does', async () => {
  const { env, db } = await makeEnv(), at = join(TMP, 'web.db');
  const both = async (paths) => {
    const r = await call(env, '/v1/store.db'), rev = (await body(await call(env, '/v1/rev'))).rev;
    assert.deepEqual([r.status, r.headers.get('Content-Type'), r.headers.get('ETag')], [200, 'application/vnd.sqlite3', '"' + rev + '"']);
    assert.equal((await call(env, new Request(BASE + '/v1/store.db', { headers: { 'If-None-Match': '"' + rev + '"' } }))).status, 304);
    const same = await call(env, '/v1/store.db?rev=' + rev); assert.deepEqual([same.status, await same.text()], [204, '']); // for browsers on another origin: no header, no OPTIONS
    const file = Buffer.from(await r.arrayBuffer()); writeFileSync(at, file);
    const br = await call(env, new Request(BASE + '/v1/store.db?rev=' + (rev + 1), { headers: { 'Accept-Encoding': 'gzip, br' } }));
    assert.deepEqual([br.status, br.headers.get('Content-Encoding'), Buffer.from(await br.arrayBuffer()).equals(file)], [200, 'br', true]);
    const web = new DatabaseSync(at), DB = d1(async (batch) => batch.map(({ sql, args }) => ({ results: web.prepare(sql).all(...args) })));
    try {
      for (const p of paths) {
        const [a, b] = await Promise.all([read({ DB }, new URL(BASE + p)), call(env, p)]), [x, y] = [await body(a), await body(b)];
        if (y.description_yaml) { assert.equal(x.description_yaml, ''); y.description_yaml = ''; } // left out of the file: /v1/t of the server has it
        assert.deepEqual([a.status, x], [b.status, y], p);
      }
      return web.prepare('SELECT count(*) AS n FROM sqlite_master WHERE name = ?').get('blobs').n;
    } finally { web.close(); }
  };
  const P = ['/v1', '/v1/rev', '/v1/search?q=chuc', '/v1/search?files=1&tags=tet&per=5', '/v1/resources?per=60&sort=new&q=trien', '/v1/publishers', '/v1/p/lumix', '/v1/t/demo-tet', '/v1/t/khong-co', '/v1/resource/border/trien', '/v1/resource/border/trien@1.0.0', '/v1/t/demo-tet@1.0.0'];
  assert.equal(await both(P), 0); // an empty store too
  await put(env, B()); await put(env, B({ recipe: { put: { vien: 'khac' } }, version: '2.0.0' }));
  const v1 = { ...META, uses: ['border/trien@1.0.0'] };
  assert.equal((await call(env, pushReq({ meta: v1, ...A('a.bin') }))).status, 201);
  assert.equal((await call(env, pushReq({ meta: { ...v1, version: '1.1.0', title: 'Chúc xuân mới' } }))).status, 201);
  db.exec("UPDATE versions SET description_yaml = 'a: 1'");
  await both(P); assert.equal((await body(await call(env, '/v1/t/demo-tet'))).description_yaml, 'a: 1');
  const one = (await body(await call(env, '/v1/search?files=1'))).items[0]; assert.equal(one.files['scene.pdp'], B_(pdp()));
  assert.deepEqual(readdirSync(TMP).filter((f) => f.endsWith('.web')), []);
});

test('server/backup.mjs: 14 files here, one in R2 through the Worker', async () => {
  const { env, file } = await makeEnv(), dir = join(TMP, 'backup'); await put(env);
  const web = createServer(async (q, a) => { const parts = []; for await (const c of q) parts.push(c); assert.ok(q.headers['content-length']); // R2 needs the length
    const r = await call(env, new Request(BASE + q.url, { method: q.method, headers: { Authorization: q.headers.authorization }, body: Buffer.concat(parts) })); a.writeHead(r.status).end(await r.text()); });
  await new Promise((ok) => web.listen(0, '127.0.0.1', ok));
  const run = (key) => sh(process.execPath, ['--no-warnings', join(HERE, '..', '..', 'server', 'backup.mjs')], { env: { STOREDB_KEY: key, STOREDB_FILE: file, STORE_URL: 'http://127.0.0.1:' + web.address().port } });
  try {
    await run(KEY);
    for (let i = 10; i < 30; i++) writeFileSync(join(dir, 'store-2020-01-' + i + '.db.gz'), '');
    await run(KEY);
    const all = readdirSync(dir).sort(); assert.deepEqual([all.length, all[0], all.at(-1)], [14, 'store-2020-01-17.db.gz', 'store-' + new Date().toISOString().slice(0, 10) + '.db.gz']);
    const key = 'store-' + new Date().getUTCDay() + '.db.gz', copy = env.BACKUP.m.get(key).buf; assert.ok(![...env.FILES.m.keys()].some((k) => k.includes('store-'))); assert.deepEqual(Buffer.from(copy), readFileSync(join(dir, all.at(-1))));
    writeFileSync(join(dir, 'back.db'), gunzipSync(copy)); const db = openDb(join(dir, 'back.db')); assert.equal(db.prepare('SELECT count(*) AS n FROM resources').get().n, 1); db.close();
    await assert.rejects(run('z'.repeat(40)), /copy to R2: 401/); // the copy on the VPS is still made
    assert.equal((await call({ ...env, STOREDB_KEY: undefined }, new Request(BASE + '/v1/backup', { method: 'POST', body: 'x', headers: { Authorization: 'Bearer undefined' } }))).status, 401);
  } finally { web.close(); web.closeAllConnections(); }
});
