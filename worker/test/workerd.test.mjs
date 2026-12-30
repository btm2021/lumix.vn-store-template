// WORKERD=1 node --test worker/test/workerd.test.mjs: the pair in the real runtime (server/dev.mjs, needs wrangler). Node's fetch and Response treat gzip differently, so index.test.mjs cannot see this.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { get } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';

test('packed once, asked from the VPS or kept', { skip: !process.env.WORKERD, timeout: 90e3 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'workerd-')), PORT = '8799';
  const dev = spawn(process.execPath, [fileURLToPath(new URL('../../server/dev.mjs', import.meta.url)), dir], { env: { ...process.env, PORT }, stdio: 'ignore' }), over = new Promise((ok) => dev.on('exit', ok));
  const ask = (path, accept = 'gzip') => new Promise((ok, no) => get({ host: '127.0.0.1', port: PORT, path, headers: { 'Accept-Encoding': accept } }, async (r) => { const b = []; for await (const c of r) b.push(c); ok([r.headers['content-encoding'], Buffer.concat(b), r.statusCode]); }).on('error', no));
  try {
    while (!(await ask('/v1/rev').catch(() => null))) await new Promise((ok) => setTimeout(ok, 500));
    for (const p of ['/v1/sync?rev=0', '/v1']) for (let i = 0; i < 3; i++) {
      const [zip, b] = await ask(p); assert.equal(zip, 'gzip', p); assert.ok(JSON.parse(gunzipSync(b)), p + ' #' + i);
      await new Promise((ok) => setTimeout(ok, 300)); // the copy is kept after the answer
    }
    for (let i = 0; i < 3; i++) for (const [accept, want, open] of [['gzip, deflate, br, zstd', 'br', brotliDecompressSync], ['gzip', 'gzip', gunzipSync]]) { // one address, two kept copies
      const [zip, b] = await ask('/v1/store.db', accept); assert.equal(zip, want); assert.equal(open(b).toString('latin1', 0, 15), 'SQLite format 3', want + ' #' + i);
      await new Promise((ok) => setTimeout(ok, 300));
    }
    const rev = JSON.parse(await ask('/v1/rev', 'identity').then((r) => r[1])).rev;
    assert.deepEqual((await ask('/v1/store.db?rev=' + rev, 'br')).slice(1), [Buffer.alloc(0), 204]);
    const [zip, b] = await ask('/v1/sync?rev=x'); assert.ok(JSON.parse(zip ? gunzipSync(b) : b).error);
  } finally { dev.kill(); await over; rmSync(dir, { recursive: true, force: true }); }
});
