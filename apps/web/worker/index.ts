// Worker strony verseon.app i test.verseon.app (wdraża go prywatny verseon/web.mjs razem z plikami apps/web/dist).
// Adresy według mapy stron (@verseon/core, nav.ts): tagi języka, przekierowania z dawnych adresów, 404 ze statusem.
// Strony i 404 to ten sam index.html (interfejs wybiera widok z adresu). Nieznany adres zostaje w pasku z kodem 404.
// Nagłówki bezpieczeństwa dokłada Worker (CSP z wdrożenia w zmiennej CSP), bo _headers nie obejmuje odpowiedzi Workera.
import {langFromAccept, route} from '../../../packages/core/src/nav.ts';

export interface Env {
  ASSETS: {fetch(request: Request): Promise<Response>};
  CSP?: string;
  ROBOTS?: string;
}

const SECURITY: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  // Aparat tylko dla tej strony: skaner kodu QR na stronie „Podłącz” (ADR-017).
  'Permissions-Policy': 'camera=(self), microphone=(), geolocation=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
};

function secure(res: Response, env: Env, extra: Record<string, string> = {}): Response {
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries({...SECURITY, ...extra})) headers.set(k, v);
  if (env.CSP) headers.set('Content-Security-Policy', env.CSP);
  if (env.ROBOTS) headers.set('X-Robots-Tag', env.ROBOTS);
  return new Response(res.body, {status: res.status, statusText: res.statusText, headers});
}

async function page(request: Request, env: Env, status: 200 | 404, lang: string): Promise<Response> {
  const index = await env.ASSETS.fetch(new Request(new URL('/', request.url), {headers: request.headers}));
  const res = new Response(request.method === 'HEAD' ? null : index.body, {status, headers: index.headers});
  // no-transform: Cloudflare nie wstrzykuje do strony skryptu Web Analytics, który łamałby CSP (script-src bez jego hosta).
  return secure(res, env, {'Content-Language': lang, 'Cache-Control': 'no-store, no-transform', 'Content-Type': 'text/html; charset=utf-8'});
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (!['GET', 'HEAD'].includes(request.method)) return secure(new Response('Method Not Allowed', {status: 405, headers: {Allow: 'GET, HEAD'}}), env);
    const r = route(url, request.headers.get('Accept-Language'));
    if (r.kind === 'redirect') {
      return secure(new Response(null, {status: r.status, headers: {Location: r.location, 'Cache-Control': 'no-store', Vary: 'Accept-Language'}}), env);
    }
    if (r.kind === 'asset') {
      const res = await env.ASSETS.fetch(request);
      if (res.status !== 404) {
        return secure(res, env, {'Cache-Control': url.pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-store, no-transform'});
      }
      return page(request, env, 404, langFromAccept(request.headers.get('Accept-Language')));
    }
    return page(request, env, r.kind === 'page' ? 200 : 404, r.lang);
  },
};
