import {describe, expect, it} from 'vitest';
import {startLoopbackLogin} from './loopback';

const post = (url: string, body: unknown, host?: string) => fetch(url, {method: 'POST', body: JSON.stringify(body),
  headers: {'Content-Type': 'application/json', ...(host ? {Host: host} : {})}});

describe('logowanie przez przeglądarkę (127.0.0.1)', () => {
  it('adres strony logowania, strona powrotu, zły i dobry stan', async () => {
    const login = await startLoopbackLogin('https://test.verseon.app', 'pl');
    const u = new URL(login.url);
    expect(u.origin + u.pathname).toBe('https://test.verseon.app/login/');
    const port = u.searchParams.get('desktop');
    const state = u.searchParams.get('state')!;
    expect(state).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const base = `http://127.0.0.1:${port}`;
    const cb = await fetch(`${base}/callback?state=${state}`);
    expect(cb.headers.get('content-security-policy') ?? (await cb.clone().text())).toContain("script-src 'sha256-");
    expect((await post(`${base}/token`, {state: 'x'.repeat(43), refresh_token: 'rt-12345678'})).status).toBe(400);
    expect((await post(`${base}/token`, {state, refresh_token: 'rt-12345678'})).status).toBe(200);
    await expect(login.result).resolves.toBe('rt-12345678');
    await expect(fetch(`${base}/callback`)).rejects.toThrow();
  });

  it('limit czasu i anulowanie zamykają serwer', async () => {
    const a = await startLoopbackLogin('https://verseon.app', 'en', 50);
    await expect(a.result).rejects.toThrow('login_timeout');
    const b = await startLoopbackLogin('https://verseon.app', 'en');
    b.cancel();
    await expect(b.result).rejects.toThrow('login_cancelled');
  });
});
