// Reading the catalogue: runs in lumix-storedb (server/main.mjs), next to the SQLite file. The Worker passes these answers on and shares the names below.
export const MAX_SCENES = 8;
export const SCENE_PNGS = Array.from({ length: MAX_SCENES }, (_, i) => 'scene-' + (i + 1) + '.png');
// G: layouts besides the original ngang (scene.* / scene-<i>.png keep their names). Files of a layout come as a set.
export const LAYOUTS = ['ngang', 'vuong', 'doc'];
export const DEFAULT_LAYOUTS = { ngang: { w: 192, h: 64 } };
export const PURPOSES = ['gioi-thieu', 'khuyen-mai', 'bang-gia', 'thong-bao', 'su-kien', 'dat-lich'];
export const TONES = ['than-mat', 'trang-trong', 'manh', 'vui'];
export const SLUG = /^[a-z0-9][a-z0-9-]{0,63}$/;
export const SEMVER = /^(\d+)\.(\d+)\.(\d+)$/;
export const PUB = /^[a-z0-9][a-z0-9-]{1,31}$/;
export const RUNTIME = 'flux-1.8.4';
export const INDUSTRIES = ['cafe', 'nha-hang', 'ban-le', 'dien-thoai', 'thoi-trang', 'my-pham', 'y-te', 'giao-duc', 'tai-chinh',
  'bat-dong-san', 'su-kien', 'le-tet', 'thong-tin', 'khac'];
export const SECTION_TITLES = ['Dùng cho ai', 'Tuỳ biến', 'Thông số kỹ thuật', 'Lưu ý khi dùng'];
// The words after a code are what a director says; q finds them.
export const FONT_CLASSES = { serif: 'có chân', slab: 'chân vuông dày', sans: 'không chân', display: 'trưng bày', script: 'thư pháp, chữ nối',
  handwriting: 'viết tay', mono: 'đều bề rộng', pixel: 'điểm ảnh', stencil: 'khuôn tô' };
export const RES_TONES = { 'nghiem-trang': 'nghiêm túc, trang trọng, chỉn chu', 'sang-trong': 'sang, cao cấp, tinh tế', 'co-dien': 'cổ điển, sách vở, truyền thống',
  'hoai-co': 'hoài cổ, biển hiệu xưa, retro', 'hien-dai': 'hiện đại, gọn', 'toi-gian': 'tối giản, trung tính', 'ky-thuat': 'công nghệ, máy móc',
  'manh-me': 'mạnh, nặng, dứt khoát', 'nang-dong': 'nhanh, thể thao', 'vui-nhon': 'vui, tinh nghịch', 'tre-tho': 'trẻ em, ngây thơ',
  'am-ap': 'ấm, gần gũi, gia đình', 'mem-mai': 'mềm, tròn, dịu', 'lang-man': 'lãng mạn, bay bổng', 'thu-cong': 'thủ công, viết tay, mộc',
  'le-hoi': 'lễ hội, tưng bừng', 'ky-bi': 'huyền bí, kỳ ảo' };
// kind -> words q finds
const KIND_WORDS = { font: 'phông chữ', border: 'viền', background: 'nền', effect: 'hiệu ứng', shape: 'hình', image: 'ảnh', motion: 'chuyển động' };
export const RES_KINDS = Object.keys(KIND_WORDS);
export const isResId = (x) => { const [kind, slug, more] = x.split('/'); return Object.hasOwn(KIND_WORDS, kind) && SLUG.test(slug) && more === undefined; };
export const PREVIEWS = ['preview.webp', 'preview.png'];

export const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
export const err = (status, msg) => json({ error: msg }, status);

export const semv = (v) => SEMVER.exec(v).slice(1).map(Number);
export const cmpVer = (a, b) => { const x = semv(a), y = semv(b); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; };

// The D1 shape (prepare, bind, first, all, run, batch) over exec: [{sql, args}] -> [{results}], all of them in one transaction.
export function d1(exec) {
  const stmt = (sql, args = []) => {
    const all = async () => (await exec([{ sql, args }]))[0];
    return { sql, args, bind: (...a) => stmt(sql, a), all, run: all, first: async () => (await all()).results[0] ?? null };
  };
  return { prepare: (sql) => stmt(sql), batch: exec };
}

// Files are named by content and come straight from R2 through the CDN: no Worker request, no VPS. Off the real host (tests, server/dev.mjs)
// the Worker gives them: /b/<sha256>/<file name>, the name only tells the type.
const CDN = 'https://store-cdn.lumix.vn/blob/';
const blobUrl = (origin, sha, path) => (origin === 'https://store.lumix.vn' ? CDN + sha : origin + '/b/' + sha + '/' + path.split('/').pop());
const sceneUrls = (origin, files, n) => SCENE_PNGS.slice(0, n).map((f) => blobUrl(origin, files[f].sha256, f));
const sceneName = (layout, i) => (layout === 'ngang' ? 'scene-' + (i + 1) + '.png' : 'scene-' + layout + '-' + (i + 1) + '.png');
const parseLayouts = (j) => { try { return JSON.parse(j) || DEFAULT_LAYOUTS; } catch { return DEFAULT_LAYOUTS; } };
const layoutNames = (L) => LAYOUTS.filter((k) => L[k]);
const parseList = (j) => { try { const a = JSON.parse(j); return Array.isArray(a) ? a : []; } catch { return []; } };

function ftsQuery(q) {
  const toks = q.split(/\s+/).filter(Boolean).slice(0, 16);
  return toks.length ? toks.map((t) => '"' + t.replace(/"/g, '""') + '"*').join(' ') : null;
}

// What only a line of /v1/search has; /v1/sync gives it too.
function line(origin, t, m, files) {
  const imgs = sceneUrls(origin, files, m.specs.scenes);
  return { size: t.size, w: t.w, h: t.h, cover: imgs[0], images: imgs.slice(0, 4), scenes_n: m.specs.scenes, loop_ms: m.specs.loop_ms };
}

// The page is chosen first, by the small columns; only its rows have meta and files read.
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
    'SELECT t.slug, t.latest, t.title, t.description, t.tags, t.size, t.w, t.h, t.created, t.publisher, p.name AS pname, v.meta, v.files, v.layouts, v.dict_industry, v.style' + from +
    ' WHERE t.slug IN (SELECT t.slug' + from + w + ' ORDER BY t.updated DESC, t.slug LIMIT ? OFFSET ?) ORDER BY t.updated DESC, t.slug').bind(...args, per, (page - 1) * per).all();
  return json({
    total, page, per,
    items: results.map((r) => {
      const m = JSON.parse(r.meta), files = JSON.parse(r.files);
      return {
        slug: r.slug, version: r.latest, title: r.title, description: r.description, industry: m.industry, tags: JSON.parse(r.tags),
        publisher: { id: r.publisher, name: r.pname }, ...line(url.origin, r, m, files),
        created: r.created,
        layouts: layoutNames(parseLayouts(r.layouts)), dict_industry: r.dict_industry, style: r.style,
        ...(p.has('files') ? { files: Object.fromEntries(Object.entries(files).filter(([f]) => !f.startsWith('assets/')).map(([f, x]) => [f, blobUrl(url.origin, x.sha256, f)])) } : {}),
      };
    }),
  });
}

async function entry(env, origin, slug, version, more) {
  const t = await env.DB.prepare('SELECT t.*, p.name AS pname FROM templates t JOIN publishers p ON p.id = t.publisher WHERE t.slug = ?').bind(slug).first();
  if (!t) return null;
  const ver = version || t.latest;
  const v = await env.DB.prepare('SELECT * FROM versions WHERE slug = ? AND version = ?').bind(slug, ver).first();
  if (!v) return null;
  const { results } = await env.DB.prepare('SELECT version FROM versions WHERE slug = ?').bind(slug).all();
  const m = JSON.parse(v.meta), files = JSON.parse(v.files);
  for (const f in files) files[f].url = blobUrl(origin, files[f].sha256, f);
  const imgs = sceneUrls(origin, files, m.scenes.length);
  const layouts = parseLayouts(v.layouts), names = layoutNames(layouts);
  return {
    slug, version: ver, title: m.title, description: m.description, industry: m.industry, tags: m.tags, about: m.about,
    scenes: m.scenes.map((s, i) => ({ ...s, image: imgs[i],
      images: Object.fromEntries(names.map((l) => [l, files[sceneName(l, i)].url])) })),
    sections: m.sections, specs: m.specs,
    publisher: { id: t.publisher, name: t.pname }, verified: m.verified, created: v.created,
    versions: results.map((r) => r.version).sort(cmpVer).reverse(),
    files,
    layouts, dict_industry: v.dict_industry, also_for: parseList(v.also_for), style: v.style, purpose: v.purpose, tone: v.tone,
    uses: m.uses.length ? await usedResources(env, origin, m.uses) : [],
    ...(more ? { updated: t.updated, ...line(origin, t, m, files) } : { description_yaml: v.description_yaml }), // a third of /v1/sync, and only the store's own pages show it
  };
}

async function getTemplate(env, url, ref) {
  let slug, version;
  try { [slug, version] = decodeURIComponent(ref).split('@'); } catch { return err(404, 'not found'); }
  if (!SLUG.test(slug) || (version !== undefined && !SEMVER.test(version))) return err(404, 'not found');
  const e = await entry(env, url.origin, slug, version);
  return e ? json(e) : err(404, 'not found');
}

// ---------------------------------------------------------------- resources (RESOURCES.md)
const USED_N = '(SELECT COUNT(*) FROM uses u WHERE u.resource = r.id) AS used';
const RES_SQL = 'SELECT r.id, r.version, r.latest, r.publisher, p.name AS pname, r.hash, r.meta, r.files, r.created, ' + USED_N;
const RES_FROM = ' FROM resources r JOIN publishers p ON p.id = r.publisher';
export const USED = "r.id = substr(u.value, 1, instr(u.value, '@') - 1) AND r.version = substr(u.value, instr(u.value, '@') + 1)"; // u.value = <id>@<version>
function resOut(origin, r) {
  const m = JSON.parse(r.meta), files = JSON.parse(r.files).map((f) => ({ ...f, url: blobUrl(origin, f.sha256, f.path) }));
  if (m.styles) m.styles = m.styles.map((s) => ({ ...s, url: blobUrl(origin, s.sha256, s.file) }));
  return { ...m, publisher: { id: r.publisher, name: r.pname }, created: r.created, used: r.used, hash: r.hash, preview: files.find((f) => PREVIEWS.includes(f.path)).url, files };
}
async function usedResources(env, origin, uses) {
  const { results } = await env.DB.prepare(RES_SQL + ' FROM json_each(?) u JOIN resources r ON ' + USED + ' JOIN publishers p ON p.id = r.publisher ORDER BY u.key').bind(JSON.stringify(uses)).all();
  return results.map((r) => resOut(origin, r)).map(({ id, version, kind, name, preview }) => ({ id, version, kind, name, preview }));
}

// Words without marks and case, one space before each: "Có chân" -> " co chan"
const fold = (s) => ' ' + s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, ' ').trim();

// Every latest shared resource by name, parsed. A caller whose database never changes gives env.memo = {} and pays for it once (client/); lumix-storedb has no memory to spare for it.
async function shared(env, origin) {
  const { results } = await env.DB.prepare(RES_SQL.replace(USED_N, 'coalesce(n.n, 0) AS used') + RES_FROM +
    " LEFT JOIN (SELECT resource, count(*) AS n FROM uses GROUP BY resource) n ON n.resource = r.id WHERE r.latest = 1 AND r.scope = 'shared' ORDER BY r.name COLLATE NOCASE, r.id").all();
  return results.map((r) => ({ f: resOut(origin, r) }));
}
const wordsOf = (f) => fold([f.name, f.key, ...(f.alias || []), f.description, f.use, ...f.tags, f.kind, KIND_WORDS[f.kind], f.class, FONT_CLASSES[f.class], ...f.tones, ...f.tones.map((t) => RES_TONES[t])].join(' '));

// Lists leave the recipe out: /v1/resource/<id> has it.
async function resources(env, url) {
  const p = url.searchParams;
  const page = Math.max(1, parseInt(p.get('page'), 10) || 1);
  const per = Math.min(500, Math.max(1, parseInt(p.get('per'), 10) || 48));
  const since = new Date(p.get('since') || 0);
  if (isNaN(since)) return err(400, 'since: ISO date');
  const all = await (env.memo ? (env.memo[url.origin] ??= shared(env, url.origin)) : shared(env, url.origin)), after = since.toISOString();
  const words = fold(p.get('q') || '').split(' ').filter(Boolean);
  const found = all.filter((r) => r.f.created > after && (!words.length || ((r.text ??= wordsOf(r.f)), words.every((w) => r.text.includes(' ' + w))))).map((r) => r.f);
  if (p.get('sort') === 'new') found.sort((a, b) => (a.created < b.created ? 1 : a.created > b.created ? -1 : 0)); // the same moment: by name, as they come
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

async function getResource(env, url, ref) {
  let id, version;
  try { [id, version] = decodeURIComponent(ref).split('@'); } catch { return err(404, 'not found'); }
  const f = isResId(id) && (version === undefined || SEMVER.test(version)) ? await resource(env, url.origin, id, version) : null;
  return f ? json(f) : err(404, 'not found');
}

const REV_SQL = 'SELECT coalesce(max(rev), 0) AS rev FROM changes';
export const rev = async (env) => (await env.DB.prepare(REV_SQL).first()).rev;

// Everything a local copy lacks since rev `from`, as pieces of one JSON text; 0 or a rev this store never reached = all of it (full: replace the copy).
// In pieces because the whole text of a few thousand things does not fit the memory lumix-storedb may take. Call it inside one read transaction.
export async function* sync(env, origin, from) {
  const all = async (sql, ...a) => (await env.DB.prepare(sql).bind(...a).all()).results;
  const [n] = await all('SELECT (' + REV_SQL + ') AS rev, (SELECT count(*) FROM resources WHERE latest = 1) AS resources, (SELECT count(*) FROM templates) AS templates');
  const full = !from || from > n.rev, gone = [];
  yield JSON.stringify({ rev: n.rev, full, counts: { resources: n.resources, templates: n.templates } }).slice(0, -1) + ',"resources":[';
  let sep = '';
  const ids = (full ? await all('SELECT id FROM resources WHERE latest = 1 ORDER BY id') : await all("SELECT id FROM changes WHERE type = 'resource' AND rev > ? ORDER BY id", from)).map((r) => r.id);
  for (let i = 0; i < ids.length; i += 100) {
    const page = ids.slice(i, i + 100), rows = await all(RES_SQL + ', r.recipe, (SELECT json_group_array(version) FROM resources x WHERE x.id = r.id) AS versions' + RES_FROM +
      ' WHERE r.latest = 1 AND r.id IN (SELECT value FROM json_each(?)) ORDER BY r.id', JSON.stringify(page)), have = new Set(rows.map((r) => r.id));
    gone.push(...page.filter((id) => !have.has(id)));
    if (rows.length) yield sep + rows.map((r) => JSON.stringify(fullRes(origin, r, JSON.parse(r.versions)))).join(',');
    if (rows.length) sep = ',';
  }
  yield '],"templates":[';
  sep = '';
  for (const { id } of full ? await all('SELECT slug AS id FROM templates ORDER BY updated DESC, slug')
    : await all("SELECT c.id FROM changes c LEFT JOIN templates t ON t.slug = c.id WHERE c.type = 'template' AND c.rev > ? ORDER BY t.updated DESC, c.id", from)) {
    const t = await entry(env, origin, id, undefined, true);
    if (!t) { gone.push(id); continue; }
    yield sep + JSON.stringify(t);
    sep = ',';
  }
  yield '],"gone":' + JSON.stringify(gone) + '}';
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

// GET /v1/... but /v1/sync, which is written in pieces.
export async function read(env, url) {
  const path = url.pathname;
  if (path === '/v1') {
    const c = await env.DB.prepare('SELECT (SELECT count(*) FROM templates) t, (SELECT count(*) FROM publishers) p, (SELECT count(*) FROM resources WHERE latest = 1 AND scope = \'shared\') r').first();
    return json({ service: 'Lumix store', runtime: RUNTIME, templates: c.t, publishers: c.p, resources: c.r, kinds: RES_KINDS,
      contract: 2, layouts: LAYOUTS, purposes: PURPOSES, tones: TONES,
      search_params: ['q', 'tags', 'industry', 'publisher', 'size', 'dict_industry', 'style', 'layout', 'uses', 'page', 'per'],
      industries: INDUSTRIES, sections: SECTION_TITLES, rules: 'https://github.com/btm2021/lumix.vn-store-template/blob/main/RULES.md',
      api: ['/v1/rev', '/v1/sync?rev=', '/v1/search?q=&tags=&industry=&publisher=&page=', '/v1/t/<slug>[@version]', '/v1/publishers', '/v1/p/<id>',
        '/v1/resources?kind=&q=&tone=&industry=&publisher=&since=&sort=new&page=&per=', '/v1/resource/<kind>/<slug>[@version]',
        '/b/<sha256>/<file>', '/f/<slug>/<version>/<file>', '/f/<slug>/<version>/assets/<path>', '/f/r/<kind>/<slug>/<version>/<file>'] });
  }
  if (path === '/v1/rev') return json({ rev: await rev(env) });
  if (path === '/v1/search') return search(env, url);
  if (path === '/v1/resources') return resources(env, url);
  if (path === '/v1/publishers') return publishers(env);
  let m = /^\/v1\/p\/([^/]+)$/.exec(path);
  if (m) return getPublisher(env, m[1]);
  m = /^\/v1\/t\/([^/]+)$/.exec(path);
  if (m) return getTemplate(env, url, m[1]);
  m = /^\/v1\/resource\/(.+)$/.exec(path);
  return m ? getResource(env, url, m[1]) : err(404, 'not found');
}
