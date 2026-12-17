// template.lumix.vn: template catalog (D1) + files (R2). Flux 1.7.4, LPDP v5 only.
const MAX_FILE = 2 * 1024 * 1024;
const FILES = ['scene.pdp', 'scene.dpv', 'scene.dom', 'preview.png'];
const SLUG = /^[a-z0-9][a-z0-9-]{0,63}$/;
const SEMVER = /^(\d+)\.(\d+)\.(\d+)$/;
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
  const w = where.length ? ' WHERE ' + where.join(' AND ') : '';
  const total = (await env.DB.prepare('SELECT COUNT(*) AS n FROM templates t' + w).bind(...args).first()).n;
  const { results } = await env.DB.prepare(
    'SELECT t.slug, t.latest, t.title, t.description, t.tags, t.size, t.w, t.h, t.created, v.files FROM templates t ' +
    'JOIN versions v ON v.slug = t.slug AND v.version = t.latest' + w +
    ' ORDER BY t.updated DESC, t.slug LIMIT ? OFFSET ?').bind(...args, per, (page - 1) * per).all();
  return json({
    total, page, per,
    items: results.map((r) => ({
      slug: r.slug, version: r.latest, title: r.title, description: r.description, tags: JSON.parse(r.tags),
      size: r.size, w: r.w, h: r.h,
      preview: JSON.parse(r.files)['preview.png'] ? fileUrl(url.origin, r.slug, r.latest, 'preview.png') : null,
      created: r.created,
    })),
  });
}

async function entry(env, origin, slug, version) {
  const t = await env.DB.prepare('SELECT latest FROM templates WHERE slug = ?').bind(slug).first();
  if (!t) return null;
  const ver = version || t.latest;
  const v = await env.DB.prepare('SELECT * FROM versions WHERE slug = ? AND version = ?').bind(slug, ver).first();
  if (!v) return null;
  const { results } = await env.DB.prepare('SELECT version FROM versions WHERE slug = ?').bind(slug).all();
  const m = JSON.parse(v.meta), files = JSON.parse(v.files);
  for (const f in files) files[f].url = fileUrl(origin, slug, ver, f);
  return {
    slug, version: ver, title: m.title, description: m.description, tags: m.tags, size: m.size, w: m.w, h: m.h,
    compiler: v.compiler, created: v.created,
    versions: results.map((r) => r.version).sort(cmpVer).reverse(),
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
  const { slug, title, description = '', tags, size, w, h, compiler } = meta;
  if (typeof slug !== 'string' || !SLUG.test(slug)) return err(400, 'meta.slug invalid', false);
  if (typeof title !== 'string' || !title.trim()) return err(400, 'meta.title required', false);
  if (typeof description !== 'string') return err(400, 'meta.description must be a string', false);
  if (!Array.isArray(tags) || !tags.every((t) => typeof t === 'string' && SLUG.test(t))) return err(400, 'meta.tags must be slug strings', false);
  if (!tags.includes('lpdp-v5')) return err(400, 'meta.tags must include lpdp-v5', false);
  if (typeof size !== 'string' || !/^\d{1,2}x\d{1,2}$/.test(size)) return err(400, 'meta.size invalid (e.g. 2x3)', false);
  if (!Number.isInteger(w) || !Number.isInteger(h) || w < 1 || h < 1 || w > 4096 || h > 4096) return err(400, 'meta.w/h invalid', false);
  if (typeof compiler !== 'string' || !compiler) return err(400, 'meta.compiler required', false);

  const bufs = {};
  for (const f of FILES) {
    const v = form.get(f);
    if (v == null) continue;
    if (typeof v === 'string') return err(400, f + ': must be a file', false);
    if (v.size > MAX_FILE) return err(413, f + ': larger than 2 MiB', false);
    bufs[f] = await v.arrayBuffer();
  }
  if (!bufs['scene.dom']) return err(400, 'scene.dom required', false);
  if (!bufs['scene.pdp']) return err(400, 'scene.pdp required', false);
  const bad = checkLpdp(bufs['scene.pdp']);
  if (bad) return err(400, bad, false);

  const cur = await env.DB.prepare('SELECT latest, created FROM templates WHERE slug = ?').bind(slug).first();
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
  const m = { title, description, tags, size, w, h };
  const tagsJ = JSON.stringify(tags);
  const stmts = [env.DB.prepare('INSERT INTO versions (slug, version, files, compiler, meta, created) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(slug, version, JSON.stringify(files), compiler, JSON.stringify(m), now)];
  if (!cur || cmpVer(version, cur.latest) > 0) {
    stmts.push(
      env.DB.prepare('INSERT OR REPLACE INTO templates (slug, latest, title, description, tags, size, w, h, created, updated) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(slug, version, title, description, tagsJ, size, w, h, cur ? cur.created : now, now),
      env.DB.prepare('DELETE FROM templates_fts WHERE slug = ?').bind(slug),
      env.DB.prepare('INSERT INTO templates_fts (slug, title, description, tags) VALUES (?, ?, ?, ?)').bind(slug, title, description, tags.join(' ')),
    );
  }
  await env.DB.batch(stmts);
  return json(await entry(env, url.origin, slug, version), 201, false);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    try {
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
      if (request.method === 'POST' && path === '/v1/push') return await push(env, request, url);
      if (request.method !== 'GET' && request.method !== 'HEAD') return err(405, 'method not allowed');
      if (path === '/v1/search') return await search(env, url);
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
