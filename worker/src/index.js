// template.lumix.vn: template catalog (D1) + files (R2). Flux 1.7.5, LPDP v5 only.
// Hard rules for a template (RULES.md): A title/description/industry/tags (+ optional dict_industry, also_for, style, purpose, tone),
// B about, C scenes + scene-<i>.png, D 4 sections, E specs made by the server, F assets/ (optional fonts, baked images, licences),
// G three layouts (vuong, doc), idea.yaml, description_yaml (all optional: contract 2). Any rule broken = 400 naming the rule and field.
const MAX_FILE = 2 * 1024 * 1024;
const MAX_SCENES = 8;
const SCENE_PNGS = Array.from({ length: MAX_SCENES }, (_, i) => 'scene-' + (i + 1) + '.png');
// G: layouts besides the original ngang (scene.* / scene-<i>.png keep their names). Files of a layout come as a set.
export const LAYOUTS = ['ngang', 'vuong', 'doc'];
const EXTRA_LAYOUTS = ['vuong', 'doc'];
const layoutPngs = (l) => Array.from({ length: MAX_SCENES }, (_, i) => 'scene-' + l + '-' + (i + 1) + '.png');
const LAYOUT_FILES = Object.fromEntries(EXTRA_LAYOUTS.map((l) => [l, [l + '.dom', l + '.pdp', l + '.dpv', ...layoutPngs(l)]]));
const G_FILES = new Set([...EXTRA_LAYOUTS.flatMap((l) => LAYOUT_FILES[l]), 'idea.yaml']);
const FILES = ['scene.pdp', 'scene.dpv', 'scene.dom', ...SCENE_PNGS, ...G_FILES];
const MAX_IDEA = 64 * 1024;
const MAX_DESC_YAML = 64 * 1024;
const DEFAULT_LAYOUTS = { ngang: { w: 192, h: 64 } };
export const PURPOSES = ['gioi-thieu', 'khuyen-mai', 'bang-gia', 'thong-bao', 'su-kien', 'dat-lich'];
export const TONES = ['than-mat', 'trang-trong', 'manh', 'vui'];
const PNG_SIG = [137, 80, 78, 71, 13, 10, 26, 10];
// F: assets/<path> (fonts, baked images, licences) that scene.dom refers to; the browser compiler needs them to rebuild the .pdp.
const ASSET_PATH = /^assets\/([A-Za-z0-9._-]+\/){0,3}[A-Za-z0-9._-]+$/;
const ASSET_EXT = ['.ttf', '.bin', '.png', '.jpg', '.txt'];
const MAX_ASSETS = 160;
const MAX_ASSETS_TOTAL = 16 * 1024 * 1024;
const TTF_MAGIC = ['\0\x01\0\0', 'true', 'OTTO'];
const SLUG = /^[a-z0-9][a-z0-9-]{0,63}$/;
const TAG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const SEMVER = /^(\d+)\.(\d+)\.(\d+)$/;
const PUB = /^[a-z0-9][a-z0-9-]{1,31}$/;
const RUNTIME = 'flux-1.7.5';
const SIZE = { size: '2x3', w: 192, h: 64 }; // default panel when meta has no layouts (old clients)
export const INDUSTRIES = ['cafe', 'nha-hang', 'ban-le', 'dien-thoai', 'thoi-trang', 'my-pham', 'y-te', 'giao-duc', 'tai-chinh',
  'bat-dong-san', 'su-kien', 'le-tet', 'thong-tin', 'khac'];
export const SECTION_TITLES = ['Dùng cho ai', 'Tuỳ biến', 'Thông số kỹ thuật', 'Lưu ý khi dùng'];
const META_KEYS = ['slug', 'version', 'title', 'description', 'industry', 'tags', 'about', 'scenes', 'sections',
  'layouts', 'dict_industry', 'also_for', 'style', 'purpose', 'tone'];
const DICT_SLUG = /^[a-z0-9][a-z0-9-]*$/;
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, OPTIONS', 'Access-Control-Allow-Headers': '*' };

const json = (body, status = 200, cors = true) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...(cors ? CORS : {}) } });
const err = (status, msg, cors = true) => json({ error: msg }, status, cors);

const semv = (v) => SEMVER.exec(v).slice(1).map(Number);
const cmpVer = (a, b) => { const x = semv(a), y = semv(b); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; };
const contentType = (f) => f.endsWith('.png') ? 'image/png' : f.endsWith('.jpg') ? 'image/jpeg' : f.endsWith('.ttf') ? 'font/ttf'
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

// Constant time: compare SHA-256 digests, so length differences leak nothing either.
async function tokenOk(given, want) {
  if (!want) return false;
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([given, want].map((s) => crypto.subtle.digest('SHA-256', enc.encode(s))));
  const x = new Uint8Array(a), y = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

export function checkLpdp(buf, name = 'scene.pdp') {
  const u = new Uint8Array(buf);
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
  return null;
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
  };
}

async function getTemplate(env, url, ref) {
  let slug, version;
  try { [slug, version] = decodeURIComponent(ref).split('@'); } catch { return err(404, 'not found'); }
  if (!SLUG.test(slug) || (version !== undefined && !SEMVER.test(version))) return err(404, 'not found');
  const e = await entry(env, url.origin, slug, version);
  return e ? json(e) : err(404, 'not found');
}

// Immutable files (versioned template files, tag-pinned dom-lib previews) are kept in the Cloudflare edge cache too,
// so after the first request anywhere they never touch R2 / GitHub again. Clients keep them a year (immutable).
const DOMLIB_RAW = 'https://raw.githubusercontent.com/btm2021/lumix.dom-lib/';
const LIB_TAG = /^([a-z0-9-]+\/[a-z0-9][a-z0-9-]*)@(\d+\.\d+\.\d+)$/;

async function edge(request, ctx, make) {
  if (request.method !== 'GET' || !ctx || typeof caches === 'undefined') return make();
  const key = new Request(request.url);
  const hit = await caches.default.match(key);
  if (hit) return hit;
  const res = await make();
  if (res.status === 200) ctx.waitUntil(caches.default.put(key, res.clone()));
  return res;
}

async function libPreview(tag) {
  const m = LIB_TAG.exec(tag);
  if (!m) return err(404, 'not found');
  const r = await fetch(DOMLIB_RAW + tag + '/packages/' + m[1] + '/preview.png');
  if (!r.ok) return err(404, 'not found');
  return new Response(r.body, { headers: { ...CORS, 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=31536000, immutable' } });
}

async function getFile(env, slug, version, f) {
  if (!SLUG.test(slug) || !SEMVER.test(version) || !(FILES.includes(f) || (f.startsWith('assets/') && !assetPathErr(f)))) return err(404, 'not found');
  const obj = await env.FILES.get('templates/' + slug + '/' + version + '/' + f);
  if (!obj) return err(404, 'not found');
  return new Response(obj.body, {
    headers: { ...CORS, 'Content-Type': contentType(f), 'Cache-Control': 'public, max-age=31536000, immutable', ...(obj.httpEtag ? { ETag: obj.httpEtag } : {}) },
  });
}

async function push(env, request, url) {
  const auth = request.headers.get('Authorization') || '';
  if (!(await tokenOk(auth.startsWith('Bearer ') ? auth.slice(7) : '', env.PUSH_TOKEN))) return err(401, 'unauthorized', false);
  let form;
  try { form = await request.formData(); } catch { return err(400, 'body must be multipart/form-data', false); }
  const bad = (msg) => err(400, msg, false);
  // Envelope (not meta): who pushes and the Lumix tool's signature (compiler sha, check time).
  const publisher = form.get('publisher'), compiler = form.get('compiler'), checked = form.get('checked_at');
  if (typeof publisher !== 'string' || !PUB.test(publisher)) return bad('publisher: a-z 0-9 -, 2..32');
  if (typeof compiler !== 'string' || !/^[0-9a-f]{7,40}$/.test(compiler)) return bad('compiler: git sha required');
  if (checked !== null && (typeof checked !== 'string' || isNaN(Date.parse(checked)))) return bad('checked_at: ISO date');
  let meta;
  try { meta = JSON.parse(form.get('meta')); } catch { return bad('meta: invalid JSON'); }
  const mErr = checkMeta(meta);
  if (mErr) return bad(mErr);
  const { slug, title, description, industry, tags, about, scenes, sections } = meta;
  const layouts = meta.layouts || DEFAULT_LAYOUTS;

  const bufs = {};
  let nAssets = 0, assetBytes = 0;
  for (const [k, v] of form.entries()) {
    if (['meta', 'publisher', 'compiler', 'checked_at'].includes(k)) continue;
    const asset = k.startsWith('assets/');
    if (asset) { const pe = assetPathErr(k); if (pe) return bad('F.' + k + ': ' + pe); }
    else if (!FILES.includes(k)) return bad('C.' + k + ': file not accepted (only scene.dom, scene.pdp, scene.dpv, scene-<i>.png, <vuong|doc>.dom/.pdp/.dpv, scene-<vuong|doc>-<i>.png, idea.yaml, assets/<path>)');
    const pre = asset ? 'F.' : G_FILES.has(k) ? 'G.' : '';
    if (typeof v === 'string') return bad(pre + k + ': must be a file');
    if (k === 'idea.yaml' && v.size > MAX_IDEA) return bad('G.idea.yaml: larger than 64 KiB');
    if (v.size > MAX_FILE) return bad(pre + k + ': larger than 2 MiB');
    bufs[k] = await v.arrayBuffer();
    if (k === 'idea.yaml') {
      if (!bufs[k].byteLength) return bad('G.idea.yaml: empty');
      try { new TextDecoder('utf-8', { fatal: true }).decode(bufs[k]); } catch { return bad('G.idea.yaml: not valid UTF-8 text'); }
    }
    if (!asset) continue;
    if (++nAssets > MAX_ASSETS) return bad('F.assets: at most ' + MAX_ASSETS + ' files');
    if ((assetBytes += bufs[k].byteLength) > MAX_ASSETS_TOTAL) return bad('F.assets: at most 16 MiB in total');
    const u = new Uint8Array(bufs[k]);
    if (k.endsWith('.ttf') && !TTF_MAGIC.includes(String.fromCharCode(...u.subarray(0, 4)))) return bad('F.' + k + ': not a TrueType/OpenType font');
    if (k.endsWith('.png') && !isPng(u)) return bad('F.' + k + ': not a PNG');
    if (k.endsWith('.jpg') && !isJpeg(u)) return bad('F.' + k + ': not a JPEG');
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
  if (!(await env.DB.prepare('SELECT 1 AS x FROM publishers WHERE id = ?').bind(publisher).first()))
    return err(404, 'publisher ' + publisher + ' not found', false);

  const cur = await env.DB.prepare('SELECT latest, created, publisher FROM templates WHERE slug = ?').bind(slug).first();
  if (cur && cur.publisher !== publisher) return err(403, slug + ' belongs to publisher ' + cur.publisher, false);
  let version = meta.version;
  if (!version) {
    if (cur) { const [a, b, c] = semv(cur.latest); version = a + '.' + b + '.' + (c + 1); } else version = '1.0.0';
  }
  if (await env.DB.prepare('SELECT 1 AS x FROM versions WHERE slug = ? AND version = ?').bind(slug, version).first())
    return err(409, slug + '@' + version + ' exists', false);

  const files = {};
  for (const [f, buf] of Object.entries(bufs)) {
    files[f] = { sha256: await sha256hex(buf), bytes: buf.byteLength };
    await env.FILES.put('templates/' + slug + '/' + version + '/' + f, buf, { httpMetadata: { contentType: contentType(f) } });
  }
  const now = new Date().toISOString();
  // E: made here, never taken from meta.
  const nz = layouts.ngang;
  const size = nz.w === SIZE.w && nz.h === SIZE.h ? SIZE.size : nz.w + 'x' + nz.h;
  const specs = { size, w: nz.w, h: nz.h, scenes: scenes.length, loop_ms: scenes.reduce((n, s) => n + s.ms, 0),
    pdp_bytes: files['scene.pdp'].bytes, dpv_bytes: files['scene.dpv'] ? files['scene.dpv'].bytes : 0, runtime: RUNTIME, compiler };
  // The Lumix server's signature: this version passed our compiler and the card runtime (verified by the pusher).
  const m = { title, description, industry, tags, about, scenes, sections, specs, verified: { compiler, runtime: RUNTIME, checked_at: checked || now } };
  const tagsJ = JSON.stringify(tags);
  const stmts = [env.DB.prepare('INSERT INTO versions (slug, version, files, compiler, meta, created, publisher, layouts, dict_industry, also_for, style, purpose, tone, description_yaml) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(slug, version, JSON.stringify(files), compiler, JSON.stringify(m), now, publisher, JSON.stringify(layouts), meta.dict_industry || '',
      JSON.stringify(meta.also_for || []), meta.style || '', meta.purpose || '', meta.tone || '', descYaml)];
  if (!cur || cmpVer(version, cur.latest) > 0) {
    stmts.push(
      env.DB.prepare('INSERT OR REPLACE INTO templates (slug, latest, title, description, tags, size, w, h, created, updated, publisher) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(slug, version, title, description, tagsJ, size, nz.w, nz.h, cur ? cur.created : now, now, publisher),
      env.DB.prepare('DELETE FROM templates_fts WHERE slug = ?').bind(slug),
      env.DB.prepare('INSERT INTO templates_fts (slug, title, description, tags) VALUES (?, ?, ?, ?)').bind(slug, title, description, tags.join(' ')),
    );
  }
  await env.DB.batch(stmts);
  return json(await entry(env, url.origin, slug, version), 201, false);
}

const PUB_SQL = 'SELECT p.id, p.name, p.bio, p.created, (SELECT COUNT(*) FROM templates t WHERE t.publisher = p.id) AS count FROM publishers p';

async function publishers(env) {
  const { results } = await env.DB.prepare(PUB_SQL + ' ORDER BY count DESC, p.id').all();
  return json({ items: results });
}

async function getPublisher(env, id) {
  const r = PUB.test(id) && await env.DB.prepare(PUB_SQL + ' WHERE p.id = ?').bind(id).first();
  return r ? json(r) : err(404, 'not found');
}

async function createPublisher(env, request) {
  const auth = request.headers.get('Authorization') || '';
  if (!(await tokenOk(auth.startsWith('Bearer ') ? auth.slice(7) : '', env.PUSH_TOKEN))) return err(401, 'unauthorized', false);
  let b;
  try { b = await request.json(); } catch { return err(400, 'body: invalid JSON', false); }
  const { id, name, bio = '' } = b || {};
  if (typeof id !== 'string' || !PUB.test(id)) return err(400, 'id invalid (a-z 0-9 -, 2..32)', false);
  if (typeof name !== 'string' || !name.trim() || [...name.trim()].length > 48) return err(400, 'name: 1..48 characters', false);
  if (typeof bio !== 'string' || [...bio].length > 280) return err(400, 'bio: at most 280 characters', false);
  const nm = name.trim().normalize('NFC'), key = nm.toLowerCase();
  const dup = await env.DB.prepare('SELECT id FROM publishers WHERE id = ? OR name_key = ?').bind(id, key).first();
  if (dup) return err(409, dup.id === id ? 'id ' + id + ' exists' : 'name exists', false);
  const created = new Date().toISOString();
  await env.DB.prepare('INSERT INTO publishers (id, name, name_key, bio, created) VALUES (?, ?, ?, ?, ?)').bind(id, nm, key, bio, created).run();
  return json({ id, name: nm, bio, count: 0, created }, 201, false);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;
    try {
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
      if (request.method === 'POST' && path === '/v1/push') return await push(env, request, url);
      if (request.method === 'POST' && path === '/v1/publishers') return await createPublisher(env, request);
      if (request.method !== 'GET' && request.method !== 'HEAD') return err(405, 'method not allowed');
      if (path === '/' || path === '/v1') {
        const c = await env.DB.prepare('SELECT (SELECT count(*) FROM templates) t, (SELECT count(*) FROM publishers) p').first();
        return json({ service: 'Lumix templates', runtime: RUNTIME, templates: c.t, publishers: c.p,
          contract: 2, layouts: LAYOUTS, purposes: PURPOSES, tones: TONES,
          search_params: ['q', 'tags', 'industry', 'publisher', 'size', 'dict_industry', 'style', 'layout', 'page', 'per'],
          industries: INDUSTRIES, sections: SECTION_TITLES, rules: 'https://github.com/btm2021/lumix.vn-store-template/blob/main/RULES.md',
          api: ['/v1/search?q=&tags=&industry=&publisher=&page=', '/v1/t/<slug>[@version]', '/v1/publishers', '/v1/p/<id>', '/f/<slug>/<version>/<file>', '/f/<slug>/<version>/assets/<path>'] });
      }
      if (path === '/v1/search') return await search(env, url);
      if (path === '/v1/publishers') return await publishers(env);
      let p = /^\/v1\/p\/([^/]+)$/.exec(path);
      if (p) return await getPublisher(env, p[1]);
      let m = /^\/v1\/t\/([^/]+)$/.exec(path);
      if (m) return await getTemplate(env, url, m[1]);
      m = /^\/f\/([^/]+)\/([^/]+)\/([^/]+|assets\/.+)$/.exec(path);
      if (m) return await edge(request, ctx, () => getFile(env, m[1], m[2], m[3]));
      m = /^\/lib\/(.+)\/preview\.png$/.exec(path);
      if (m) return await edge(request, ctx, () => libPreview(m[1]));
      return err(404, 'not found');
    } catch (e) {
      console.error(e);
      return err(500, 'internal error');
    }
  },
};
