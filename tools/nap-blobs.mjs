// Tells lumix-storedb which contents R2 already has, so publishing everything again does not send them again (docs/STORE-HOP-DONG.md section 9).
//   STOREDB_KEY=... [STOREDB_URL=http://127.0.0.1:7098] node tools/nap-blobs.mjs <list.json>
// The list: [{"key": "blob/<sha256>", "size": <bytes>}, ...], every object of the bucket. Other keys (backup/...) are left out. Running it again is fine.
import { readFileSync } from 'node:fs';

const { STOREDB_KEY, STOREDB_URL = 'http://127.0.0.1:7098' } = process.env, LOT = 5000;
const all = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const rows = all.filter((o) => /^blob\/[0-9a-f]{64}$/.test(o.key)).map((o) => {
  if (!Number.isInteger(o.size) || o.size < 0) throw new Error(o.key + ': size must be a whole number');
  return [o.key.slice(5), o.size];
});
for (let i = 0; i < rows.length; i += LOT) {
  const batch = [{ sql: "INSERT OR REPLACE INTO blobs (sha256, bytes) SELECT json_extract(value, '$[0]'), json_extract(value, '$[1]') FROM json_each(?)", args: [JSON.stringify(rows.slice(i, i + LOT))] }];
  const r = await fetch(STOREDB_URL + '/sql', { method: 'POST', headers: { Authorization: 'Bearer ' + STOREDB_KEY }, body: JSON.stringify({ batch }) });
  if (!r.ok) throw new Error('/sql ' + r.status + ' ' + (await r.text()).slice(0, 200));
}
console.log(rows.length + ' contents, ' + (all.length - rows.length) + ' other keys left out');
