/* global fetch, localStorage, AbortSignal */
// Klient kont: funkcje serwera (logowanie, rejestracja, reset, kontakt, usunięcie konta), GoTrue
// (odświeżenie sesji, weryfikacja linku, konto zalogowanego) i PostgREST (profil, funkcje konta).
// Staging (test.verseon.app) stoi za Cloudflare Access: zapytania niosą ciasteczko Access (credentials).
import {channelConfig, type Channel} from '@verseon/core';

export type Session = {access_token: string; refresh_token: string; expires_at: number};
export type Result<T = Record<string, unknown>> = {ok: boolean; status: number; data: T & {error?: string; error_code?: string}};
export type User = {id: string; email: string; new_email?: string | null; created_at?: string};
export type Profile = {username: string | null; email: string; language: string};

const SESSION_KEY = 'verseon.session';
const PRODUCTION_HOSTS = ['verseon.app', 'www.verseon.app'];

export function currentChannel(): Channel {
  const bridge = (window as {verseon?: {channel: Channel}}).verseon;
  if (bridge) return bridge.channel;
  return PRODUCTION_HOSTS.includes(window.location.hostname) ? 'production' : 'staging';
}

export const config = () => channelConfig(currentChannel());

async function request<T>(path: string, {method = 'POST', body, token, headers = {}}: {method?: string; body?: unknown; token?: string; headers?: Record<string, string>} = {}): Promise<Result<T>> {
  const cfg = config();
  try {
    const res = await fetch(cfg.apiUrl + path, {method, redirect: 'error', signal: AbortSignal.timeout(20000),
      credentials: cfg.channel === 'staging' ? 'include' : 'omit',
      headers: {...(body !== undefined ? {'Content-Type': 'application/json'} : {}), ...(token ? {Authorization: 'Bearer ' + token} : {}), ...headers},
      body: body !== undefined ? JSON.stringify(body) : undefined});
    const text = await res.text();
    let data: unknown = {};
    try { data = text ? JSON.parse(text) : {}; } catch { data = {}; }
    const obj = (Array.isArray(data) ? {items: data} : data ?? {}) as T & {error?: string};
    if (!res.ok && !obj.error) obj.error = res.status === 429 ? 'rate_limited' : res.status >= 500 ? 'auth_unavailable' : 'request_failed';
    return {ok: res.ok, status: res.status, data: obj};
  } catch {
    return {ok: false, status: 0, data: {error: 'network'} as T & {error?: string}};
  }
}

// ── Sesja ───────────────────────────────────────────────────────────
export function storedSession(): Session | null {
  try {
    const s = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null') as Session | null;
    return s?.access_token && s.refresh_token ? s : null;
  } catch {
    return null;
  }
}
export function saveSession(raw: Record<string, unknown> | null | undefined): Session | null {
  if (!raw?.access_token || !raw.refresh_token) return null;
  const expires = Number(raw.expires_at) || Math.floor(Date.now() / 1000) + (Number(raw.expires_in) || 3600);
  const s = {access_token: String(raw.access_token), refresh_token: String(raw.refresh_token), expires_at: expires};
  localStorage.setItem(SESSION_KEY, JSON.stringify(s));
  return s;
}
export function clearSession() { localStorage.removeItem(SESSION_KEY); }

let refreshing: Promise<Session | null> | null = null;
/** Ważna sesja albo null; odświeża token na minutę przed wygaśnięciem. */
export async function session(): Promise<Session | null> {
  const s = storedSession();
  if (!s) return null;
  if (s.expires_at - 60 > Date.now() / 1000) return s;
  refreshing ??= request<Record<string, unknown>>('/auth/v1/token?grant_type=refresh_token', {body: {refresh_token: s.refresh_token}})
    .then(r => (r.ok ? saveSession(r.data) : (r.status >= 400 && r.status < 500 ? (clearSession(), null) : s)))
    .finally(() => { refreshing = null; });
  return refreshing;
}

export async function signOut() {
  const s = storedSession();
  if (s) await request('/rest/v1/rpc/session_release', {body: {}, token: s.access_token});
  clearSession();
  if (s) await request('/auth/v1/logout', {body: {}, token: s.access_token});
}

// ── Jedna sesja na konto (migracja 0004) ────────────────────────────
export type Claim = {ok?: boolean; error?: string; client?: 'web' | 'desktop'; device?: string; since?: string; took_over?: boolean};
const deviceName = () => {
  const ua = navigator.userAgent;
  const os = /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : '';
  const app = (window as {verseon?: unknown}).verseon ? 'VerseOn' : /Firefox\//.test(ua) ? 'Firefox' : /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : '';
  return [app, os].filter(Boolean).join(' · ');
};
/** Zajęcie konta przez tę sesję. Bez p_takeover druga żywa sesja daje session_active_elsewhere. */
export async function claimSession(takeover = false): Promise<Claim> {
  const client = (window as {verseon?: unknown}).verseon ? 'desktop' : 'web';
  const r = await rpc<Claim>('session_claim', {p_client: client, p_device: deviceName(), p_takeover: takeover});
  return r.ok ? r.data : {ok: false, error: r.data.error || 'network'};
}
export async function heartbeat(): Promise<Claim> {
  const r = await rpc<Claim>('session_heartbeat');
  return r.ok ? r.data : {ok: r.status === 0, error: r.data.error};
}

// ── Funkcje serwera ─────────────────────────────────────────────────
export const fn = <T = Record<string, unknown>>(path: string, body: Record<string, unknown>, token?: string) =>
  request<T>('/functions/v1' + path, {body, token});

export async function login(loginName: string, password: string, captcha: string) {
  const r = await fn<{session?: Session}>('/auth/login', {login: loginName, password, captcha_token: captcha});
  if (r.ok) saveSession(r.data.session);
  return r;
}
export async function signup(body: {email: string; password: string; username?: string; lang: string}, captcha: string) {
  const r = await fn<{confirmed?: boolean; session?: Session}>('/auth/signup', {...body, captcha_token: captcha});
  if (r.ok && r.data.session) saveSession(r.data.session);
  return r;
}
export const resetPassword = (loginName: string, lang: string, captcha: string) =>
  fn<{sent?: boolean; next_allowed_at?: string}>('/auth/reset', {login: loginName, lang, captcha_token: captcha});
export const resendConfirmation = (email: string, lang: string, captcha: string) => fn('/auth/resend', {email, lang, captcha_token: captcha});
export const contact = (body: {email?: string; subject: string; body: string; lang: string}, captcha: string, token?: string) =>
  fn<{ticket_number?: string; confirmation?: boolean}>('/contact', {...body, captcha_token: captcha}, token);

/** Ponowne potwierdzenie hasłem: świeża sesja na operacje wrażliwe (hasło, usunięcie konta). */
export async function reauth(password: string) {
  const s = await session();
  if (!s) return {ok: false, status: 401, data: {error: 'invalid_session'}} as Result<{session?: Session}>;
  const r = await fn<{session?: Session}>('/auth/reauth', {password}, s.access_token);
  // Potwierdzenie hasłem zakłada nową sesję GoTrue: przejmuje dzierżawę po poprzedniej (tej samej osoby).
  if (r.ok && saveSession(r.data.session)) await claimSession(true);
  return r;
}
export async function deleteAccount() {
  const s = await session();
  const r = await fn('/delete-account', {}, s?.access_token);
  if (r.ok) clearSession();
  return r;
}

// ── GoTrue ──────────────────────────────────────────────────────────
/** Link z maila (token_hash): weryfikacja tak jak w verifyOtp. Zwraca sesję, gdy GoTrue ją wydaje. */
export async function verify(type: string, tokenHash: string) {
  const r = await request<Record<string, unknown>>('/auth/v1/verify', {body: {type, token_hash: tokenHash}});
  if (r.ok && r.data.access_token) saveSession(r.data);
  return r;
}
export async function user(): Promise<User | null> {
  const s = await session();
  if (!s) return null;
  const r = await request<User>('/auth/v1/user', {method: 'GET', token: s.access_token});
  return r.ok ? r.data : null;
}
export async function updateUser(body: {email?: string; password?: string}) {
  const s = await session();
  return request<User>('/auth/v1/user', {method: 'PUT', body, token: s?.access_token});
}

// ── Profil i funkcje konta (PostgREST) ──────────────────────────────
export async function rpc<T = unknown>(name: string, args: Record<string, unknown> = {}) {
  const s = await session();
  return request<T & Record<string, unknown>>('/rest/v1/rpc/' + name, {body: args, token: s?.access_token});
}
export async function profile(): Promise<Profile | null> {
  const s = await session();
  if (!s) return null;
  const r = await request<{items?: Profile[]}>('/rest/v1/profiles?select=username,email,language', {method: 'GET', token: s.access_token});
  return r.ok ? r.data.items?.[0] ?? null : null;
}
export async function setLanguage(id: string, language: string) {
  const s = await session();
  return request(`/rest/v1/profiles?id=eq.${encodeURIComponent(id)}`, {method: 'PATCH', body: {language}, token: s?.access_token,
    headers: {Prefer: 'return=minimal'}});
}
