// The catalogue of store.lumix.vn on this machine (docs/STORE-HOP-DONG.md section 4c). Source: client/ of lumix.vn-store-template; other repos keep a copy of this
// folder and check it with diff -r. Needs @sqlite.org/sqlite-wasm and a bundler that knows new Worker(new URL(...)) (Vite, Next). Types and how to use: store.d.ts.
export function openStore(url = 'https://store.lumix.vn/v1/store.db', { keep = true } = {}) {
  let worker, asked = 0;
  const waiting = new Map();
  const send = (question) => {
    if (worker === undefined && typeof Worker !== 'undefined') {
      worker = new Worker(new URL('./store.worker.js', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }) => { waiting.get(data.id)?.(data.answer); waiting.delete(data.id); };
      worker.onerror = () => { worker = null; waiting.forEach((done) => done(null)); waiting.clear(); };
    }
    return worker ? new Promise((done) => { waiting.set(++asked, done); worker.postMessage({ id: asked, url, keep, ...question }); }) : Promise.resolve(null);
  };
  return { ask: (path) => send({ path }), refresh: async (now = true) => !!(await send({ refresh: true, now })) };
}
