// lumix-storedb: the store's SQLite file and every read of it (docs/STORE-HOP-DONG.md sections 2 to 4). The Worker is the only client.
// STOREDB_KEY=... [STOREDB_FILE=/var/lib/lumix-storedb/store.db] [PORT=7098] node server/main.mjs   (Node >= 22.13)
import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { createReadStream, readFileSync, rmSync } from 'node:fs';
import { createHash, timingSafeEqual } from 'node:crypto';
import { constants, createBrotliCompress, createGzip, createGunzip, gzip } from 'node:zlib';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { promisify } from 'node:util';
import { setImmediate as turn } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { d1, read, rev, sync } from '../worker/src/read.js';

const STORE = 'https://store.lumix.vn';
const MAX_SQL = 16 * 1024 * 1024; // 40 resources with a 128 KB recipe each, twice quoted
const zip = promisify(gzip);
// The tables of /v1/store.db: all that read.js reads.
const WEB = ['publishers', 'templates', 'templates_fts', 'versions', 'resources', 'uses', 'changes'];
// 7 and a window of 1 MB: 9 with 4 MB gives 3 % less and takes 40 MB more memory while it works, over what this service may take.
const brotli = () => createBrotliCompress({ params: { [constants.BROTLI_PARAM_QUALITY]: 7, [constants.BROTLI_PARAM_LGWIN]: 20 } });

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
  const queue = (job) => (last = Promise.resolve(last).catch(() => {}).then(job));
  const packed = async (from, zipper = createGzip()) => { const out = []; await pipeline(from, zipper, async (src) => { for await (const c of src) out.push(c); }); return Buffer.concat(out); };
  async function changesSince(from, origin) {
    const own = new DatabaseSync(file, { readOnly: true });
    try {
      own.exec('PRAGMA busy_timeout = 5000; BEGIN');
      return { at: await rev(envOf(own)), body: await packed(Readable.from(sync(envOf(own), origin, from))) };
    } finally { own.close(); }
  }
  // GET /v1/store.db: the catalogue as a SQLite file of its own, for every page and app (client/). Without description_yaml, a third of it: /v1/t has it.
  async function webDb(zipper) {
    const tmp = file + '.web';
    rmSync(tmp, { force: true });
    const own = new DatabaseSync(tmp);
    try {
      own.exec('PRAGMA journal_mode = OFF; PRAGMA synchronous = OFF; PRAGMA busy_timeout = 5000');
      own.prepare('ATTACH ? AS s').run(file);
      own.exec('BEGIN');
      for (const table of WEB) {
        own.exec(own.prepare('SELECT sql FROM s.sqlite_master WHERE name = ?').get(table).sql); // tables only: without indexes and triggers
        const cols = own.prepare('SELECT name FROM s.pragma_table_info(?)').all(table).map((c) => c.name);
        own.exec('INSERT INTO main.' + table + ' SELECT ' + cols.map((c) => (c === 'description_yaml' ? "''" : c)) + ' FROM s.' + table);
        await turn(); // other requests go in between
      }
      own.exec('COMMIT');
      const at = await rev(envOf(own));
      own.close();
      return { at, body: await packed(createReadStream(tmp), zipper()) };
    } finally { if (own.isOpen) own.close(); rmSync(tmp, { force: true }); }
  }
  // That file stays packed in memory for its rev. Made when somebody asks, so thousands of publishes in a row do not make it once each.
  const kept = {};
  function whole(zip, at) {
    if (kept[zip]?.at !== at) {
      const made = kept[zip] = { at, pack: queue(() => webDb(zip === 'br' ? brotli : createGzip)) };
      made.pack.catch(() => { if (kept[zip] === made) delete kept[zip]; });
    }
    return kept[zip].pack;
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
    const big = async (pack, headers = {}) => {
      const { at, body } = await pack;
      if (gz) return send(200, at, body, { 'Content-Encoding': 'gzip', ...headers });
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'X-Rev': at, ...headers });
      return pipeline(Readable.from([body]), createGunzip(), res);
    };
    if (url.pathname === '/v1/store.db') {
      const zip = url.search === '?br' ? 'br' : 'gzip', type = { 'Content-Type': 'application/vnd.sqlite3' };
      if (zip === 'gzip') return big(whole(zip, now), type);
      const { at, body } = await whole(zip, now);
      return send(200, at, body, { ...type, 'Content-Encoding': zip });
    }
    if (url.pathname === '/v1/sync') {
      const q = url.searchParams.get('rev') || '0', from = Number(q);
      if (!/^\d{1,15}$/.test(q)) return send(400, now, '{"error":"rev: a whole number"}');
      return big(queue(() => changesSince(from > now ? 0 : from, url.origin)));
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
