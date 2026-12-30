// /v1/store.db in SQLite WASM, asked with the server's own code (read.js). In: {id, url, keep, path} or {id, url, keep, refresh, now}; out: {id, answer}. One url for each worker.
import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import { d1, read, sync } from './read.js';

const FRESH = 5 * 60e3, ORIGIN = 'https://store.lumix.vn', wasm = sqlite3InitModule();

// The kept file: url -> bytes, url + ' asked' -> when the store was last asked. IndexedDB, not Cache API: pages over plain http (Studio on the LAN) have no Cache API.
let idb;
async function kept(mode, work) {
  try {
    idb ??= new Promise((ok, no) => { const q = indexedDB.open('lumix-store'); q.onupgradeneeded = () => q.result.createObjectStore('files'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
    const t = (await idb).transaction('files', mode), r = work(t.objectStore('files'));
    return await new Promise((ok, no) => { t.oncomplete = () => ok(r.result); t.onabort = () => no(t.error); });
  } catch (e) { console.warn('store.db is not kept:', e); } // none in some private windows, or no room: downloaded again next time
}
const forget = (url) => kept('readwrite', (s) => s.delete(IDBKeyRange.bound(url, url + ' asked')));

let env, asked = 0, started, busy, turn = Promise.resolve();
async function use(bytes) {
  const { oo1, capi, wasm: heap } = await wasm, db = new oo1.DB(), n = bytes.byteLength;
  let rev;
  try {
    db.checkRc(capi.sqlite3_deserialize(db.pointer, 'main', heap.allocFromTypedArray(bytes), n, n, capi.SQLITE_DESERIALIZE_FREEONCLOSE | capi.SQLITE_DESERIALIZE_RESIZEABLE));
    rev = db.selectValue('SELECT coalesce(max(rev), 0) FROM changes'); // a broken file fails here
    db.exec('CREATE INDEX by_time ON templates (updated DESC, slug); CREATE INDEX by_publisher ON templates (publisher)'); // the file comes without indexes
  } catch (e) { db.close(); throw e; }
  const old = env;
  env = { db, rev, memo: {}, DB: d1(async (batch) => batch.map(({ sql, args }) => ({ results: db.exec({ sql, bind: args.length ? args : undefined, rowMode: 'object', returnValue: 'resultRows' }) }))) };
  if (old) turn = turn.then(() => old.db.close()); // after the answers that still read it
}
async function start({ url, keep }) {
  const bytes = keep && await kept('readonly', (s) => s.get(url));
  if (!bytes) return;
  try { await use(bytes); asked = (await kept('readonly', (s) => s.get(url + ' asked'))) || 0; } catch (e) { console.warn('store.db:', e); await forget(url); }
}
async function download({ url, keep }) {
  let bytes;
  asked = Date.now();
  try {
    const r = await fetch(keep && env ? url + '?rev=' + env.rev : url, { cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(60000) });
    if (r.status === 204) return false; // still that rev
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const file = await r.arrayBuffer(), before = env?.rev;
    await use(file);
    bytes = file;
    return env.rev !== before;
  } catch (e) { console.warn('store.db:', e); return false; }
  finally { if (keep && env) await kept('readwrite', (s) => { if (bytes) s.put(bytes, url); return s.put(asked, url + ' asked'); }); }
}
const newer = (q) => (busy ??= download(q).finally(() => { busy = null; }));

async function answer(q) {
  await (started ??= start(q));
  if (q.refresh) return q.keep && !q.now && Date.now() - asked < FRESH ? false : newer(q);
  if (!env && (busy || !asked)) await newer(q);
  if (!env) return null;
  const mine = turn.then(() => reply(q));
  turn = mine;
  return mine;
}
async function reply({ url, keep, path }) {
  try {
    const at = new URL(path, ORIGIN);
    if (at.pathname === '/v1/sync') {
      let all = '';
      for await (const piece of sync(env, ORIGIN, Number(at.searchParams.get('rev')) || 0)) all += piece;
      return { status: 200, body: JSON.parse(all) };
    }
    const r = await read(env, at);
    return { status: r.status, body: await r.json() };
  } catch (e) { console.error(e); if (keep) await forget(url); return null; } // the file does not fit this code: a new one next time
}
onmessage = async ({ data }) => postMessage({ id: data.id, answer: await answer(data).catch((e) => { console.warn('store.db:', e); return null; }) });
