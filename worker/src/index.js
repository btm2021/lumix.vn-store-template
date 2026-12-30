// template.lumix.vn: template catalog (D1) + files (R2). Flux 1.8.4, LPDP v5 only.
// Hard rules for a template (RULES.md): A title/description/industry/tags (+ optional dict_industry, also_for, style, purpose, tone),
// B about, C scenes + scene-<i>.png, D 4 sections, E specs made by the server, F assets/ (optional fonts, baked images, licences),
// G three layouts (vuong, doc), idea.yaml, description_yaml (all optional: contract 2). Any rule broken = 400 naming the rule and field.
// H compose.json + meta.uses: a template is a composition of resources.
// Resources (RESOURCES.md): fonts, borders, backgrounds, effects, shapes, images, motions in one table: /v1/resources, /v1/resource/<id>, /f/r/...
// Every file, of a template or a resource, is kept once in R2 as blob/<sha256>; the rows map a path to its sha256.
const MAX_FILE = 2 * 1024 * 1024;
const MAX_SCENES = 8;
const SCENE_PNGS = Array.from({ length: MAX_SCENES }, (_, i) => 'scene-' + (i + 1) + '.png');
// G: layouts besides the original ngang (scene.* / scene-<i>.png keep their names). Files of a layout come as a set.
export const LAYOUTS = ['ngang', 'vuong', 'doc'];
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
const DEFAULT_LAYOUTS = { ngang: { w: 192, h: 64 } };
export const PURPOSES = ['gioi-thieu', 'khuyen-mai', 'bang-gia', 'thong-bao', 'su-kien', 'dat-lich'];
export const TONES = ['than-mat', 'trang-trong', 'manh', 'vui'];
const PNG_SIG = [137, 80, 78, 71, 13, 10, 26, 10];
// F: assets/<path> (fonts, baked images, licences) that scene.dom refers to; the browser compiler needs them to rebuild the .pdp.
const ASSET_PATH = /^assets\/([A-Za-z0-9._-]+\/){0,3}[A-Za-z0-9._-]+$/;
const ASSET_EXT = ['.ttf', '.bin', '.png', '.jpg', '.txt'];
const MAX_ASSETS = 480;
const MAX_ASSETS_TOTAL = 16 * 1024 * 1024;
const TTF_MAGIC = ['\0\x01\0\0', 'true', 'OTTO'];
const SLUG = /^[a-z0-9][a-z0-9-]{0,63}$/;
const TAG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const SEMVER = /^(\d+)\.(\d+)\.(\d+)$/;
const SHA = /^[0-9a-f]{64}$/;
const PUB = /^[a-z0-9][a-z0-9-]{1,31}$/;
const RUNTIME = 'flux-1.8.4';
const SIZE = { size: '2x3', w: 192, h: 64 }; // default panel when meta has no layouts (old clients)
export const INDUSTRIES = ['cafe', 'nha-hang', 'ban-le', 'dien-thoai', 'thoi-trang', 'my-pham', 'y-te', 'giao-duc', 'tai-chinh',
  'bat-dong-san', 'su-kien', 'le-tet', 'thong-tin', 'khac'];
export const SECTION_TITLES = ['Dùng cho ai', 'Tuỳ biến', 'Thông số kỹ thuật', 'Lưu ý khi dùng'];
const META_KEYS = ['slug', 'version', 'title', 'description', 'industry', 'tags', 'about', 'scenes', 'sections',
  'layouts', 'dict_industry', 'also_for', 'style', 'purpose', 'tone', 'uses'];
const DICT_SLUG = /^[a-z0-9][a-z0-9-]*$/;
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, OPTIONS', 'Access-Control-Allow-Headers': '*' };

const json = (body, status = 200, cors = true) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...(cors ? CORS : {}) } });
const err = (status, msg, cors = true) => json({ error: msg }, status, cors);

const semv = (v) => SEMVER.exec(v).slice(1).map(Number);
const cmpVer = (a, b) => { const x = semv(a), y = semv(b); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; };
const contentType = (f) => f.endsWith('.png') ? 'image/png' : f.endsWith('.jpg') ? 'image/jpeg' : f.endsWith('.ttf') ? 'font/ttf'
  : f.endsWith('.webp') ? 'image/webp' : f.endsWith('.json') ? 'application/json; charset=utf-8'
  : f.endsWith('.yaml') ? 'text/yaml; charset=utf-8'
  : f.endsWith('.dom') || f.endsWith('.txt') ? 'text/plain; charset=utf-8' : 'application/octet-stream';
// null if f is an accepted assets/ path, else why not (used by push for the 400 and by getFile for the 404).
const assetPathErr = (f) => !ASSET_PATH.test(f) || f.split('/').some((s) => s === '.' || s === '..')
  ? 'path must be assets/<up to 3 dirs>/<file>, characters A-Za-z0-9._-, no . or .. segment'
  : !ASSET_EXT.some((e) => f.endsWith(e)) ? 'extension must be ' + ASSET_EXT.join(' ') : null;
const fileUrl = (origin, slug, version, f) => origin + '/f/' + slug + '/' + version + '/' + f;

async function sha256hex(buf) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', buf));
  return Array.from(d, (b) => b.toString(16).padStart(2, '0')).join('');
}

// Who pushes (templates and resources): a store account (Supabase Auth) with app_metadata.template_publisher = {id, name, bio}, set by the owner only.
// user_metadata is never read: users edit it themselves, and anyone can sign up. Returns {id, name, key, bio} or a Response.
async function account(env, request) {
  const auth = request.headers.get('Authorization') || '';
  if (!/^Bearer \S+$/.test(auth)) return err(401, 'unauthorized', false);
  let r, u;
  try {
    r = await fetch(env.AUTH_URL + '/auth/v1/user', { headers: { apikey: env.AUTH_KEY, Authorization: auth }, signal: AbortSignal.timeout(8000) });
    if (r.ok) u = await r.json();
  } catch { return err(503, 'sign-in service unavailable, try again', false); }
  if (r.status >= 500 || r.status === 429) return err(503, 'sign-in service unavailable, try again', false);
  if (!u?.id) return err(401, 'unauthorized', false);
  const { id, name, bio = '' } = u.app_metadata?.template_publisher || {};
  if (typeof id !== 'string' || !PUB.test(id) || typeof name !== 'string' || !name.trim() || nchars(name.trim()) > 48 ||
    typeof bio !== 'string' || nchars(bio) > 280) return err(403, 'this account may not publish templates', false);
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
  if (dv.getUint32(0, false) !== 0x4c504450) return name + ': bad magic (want LPDP)';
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
  const w = dv.getUint32(16, false), h = dv.getUint32(20, false);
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

const sceneUrls = (origin, slug, ver, n) => SCENE_PNGS.slice(0, n).map((f) => fileUrl(origin, slug, ver, f));
const sceneName = (layout, i) => (layout === 'ngang' ? 'scene-' + (i + 1) + '.png' : 'scene-' + layout + '-' + (i + 1) + '.png');
const parseLayouts = (j) => { try { return JSON.parse(j) || DEFAULT_LAYOUTS; } catch { return DEFAULT_LAYOUTS; } };
const layoutNames = (L) => LAYOUTS.filter((k) => L[k]);
const parseList = (j) => { try { const a = JSON.parse(j); return Array.isArray(a) ? a : []; } catch { return []; } };

function ftsQuery(q) {
  const toks = q.split(/\s+/).filter(Boolean).slice(0, 16);
  return toks.length ? toks.map((t) => '"' + t.replace(/"/g, '""') + '"*').join(' ') : null;
}

async function search(env, url) {
  const p = url.searchParams;
  const page = Math.max(1, parseInt(p.get('page'), 10) || 1);
  const per = Math.min(100, Math.max(1, parseInt(p.get('per'), 10) || 48));
  const where = [], args = [];
  const q = ftsQuery(p.get('q') || '');
  if (q) { where.push('t.slug IN (SELECT slug FROM templates_fts WHERE templates_fts MATCH ?)'); args.push(q); }
  for (const tag of (p.get('tags') || '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 8)) {
    where.push('EXISTS (SELECT 1 FROM json_each(t.tags) WHERE value = ?)'); args.push(tag);
  }
  for (const [k, col] of [['size', 't.size'], ['publisher', 't.publisher'], ['industry', "json_extract(v.meta, '$.industry')"],
    ['dict_industry', 'v.dict_industry'], ['style', 'v.style']]) {
    const v = p.get(k);
    if (v) { where.push(col + ' = ?'); args.push(v); }
  }
  if (p.get('uses')) { where.push('t.slug IN (SELECT slug FROM uses WHERE resource = ?)'); args.push(p.get('uses')); }
  if (p.get('layout')) { where.push('EXISTS (SELECT 1 FROM json_each(v.layouts) WHERE key = ?)'); args.push(p.get('layout')); }
  const w = where.length ? ' WHERE ' + where.join(' AND ') : '';
  const from = ' FROM templates t JOIN versions v ON v.slug = t.slug AND v.version = t.latest JOIN publishers p ON p.id = t.publisher';
  const total = (await env.DB.prepare('SELECT COUNT(*) AS n' + from + w).bind(...args).first()).n;
  const { results } = await env.DB.prepare(
    'SELECT t.slug, t.latest, t.title, t.description, t.tags, t.size, t.w, t.h, t.created, t.publisher, p.name AS pname, v.meta, v.layouts, v.dict_industry, v.style' + from + w +
    ' ORDER BY t.updated DESC, t.slug LIMIT ? OFFSET ?').bind(...args, per, (page - 1) * per).all();
  return json({
    total, page, per,
    items: results.map((r) => {
      const m = JSON.parse(r.meta), imgs = sceneUrls(url.origin, r.slug, r.latest, m.specs.scenes);
      return {
        slug: r.slug, version: r.latest, title: r.title, description: r.description, industry: m.industry, tags: JSON.parse(r.tags),
        size: r.size, w: r.w, h: r.h, publisher: { id: r.publisher, name: r.pname },
        cover: imgs[0], images: imgs.slice(0, 4), scenes_n: m.specs.scenes, loop_ms: m.specs.loop_ms,
        created: r.created,
        layouts: layoutNames(parseLayouts(r.layouts)), dict_industry: r.dict_industry, style: r.style,
      };
    }),
  });
}

async function entry(env, origin, slug, version) {
  const t = await env.DB.prepare('SELECT t.latest, t.publisher, p.name AS pname FROM templates t JOIN publishers p ON p.id = t.publisher WHERE t.slug = ?').bind(slug).first();
  if (!t) return null;
  const ver = version || t.latest;
  const v = await env.DB.prepare('SELECT * FROM versions WHERE slug = ? AND version = ?').bind(slug, ver).first();
  if (!v) return null;
  const { results } = await env.DB.prepare('SELECT version FROM versions WHERE slug = ?').bind(slug).all();
  const m = JSON.parse(v.meta), files = JSON.parse(v.files);
  for (const f in files) files[f].url = fileUrl(origin, slug, ver, f);
  const imgs = sceneUrls(origin, slug, ver, m.scenes.length);
  const layouts = parseLayouts(v.layouts), names = layoutNames(layouts);
  return {
    slug, version: ver, title: m.title, description: m.description, industry: m.industry, tags: m.tags, about: m.about,
    scenes: m.scenes.map((s, i) => ({ ...s, image: imgs[i],
      images: Object.fromEntries(names.map((l) => [l, fileUrl(origin, slug, ver, sceneName(l, i))])) })),
    sections: m.sections, specs: m.specs,
    publisher: { id: t.publisher, name: t.pname }, verified: m.verified, created: v.created,
    versions: results.map((r) => r.version).sort(cmpVer).reverse(),
    files,
    layouts, dict_industry: v.dict_industry, also_for: parseList(v.also_for), style: v.style, purpose: v.purpose, tone: v.tone,
    description_yaml: v.description_yaml,
    uses: m.uses.length ? await usedResources(env, origin, m.uses) : [],
  };
}

async function getTemplate(env, url, ref) {
  let slug, version;
  try { [slug, version] = decodeURIComponent(ref).split('@'); } catch { return err(404, 'not found'); }
  if (!SLUG.test(slug) || (version !== undefined && !SEMVER.test(version))) return err(404, 'not found');
  const e = await entry(env, url.origin, slug, version);
  return e ? json(e) : err(404, 'not found');
}

// Immutable files are kept in the Cloudflare edge cache too, so after the first request anywhere they never touch D1 / R2 again.
// Clients keep them a year (immutable).
async function edge(request, ctx, make) {
  if (request.method !== 'GET' || !ctx || typeof caches === 'undefined') return make();
  const key = new Request(request.url);
  const hit = await caches.default.match(key);
  if (hit) return hit;
  const res = await make();
  if (res.status === 200) ctx.waitUntil(caches.default.put(key, res.clone()));
  return res;
}

// Catalogue answers read the whole table (D1 bills rows read), so each edge location asks D1 at most once per LIST_FRESH for one address.
// The kept answer lives a day: when D1 fails, an old list is better than a 500. Questions with a cursor (since=) are small and always go to D1.
const LIST_FRESH = 600e3;
async function catalog(request, ctx, url, make) {
  if (request.method !== 'GET' || !ctx || typeof caches === 'undefined' || url.searchParams.has('since')) return make();
  url.searchParams.sort();
  const key = new Request(url), hit = await caches.default.match(key);
  const out = (res) => { const r = new Response(res.body, res); r.headers.set('Cache-Control', 'no-cache'); return r; };
  if (hit && Date.now() - Number(hit.headers.get('X-Read-At')) < LIST_FRESH) return out(hit);
  let res;
  try { res = await make(); } catch (e) { if (!hit) throw e; console.error(e); return out(hit); }
  if (res.status !== 200) return res;
  const copy = new Response(res.clone().body, res);
  copy.headers.set('Cache-Control', 'public, max-age=86400'); copy.headers.set('X-Read-At', String(Date.now()));
  ctx.waitUntil(caches.default.put(key, copy));
  return out(res);
}

async function getFile(env, slug, version, f) {
  if (!SLUG.test(slug) || !SEMVER.test(version) || !(FILES.includes(f) || (f.startsWith('assets/') && !assetPathErr(f)))) return err(404, 'not found');
  return serve(env, f, await env.DB.prepare("SELECT json_extract(f.value, '$.sha256') AS sha FROM versions v, json_each(v.files) f WHERE v.slug = ? AND v.version = ? AND f.key = ?")
    .bind(slug, version, f).first());
}
async function getResourceFile(env, id, version, f) {
  if (!isResId(id)) return err(404, 'not found');
  return serve(env, f, await env.DB.prepare("SELECT json_extract(f.value, '$.sha256') AS sha FROM resources r, json_each(r.files) f WHERE r.id = ? AND r.version = ? AND json_extract(f.value, '$.path') = ?")
    .bind(id, version, f).first());
}
async function serve(env, f, row) {
  const obj = row && await env.FILES.get('blob/' + row.sha);
  if (!obj) return err(404, 'not found');
  return new Response(obj.body, {
    headers: { ...CORS, 'Content-Type': contentType(f), 'Cache-Control': 'public, max-age=31536000, immutable', ...(obj.httpEtag ? { ETag: obj.httpEtag } : {}) },
  });
}

// Which of these contents the store has: Map sha256 -> bytes.
async function known(env, shas) {
  const { results } = await env.DB.prepare('SELECT sha256, bytes FROM blobs WHERE sha256 IN (SELECT value FROM json_each(?))').bind(JSON.stringify(shas)).all();
  return new Map(results.map((r) => [r.sha256, r.bytes]));
}
async function checkBlobs(env, request) {
  let b;
  try { b = await request.json(); } catch { return err(400, 'body must be JSON'); }
  if (!Array.isArray(b?.sha256) || b.sha256.length > 1000 || !b.sha256.every((x) => typeof x === 'string' && SHA.test(x))) return err(400, 'sha256: at most 1000 of 64 hex digits');
  const have = await known(env, b.sha256);
  return json({ missing: [...new Set(b.sha256)].filter((x) => !have.has(x)) });
}
// Store contents under their sha256, those already there are not written again. Returns the statement that records them.
async function keep(env, bufs, files) {
  const by = new Map(Object.keys(bufs).map((f) => [files[f].sha256, f])), have = await known(env, [...by.keys()]);
  const fresh = [...by].filter(([sha]) => !have.has(sha));
  // A template brings up to 140 files; one after another took over a minute.
  await Promise.all(fresh.map(([sha, f]) => env.FILES.put('blob/' + sha, bufs[f], { httpMetadata: { contentType: contentType(f) } })));
  return env.DB.prepare("INSERT OR IGNORE INTO blobs (sha256, bytes) SELECT json_extract(value, '$[0]'), json_extract(value, '$[1]') FROM json_each(?)")
    .bind(JSON.stringify(fresh.map(([sha, f]) => [sha, bufs[f].byteLength])));
}

const nameTaken = async (env, pub) => (await env.DB.prepare('SELECT 1 AS x FROM publishers WHERE name_key = ? AND id <> ?').bind(pub.key, pub.id).first())
  ? err(409, 'publisher name ' + pub.name + ' is taken', false) : null;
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
  try { form = await formOf(request); } catch { return err(400, 'body must be multipart/form-data', false); }
  const bad = (msg) => err(400, msg, false);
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
  const lost = await env.DB.prepare('SELECT u.value FROM json_each(?) u WHERE NOT EXISTS (SELECT 1 FROM resources r WHERE ' + USED + ')').bind(JSON.stringify(meta.uses)).first();
  if (lost) return bad('H.uses: no resource ' + lost.value);
  const sent = new Set(Object.values(files).map((f) => f.sha256)), have = await known(env, Object.values(assets).map((a) => a.sha256));
  for (const [k, { sha256, bytes }] of Object.entries(assets)) {
    if (!sent.has(sha256) && have.get(sha256) !== bytes) return bad('F.' + k + ': not in the store, send the file');
    files[k] = { sha256, bytes };
  }
  const taken = await nameTaken(env, pub);
  if (taken) return taken;

  const cur = await env.DB.prepare('SELECT latest, created, publisher FROM templates WHERE slug = ?').bind(slug).first();
  if (cur && cur.publisher !== publisher) return err(403, slug + ' belongs to publisher ' + cur.publisher, false);
  let version = meta.version;
  if (!version) {
    if (cur) { const [a, b, c] = semv(cur.latest); version = a + '.' + b + '.' + (c + 1); } else version = '1.0.0';
  }
  if (await env.DB.prepare('SELECT 1 AS x FROM versions WHERE slug = ? AND version = ?').bind(slug, version).first() || await wasGone(env, slug, version))
    return err(409, slug + '@' + version + ' exists', false);

  const blobs = await keep(env, bufs, files);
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
  }
  await env.DB.batch(stmts);
  return json(await entry(env, url.origin, slug, version), 201, false);
}

// ---------------------------------------------------------------- resources (RESOURCES.md). One table, one row per version, latest = 1 on the newest.
// The words after a code are what a director says; q finds them.
export const FONT_CLASSES = { serif: 'có chân', slab: 'chân vuông dày', sans: 'không chân', display: 'trưng bày', script: 'thư pháp, chữ nối',
  handwriting: 'viết tay', mono: 'đều bề rộng', pixel: 'điểm ảnh', stencil: 'khuôn tô' };
export const RES_TONES = { 'nghiem-trang': 'nghiêm túc, trang trọng, chỉn chu', 'sang-trong': 'sang, cao cấp, tinh tế', 'co-dien': 'cổ điển, sách vở, truyền thống',
  'hoai-co': 'hoài cổ, biển hiệu xưa, retro', 'hien-dai': 'hiện đại, gọn', 'toi-gian': 'tối giản, trung tính', 'ky-thuat': 'công nghệ, máy móc',
  'manh-me': 'mạnh, nặng, dứt khoát', 'nang-dong': 'nhanh, thể thao', 'vui-nhon': 'vui, tinh nghịch', 'tre-tho': 'trẻ em, ngây thơ',
  'am-ap': 'ấm, gần gũi, gia đình', 'mem-mai': 'mềm, tròn, dịu', 'lang-man': 'lãng mạn, bay bổng', 'thu-cong': 'thủ công, viết tay, mộc',
  'le-hoi': 'lễ hội, tưng bừng', 'ky-bi': 'huyền bí, kỳ ảo' };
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
const PREVIEWS = ['preview.webp', 'preview.png'];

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
// kind -> [words q finds, rule]
const KINDS = {
  font: ['phông chữ', { keys: ['alias', 'class', 'roles', 'use', 'pairs', 'vietnamese', 'missing', 'width', 'styles', 'license', 'license_url', 'copyright', 'designer', 'source'],
    check: checkFont, files: (m) => [...m.styles.map((s) => ttfName(m, s)), 'LICENSE.txt'], more: 0 }],
  border: ['viền', RECIPE], background: ['nền', RECIPE], effect: ['hiệu ứng', RECIPE], shape: ['hình', RECIPE],
  image: ['ảnh', { keys: ['file', 'w', 'h', 'focus', 'license', 'license_url', 'author', 'source'], check: checkImage, files: (m) => [m.file], more: 0 }],
  motion: ['chuyển động', RECIPE],
};
export const RES_KINDS = Object.keys(KINDS);
const RES_KEYS = ['id', 'version', 'kind', 'name', 'description', 'tags', 'tones', 'industries', 'scope'];
const isResId = (x) => { const [kind, slug, more] = x.split('/'); return Object.hasOwn(KINDS, kind) && SLUG.test(slug) && more === undefined; };

// The rules every kind shares, then those of its own.
export function checkResource(m) {
  if (!isObj(m)) return 'meta: object required';
  if (!Object.hasOwn(KINDS, m.kind)) return 'kind: one of ' + RES_KINDS.join(', ');
  const [, own] = KINDS[m.kind];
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

const RES_SQL = 'SELECT r.id, r.version, r.latest, r.publisher, p.name AS pname, r.hash, r.meta, r.files, r.created, (SELECT COUNT(*) FROM uses u WHERE u.resource = r.id) AS used';
const RES_FROM = ' FROM resources r JOIN publishers p ON p.id = r.publisher';
const USED = "r.id = substr(u.value, 1, instr(u.value, '@') - 1) AND r.version = substr(u.value, instr(u.value, '@') + 1)"; // u.value = <id>@<version>
function resOut(origin, r) {
  const m = JSON.parse(r.meta), at = origin + '/f/r/' + r.id + '/' + r.version + '/', files = JSON.parse(r.files).map((f) => ({ ...f, url: at + f.path }));
  if (m.styles) m.styles = m.styles.map((s) => ({ ...s, url: at + s.file }));
  return { ...m, publisher: { id: r.publisher, name: r.pname }, created: r.created, used: r.used, hash: r.hash, preview: files.find((f) => PREVIEWS.includes(f.path)).url, files };
}
async function usedResources(env, origin, uses) {
  const { results } = await env.DB.prepare(RES_SQL + ' FROM json_each(?) u JOIN resources r ON ' + USED + ' JOIN publishers p ON p.id = r.publisher ORDER BY u.key').bind(JSON.stringify(uses)).all();
  return results.map((r) => resOut(origin, r)).map(({ id, version, kind, name, preview }) => ({ id, version, kind, name, preview }));
}

// Words without marks and case, one space before each: "Có chân" -> " co chan"
const fold = (s) => ' ' + s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, ' ').trim();

// Lists leave the recipe out: /v1/resource/<id> has it.
// ponytail: filters in memory over every latest shared row; fine for a few thousand resources, move to SQL + FTS beyond that.
async function resources(env, url) {
  const p = url.searchParams;
  const page = Math.max(1, parseInt(p.get('page'), 10) || 1);
  const per = Math.min(500, Math.max(1, parseInt(p.get('per'), 10) || 48));
  const since = new Date(p.get('since') || 0);
  if (isNaN(since)) return err(400, 'since: ISO date');
  const { results } = await env.DB.prepare(RES_SQL + RES_FROM + " WHERE r.latest = 1 AND r.scope = 'shared' AND r.created > ? ORDER BY " + (p.get('sort') === 'new' ? 'r.created DESC, ' : '') + 'r.name COLLATE NOCASE, r.id').bind(since.toISOString()).all();
  const words = fold(p.get('q') || '').split(' ').filter(Boolean);
  const found = results.map((r) => resOut(url.origin, r)).filter((f) => {
    if (!words.length) return true;
    const text = fold([f.name, f.key, ...(f.alias || []), f.description, f.use, ...f.tags, f.kind, KINDS[f.kind][0], f.class, FONT_CLASSES[f.class], ...f.tones, ...f.tones.map((t) => RES_TONES[t])].join(' '));
    return words.every((w) => text.includes(' ' + w));
  });
  // parameter -> [name in facets, values of a resource]
  const DIMS = { kind: ['kinds', (f) => [f.kind]], tone: ['tones', (f) => f.tones], industry: ['industries', (f) => f.industries], class: ['classes', (f) => [f.class]],
    role: ['roles', (f) => f.roles], width: ['widths', (f) => [f.width]], publisher: [null, (f) => [f.publisher.id]] };
  const want = Object.entries(DIMS).map(([k, [, get]]) => [k, get, (p.get(k) || '').split(',').map((s) => s.trim()).filter(Boolean)]);
  const match = (f, skip) => want.every(([k, get, vs]) => k === skip || !vs.length || (get(f) || []).some((x) => vs.includes(x)));
  // facets.kinds counts what each kind would give with the other filters kept
  const facets = {};
  for (const [k, [name, get]] of Object.entries(DIMS)) {
    if (!name) continue;
    const n = facets[name] = {};
    for (const f of found) if (match(f, k)) for (const v of get(f) || []) if (v) n[v] = (n[v] || 0) + 1;
  }
  const items = found.filter((f) => match(f));
  return json({ total: items.length, page, per, items: items.slice((page - 1) * per, page * per), facets });
}

async function resource(env, origin, id, version) {
  const r = await env.DB.prepare(RES_SQL + ', r.recipe' + RES_FROM + ' WHERE r.id = ? AND ' + (version ? 'r.version = ?' : 'r.latest = 1')).bind(...(version ? [id, version] : [id])).first();
  if (!r) return null;
  const { results } = await env.DB.prepare('SELECT version FROM resources WHERE id = ?').bind(id).all();
  return fullRes(origin, r, results.map((x) => x.version));
}
const fullRes = (origin, r, versions) => ({ ...resOut(origin, r), ...(r.recipe ? { recipe: JSON.parse(r.recipe) } : {}), versions: versions.sort(cmpVer).reverse() });

// Everything a local copy lacks, in one answer: the newest version of each resource (every scope) and template since a cursor. Ask again with since=<now>;
// more = the answer was cut, ask at once. counts other than what the copy holds = something was removed: start over without since.
const SYNC_RES = 1000, SYNC_TPL = 100;
async function sync(env, url) {
  const since = new Date(url.searchParams.get('since') || 0);
  if (isNaN(since)) return err(400, 'since: ISO date');
  const at = since.toISOString(), DB = env.DB;
  let now = new Date(Date.now() - 60000).toISOString(); // a publish stamps its time before its rows land: look one minute back
  const [n, res, tpl, gone] = await Promise.all([
    DB.prepare('SELECT (SELECT COUNT(*) FROM resources WHERE latest = 1) AS resources, (SELECT COUNT(*) FROM templates) AS templates').first(),
    DB.prepare(RES_SQL + ', r.recipe, (SELECT json_group_array(version) FROM resources x WHERE x.id = r.id) AS versions' + RES_FROM + ' WHERE r.latest = 1 AND r.created >= ? ORDER BY r.created, r.id LIMIT ?').bind(at, SYNC_RES).all(),
    DB.prepare('SELECT slug, updated FROM templates WHERE updated >= ? ORDER BY updated, slug LIMIT ?').bind(at, SYNC_TPL).all(),
    url.searchParams.get('since') ? DB.prepare('SELECT id FROM gone WHERE at >= ? ORDER BY id').bind(at).all() : { results: [] },
  ]);
  let more = false;
  for (const [rows, max, k] of [[res.results, SYNC_RES, 'created'], [tpl.results, SYNC_TPL, 'updated']])
    if (rows.length === max) { more = true; if (rows[max - 1][k] < now) now = rows[max - 1][k]; }
  const templates = await Promise.all(tpl.results.map(async (t) => ({ ...await entry(env, url.origin, t.slug), updated: t.updated })));
  return json({ now, more, counts: { resources: n.resources, templates: n.templates }, gone: gone.results.map((r) => r.id), resources: res.results.map((r) => fullRes(url.origin, r, JSON.parse(r.versions))), templates });
}

async function getResource(env, url, ref) {
  let id, version;
  try { [id, version] = decodeURIComponent(ref).split('@'); } catch { return err(404, 'not found'); }
  const f = isResId(id) && (version === undefined || SEMVER.test(version)) ? await resource(env, url.origin, id, version) : null;
  return f ? json(f) : err(404, 'not found');
}

async function pushResource(env, request, url) {
  const pub = await account(env, request);
  if (pub instanceof Response) return pub;
  let form, meta;
  try { form = await formOf(request); } catch { return err(400, 'body must be multipart/form-data', false); }
  try { meta = JSON.parse(form.get('meta')); } catch { return err(400, 'meta: invalid JSON', false); }
  return storeResource(env, url, pub, meta, [...form.entries()].filter(([k]) => k !== 'meta'));
}

// Many resources in one request: `items` = [meta, ...], the files of item i are named "<i>/<file>". Answers in the same order, {id, version} or {error}:
// one that is refused does not stop the others. An id that is another thing's gets a new ending here, so always use the id that comes back.
const MAX_BATCH = 40;
async function pushResources(env, request, url) {
  const pub = await account(env, request);
  if (pub instanceof Response) return pub;
  let form, metas;
  try { form = await formOf(request); } catch { return err(400, 'body must be multipart/form-data', false); }
  try { metas = JSON.parse(form.get('items')); } catch { metas = null; }
  if (!Array.isArray(metas) || !metas.length || metas.length > MAX_BATCH) return err(400, 'items: JSON array of 1 to ' + MAX_BATCH + ' meta', false);
  const files = metas.map(() => []);
  for (const [k, v] of form.entries()) {
    if (k === 'items') continue;
    const [, i, f] = /^(\d{1,2})\/(.+)$/.exec(k) || [];
    if (!files[i]) return err(400, k + ': name files "<index in items>/<file>"', false);
    files[i].push([f, v]);
  }
  const out = [];
  for (const [i, meta] of metas.entries()) { // in turn: the same thing twice in one batch must end as one resource
    let r, b, m = meta;
    for (let n = 0; n < 4; n++) {
      r = await storeResource(env, url, pub, m, files[i]);
      b = await r.json();
      if (r.ok || !/^\S+ (exists|belongs to publisher \S+)$/.test(b.error)) break;
      m = { ...meta, id: meta.id.slice(0, meta.id.indexOf('/') + 60).replace(/-+$/, '') + '-' + (100 + crypto.getRandomValues(new Uint32Array(1))[0] % 900) };
    }
    out.push(r.ok ? { id: b.id, version: b.version } : { error: b.error });
  }
  return json({ items: out }, 200, false);
}

async function storeResource(env, url, pub, meta, entries) {
  const bad = (msg) => err(400, msg, false);
  const mErr = checkResource(meta);
  if (mErr) return bad(mErr);
  const { id, version, kind, name, scope = 'shared', recipe, ...rest } = meta, [, own] = KINDS[kind], names = own.files(meta);
  const bufs = {}, files = {};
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

  // The same thing under another name, or this very version again: answer with the one the store has. A later version of its own id may repeat it (new words, same thing).
  const hash = await hashOf(meta, Object.values(files));
  const same = await env.DB.prepare('SELECT id, version FROM resources WHERE kind = ? AND hash = ? AND (id <> ? OR version = ?) ORDER BY id = ? DESC, created LIMIT 1').bind(kind, hash, id, version, id).first();
  if (same) return json(await resource(env, url.origin, same.id, same.version), 200, false);
  const { results: old } = await env.DB.prepare('SELECT version, publisher FROM resources WHERE id = ? ORDER BY created').bind(id).all();
  if (old.length && old[0].publisher !== pub.id) return err(403, id + ' belongs to publisher ' + old[0].publisher, false);
  if (old.some((r) => r.version === version) || await wasGone(env, id, version)) return err(409, id + '@' + version + ' exists', false);
  if (kind === 'font') {
    rest.key = fontKey(name);
    // A name must lead to one font only: key and aliases against those of every other font, without case.
    const taken = await env.DB.prepare("SELECT f.id, n.value FROM resources f, json_each(json_insert(json_extract(f.meta, '$.alias'), '$[#]', json_extract(f.meta, '$.key'))) n " +
      "WHERE f.kind = 'font' AND f.latest = 1 AND f.id <> ? AND lower(n.value) IN (SELECT lower(value) FROM json_each(?))").bind(id, JSON.stringify([rest.key, ...meta.alias])).first();
    if (taken) return bad('alias: ' + taken.value + ' already names ' + taken.id);
    rest.styles = meta.styles.map((s) => { const { path: file, sha256, bytes } = files[ttfName(meta, s)];
      return { style: s.style, weight: parseInt(s.style, 10), italic: s.style.endsWith('i'), name: rest.key + '-' + s.style, file, sha256, bytes, cap: s.cap, advance: s.advance, stem: s.stem,
        min_px: Math.max(6, Math.ceil(1 / s.stem)) }; });
  }
  const taken = await nameTaken(env, pub);
  if (taken) return taken;

  const blobs = await keep(env, bufs, files), now = new Date().toISOString(), newest = old.every((r) => cmpVer(version, r.version) > 0);
  await env.DB.batch([
    blobs, savePublisher(env, pub, now), env.DB.prepare('DELETE FROM gone WHERE id = ?').bind(id),
    ...(newest ? [env.DB.prepare('UPDATE resources SET latest = 0 WHERE id = ?').bind(id)] : []),
    env.DB.prepare('INSERT INTO resources (id, version, kind, latest, scope, publisher, name, hash, meta, recipe, files, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(id, version, kind, newest ? 1 : 0, scope, pub.id, name, hash, JSON.stringify({ id, version, kind, name, scope, ...rest }), recipe ? JSON.stringify(recipe) : '', JSON.stringify(Object.values(files)), now),
  ]);
  return json(await resource(env, url.origin, id, version), 201, false);
}

const MAX_DELETE = 100; // a template holds up to 140 files, and D1 takes 2 MB in one value
// Takes the publisher's own templates and resources out for good, files too. A resource some remaining template uses stays: that template could not be
// opened for editing any more. The name and last version stay in `gone`, so copies hear of it (sync) and no address ever leads to other bytes.
async function remove(env, request) {
  const pub = await account(env, request);
  if (pub instanceof Response) return pub;
  let b;
  try { b = await request.json(); } catch { return err(400, 'body must be JSON', false); }
  const { templates = [], resources = [] } = isObj(b) ? b : {};
  for (const [k, l, ok] of [['templates', templates, (x) => SLUG.test(x)], ['resources', resources, isResId]])
    if (!Array.isArray(l) || l.length > MAX_DELETE || !l.every((x) => typeof x === 'string' && ok(x))) return err(400, k + ': at most ' + MAX_DELETE + ' ids', false);
  const DB = env.DB, all = async (sql, ...a) => (await DB.prepare(sql).bind(...a.map((x) => JSON.stringify(x))).all()).results;
  const IN = ' IN (SELECT value FROM json_each(?))';
  const kept = [], pick = (ids, rows) => [...new Set(ids)].filter((id) => {
    const r = rows.find((x) => x.id === id), error = !r ? 'not found' : r.publisher !== pub.id ? 'belongs to publisher ' + r.publisher : '';
    if (error) kept.push({ id, error });
    return !error;
  });
  const ts = pick(templates, await all('SELECT slug AS id, publisher FROM templates WHERE slug' + IN, templates));
  let rs = pick(resources, await all('SELECT id, publisher FROM resources WHERE latest = 1 AND id' + IN, resources));
  const used = Map.groupBy(await all('SELECT resource, slug FROM uses WHERE resource' + IN + ' AND slug NOT' + IN, rs, ts), (r) => r.resource);
  rs = rs.filter((id) => !used.has(id) || !kept.push({ id, error: 'used by templates', templates: used.get(id).map((r) => r.slug) }));
  if (ts.length + rs.length) {
    const T = JSON.stringify(ts), R = JSON.stringify(rs), now = new Date().toISOString(), SHA_T = "SELECT json_extract(f.value, '$.sha256') FROM versions v, json_each(v.files) f",
      SHA_R = "SELECT json_extract(f.value, '$.sha256') FROM resources r, json_each(r.files) f";
    const files = JSON.stringify((await all(SHA_T.replace('SELECT', 'SELECT DISTINCT').replace(') FROM', ') AS sha FROM') + ' WHERE v.slug' + IN + ' UNION ' + SHA_R + ' WHERE r.id' + IN, ts, rs)).map((r) => r.sha));
    const done = await DB.batch([
      DB.prepare('INSERT OR REPLACE INTO gone (id, version, at) SELECT slug, latest, ? FROM templates WHERE slug' + IN + ' UNION ALL SELECT id, version, ? FROM resources WHERE latest = 1 AND id' + IN).bind(now, T, now, R),
      ...['templates', 'templates_fts', 'versions', 'uses'].map((t) => DB.prepare('DELETE FROM ' + t + ' WHERE slug' + IN).bind(T)),
      DB.prepare('DELETE FROM resources WHERE id' + IN).bind(R),
      // contents nothing else holds. A publish that checked for one of them a moment ago would miss it: the factory does not delete while it publishes
      DB.prepare('DELETE FROM blobs WHERE sha256' + IN + ' AND sha256 NOT IN (' + SHA_T + ' UNION ' + SHA_R + ') RETURNING sha256').bind(files),
    ]);
    const dead = done.at(-1).results.map((r) => 'blob/' + r.sha256);
    for (let i = 0; i < dead.length; i += 1000) await env.FILES.delete(dead.slice(i, i + 1000));
  }
  return json({ templates: ts, resources: rs, kept }, 200, false);
}
// A name that was taken out goes on after its last version, never over it.
const wasGone = async (env, id, version) => { const g = await env.DB.prepare('SELECT version FROM gone WHERE id = ?').bind(id).first(); return !!g && cmpVer(version, g.version) <= 0; };

const PUB_SQL = 'SELECT p.id, p.name, p.bio, p.created, (SELECT COUNT(*) FROM templates t WHERE t.publisher = p.id) AS count FROM publishers p';

async function publishers(env) {
  const { results } = await env.DB.prepare(PUB_SQL + ' ORDER BY count DESC, p.id').all();
  return json({ items: results });
}

async function getPublisher(env, id) {
  const r = PUB.test(id) && await env.DB.prepare(PUB_SQL + ' WHERE p.id = ?').bind(id).first();
  return r ? json(r) : err(404, 'not found');
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;
    try {
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
      if (request.method === 'POST' && env.FROZEN) return err(503, 'the store is being moved, try again in a few minutes', false);
      if (request.method === 'POST' && path === '/v1/push') return await push(env, request, url);
      if (request.method === 'POST' && path === '/v1/resources') return await pushResource(env, request, url);
      if (request.method === 'POST' && path === '/v1/resources/batch') return await pushResources(env, request, url);
      if (request.method === 'POST' && path === '/v1/delete') return await remove(env, request);
      if (request.method === 'POST' && path === '/v1/blobs/check') return await checkBlobs(env, request);
      if (request.method !== 'GET' && request.method !== 'HEAD') return err(405, 'method not allowed');
      if (path === '/' || path === '/v1') {
        const c = await env.DB.prepare('SELECT (SELECT count(*) FROM templates) t, (SELECT count(*) FROM publishers) p, (SELECT count(*) FROM resources WHERE latest = 1 AND scope = \'shared\') r').first();
        return json({ service: 'Lumix templates', runtime: RUNTIME, templates: c.t, publishers: c.p, resources: c.r, kinds: RES_KINDS,
          contract: 2, layouts: LAYOUTS, purposes: PURPOSES, tones: TONES,
          search_params: ['q', 'tags', 'industry', 'publisher', 'size', 'dict_industry', 'style', 'layout', 'uses', 'page', 'per'],
          industries: INDUSTRIES, sections: SECTION_TITLES, rules: 'https://github.com/btm2021/lumix.vn-store-template/blob/main/RULES.md',
          api: ['/v1/sync?since=', '/v1/search?q=&tags=&industry=&publisher=&page=', '/v1/t/<slug>[@version]', '/v1/publishers', '/v1/p/<id>', '/f/<slug>/<version>/<file>', '/f/<slug>/<version>/assets/<path>',
            '/v1/resources?kind=&q=&tone=&industry=&publisher=&since=&sort=new&page=&per=', '/v1/resource/<kind>/<slug>[@version]', '/f/r/<kind>/<slug>/<version>/<file>'] });
      }
      if (path === '/v1/search') return await catalog(request, ctx, url, () => search(env, url));
      if (path === '/v1/resources') return await catalog(request, ctx, url, () => resources(env, url));
      if (path === '/v1/sync') return await catalog(request, ctx, url, () => sync(env, url));
      if (path === '/v1/publishers') return await publishers(env);
      let p = /^\/v1\/p\/([^/]+)$/.exec(path);
      if (p) return await getPublisher(env, p[1]);
      let m = /^\/v1\/t\/([^/]+)$/.exec(path);
      if (m) return await getTemplate(env, url, m[1]);
      m = /^\/v1\/resource\/(.+)$/.exec(path);
      if (m) return await getResource(env, url, m[1]);
      m = /^\/f\/r\/([a-z]+\/[a-z0-9-]+)\/(\d+\.\d+\.\d+)\/([^/]+)$/.exec(path);
      if (m) return await edge(request, ctx, () => getResourceFile(env, m[1], m[2], m[3]));
      m = /^\/f\/([^/]+)\/([^/]+)\/([^/]+|assets\/.+)$/.exec(path);
      if (m) return await edge(request, ctx, () => getFile(env, m[1], m[2], m[3]));
      return err(404, 'not found');
    } catch (e) {
      console.error(e);
      return err(500, 'internal error');
    }
  },
};
