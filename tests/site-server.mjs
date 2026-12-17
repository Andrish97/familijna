/* global Response, Request, Buffer */
// Serwer e2e: prawdziwy Worker strony (apps/web/worker/index.ts) na buildzie apps/web/dist, jak w Cloudflare.
// ASSETS odpowiada jak pliki statyczne Workera: plik albo index.html katalogu, inaczej 404.
// Uruchomienie: node tests/site-server.mjs [port] (Node 22.18+ czyta TypeScript bez kompilacji).
import {createServer} from 'node:http';
import {readFile, stat} from 'node:fs/promises';
import {extname, join, normalize} from 'node:path';
import worker from '../apps/web/worker/index.ts';

const dist = join(import.meta.dirname, '../apps/web/dist');
const port = Number(process.argv[2] || 4173);
const TYPES = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2'};
const ASSETS = {
  async fetch(request) {
    let path = normalize(decodeURIComponent(new URL(request.url).pathname));
    if (path.includes('..')) return new Response('Not Found', {status: 404});
    if (path.endsWith('/')) path += 'index.html';
    const file = join(dist, path);
    try {
      if (!(await stat(file)).isFile()) throw new Error('dir');
      return new Response(await readFile(file), {headers: {'Content-Type': TYPES[extname(file)] || 'application/octet-stream'}});
    } catch {
      return new Response('Not Found', {status: 404});
    }
  },
};
const env = {ASSETS, CSP: "default-src 'self'; script-src 'self' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; style-src 'self'; img-src 'self' data:; connect-src 'self' https://api-test.verseon.app; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"};

createServer(async (req, res) => {
  const request = new Request(`http://${req.headers.host}${req.url}`, {method: req.method, headers: req.headers});
  const out = await worker.fetch(request, env);
  res.writeHead(out.status, Object.fromEntries(out.headers));
  res.end(Buffer.from(await out.arrayBuffer()));
}).listen(port, '127.0.0.1', () => console.log(`Worker strony na http://127.0.0.1:${port}/`));
