// store.lumix.vn/v1, /b, /f: takes what is published, keeps files (R2) and answers (edge cache). The catalogue is SQLite on the VPS: lumix-storedb
// (server/main.mjs) reads it with read.js; this Worker passes those answers on and writes through POST /sql. Contract: docs/STORE-HOP-DONG.md.
// Flux 1.8.4, LPDP v5 only.
// Hard rules for a template (RULES.md): A title/description/industry/tags (+ optional dict_industry, also_for, style, purpose, tone),
// B about, C scenes + scene-<i>.png, D 4 sections, E specs made by the server, F assets/ (optional fonts, baked images, licences),
// G three layouts (vuong, doc), idea.yaml, description_yaml (all optional: contract 2). Any rule broken = 400 naming the rule and field.
// H compose.json + meta.uses: a template is a composition of resources.
// Resources (RESOURCES.md): fonts, borders, backgrounds, effects, shapes, images, motions in one table.
// Every file, of a template or a resource, is kept once in R2 as blob/<sha256>; the rows map a path to its sha256.
import { DEFAULT_LAYOUTS, INDUSTRIES, LAYOUTS, MAX_SCENES, PREVIEWS, PUB, PURPOSES, RES_KINDS, RES_TONES, FONT_CLASSES, RUNTIME, SCENE_PNGS, SECTION_TITLES, SEMVER, SLUG, TONES, USED,
  cmpVer, d1, err, isResId, json, semv } from './read.js';

const MAX_FILE = 2 * 1024 * 1024;
const EXTRA_LAYOUTS = ['vuong', 'doc'];
const layoutPngs = (l) => Array.from({ length: MAX_SCENES }, (_, i) => 'scene-' + l + '-' + (i + 1) + '.png');
const LAYOUT_FILES = Object.fromEntries(EXTRA_LAYOUTS.map((l) => [l, [l + '.dom', l + '.pdp', l + '.dpv', ...layoutPngs(l)]]));
const G_FILES = new Set([...EXTRA_LAYOUTS.flatMap((l) => LAYOUT_FILES[l]), 'idea.yaml']);
const FILES = ['compose.json', 'scene.pdp', 'scene.dpv', 'scene.dom', ...SCENE_PNGS, ...G_FILES];
const MAX_IDEA = 64 * 1024;
const MAX_COMPOSE = 256 * 1024;
const MAX_RECIPE = 128 * 1024;
const MAX_USES = 128;
const MAX_DESC_YAML = 64 * 1024;
const PNG_SIG = [137, 80, 78, 71, 13, 10, 26, 10];
// F: assets/<path> (fonts, baked images, licences) that scene.dom refers to; the browser compiler needs them to rebuild the .pdp.
const ASSET_PATH = /^assets\/([A-Za-z0-9._-]+\/){0,3}[A-Za-z0-9._-]+$/;
const ASSET_EXT = ['.ttf', '.bin', '.png', '.jpg', '.txt'];
const MAX_ASSETS = 480;
const MAX_ASSETS_TOTAL = 16 * 1024 * 1024;
const TTF_MAGIC = ['\0\x01\0\0', 'true', 'OTTO'];
const TAG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const SHA = /^[0-9a-f]{64}$/;
const SIZE = { size: '2x3', w: 192, h: 64 }; // default panel when meta has no layouts (old clients)
const META_KEYS = ['slug', 'version', 'title', 'description', 'industry', 'tags', 'about', 'scenes', 'sections',
  'layouts', 'dict_industry', 'also_for', 'style', 'purpose', 'tone', 'uses'];
const DICT_SLUG = /^[a-z0-9][a-z0-9-]*$/;
const contentType = (f) => f.endsWith('.png') ? 'image/png' : f.endsWith('.jpg') ? 'image/jpeg' : f.endsWith('.ttf') ? 'font/ttf'
  : f.endsWith('.webp') ? 'image/webp' : f.endsWith('.json') ? 'application/json; charset=utf-8'
  : f.endsWith('.yaml') ? 'text/yaml; charset=utf-8'
  : f.endsWith('.dom') || f.endsWith('.txt') ? 'text/plain; charset=utf-8' : 'application/octet-stream';
// null if f is an accepted assets/ path, else why not (used by push for the 400 and by getFile for the 404).
const assetPathErr = (f) => !ASSET_PATH.test(f) || f.split('/').some((s) => s === '.' || s === '..')
  ? 'path must be assets/<up to 3 dirs>/<file>, characters A-Za-z0-9._-, no . or .. segment'
  : !ASSET_EXT.some((e) => f.endsWith(e)) ? 'extension must be ' + ASSET_EXT.join(' ') : null;
async function sha256hex(buf) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', buf));
  return Array.from(d, (b) => b.toString(16).padStart(2, '0')).join('');
}

// Who pushes (templates and resources): a store account (Supabase Auth) with app_metadata.template_publisher = {id, name, bio}, set by the owner only.
// user_metadata is never read: users edit it themselves, and anyone can sign up. Returns {id, name, key, bio} or a Response.
async function account(env, request) {
  const auth = request.headers.get('Authorization') || '';
  if (!/^Bearer \S+$/.test(auth)) return err(401, 'unauthorized');
  let r, u;
  try {
    r = await fetch(env.AUTH_URL + '/auth/v1/user', { headers: { apikey: env.AUTH_KEY, Authorization: auth }, signal: AbortSignal.timeout(8000) });
    if (r.ok) u = await r.json();
  } catch { return err(503, 'sign-in service unavailable, try again'); }
  if (r.status >= 500 || r.status === 429) return err(503, 'sign-in service unavailable, try again');
  if (!u?.id) return err(401, 'unauthorized');
  const { id, name, bio = '' } = u.app_metadata?.template_publisher || {};
  if (typeof id !== 'string' || !PUB.test(id) || typeof name !== 'string' || !name.trim() || nchars(name.trim()) > 48 ||
    typeof bio !== 'string' || nchars(bio) > 280) return err(403, 'this account may not publish templates');
  const nm = name.trim().normalize('NFC');
  return { id, name: nm, key: nm.toLowerCase(), bio };
}

// Also takes LPSQ: 2 to 64 scenes in one file, each with its .dpv inside (compiler-runtime V2_SPEC section 13).
export function checkLpdp(buf, name = 'scene.pdp') {
  const u = new Uint8Array(buf);
  if (ascii(u, 0, 4) === 'LPSQ') {
    const d = new DataView(u.buffer, u.byteOffset, u.byteLength), n = u.length >= 64 ? d.getUint16(6, true) : 0;
    if (n < 2 || n > 64 || d.getUint16(4, true) !== 1 || d.getUint32(8, true) !== u.length || u.length <= 16 + 24 * n) return name + ': bad LPSQ header';
    return null;
  }
  if (u.length < 144) return name + ' too short';
  const dv = new DataView(u.buffer, u.byteOffset, u.byteLength);
  if (dv.getUint32(0) !== 0x4c504450) return name + ': bad magic (want LPDP)';
  if (dv.getUint16(8, true) !== 5) return name + ': version must be 5 (LPDP v5)';
  if (dv.getUint16(10, true) !== 144) return name + ': header size must be 144';
  const fs = dv.getUint32(12, true);
  if (fs < 144 || fs > u.length || fs % 4) return name + ': bad file_size';
  return null;
}

// PNG whose IHDR has the aspect lw:lh (default 3:1, exact, as before). Exact when the layout ratio allows an integer
// long side; otherwise the long side may be 1 px off (rounding).
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const isPng = (u) => u.length >= 8 && PNG_SIG.every((b, i) => u[i] === b);
export function checkPng(buf, lw = 3, lh = 1) {
  const u = new Uint8Array(buf);
  if (u.length < 24 || !isPng(u)) return 'not a PNG';
  const dv = new DataView(u.buffer, u.byteOffset, u.byteLength);
  if (String.fromCharCode(...u.subarray(12, 16)) !== 'IHDR') return 'no IHDR';
  const w = dv.getUint32(16), h = dv.getUint32(20);
  const g = gcd(lw, lh), rw = lw / g, rh = lh / g;
  let ok = false;
  if (w && h) {
    if (rw >= rh) { const e = (h * rw) / rh; ok = Number.isInteger(e) ? w === e : Math.abs(w - e) <= 1; }
    else { const e = (w * rh) / rw; ok = Number.isInteger(e) ? h === e : Math.abs(h - e) <= 1; }
  }
  if (!ok) return (rw === 3 && rh === 1 ? 'must be 3:1' : 'aspect must be ' + rw + ':' + rh) + ' (got ' + w + 'x' + h + ')';
  return null;
}
const isJpeg = (u) => u.length >= 3 && u[0] === 0xff && u[1] === 0xd8 && u[2] === 0xff;
const ascii = (u, a, b) => String.fromCharCode(...u.subarray(a, b));
// null, or why the bytes are not what the file name says.
function wrongType(f, buf) {
  const u = new Uint8Array(buf);
  if (f.endsWith('.ttf') && !TTF_MAGIC.includes(ascii(u, 0, 4))) return 'not a TrueType/OpenType font';
  if (f.endsWith('.png') && !isPng(u)) return 'not a PNG';
  if (f.endsWith('.jpg') && !isJpeg(u)) return 'not a JPEG';
  if (f.endsWith('.webp') && (ascii(u, 0, 4) !== 'RIFF' || ascii(u, 8, 12) !== 'WEBP')) return 'not a WebP';
  return null;
}

const nchars = (s) => [...s].length;
const str = (v, lo, hi) => typeof v === 'string' && v.trim() === v && nchars(v) >= lo && nchars(v) <= hi;

// Rules A-D on the client's meta. Returns null or 'A.title: ...' (rule letter + field).
export function checkMeta(m) {
  if (!m || typeof m !== 'object' || Array.isArray(m)) return 'meta: object required';
  for (const k of Object.keys(m)) if (!META_KEYS.includes(k)) return 'E.' + k + ': not accepted (set by the server or unknown)';
  if (typeof m.slug !== 'string' || !SLUG.test(m.slug)) return 'slug: a-z 0-9 -, 1..64';
  if (m.version !== undefined && (typeof m.version !== 'string' || !SEMVER.test(m.version))) return 'version: x.y.z';
  if (!str(m.title, 4, 60)) return 'A.title: 4..60 characters, no outer spaces';
  const d = m.description;
  if (!str(d, 20, 160)) return 'A.description: 20..160 characters, no outer spaces';
  if (!/[.!?…]$/.test(d) || /[.!?…]\s/.test(d) || d.includes('\n')) return 'A.description: exactly one sentence (ends with . ! ? …, no other sentence end)';
  if (!INDUSTRIES.includes(m.industry)) return 'A.industry: one of ' + INDUSTRIES.join(', ');
  const t = m.tags;
  if (!Array.isArray(t) || t.length < 1 || t.length > 8) return 'A.tags: 1..8 tags';
  if (!t.every((x) => typeof x === 'string' && x.length <= 32 && TAG.test(x))) return 'A.tags: lowercase a-z 0-9, words joined by -';
  if (new Set(t).size !== t.length) return 'A.tags: duplicate tag';
  if (typeof m.about !== 'string') return 'B.about: string required';
  const paras = m.about.split(/\n[ \t]*\n/).map((p) => p.trim());
  if (paras.length < 2 || paras.length > 4 || paras.some((p) => !p)) return 'B.about: 2..4 paragraphs separated by one blank line';
  const an = nchars(m.about.trim());
  if (an < 300 || an > 1500) return 'B.about: 300..1500 characters (got ' + an + ')';
  const sc = m.scenes;
  if (!Array.isArray(sc) || sc.length < 1 || sc.length > MAX_SCENES) return 'C.scenes: 1..' + MAX_SCENES + ' scenes';
  for (const [i, s] of sc.entries()) {
    const at = 'C.scenes[' + i + ']';
    if (!s || typeof s !== 'object' || Object.keys(s).some((k) => !['title', 'body', 'ms'].includes(k))) return at + ': {title, body, ms} only';
    if (!str(s.title, 2, 40)) return at + '.title: 2..40 characters';
    if (!str(s.body, 40, 300)) return at + '.body: 40..300 characters (what it shows + effects)';
    if (!Number.isInteger(s.ms) || s.ms < 1000 || s.ms > 60000) return at + '.ms: integer 1000..60000';
  }
  const se = m.sections;
  if (!Array.isArray(se) || se.length !== 4) return 'D.sections: exactly 4 blocks: ' + SECTION_TITLES.join(' / ');
  for (const [i, s] of se.entries()) {
    const at = 'D.sections[' + i + ']';
    if (!s || typeof s !== 'object' || Object.keys(s).some((k) => !['title', 'body'].includes(k))) return at + ': {title, body} only';
    if (s.title !== SECTION_TITLES[i]) return at + '.title: must be "' + SECTION_TITLES[i] + '"';
    if (!str(s.body, 80, 800)) return at + '.body: 80..800 characters';
  }
  return checkOptional(m);
}

// An array of lo..hi different strings that all pass ok.
const list = (v, lo, hi, ok) => Array.isArray(v) && v.length >= lo && v.length <= hi && new Set(v).size === v.length && v.every((x) => typeof x === 'string' && ok(x));

const isInt = (n) => Number.isInteger(n);
// Contract 2 optional keys: G.layouts and the A.* keys. Absent keys are fine (old clients).
function checkOptional(m) {
  if (m.layouts !== undefined) {
    const L = m.layouts;
    if (!L || typeof L !== 'object' || Array.isArray(L)) return 'G.layouts: object {ngang, vuong?, doc?} of {w, h}';
    for (const k of Object.keys(L)) if (!LAYOUTS.includes(k)) return 'G.layouts.' + k + ': one of ' + LAYOUTS.join(', ');
    if (!L.ngang) return 'G.layouts.ngang: required when layouts is given';
    for (const [k, v] of Object.entries(L)) {
      const at = 'G.layouts.' + k;
      if (!v || typeof v !== 'object' || Array.isArray(v) || Object.keys(v).some((x) => x !== 'w' && x !== 'h')) return at + ': {w, h} only';
      if (![v.w, v.h].every((n) => isInt(n) && n >= 16 && n <= 1024)) return at + ': w and h are integers 16..1024';
      if (k === 'vuong' && v.w !== v.h) return at + ': square layout needs w = h';
      if (k === 'doc' && v.h < 2 * v.w) return at + ': tall layout needs h >= 2 x w';
      if (k === 'ngang' && v.w < 2 * v.h) return at + ': wide layout needs w >= 2 x h';
    }
  }
  if (m.dict_industry !== undefined && !(typeof m.dict_industry === 'string' && m.dict_industry.length <= 64 && DICT_SLUG.test(m.dict_industry)))
    return 'A.dict_industry: slug a-z 0-9 -, at most 64';
  if (m.also_for !== undefined) {
    const a = m.also_for;
    if (!Array.isArray(a) || a.length > 12) return 'A.also_for: 0..12 slugs';
    if (!a.every((x) => typeof x === 'string' && x.length <= 64 && DICT_SLUG.test(x))) return 'A.also_for: slugs a-z 0-9 -, at most 64';
    if (new Set(a).size !== a.length) return 'A.also_for: duplicate slug';
  }
  if (m.style !== undefined && !(typeof m.style === 'string' && m.style.length <= 40 && DICT_SLUG.test(m.style))) return 'A.style: slug a-z 0-9 -, at most 40';
  if (m.purpose !== undefined && !PURPOSES.includes(m.purpose)) return 'A.purpose: one of ' + PURPOSES.join(', ');
  if (m.tone !== undefined && !TONES.includes(m.tone)) return 'A.tone: one of ' + TONES.join(', ');
  if (!list(m.uses, 0, MAX_USES, (x) => { const [id, v, more] = x.split('@'); return isResId(id) && SEMVER.test(v) && more === undefined; }))
    return 'H.uses: 0..' + MAX_USES + ' of <kind>/<slug>@<version>, no duplicate';
  return null;
}

// H: compose.json says which resources stand where. It may not carry block code, pixel drawings or svg: those are resources.
function checkCompose(buf, uses) {
  let bad = null, c;
  try {
    c = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(buf), (k, v) => {
      if (k === 'mon' && !uses.includes(v)) bad ??= 'mon ' + JSON.stringify(v) + ' is not in meta.uses';
      if (['tao', 'svg', 'tranh_o'].includes(k) || (k === 'khoi' && v && typeof v === 'object')) bad ??= k + ': not accepted, push it as a resource and use "mon"';
      return v;
    });
  } catch { return 'invalid JSON'; }
  return c && typeof c === 'object' && !Array.isArray(c) ? bad : 'object required';
}

// ---------------------------------------------------------------- lumix-storedb and the edge cache
const DAY = 'public, max-age=86400', REV_FRESH = 30e3;
// On every answer: Studio, the PC app and localhost read and publish from a browser. "*" does not cover Authorization, so it is named.
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, HEAD, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Authorization, *',
  'Access-Control-Expose-Headers': 'ETag', 'Access-Control-Max-Age': '86400' };
// One question to the VPS. Every answer of lumix-storedb carries X-Rev: without it, somebody else answered or nobody did.
async function storedb(env, path, origin, body, opts) {
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 8000); // until the headers: a long body may take its time
  let r, why;
  try {
    r = await fetch(env.STOREDB_URL + path, { method: body ? 'POST' : 'GET', body, headers: { Authorization: 'Bearer ' + env.STOREDB_KEY, 'X-Store-Origin': origin, 'Accept-Encoding': path.endsWith('?br') ? 'br' : 'gzip' }, signal: stop.signal, ...opts });
  } catch (e) { why = e.message; } finally { clearTimeout(timer); }
  if (r?.headers.has('X-Rev') && r.status < 500) return r;
  throw Object.assign(new Error('storedb ' + path + ': ' + (why || r.status)), { down: true });
}
// env.DB for the publishing half; DB.rev = the store's rev after the last call.
function remote(env, origin) {
  const DB = d1(async (batch) => {
    const r = await storedb(env, '/sql', origin, JSON.stringify({ batch })), b = await r.json();
    if (!r.ok) throw new Error('sql: ' + b.error);
    DB.rev = b.rev;
    return b.results.map((x) => ({ results: x.rows }));
  });
  return DB;
}

const revKey = (origin) => origin + '/v1/rev';
const keepRev = (ctx, origin, rev) => ctx.waitUntil(caches.default.put(revKey(origin), new Response(null, { headers: { 'Cache-Control': DAY, 'X-Rev': rev, 'X-Read-At': String(Date.now()) } })));
// The rev this location believes in: asked at most every 30 s. While the VPS is away the last one goes on.
async function currentRev(env, ctx, origin) {
  const kept = await caches.default.match(revKey(origin));
  let rev = kept?.headers.get('X-Rev');
  if (kept && Date.now() - kept.headers.get('X-Read-At') < REV_FRESH) return rev;
  try { rev = (await storedb(env, '/v1/rev', origin)).headers.get('X-Rev'); } catch (e) { if (!kept) throw e; console.error(e); }
  keepRev(ctx, origin, rev);
  return rev;
}
// GET /v1/...: one answer kept a day for each address, good while its rev is the store's; an old one when the VPS is away.
// Bodies go through as streams, still gzipped: parsing a whole catalogue here would not fit the 10 ms of CPU. "manual" on both sides, and X-Zip instead of
// Content-Encoding on the kept copy: runtimes do not agree on whether a body out of the cache is gzipped once more (test/workerd.test.mjs).
// /v1/store.db goes as brotli to those who take it, kept apart from the gzipped one. ?rev=N = the rev the client has: 204 when it is still that one. Said in
// the address because If-None-Match makes a browser on another origin ask twice (OPTIONS).
async function catalog(request, env, ctx, url) {
  const file = url.pathname === '/v1/store.db', has = file && url.searchParams.get('rev');
  const br = file && /\bbr\b/.test(request.cf?.clientAcceptEncoding ?? request.headers.get('Accept-Encoding') ?? ''); // Cloudflare rewrites the header itself
  if (file) url.search = br ? '?br' : ''; // said to the VPS in the address too: gateways rewrite Accept-Encoding
  else url.searchParams.sort();
  const asked = request.headers.get('If-None-Match') || '';
  const reply = (body, res) => {
    const tag = '"' + res.headers.get('X-Rev') + '"', zip = res.headers.get('X-Zip') || res.headers.get('Content-Encoding');
    const headers = { 'Content-Type': file ? 'application/vnd.sqlite3' : 'application/json; charset=utf-8', 'Cache-Control': 'no-cache', ETag: tag };
    if (has && tag === '"' + has + '"') return new Response(null, { status: 204, headers: { ETag: tag, 'Cache-Control': 'no-cache' } });
    return asked.includes(tag) ? new Response(null, { status: 304, headers }) : new Response(body, zip ? { headers: { ...headers, 'Content-Encoding': zip }, encodeBody: 'manual' } : { headers }); // W/"5" too: Cloudflare weakens tags
  };
  const isRev = url.pathname === '/v1/rev', kept = isRev ? undefined : await caches.default.match(url.href);
  try {
    const rev = await currentRev(env, ctx, url.origin);
    if (isRev || has === rev || asked.includes('"' + rev + '"')) return reply('{"rev":' + rev + '}', new Response(null, { headers: { 'X-Rev': rev } }));
    if (kept?.headers.get('X-Rev') === rev) return reply(kept.body, kept);
    const res = await storedb(env, url.pathname + url.search, url.origin, undefined, { encodeResponseBody: 'manual' }), now = res.headers.get('X-Rev');
    if (now !== rev) keepRev(ctx, url.origin, now);
    if (res.status !== 200) return new Response(res.body, { status: res.status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
    const zip = res.headers.get('Content-Encoding'); // only what reply() reads: another header of the gateway could forbid keeping it
    ctx.waitUntil(caches.default.put(url.href, new Response(res.clone().body, { headers: { 'Cache-Control': DAY, 'X-Rev': now, ...(zip ? { 'X-Zip': zip } : {}) } })));
    return reply(res.body, res);
  } catch (e) {
    if (!kept) throw e;
    console.error(e);
    return reply(kept.body, kept);
  }
}

// Files never change: after the first request in a location they touch neither the VPS nor R2 again. Clients keep them a year.
async function edge(request, ctx, make) {
  if (request.method !== 'GET') return make();
  const hit = await caches.default.match(request.url);
  if (hit) return hit;
  const res = await make();
  if (res.status === 200) ctx.waitUntil(caches.default.put(request.url, res.clone()));
  return res;
}
async function getFile(env, slug, version, f) {
  if (!SLUG.test(slug) || !SEMVER.test(version) || !(FILES.includes(f) || (f.startsWith('assets/') && !assetPathErr(f)))) return err(404, 'not found');
  return serve(env, f, (await env.DB.prepare("SELECT json_extract(f.value, '$.sha256') AS sha FROM versions v, json_each(v.files) f WHERE v.slug = ? AND v.version = ? AND f.key = ?")
    .bind(slug, version, f).first())?.sha);
}
async function getResourceFile(env, id, version, f) {
  if (!isResId(id)) return err(404, 'not found');
  return serve(env, f, (await env.DB.prepare("SELECT json_extract(f.value, '$.sha256') AS sha FROM resources r, json_each(r.files) f WHERE r.id = ? AND r.version = ? AND json_extract(f.value, '$.path') = ?")
    .bind(id, version, f).first())?.sha);
}
async function serve(env, f, sha) {
  const obj = sha && await env.FILES.get('blob/' + sha);
  if (!obj) return err(404, 'not found');
  return new Response(obj.body, { // nosniff: published files share the host with the store's own pages
    headers: { 'Content-Type': contentType(f), 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'public, max-age=31536000, immutable', ...(obj.httpEtag ? { ETag: obj.httpEtag } : {}) },
  });
}
// The nightly copy of the database (server/backup.mjs): one per weekday, so seven are kept.
async function backup(env, request) {
  if (!env.STOREDB_KEY || request.headers.get('Authorization') !== 'Bearer ' + env.STOREDB_KEY) return err(401, 'unauthorized');
  const key = 'store-' + new Date().getUTCDay() + '.db.gz';
  await env.BACKUP.put(key, request.body); // its own bucket: the one with the files is public
  return json({ key });
}

// ---------------------------------------------------------------- publishing
// Everything a publish must know is asked in one call and written in one more: each is a round trip to the VPS, and a free Worker has 50 a request.
const ask = async (env, ...qs) => (await env.DB.batch(qs.map(([sql, ...args]) => env.DB.prepare(sql).bind(...args.map((a) => (Array.isArray(a) ? JSON.stringify(a) : a)))))).map((r) => r.results);
const IN = ' IN (SELECT value FROM json_each(?))';
// Which of these contents the store has: known(rows) = Map sha256 -> bytes.
const knownQ = (shas) => ['SELECT sha256, bytes FROM blobs WHERE sha256' + IN, shas];
const known = (rows) => new Map(rows.map((r) => [r.sha256, r.bytes]));
const nameQ = (pub) => ['SELECT 1 FROM publishers WHERE name_key = ? AND id <> ?', pub.key, pub.id];
const nameTaken = (pub) => 'publisher name ' + pub.name + ' is taken';
const goneQ = (ids) => ['SELECT id, version FROM gone WHERE id' + IN, ids];
// A name that was taken out goes on after its last version, never over it.
const wasGone = (rows, id, version) => rows.some((g) => g.id === id && cmpVer(version, g.version) <= 0);
async function checkBlobs(env, request) {
  let b;
  try { b = await request.json(); } catch { return err(400, 'body must be JSON'); }
  if (!Array.isArray(b?.sha256) || b.sha256.length > 1000 || !b.sha256.every((x) => typeof x === 'string' && SHA.test(x))) return err(400, 'sha256: at most 1000 of 64 hex digits');
  const have = known((await ask(env, knownQ(b.sha256)))[0]);
  return json({ missing: [...new Set(b.sha256)].filter((x) => !have.has(x)), rev: env.DB.rev });
}
// Store contents [sha256, file name, bytes] under their sha256, those already there are not written again. Returns the statement that records them.
async function keep(env, have, parts) {
  const fresh = [...new Map(parts.filter(([sha]) => !have.has(sha)).map((p) => [p[0], p])).values()];
  // A template brings up to 140 files; one after another took over a minute.
  await Promise.all(fresh.map(([sha, f, buf]) => env.FILES.put('blob/' + sha, buf, { httpMetadata: { contentType: contentType(f) } })));
  return env.DB.prepare("INSERT OR IGNORE INTO blobs (sha256, bytes) SELECT json_extract(value, '$[0]'), json_extract(value, '$[1]') FROM json_each(?)")
    .bind(JSON.stringify(fresh.map(([sha, , buf]) => [sha, buf.byteLength])));
}
// What a publish answers: the thing as GET gives it, plus rev.
async function published(env, url, path, status) {
  const r = await storedb(env, path, url.origin), text = await r.text();
  if (!r.ok) throw new Error(path + ': ' + text);
  return new Response('{"rev":' + r.headers.get('X-Rev') + ',' + text.slice(1), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
}
const savePublisher = (env, pub, now) => env.DB.prepare('INSERT INTO publishers (id, name, name_key, bio, created) VALUES (?, ?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET name = excluded.name, name_key = excluded.name_key, bio = excluded.bio')
  .bind(pub.id, pub.name, pub.key, pub.bio, now);

// The body of a publish; it may come gzipped (recipes and scenes shrink about three times).
const formOf = (request) => request.headers.get('Content-Encoding') === 'gzip'
  ? new Response(request.body.pipeThrough(new DecompressionStream('gzip')), { headers: { 'Content-Type': request.headers.get('Content-Type') || '' } }).formData()
  : request.formData();

async function push(env, request, url) {
  const pub = await account(env, request);
  if (pub instanceof Response) return pub;
  const publisher = pub.id;
  let form;
  try { form = await formOf(request); } catch { return err(400, 'body must be multipart/form-data'); }
  const bad = (msg) => err(400, msg);
  // Envelope (not meta): the Lumix tool's signature (compiler sha, check time).
  const compiler = form.get('compiler'), checked = form.get('checked_at');
  if (typeof compiler !== 'string' || !/^[0-9a-f]{7,40}$/.test(compiler)) return bad('compiler: git sha required');
  if (checked !== null && (typeof checked !== 'string' || isNaN(Date.parse(checked)))) return bad('checked_at: ISO date');
  let meta;
  try { meta = JSON.parse(form.get('meta')); } catch { return bad('meta: invalid JSON'); }
  const mErr = checkMeta(meta);
  if (mErr) return bad(mErr);
  const { slug, title, description, industry, tags, about, scenes, sections } = meta;
  const layouts = meta.layouts || DEFAULT_LAYOUTS;

  // F: what the template needs is listed in `assets`; only the contents the store lacks come along, each under its path.
  let assets = {}, assetBytes = 0;
  try { if (form.get('assets') !== null) assets = JSON.parse(form.get('assets')); } catch { assets = null; }
  if (!assets || typeof assets !== 'object' || Array.isArray(assets)) return bad('F.assets: JSON {"assets/<path>": {sha256, bytes}}');
  if (Object.keys(assets).length > MAX_ASSETS) return bad('F.assets: at most ' + MAX_ASSETS + ' files');
  for (const [k, a] of Object.entries(assets)) {
    const pe = assetPathErr(k);
    if (pe) return bad('F.' + k + ': ' + pe);
    if (typeof a?.sha256 !== 'string' || !SHA.test(a.sha256) || !isInt(a.bytes) || a.bytes < 0) return bad('F.' + k + ': {sha256, bytes} required');
    if (a.bytes > MAX_FILE) return bad('F.' + k + ': larger than 2 MiB');
    assetBytes += a.bytes;
  }
  if (assetBytes > MAX_ASSETS_TOTAL) return bad('F.assets: at most 16 MiB in total');

  const bufs = {}, files = {};
  for (const [k, v] of form.entries()) {
    if (['meta', 'compiler', 'checked_at', 'assets'].includes(k)) continue;
    const asset = k.startsWith('assets/');
    if (asset && !Object.hasOwn(assets, k)) return bad('F.' + k + ': not listed in assets');
    if (!asset && !FILES.includes(k)) return bad('C.' + k + ': file not accepted (only scene.dom, scene.pdp, scene.dpv, scene-<i>.png, <vuong|doc>.dom/.pdp/.dpv, scene-<vuong|doc>-<i>.png, compose.json, idea.yaml, assets/<path>)');
    const pre = asset ? 'F.' : G_FILES.has(k) ? 'G.' : k === 'compose.json' ? 'H.' : '';
    if (typeof v === 'string') return bad(pre + k + ': must be a file');
    if (k === 'idea.yaml' && v.size > MAX_IDEA) return bad('G.idea.yaml: larger than 64 KiB');
    if (k === 'compose.json' && v.size > MAX_COMPOSE) return bad('H.compose.json: larger than 256 KB');
    if (v.size > MAX_FILE) return bad(pre + k + ': larger than 2 MiB');
    bufs[k] = await v.arrayBuffer();
    files[k] = { sha256: await sha256hex(bufs[k]), bytes: bufs[k].byteLength };
    if (k === 'idea.yaml') {
      if (!bufs[k].byteLength) return bad('G.idea.yaml: empty');
      try { new TextDecoder('utf-8', { fatal: true }).decode(bufs[k]); } catch { return bad('G.idea.yaml: not valid UTF-8 text'); }
    }
    if (!asset) continue;
    if (files[k].sha256 !== assets[k].sha256 || files[k].bytes !== assets[k].bytes) return bad('F.' + k + ': sha256 or bytes differ from assets');
    const wrong = wrongType(k, bufs[k]);
    if (wrong) return bad('F.' + k + ': ' + wrong);
  }
  for (const f of ['scene.dom', 'scene.pdp']) if (!bufs[f]) return bad(f + ' required');
  const pdpErr = checkLpdp(bufs['scene.pdp']);
  if (pdpErr) return bad(pdpErr);
  for (const [i, f] of SCENE_PNGS.entries()) {
    if (i < scenes.length && !bufs[f]) return bad('C.' + f + ': required (one image per scene)');
    if (i >= scenes.length && bufs[f]) return bad('C.' + f + ': no scene ' + (i + 1) + ' (scenes has ' + scenes.length + ')');
    const e = bufs[f] && checkPng(bufs[f], layouts.ngang.w, layouts.ngang.h);
    if (e) return bad('C.' + f + ': ' + e);
  }
  // G: vuong / doc come as a set that matches meta.layouts, both ways.
  for (const l of EXTRA_LAYOUTS) {
    const sent = LAYOUT_FILES[l].some((f) => bufs[f]);
    if (sent && !layouts[l]) return bad('G.layouts.' + l + ': ' + l + ' files sent but meta.layouts has no ' + l);
    if (!sent && layouts[l]) return bad('G.layouts.' + l + ': listed in meta.layouts but no ' + l + ' files sent');
    if (!sent) continue;
    for (const f of [l + '.dom', l + '.pdp']) if (!bufs[f]) return bad('G.' + f + ': missing');
    const pe = checkLpdp(bufs[l + '.pdp'], l + '.pdp');
    if (pe) return bad('G.' + pe);
    for (const [i, f] of layoutPngs(l).entries()) {
      if (i < scenes.length && !bufs[f]) return bad('G.' + f + ': required (one image per scene)');
      if (i >= scenes.length && bufs[f]) return bad('G.' + f + ': no scene ' + (i + 1) + ' (scenes has ' + scenes.length + ')');
      const e = bufs[f] && checkPng(bufs[f], layouts[l].w, layouts[l].h);
      if (e) return bad('G.' + f + ': ' + e);
    }
  }
  // description_yaml: the first <description> block of scene.dom, verbatim, not parsed.
  const dm = /<description>([\s\S]*?)<\/description>/.exec(new TextDecoder().decode(bufs['scene.dom']));
  const descYaml = dm ? dm[1] : '';
  if (new TextEncoder().encode(descYaml).length > MAX_DESC_YAML) return bad('G.description_yaml: larger than 64 KiB');
  if (!bufs['compose.json']) return bad('H.compose.json: required');
  const cErr = checkCompose(bufs['compose.json'], meta.uses);
  if (cErr) return bad('H.compose.json: ' + cErr);
  const shas = [...Object.values(files), ...Object.values(assets)].map((f) => f.sha256);
  const [lost, blobRows, named, [cur], olds, gone] = await ask(env,
    ['SELECT u.value FROM json_each(?) u WHERE NOT EXISTS (SELECT 1 FROM resources r WHERE ' + USED + ') LIMIT 1', meta.uses], knownQ(shas), nameQ(pub),
    ['SELECT latest, created, publisher FROM templates WHERE slug = ?', slug], ['SELECT version FROM versions WHERE slug = ?', slug], goneQ([slug]));
  if (lost.length) return bad('H.uses: no resource ' + lost[0].value);
  const sent = new Set(Object.values(files).map((f) => f.sha256)), have = known(blobRows);
  for (const [k, { sha256, bytes }] of Object.entries(assets)) {
    if (!sent.has(sha256) && have.get(sha256) !== bytes) return bad('F.' + k + ': not in the store, send the file');
    files[k] = { sha256, bytes };
  }
  if (named.length) return err(409, nameTaken(pub));
  if (cur && cur.publisher !== publisher) return err(403, slug + ' belongs to publisher ' + cur.publisher);
  let version = meta.version;
  if (!version) {
    if (cur) { const [a, b, c] = semv(cur.latest); version = a + '.' + b + '.' + (c + 1); } else version = '1.0.0';
  }
  if (olds.some((r) => r.version === version) || wasGone(gone, slug, version)) return err(409, slug + '@' + version + ' exists');

  const blobs = await keep(env, have, Object.keys(bufs).map((f) => [files[f].sha256, f, bufs[f]]));
  const now = new Date().toISOString();
  // E: made here, never taken from meta.
  const nz = layouts.ngang;
  const size = nz.w === SIZE.w && nz.h === SIZE.h ? SIZE.size : nz.w + 'x' + nz.h;
  const specs = { size, w: nz.w, h: nz.h, scenes: scenes.length, loop_ms: scenes.reduce((n, s) => n + s.ms, 0),
    pdp_bytes: files['scene.pdp'].bytes, dpv_bytes: files['scene.dpv'] ? files['scene.dpv'].bytes : 0, runtime: RUNTIME, compiler };
  // The Lumix server's signature: this version passed our compiler and the card runtime (verified by the pusher).
  const m = { title, description, industry, tags, about, scenes, sections, specs, uses: meta.uses, verified: { compiler, runtime: RUNTIME, checked_at: checked || now } };
  const tagsJ = JSON.stringify(tags);
  const stmts = [blobs, savePublisher(env, pub, now), env.DB.prepare('DELETE FROM gone WHERE id = ?').bind(slug),
  env.DB.prepare('INSERT INTO versions (slug, version, files, compiler, meta, created, publisher, layouts, dict_industry, also_for, style, purpose, tone, description_yaml) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(slug, version, JSON.stringify(files), compiler, JSON.stringify(m), now, publisher, JSON.stringify(layouts), meta.dict_industry || '',
      JSON.stringify(meta.also_for || []), meta.style || '', meta.purpose || '', meta.tone || '', descYaml)];
  if (!cur || cmpVer(version, cur.latest) > 0) {
    stmts.push(
      env.DB.prepare('INSERT OR REPLACE INTO templates (slug, latest, title, description, tags, size, w, h, created, updated, publisher) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(slug, version, title, description, tagsJ, size, nz.w, nz.h, cur ? cur.created : now, now, publisher),
      env.DB.prepare('DELETE FROM templates_fts WHERE slug = ?').bind(slug),
      env.DB.prepare('INSERT INTO templates_fts (slug, title, description, tags) VALUES (?, ?, ?, ?)').bind(slug, title, description, tags.join(' ')),
      env.DB.prepare('DELETE FROM uses WHERE slug = ?').bind(slug),
      env.DB.prepare("INSERT OR IGNORE INTO uses (resource, slug) SELECT substr(value, 1, instr(value, '@') - 1), ? FROM json_each(?)").bind(slug, JSON.stringify(meta.uses)),
    );
  } else stmts.push(env.DB.prepare('UPDATE templates SET latest = latest WHERE slug = ?').bind(slug)); // its list of versions changed: a new rev
  await env.DB.batch(stmts);
  return published(env, url, '/v1/t/' + slug + '@' + version, 201);
}

// ---------------------------------------------------------------- resources (RESOURCES.md). One table, one row per version, latest = 1 on the newest.
export const FONT_ROLES = ['tieu-de', 'con-so', 'cau-phu', 'dien'];
export const FONT_WIDTHS = ['hep', 'vua', 'rong'];
const FONT_LICENSES = ['OFL-1.1', 'Apache-2.0', 'UFL-1.0'];
const FONT_MARKS = [...'₫•·–—…×°&%→★●'];
const FONT_STYLE = /^[1-9]00i?$/;
const KEY = /^[A-Za-z0-9]{1,64}$/;
const oneSentence = (s) => /[.!?…]$/.test(s) && !/[.!?…]\s/.test(s) && !s.includes('\n');
const between = (n, lo, hi) => typeof n === 'number' && n >= lo && n <= hi;
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const fontKey = (name) => name.replace(/[^A-Za-z0-9]/g, '');
const isHttps = (v) => str(v, 9, 300) && /^https:\/\/[^\s"<>]+$/.test(v);
const ttfName = (m, s) => fontKey(m.name) + '-' + s.style + '.ttf';
const PICTURE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}\.(png|jpg|webp)$/;

// What each kind adds to the common keys: its keys, its rule, the files it must come with, how many more pictures it may bring.
function checkFont(m) {
  if (!fontKey(m.name)) return 'name: at least one of A-Z a-z 0-9';
  if (!m.tones.length) return 'tones: 1..4 of ' + Object.keys(RES_TONES).join(', ');
  if (!list(m.alias, 0, 8, (x) => KEY.test(x))) return 'alias: 0..8 names of A-Z a-z 0-9, no duplicate';
  if (!Object.hasOwn(FONT_CLASSES, m.class)) return 'class: one of ' + Object.keys(FONT_CLASSES).join(', ');
  if (!list(m.roles, 1, 4, (x) => FONT_ROLES.includes(x))) return 'roles: 1..4 of ' + FONT_ROLES.join(', ');
  if (!str(m.use, 20, 160) || !oneSentence(m.use)) return 'use: one sentence, 20..160 characters';
  if (!list(m.pairs, 0, 4, (x) => x.startsWith('font/') && isResId(x) && x !== m.id)) return 'pairs: 0..4 ids of other fonts, no duplicate';
  if (m.vietnamese !== true) return 'vietnamese: must be true (every style has the 134 accented letters)';
  if (!list(m.missing, 0, FONT_MARKS.length, (x) => FONT_MARKS.includes(x))) return 'missing: characters of ' + FONT_MARKS.join(' ');
  if (!FONT_WIDTHS.includes(m.width)) return 'width: one of ' + FONT_WIDTHS.join(', ');
  if (!Array.isArray(m.styles) || m.styles.length < 1 || m.styles.length > 12) return 'styles: 1..12 styles';
  for (const [i, s] of m.styles.entries()) {
    const at = 'styles[' + i + ']';
    if (!isObj(s) || Object.keys(s).some((k) => !['style', 'cap', 'advance', 'stem'].includes(k))) return at + ': {style, cap, advance, stem} only';
    if (typeof s.style !== 'string' || !FONT_STYLE.test(s.style)) return at + '.style: 100..900, i at the end for italic';
    if (m.styles.findIndex((x) => x.style === s.style) !== i) return at + '.style: duplicate';
    if (!between(s.cap, 0.2, 2)) return at + '.cap: 0.2..2';
    if (!between(s.advance, 0.1, 5)) return at + '.advance: 0.1..5';
    if (!between(s.stem, 0.001, 1)) return at + '.stem: 0.001..1';
  }
  if (!FONT_LICENSES.includes(m.license)) return 'license: one of ' + FONT_LICENSES.join(', ');
  for (const k of ['license_url', 'source']) if (!isHttps(m[k])) return k + ': https URL';
  for (const k of ['copyright', 'designer']) if (!str(m[k], 1, 400)) return k + ': 1..400 characters, no outer spaces';
  return null;
}
function checkImage(m) {
  if (typeof m.file !== 'string' || !PICTURE.test(m.file) || PREVIEWS.includes(m.file)) return 'file: name of a .png .jpg .webp file';
  for (const k of ['w', 'h']) if (!isInt(m[k]) || !between(m[k], 1, 8192)) return k + ': integer 1..8192';
  if (typeof m.focus !== 'string' || !/^(\d\d?|100),(\d\d?|100)$/.test(m.focus)) return 'focus: "x,y" in percent';
  for (const k of ['license', 'author', 'source']) if (!str(m[k], 1, 300)) return k + ': required, 1..300 characters';
  return isHttps(m.license_url) ? null : 'license_url: https URL';
}
function checkRecipe(m) {
  const r = m.recipe;
  if (!isObj(r) || !isObj(r.put) || Object.keys(r).some((k) => !['put', 'khoi', 'tao'].includes(k)) || (r.khoi !== undefined && !isObj(r.khoi)) ||
    (r.tao !== undefined && !Array.isArray(r.tao))) return 'recipe: {put: {}, khoi?: {}, tao?: []}';
  if (new TextEncoder().encode(JSON.stringify(r)).length > MAX_RECIPE) return 'recipe: larger than 128 KB';
  if (!list(m.adjust, 0, 64, (x) => /^[a-z_]{1,24}$/.test(x))) return 'adjust: 0..64 keys of a-z _, no duplicate';
  return isInt(m.colors) && between(m.colors, 0, 16) ? null : 'colors: integer 0..16';
}
const RECIPE = { keys: ['recipe', 'adjust', 'colors'], check: checkRecipe, files: () => [], more: 16 };
// kind -> its rule
const KINDS = {
  font: { keys: ['alias', 'class', 'roles', 'use', 'pairs', 'vietnamese', 'missing', 'width', 'styles', 'license', 'license_url', 'copyright', 'designer', 'source'],
    check: checkFont, files: (m) => [...m.styles.map((s) => ttfName(m, s)), 'LICENSE.txt'], more: 0 },
  border: RECIPE, background: RECIPE, effect: RECIPE, shape: RECIPE, motion: RECIPE,
  image: { keys: ['file', 'w', 'h', 'focus', 'license', 'license_url', 'author', 'source'], check: checkImage, files: (m) => [m.file], more: 0 },
};
const RES_KEYS = ['id', 'version', 'kind', 'name', 'description', 'tags', 'tones', 'industries', 'scope'];

// The rules every kind shares, then those of its own.
export function checkResource(m) {
  if (!isObj(m)) return 'meta: object required';
  if (!Object.hasOwn(KINDS, m.kind)) return 'kind: one of ' + RES_KINDS.join(', ');
  const own = KINDS[m.kind];
  for (const k of Object.keys(m)) if (!RES_KEYS.includes(k) && !own.keys.includes(k)) return k + ': not accepted (set by the server or unknown)';
  if (typeof m.id !== 'string' || !isResId(m.id) || !m.id.startsWith(m.kind + '/')) return 'id: ' + m.kind + '/<a-z 0-9 -, 1..64>';
  if (typeof m.version !== 'string' || !SEMVER.test(m.version)) return 'version: x.y.z';
  if (!str(m.name, 2, 60)) return 'name: 2..60 characters, no outer spaces';
  if (!str(m.description, 20, 200) || !oneSentence(m.description)) return 'description: one sentence, 20..200 characters';
  if (!list(m.tags, 0, 12, (x) => x.length <= 32 && TAG.test(x))) return 'tags: 0..12 slugs, no duplicate';
  if (!list(m.tones, 0, 4, (x) => Object.hasOwn(RES_TONES, x))) return 'tones: 0..4 of ' + Object.keys(RES_TONES).join(', ');
  if (!list(m.industries, 0, 6, (x) => INDUSTRIES.includes(x))) return 'industries: 0..6 of ' + INDUSTRIES.join(', ');
  if (m.scope !== undefined && !['shared', 'template'].includes(m.scope)) return 'scope: shared or template';
  return own.check(m);
}

// Same hash and kind = same thing. Keys sorted; where it stands, when, with which words and what may be adjusted (keys of `put`) are not part of it.
const PLACE = new Set(['o', 'id', 'ta', 'rect', 'square', 'tall', 'from', 'to', 'chu']);
const canon = (v, drop) => JSON.stringify(v, (k, x) => (isObj(x) ? Object.fromEntries(Object.entries(x).filter(([n]) => !drop?.has(n)).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
const canonRecipe = ({ put, khoi, tao }, adjust) => '{' + [khoi && '"khoi":' + canon(khoi), '"put":' + canon(put, new Set([...PLACE, ...adjust])), tao && '"tao":' + canon(tao)].filter(Boolean).join(',') + '}';
const hashOf = (m, files) => sha256hex(new TextEncoder().encode([...(m.recipe ? [canonRecipe(m.recipe, m.adjust)] : []),
  ...files.filter((f) => !PREVIEWS.includes(f.path) && f.path !== 'LICENSE.txt').map((f) => f.sha256).sort()].join('\n')));

async function pushResource(env, request, url) {
  const pub = await account(env, request);
  if (pub instanceof Response) return pub;
  let form, meta;
  try { form = await formOf(request); } catch { return err(400, 'body must be multipart/form-data'); }
  try { meta = JSON.parse(form.get('meta')); } catch { return err(400, 'meta: invalid JSON'); }
  const [r] = await storeResources(env, pub, [{ meta, entries: [...form.entries()].filter(([k]) => k !== 'meta') }]);
  return r.error ? err(r.status, r.error) : published(env, url, '/v1/resource/' + r.id + '@' + r.version, r.status);
}

// Many resources in one request: `items` = [meta, ...], the files of item i are named "<i>/<file>". Answers in the same order, {id, version} or {error}:
// one that is refused does not stop the others. An id that is another thing's gets a new ending here, so always use the id that comes back.
const MAX_BATCH = 40;
async function pushResources(env, request) {
  const pub = await account(env, request);
  if (pub instanceof Response) return pub;
  let form, metas;
  try { form = await formOf(request); } catch { return err(400, 'body must be multipart/form-data'); }
  try { metas = JSON.parse(form.get('items')); } catch { metas = null; }
  if (!Array.isArray(metas) || !metas.length || metas.length > MAX_BATCH) return err(400, 'items: JSON array of 1 to ' + MAX_BATCH + ' meta');
  const items = metas.map((meta) => ({ meta, entries: [] }));
  for (const [k, v] of form.entries()) {
    if (k === 'items') continue;
    const [, i, f] = /^(\d{1,2})\/(.+)$/.exec(k) || [];
    if (!items[i]) return err(400, k + ': name files "<index in items>/<file>"');
    items[i].entries.push([f, v]);
  }
  const out = await storeResources(env, pub, items, 3);
  return json({ items: out.map(({ id, version, error }) => (error ? { error } : { id, version })), rev: env.DB.rev });
}

// The rules one resource must pass by itself: {error}, or {meta, own, bufs, files, hash}.
async function checkFiles({ meta, entries }) {
  const bad = (error) => ({ status: 400, error });
  const mErr = checkResource(meta);
  if (mErr) return bad(mErr);
  const own = KINDS[meta.kind], names = own.files(meta), bufs = {}, files = {};
  for (const [k, v] of entries) {
    if (!names.includes(k) && !PREVIEWS.includes(k) && !(own.more && PICTURE.test(k)))
      return bad(k + ': file not accepted (only ' + [...names, PREVIEWS.join(' or '), ...(own.more ? ['pictures .png .jpg .webp'] : [])].join(', ') + ')');
    if (typeof v === 'string') return bad(k + ': must be a file');
    if (v.size > MAX_FILE) return bad(k + ': larger than 2 MiB');
    if (!v.size) return bad(k + ': empty');
    bufs[k] = await v.arrayBuffer();
    const wrong = wrongType(k, bufs[k]);
    if (wrong) return bad(k + ': ' + wrong);
    files[k] = { path: k, sha256: await sha256hex(bufs[k]), bytes: bufs[k].byteLength };
  }
  for (const f of names) if (!files[f]) return bad(f + ': required');
  if (PREVIEWS.filter((f) => files[f]).length !== 1) return bad('preview.webp: required (or preview.png, not both)');
  if (Object.keys(files).length > names.length + 1 + own.more) return bad('files: at most ' + own.more + ' pictures besides the preview');
  return { meta, bufs, files, hash: await hashOf(meta, Object.values(files)) };
}

// Stores them in turn, so the same thing twice ends as one: `rows` and `fontNames` are what the store has and follow what is taken in here. One call to ask, one to write.
// Answers {status, id, version} or {status, error} for each. spare = how many other ids to try when the id is another thing's.
async function storeResources(env, pub, items, spare = 0) {
  const all = [];
  for (const it of items) all.push(await checkFiles(it));
  const good = all.filter((r) => !r.error);
  for (const r of good) {
    const { id, name, alias } = r.meta;
    r.ids = [id, ...Array.from({ length: spare }, () => id.slice(0, id.indexOf('/') + 60).replace(/-+$/, '') + '-' + (100 + crypto.getRandomValues(new Uint32Array(1))[0] % 900))];
    r.names = r.meta.kind === 'font' ? [fontKey(name), ...alias] : [];
  }
  const ids = good.flatMap((r) => r.ids), DB = env.DB;
  const asked = await ask(env,
    ['SELECT id, version, kind, hash, publisher FROM resources WHERE id' + IN + " OR (kind, hash) IN (SELECT json_extract(value, '$[0]'), json_extract(value, '$[1]') FROM json_each(?)) ORDER BY created", ids, good.map((r) => [r.meta.kind, r.hash])],
    ["SELECT f.id, n.value AS name FROM resources f, json_each(json_insert(json_extract(f.meta, '$.alias'), '$[#]', json_extract(f.meta, '$.key'))) n " +
      "WHERE f.kind = 'font' AND f.latest = 1 AND lower(n.value) IN (SELECT lower(value) FROM json_each(?))", good.flatMap((r) => r.names)],
    goneQ(ids), nameQ(pub), knownQ(good.flatMap((r) => Object.values(r.files).map((f) => f.sha256))));
  const [rows, , gone, named, blobRows] = asked, now = new Date().toISOString(), writes = [], parts = [];
  let fontNames = asked[1];
  const store = ({ meta, bufs, files, hash, names }, id) => {
    const { id: _, version, kind, name, scope = 'shared', recipe, ...rest } = meta;
    // The same thing under another name, or this very version again: answer with the one the store has. A later version of its own id may repeat it (new words, same thing).
    const twins = rows.filter((r) => r.kind === kind && r.hash === hash && (r.id !== id || r.version === version)), same = twins.find((r) => r.id === id) || twins[0];
    if (same) return { status: 200, id: same.id, version: same.version };
    const old = rows.filter((r) => r.id === id);
    if (old.length && old[0].publisher !== pub.id) return { status: 403, error: id + ' belongs to publisher ' + old[0].publisher };
    if (old.some((r) => r.version === version) || wasGone(gone, id, version)) return { status: 409, error: id + '@' + version + ' exists' };
    const newest = old.every((r) => cmpVer(version, r.version) > 0);
    if (kind === 'font') {
      rest.key = names[0];
      // A name must lead to one font only: key and aliases against those of every other font, without case.
      const taken = fontNames.find((f) => f.id !== id && names.some((n) => n.toLowerCase() === f.name.toLowerCase()));
      if (taken) return { status: 400, error: 'alias: ' + taken.name + ' already names ' + taken.id };
      rest.styles = meta.styles.map((s) => { const { path: file, sha256, bytes } = files[ttfName(meta, s)];
        return { style: s.style, weight: parseInt(s.style, 10), italic: s.style.endsWith('i'), name: rest.key + '-' + s.style, file, sha256, bytes, cap: s.cap, advance: s.advance, stem: s.stem,
          min_px: Math.max(6, Math.ceil(1 / s.stem)) }; });
    }
    if (named.length) return { status: 409, error: nameTaken(pub) };
    if (newest && kind === 'font') fontNames = [...fontNames.filter((f) => f.id !== id), ...names.map((n) => ({ id, name: n }))];
    rows.push({ id, version, kind, hash, publisher: pub.id });
    parts.push(...Object.keys(bufs).map((f) => [files[f].sha256, f, bufs[f]]));
    writes.push(DB.prepare('DELETE FROM gone WHERE id = ?').bind(id), ...(newest ? [DB.prepare('UPDATE resources SET latest = 0 WHERE id = ? AND latest = 1').bind(id)] : []),
      DB.prepare('INSERT INTO resources (id, version, kind, latest, scope, publisher, name, hash, meta, recipe, files, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(id, version, kind, newest ? 1 : 0, scope, pub.id, name, hash, JSON.stringify({ id, version, kind, name, scope, ...rest }), recipe ? JSON.stringify(recipe) : '', JSON.stringify(Object.values(files)), now));
    return { status: 201, id, version };
  };
  const out = all.map((r) => {
    if (r.error) return r;
    let done;
    for (const id of r.ids) { done = store(r, id); if (!/^\S+ (exists|belongs to publisher \S+)$/.test(done.error)) break; }
    return done;
  });
  if (writes.length) await DB.batch([await keep(env, known(blobRows), parts), savePublisher(env, pub, now), ...writes]);
  return out;
}

const MAX_DELETE = 100;
// Takes the publisher's own templates and resources out for good, files too. A resource some remaining template uses stays: that template could not be
// opened for editing any more. The name and last version stay in `gone`, so copies hear of it (sync) and no address ever leads to other bytes.
async function remove(env, request) {
  const pub = await account(env, request);
  if (pub instanceof Response) return pub;
  let b;
  try { b = await request.json(); } catch { return err(400, 'body must be JSON'); }
  const { templates = [], resources = [] } = isObj(b) ? b : {};
  for (const [k, l, ok] of [['templates', templates, (x) => SLUG.test(x)], ['resources', resources, isResId]])
    if (!Array.isArray(l) || l.length > MAX_DELETE || !l.every((x) => typeof x === 'string' && ok(x))) return err(400, k + ': at most ' + MAX_DELETE + ' ids');
  const DB = env.DB, SHA_T = "SELECT json_extract(f.value, '$.sha256') FROM versions v, json_each(v.files) f", SHA_R = "SELECT json_extract(f.value, '$.sha256') FROM resources r, json_each(r.files) f";
  const [tRows, rRows, uses, files] = await ask(env, ['SELECT slug AS id, publisher FROM templates WHERE slug' + IN, templates], ['SELECT id, publisher FROM resources WHERE latest = 1 AND id' + IN, resources],
    ['SELECT resource, slug FROM uses WHERE resource' + IN, resources], [SHA_T.replace(') FROM', ') AS sha FROM') + ' WHERE v.slug' + IN + ' UNION ' + SHA_R + ' WHERE r.id' + IN, templates, resources]);
  const kept = [], pick = (ids, rows) => [...new Set(ids)].filter((id) => {
    const r = rows.find((x) => x.id === id), error = !r ? 'not found' : r.publisher !== pub.id ? 'belongs to publisher ' + r.publisher : '';
    if (error) kept.push({ id, error });
    return !error;
  });
  const ts = pick(templates, tRows), used = Map.groupBy(uses.filter((u) => !ts.includes(u.slug)), (r) => r.resource);
  const rs = pick(resources, rRows).filter((id) => !used.has(id) || !kept.push({ id, error: 'used by templates', templates: used.get(id).map((r) => r.slug) }));
  if (ts.length + rs.length) {
    const T = JSON.stringify(ts), R = JSON.stringify(rs), now = new Date().toISOString();
    const done = await DB.batch([
      DB.prepare('INSERT OR REPLACE INTO gone (id, version, at) SELECT slug, latest, ? FROM templates WHERE slug' + IN + ' UNION ALL SELECT id, version, ? FROM resources WHERE latest = 1 AND id' + IN).bind(now, T, now, R),
      ...['templates', 'templates_fts', 'versions', 'uses'].map((t) => DB.prepare('DELETE FROM ' + t + ' WHERE slug' + IN).bind(T)),
      DB.prepare('DELETE FROM resources WHERE id' + IN).bind(R),
      // contents nothing else holds. A publish that checked for one of them a moment ago would miss it: the factory does not delete while it publishes
      DB.prepare('DELETE FROM blobs WHERE sha256' + IN + ' AND sha256 NOT IN (' + SHA_T + ' UNION ' + SHA_R + ') RETURNING sha256').bind(JSON.stringify(files.map((r) => r.sha))),
    ]);
    const dead = done.at(-1).results.map((r) => 'blob/' + r.sha256);
    for (let i = 0; i < dead.length; i += 1000) await env.FILES.delete(dead.slice(i, i + 1000));
  }
  return json({ templates: ts, resources: rs, kept, rev: DB.rev });
}

const WRITES = { '/v1/push': push, '/v1/resources': pushResource, '/v1/resources/batch': pushResources, '/v1/delete': remove, '/v1/blobs/check': checkBlobs };
async function answer(request, env, ctx) {
  const url = new URL(request.url), path = url.pathname;
  try {
    if (request.method === 'POST') {
      if (path === '/v1/backup') return await backup(env, request);
      if (!Object.hasOwn(WRITES, path)) return err(405, 'method not allowed');
      const res = await WRITES[path]({ ...env, DB: remote(env, url.origin) }, request, url);
      if (res.ok) await caches.default.delete(revKey(url.origin)); // the publisher sees it at once
      return res;
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') return err(405, 'method not allowed');
    if (/^\/v1(\/|$)/.test(path)) return await catalog(request, env, ctx, url);
    let m = /^\/b\/([0-9a-f]{64})\/([A-Za-z0-9._-]+)$/.exec(path);
    if (m) return await edge(request, ctx, () => serve(env, m[2], m[1]));
    const db = { ...env, DB: remote(env, url.origin) };
    m = /^\/f\/r\/([a-z]+\/[a-z0-9-]+)\/(\d+\.\d+\.\d+)\/([^/]+)$/.exec(path);
    if (m) return await edge(request, ctx, () => getResourceFile(db, m[1], m[2], m[3]));
    m = /^\/f\/([^/]+)\/([^/]+)\/([^/]+|assets\/.+)$/.exec(path);
    if (m) return await edge(request, ctx, () => getFile(db, m[1], m[2], m[3]));
    return err(404, 'not found');
  } catch (e) {
    console.error(e);
    return e.down ? err(503, 'the store is out of reach, try again in a minute') : err(500, 'internal error');
  }
}
export default {
  async fetch(request, env, ctx) {
    const res = request.method === 'OPTIONS' ? new Response(null, { status: 204 }) : await answer(request, env, ctx), out = new Response(res.body, res);
    for (const k in CORS) out.headers.set(k, CORS[k]);
    return out;
  },
};
