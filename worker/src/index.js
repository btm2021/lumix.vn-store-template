// template.lumix.vn: template catalog (D1) + files (R2). Flux 1.7.4, LPDP v5 only.
const MAX_FILE = 2 * 1024 * 1024;
const MAX_SHOTS = 6;
const SHOTS = Array.from({ length: MAX_SHOTS }, (_, i) => 'shot-' + (i + 1) + '.png');
const FILES = ['scene.pdp', 'scene.dpv', 'scene.dom', 'preview.png', 'clip.png', ...SHOTS];
const MIN_SHOTS = 3;
const PNG_SIG = [137, 80, 78, 71, 13, 10, 26, 10];
const SLUG = /^[a-z0-9][a-z0-9-]{0,63}$/;
const SEMVER = /^(\d+)\.(\d+)\.(\d+)$/;
const PUB = /^[a-z0-9][a-z0-9-]{1,31}$/;
const RUNTIME = 'flux-1.7.4';
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, OPTIONS', 'Access-Control-Allow-Headers': '*' };

const json = (body, status = 200, cors = true) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...(cors ? CORS : {}) } });
const err = (status, msg, cors = true) => json({ error: msg }, status, cors);

const semv = (v) => SEMVER.exec(v).slice(1).map(Number);
const cmpVer = (a, b) => { const x = semv(a), y = semv(b); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; };
const contentType = (f) => f.endsWith('.png') ? 'image/png' : f.endsWith('.dom') ? 'text/plain; charset=utf-8' : 'application/octet-stream';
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

export function checkLpdp(buf) {
  const u = new Uint8Array(buf);
  if (u.length < 144) return 'scene.pdp too short';
  const dv = new DataView(u.buffer, u.byteOffset, u.byteLength);
  if (dv.getUint32(0, false) !== 0x4c504450) return 'scene.pdp: bad magic (want LPDP)';
  if (dv.getUint16(8, true) !== 5) return 'scene.pdp: version must be 5 (LPDP v5)';
  if (dv.getUint16(10, true) !== 144) return 'scene.pdp: header size must be 144';
  const fs = dv.getUint32(12, true);
  if (fs < 144 || fs > u.length || fs % 4) return 'scene.pdp: bad file_size';
  return null;
}

// PNG signature; animated = an acTL chunk before the first IDAT (APNG).
export function checkPng(buf, animated) {
  const u = new Uint8Array(buf);
  if (u.length < 8 || PNG_SIG.some((b, i) => u[i] !== b)) return 'not a PNG';
  if (!animated) return null;
  const dv = new DataView(u.buffer, u.byteOffset, u.byteLength);
  for (let o = 8; o + 8 <= u.length; o += 12 + dv.getUint32(o, false)) {
    const t = String.fromCharCode(...u.subarray(o + 4, o + 8));
    if (t === 'acTL') return null;
    if (t === 'IDAT' || t === 'IEND') break;
  }
  return 'not an animated PNG (APNG, acTL before IDAT)';
}

const nchars = (s) => [...s].length;
const shotNames = (files) => SHOTS.filter((f) => files[f]);
// Gallery: preview first, then the shots in order.
const images = (origin, slug, ver, files) => ['preview.png', ...shotNames(files)].filter((f) => files[f]).map((f) => fileUrl(origin, slug, ver, f));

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
  const size = p.get('size');
  if (size) { where.push('t.size = ?'); args.push(size); }
  const pub = p.get('publisher');
  if (pub) { where.push('t.publisher = ?'); args.push(pub); }
  const w = where.length ? ' WHERE ' + where.join(' AND ') : '';
  const total = (await env.DB.prepare('SELECT COUNT(*) AS n FROM templates t' + w).bind(...args).first()).n;
  const { results } = await env.DB.prepare(
    'SELECT t.slug, t.latest, t.title, t.description, t.tags, t.size, t.w, t.h, t.created, t.publisher, p.name AS pname, v.files ' +
    'FROM templates t JOIN versions v ON v.slug = t.slug AND v.version = t.latest JOIN publishers p ON p.id = t.publisher' + w +
    ' ORDER BY t.updated DESC, t.slug LIMIT ? OFFSET ?').bind(...args, per, (page - 1) * per).all();
  return json({
    total, page, per,
    items: results.map((r) => {
      const files = JSON.parse(r.files);
      return {
        slug: r.slug, version: r.latest, title: r.title, description: r.description, tags: JSON.parse(r.tags),
        size: r.size, w: r.w, h: r.h, publisher: { id: r.publisher, name: r.pname },
        preview: files['preview.png'] ? fileUrl(url.origin, r.slug, r.latest, 'preview.png') : null,
        images: images(url.origin, r.slug, r.latest, files).slice(0, 4),
        clip: files['clip.png'] ? fileUrl(url.origin, r.slug, r.latest, 'clip.png') : null,
        created: r.created,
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
  return {
    slug, version: ver, title: m.title, description: m.description, about: m.about, sections: m.sections,
    tags: m.tags, size: m.size, w: m.w, h: m.h,
    publisher: { id: t.publisher, name: t.pname }, compiler: v.compiler, verified: m.verified || null, created: v.created,
    versions: results.map((r) => r.version).sort(cmpVer).reverse(),
    images: images(origin, slug, ver, files),
    clip: files['clip.png'] ? files['clip.png'].url : null,
    files,
  };
}

async function getTemplate(env, url, ref) {
  let slug, version;
  try { [slug, version] = decodeURIComponent(ref).split('@'); } catch { return err(404, 'not found'); }
  if (!SLUG.test(slug) || (version !== undefined && !SEMVER.test(version))) return err(404, 'not found');
  const e = await entry(env, url.origin, slug, version);
  return e ? json(e) : err(404, 'not found');
}

async function getFile(env, slug, version, f) {
  if (!SLUG.test(slug) || !SEMVER.test(version) || !FILES.includes(f)) return err(404, 'not found');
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
  let meta;
  try { meta = JSON.parse(form.get('meta')); } catch { return err(400, 'meta: invalid JSON', false); }
  if (!meta || typeof meta !== 'object') return err(400, 'meta: object required', false);
  const { slug, title, description, about, sections, tags, size, w, h, compiler, publisher, runtime, checked_at } = meta;
  if (typeof publisher !== 'string' || !PUB.test(publisher)) return err(400, 'meta.publisher invalid', false);
  if (typeof slug !== 'string' || !SLUG.test(slug)) return err(400, 'meta.slug invalid', false);
  if (typeof title !== 'string' || !title.trim()) return err(400, 'meta.title required', false);
  if (typeof description !== 'string' || !description.trim() || nchars(description) > 200) return err(400, 'meta.description: 1..200 characters', false);
  if (typeof about !== 'string' || !about.trim() || nchars(about) > 4000) return err(400, 'meta.about: 1..4000 characters', false);
  if (!Array.isArray(sections) || sections.length !== 4) return err(400, 'meta.sections: exactly 4 blocks', false);
  for (const [i, s] of sections.entries()) {
    if (!s || typeof s.title !== 'string' || !s.title.trim() || nchars(s.title) > 60) return err(400, 'meta.sections[' + i + '].title: 1..60 characters', false);
    if (typeof s.body !== 'string' || !s.body.trim() || nchars(s.body) > 1200) return err(400, 'meta.sections[' + i + '].body: 1..1200 characters', false);
  }
  if (!Array.isArray(tags) || !tags.every((t) => typeof t === 'string' && SLUG.test(t))) return err(400, 'meta.tags must be slug strings', false);
  if (!tags.includes('lpdp-v5')) return err(400, 'meta.tags must include lpdp-v5', false);
  if (size !== '2x3' || w !== 192 || h !== 64) return err(400, 'meta.size/w/h must be 2x3, 192, 64', false);
  if (typeof compiler !== 'string' || !compiler) return err(400, 'meta.compiler required', false);
  if (runtime !== RUNTIME) return err(400, 'meta.runtime must be ' + RUNTIME, false);
  if (checked_at !== undefined && (typeof checked_at !== 'string' || isNaN(Date.parse(checked_at)))) return err(400, 'meta.checked_at must be an ISO date', false);
  if (!(await env.DB.prepare('SELECT 1 AS x FROM publishers WHERE id = ?').bind(publisher).first()))
    return err(404, 'publisher ' + publisher + ' not found', false);

  const bufs = {};
  for (const f of FILES) {
    const v = form.get(f);
    if (v == null) continue;
    if (typeof v === 'string') return err(400, f + ': must be a file', false);
    if (v.size > MAX_FILE) return err(413, f + ': larger than 2 MiB', false);
    bufs[f] = await v.arrayBuffer();
  }
  for (const f of ['scene.dom', 'scene.pdp', 'preview.png', 'clip.png']) if (!bufs[f]) return err(400, f + ' required', false);
  const nshots = shotNames(bufs).length;
  if (nshots < MIN_SHOTS || !SHOTS.slice(0, nshots).every((f) => bufs[f])) return err(400, 'shot-1.png..shot-N.png required, N >= ' + MIN_SHOTS + ', no gaps', false);
  const bad = checkLpdp(bufs['scene.pdp']);
  if (bad) return err(400, bad, false);
  for (const f of Object.keys(bufs).filter((f) => f.endsWith('.png'))) {
    const b = checkPng(bufs[f], f === 'clip.png');
    if (b) return err(400, f + ': ' + b, false);
  }

  const cur = await env.DB.prepare('SELECT latest, created, publisher FROM templates WHERE slug = ?').bind(slug).first();
  if (cur && cur.publisher !== publisher) return err(403, slug + ' belongs to publisher ' + cur.publisher, false);
  let version = meta.version;
  if (version === undefined || version === null || version === '') {
    if (cur) { const [a, b, c] = semv(cur.latest); version = a + '.' + b + '.' + (c + 1); } else version = '1.0.0';
  } else if (typeof version !== 'string' || !SEMVER.test(version)) return err(400, 'meta.version must be x.y.z', false);
  if (await env.DB.prepare('SELECT 1 AS x FROM versions WHERE slug = ? AND version = ?').bind(slug, version).first())
    return err(409, slug + '@' + version + ' exists', false);

  const files = {};
  for (const [f, buf] of Object.entries(bufs)) {
    files[f] = { sha256: await sha256hex(buf), bytes: buf.byteLength };
    await env.FILES.put('templates/' + slug + '/' + version + '/' + f, buf, { httpMetadata: { contentType: contentType(f) } });
  }
  const now = new Date().toISOString();
  // The Lumix server's signature: this version passed our compiler and the card runtime (verified by the pusher).
  const m = { title, description, about, sections: sections.map((s) => ({ title: s.title, body: s.body })), tags, size, w, h, verified: { compiler, runtime, checked_at: checked_at || now } };
  const tagsJ = JSON.stringify(tags);
  const stmts = [env.DB.prepare('INSERT INTO versions (slug, version, files, compiler, meta, created, publisher) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(slug, version, JSON.stringify(files), compiler, JSON.stringify(m), now, publisher)];
  if (!cur || cmpVer(version, cur.latest) > 0) {
    stmts.push(
      env.DB.prepare('INSERT OR REPLACE INTO templates (slug, latest, title, description, tags, size, w, h, created, updated, publisher) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(slug, version, title, description, tagsJ, size, w, h, cur ? cur.created : now, now, publisher),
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
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    try {
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
      if (request.method === 'POST' && path === '/v1/push') return await push(env, request, url);
      if (request.method === 'POST' && path === '/v1/publishers') return await createPublisher(env, request);
      if (request.method !== 'GET' && request.method !== 'HEAD') return err(405, 'method not allowed');
      if (path === '/' || path === '/v1') {
        const c = await env.DB.prepare('SELECT (SELECT count(*) FROM templates) t, (SELECT count(*) FROM publishers) p').first();
        return json({ service: 'Lumix templates', runtime: 'flux-1.7.4', templates: c.t, publishers: c.p,
          api: ['/v1/search?q=&tags=&publisher=&page=', '/v1/t/<slug>[@version]', '/v1/publishers', '/v1/p/<id>', '/f/<slug>/<version>/<file>'] });
      }
      if (path === '/v1/search') return await search(env, url);
      if (path === '/v1/publishers') return await publishers(env);
      let p = /^\/v1\/p\/([^/]+)$/.exec(path);
      if (p) return await getPublisher(env, p[1]);
      let m = /^\/v1\/t\/([^/]+)$/.exec(path);
      if (m) return await getTemplate(env, url, m[1]);
      m = /^\/f\/([^/]+)\/([^/]+)\/([^/]+)$/.exec(path);
      if (m) return await getFile(env, m[1], m[2], m[3]);
      return err(404, 'not found');
    } catch (e) {
      console.error(e);
      return err(500, 'internal error');
    }
  },
};
