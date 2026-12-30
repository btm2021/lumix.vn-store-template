// The pair on this machine, nothing of the real store touched: [PORT=8787] node server/dev.mjs [folder for the data]   (Node >= 22.13, wrangler)
// Sign-in is a stand-in: every token publishes as "lumix", and POST /auth/v1/token gives one.
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { serve } from './main.mjs';

const { PORT = '8787' } = process.env, dir = resolve(process.argv[2] || join(tmpdir(), 'lumix-store-dev')), key = 'k'.repeat(40);
mkdirSync(dir, { recursive: true });
const db = await serve({ file: join(dir, 'store.db'), key });
const auth = createServer((q, a) => a.end(JSON.stringify({ access_token: 'dev', id: 'dev', app_metadata: { template_publisher: { id: 'lumix', name: 'Lumix' } } })));
await new Promise((ok) => auth.listen(0, '127.0.0.1', ok));
const vars = { STOREDB_URL: 'http://127.0.0.1:' + db.port, STOREDB_KEY: key, AUTH_URL: 'http://127.0.0.1:' + auth.address().port };
const dev = spawn('npx', ['wrangler', 'dev', '--ip', '127.0.0.1', '--port', PORT, '--local-upstream', '127.0.0.1:' + PORT, '--persist-to', join(dir, 'r2'), ...Object.entries(vars).flatMap(([k, v]) => ['--var', k + ':' + v])],
  { cwd: new URL('../worker', import.meta.url), stdio: 'inherit', env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } });
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => dev.kill(s));
dev.on('exit', (code) => process.exit(code ?? 0));
console.log('store http://127.0.0.1:' + PORT + '  sign-in ' + vars.AUTH_URL + '  lumix-storedb ' + vars.STOREDB_URL + '  data ' + dir);
