// lumix-storedb: the store's SQLite file and every read of it (docs/STORE-HOP-DONG.md sections 2 to 4). The Worker is the only client.
// STOREDB_KEY=... [STOREDB_FILE=/var/lib/lumix-storedb/store.db] [PORT=7098] node server/main.mjs   (Node >= 22.13)
import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { createHash, timingSafeEqual } from 'node:crypto';
import { createGzip, createGunzip, gzip } from 'node:zlib';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { promisify } from 'node:util';
import { pathToFileURL } from 'node:url';
import { d1, read, rev, sync } from '../worker/src/read.js';

const STORE = 'https://store.lumix.vn';
const MAX_SQL = 16 * 1024 * 1024; // 40 resources with a 128 KB recipe each, twice quoted
const zip = promisify(gzip);

export function openDb(file) {
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000');
  db.exec(readFileSync(new URL('../worker/schema.sql', import.meta.url), 'utf8'));
  return db;
}
const run = (db, batch) => batch.map(({ sql, args }) => ({ results: db.prepare(sql).all(...args) }));
const envOf = (db) => ({ DB: d1(async (batch) => run(db, batch)) });

export async function serve({ file, key, port = 0 }) {
  const db = openDb(file), env = envOf(db), sha = (s) => createHash('sha256').update(s).digest(), want = sha('Bearer ' + key);

  // An answer of /v1/sync, gzipped. Its own connection in one read transaction: writes may go on meanwhile and it still tells of one moment.
  // One at a time: several at once do not fit the memory this service may take.
  let last;
  const pack = (...a) => (last = Promise.resolve(last).catch(() => {}).then(() => make(...a)));
  async function make(from, origin) {
    const own = new DatabaseSync(file, { readOnly: true });
    try {
      own.exec('PRAGMA busy_timeout = 5000; BEGIN');
      const at = await rev(envOf(own)), out = [];
      await pipeline(Readable.from(sync(envOf(own), origin, from)), createGzip(), async (src) => { for await (const c of src) out.push(c); });
      return { at, body: Buffer.concat(out) };
    } finally { own.close(); }
  }
  // The whole catalogue stays packed in memory for its rev. Made when somebody asks, so thousands of publishes in a row do not make it once each.
  let full = {};
  function whole(at, origin) {
    if (full.at !== at || full.origin !== origin) {
      const made = full = { at, origin, pack: pack(0, origin) };
      made.pack.catch(() => { if (full === made) full = {}; });
    }
    return full.pack;
  }

  async function answer(req, res) {
    const gz = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
    const send = (status, at, body, headers = {}) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...(at === undefined ? {} : { 'X-Rev': at }), ...headers }); res.end(body); };
    const text = async (status, at, s) => (gz && s.length > 1000 ? send(status, at, await zip(s), { 'Content-Encoding': 'gzip' }) : send(status, at, s));
    const url = new URL(req.url, /^https?:\/\/[a-z0-9.:-]+$/.test(req.headers['x-store-origin'] || '') ? req.headers['x-store-origin'] : STORE);
    if (req.method === 'GET' && url.pathname === '/healthz')
      return send(200, undefined, JSON.stringify({ ok: true, ...db.prepare('SELECT (SELECT coalesce(max(rev), 0) FROM changes) AS rev, (SELECT count(*) FROM resources WHERE latest = 1) AS resources, (SELECT count(*) FROM templates) AS templates').get() }));
    if (!timingSafeEqual(sha(req.headers.authorization || ''), want)) return send(401, undefined, '{"error":"unauthorized"}');

    if (req.method === 'POST' && url.pathname === '/sql') {
      const parts = []; let size = 0;
      for await (const c of req) { if ((size += c.length) > MAX_SQL) return send(413, await rev(env), '{"error":"body too large"}', { Connection: 'close' }); parts.push(c); }
      let results;
      try {
        const { batch } = JSON.parse(Buffer.concat(parts));
        db.exec('BEGIN IMMEDIATE');
        results = run(db, batch).map((r) => ({ rows: r.results }));
        db.exec('COMMIT');
      } catch (e) {
        try { db.exec('ROLLBACK'); } catch { /* the transaction never began, or SQLite ended it itself */ }
        return send(400, await rev(env), JSON.stringify({ error: e.message }));
      }
      const at = await rev(env);
      return text(200, at, JSON.stringify({ rev: at, results }));
    }
    if (req.method !== 'GET') return send(405, await rev(env), '{"error":"method not allowed"}');
    const now = await rev(env);
    if (url.pathname === '/v1/sync') {
      const q = url.searchParams.get('rev') || '0', from = Number(q);
      if (!/^\d{1,15}$/.test(q)) return send(400, now, '{"error":"rev: a whole number"}');
      const { at, body } = await (!from || from > now ? whole(now, url.origin) : pack(from, url.origin));
      if (gz) return send(200, at, body, { 'Content-Encoding': 'gzip' });
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'X-Rev': at });
      return pipeline(Readable.from([body]), createGunzip(), res);
    }
    const r = await read(env, url); // nothing in there waits for I/O, so no write comes between now and this answer
    return text(r.status, now, await r.text());
  }

  const server = createServer((req, res) => answer(req, res).catch((e) => {
    console.error(e);
    if (res.headersSent) return res.destroy();
    res.writeHead(500, { 'Content-Type': 'application/json' }).end('{"error":"internal error"}');
  }));
  await new Promise((ok, no) => server.once('error', no).listen(port, '127.0.0.1', ok));
  return { db, port: server.address().port, close: () => { server.close(); server.closeAllConnections(); db.close(); } };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const { STOREDB_KEY: key, STOREDB_FILE: file = '/var/lib/lumix-storedb/store.db', PORT = '7098' } = process.env;
  if (!key || key.length < 32) { console.error('STOREDB_KEY: at least 32 characters'); process.exit(1); }
  console.log('lumix-storedb 127.0.0.1:' + (await serve({ file, key, port: Number(PORT) })).port + ' ' + file);
}
