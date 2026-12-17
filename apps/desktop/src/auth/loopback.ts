// Logowanie w aplikacji przez przeglądarkę systemową (Turnstile nie działa pod app://verseon).
// Wzorzec RFC 8252: aplikacja słucha na 127.0.0.1 na losowym porcie i otwiera stronę logowania
// z parametrami desktop=<port>&state=<losowy>. Strona po zalogowaniu przechodzi na
// http://127.0.0.1:<port>/callback?state=…#refresh_token=…; fragment nie trafia do serwera ani logów,
// lokalna strona odsyła go metodą POST na /token i zastępuje adres. Aplikacja od razu wymienia token
// (rotacja unieważnia kopię z przeglądarki). Jedno logowanie naraz, limit czasu 10 minut.
import {createServer, type IncomingMessage, type ServerResponse} from 'node:http';
import {createHash, randomBytes, timingSafeEqual} from 'node:crypto';

export const TIMEOUT_MS = 10 * 60 * 1000;
const STATE = /^[A-Za-z0-9_-]{43}$/;
const TOKEN = /^[A-Za-z0-9_.-]{8,512}$/;

const CALLBACK = `<!doctype html><html><head><meta charset="utf-8"><title>VerseOn</title>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-HASH'; connect-src 'self'; style-src 'unsafe-inline'">
</head><body style="font-family:system-ui,sans-serif;background:#050914;color:#fff;display:grid;place-items:center;height:100vh;margin:0">
<p id="m">…</p><script>SCRIPT</script></body></html>`;
const SCRIPT = `(async()=>{const h=new URLSearchParams(location.hash.slice(1)),q=new URLSearchParams(location.search);
history.replaceState(null,'','/callback');const m=document.getElementById('m');
try{const r=await fetch('/token',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({state:q.get('state'),refresh_token:h.get('refresh_token')})});
m.textContent=r.ok?'Zalogowano. Możesz wrócić do aplikacji VerseOn.':'Logowanie nie powiodło się. Spróbuj ponownie w aplikacji.';}
catch{m.textContent='Logowanie nie powiodło się. Spróbuj ponownie w aplikacji.';}})();`;

/** Strona powrotu: jedyny skrypt dopuszczony w CSP skrótem SHA-256. */
export function callbackPage(): string {
  const hash = createHash('sha256').update(SCRIPT).digest('base64');
  return CALLBACK.replace('HASH', hash).replace('SCRIPT', SCRIPT);
}

function same(a: string, b: string): boolean {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

async function readJson(req: IncomingMessage): Promise<Record<string, unknown> | null> {
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > 4096) return null;
    chunks.push(c as Buffer);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return null; }
}

export type LoopbackLogin = {url: string; result: Promise<string>; cancel: () => void};

/** Uruchamia serwer na 127.0.0.1 i zwraca adres strony logowania oraz obietnicę refresh tokenu. */
export async function startLoopbackLogin(siteUrl: string, lang: string, timeout = TIMEOUT_MS): Promise<LoopbackLogin> {
  const state = randomBytes(32).toString('base64url');
  const html = callbackPage();
  let settle!: {ok: (t: string) => void; fail: (e: Error) => void};
  const result = new Promise<string>((ok, fail) => { settle = {ok, fail}; });
  const send = (res: ServerResponse, status: number, body: string, type = 'text/plain; charset=utf-8') => {
    res.writeHead(status, {'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer'});
    res.end(body);
  };
  const server = createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    const host = req.headers.host || '';
    if (!/^127\.0\.0\.1:\d+$/.test(host)) return send(res, 400, '');
    if (req.method === 'GET' && url.pathname === '/callback') return send(res, 200, html, 'text/html; charset=utf-8');
    if (req.method === 'POST' && url.pathname === '/token') {
      const body = await readJson(req);
      const s = String(body?.state || ''), t = String(body?.refresh_token || '');
      if (!STATE.test(s) || !same(s, state) || !TOKEN.test(t)) return send(res, 400, '');
      send(res, 200, 'ok');
      finish();
      settle.ok(t);
      return;
    }
    send(res, 404, '');
  });
  const timer = setTimeout(() => { finish(); settle.fail(new Error('login_timeout')); }, timeout);
  function finish() { clearTimeout(timer); server.close(); }
  await new Promise<void>((ok, fail) => { server.once('error', fail); server.listen(0, '127.0.0.1', () => ok()); });
  const port = (server.address() as {port: number}).port;
  const u = new URL('/login/', siteUrl);
  u.searchParams.set('desktop', String(port));
  u.searchParams.set('state', state);
  u.searchParams.set('lang', lang);
  return {url: u.toString(), result, cancel: () => { finish(); settle.fail(new Error('login_cancelled')); }};
}
