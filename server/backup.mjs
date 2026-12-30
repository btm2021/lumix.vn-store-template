// One backup of the store, run every night: <folder of STOREDB_FILE>/backup/store-<day>.db.gz (14 kept) and a copy in R2 through the Worker.
// STOREDB_KEY=... [STOREDB_FILE=...] [STORE_URL=https://store.lumix.vn] node server/backup.mjs
// Back from a backup: stop lumix-storedb, delete store.db-wal and store.db-shm, gunzip the copy over store.db, then give everything a rev above any
// that clients have seen, and start: UPDATE sqlite_sequence SET seq = seq + 1000000 WHERE name = 'changes'; UPDATE resources SET latest = latest; UPDATE templates SET slug = slug;
import { DatabaseSync } from 'node:sqlite';
import { createReadStream, createWriteStream, mkdirSync, openAsBlob, readdirSync, renameSync, rmSync } from 'node:fs';
import { createGzip } from 'node:zlib';
import { pipeline } from 'node:stream/promises';
import { dirname, join } from 'node:path';

const { STOREDB_KEY, STOREDB_FILE = '/var/lib/lumix-storedb/store.db', STORE_URL = 'https://store.lumix.vn' } = process.env;
const dir = join(dirname(STOREDB_FILE), 'backup'), raw = join(dir, 'new.db'), out = join(dir, 'store-' + new Date().toISOString().slice(0, 10) + '.db.gz');
mkdirSync(dir, { recursive: true });
rmSync(raw, { force: true });
const db = new DatabaseSync(STOREDB_FILE, { readOnly: true });
db.exec('PRAGMA busy_timeout = 5000');
db.prepare('VACUUM INTO ?').run(raw);
db.close();
await pipeline(createReadStream(raw), createGzip(), createWriteStream(raw + '.gz'));
renameSync(raw + '.gz', out);
rmSync(raw);
for (const f of readdirSync(dir).filter((f) => /^store-.*\.db\.gz$/.test(f)).sort().slice(0, -14)) rmSync(join(dir, f));
const body = await openAsBlob(out); // a Blob has a length, which R2 asks for
const r = await fetch(STORE_URL + '/v1/backup', { method: 'POST', body, headers: { Authorization: 'Bearer ' + STOREDB_KEY } });
if (!r.ok) throw new Error('copy to R2: ' + r.status + ' ' + (await r.text()).slice(0, 200)); // the copy here stays
console.log(out, body.size + ' bytes', await r.text());
