// Parowanie pilotów i odbiorników (§14.1, §14.2, §21.3, §22, VO-031). Czysta logika bez sieci: wspólna dla lokalnego
// serwera LAN w desktopie i późniejszego Global. Kod to wygodny identyfikator parowania, nie zabezpieczenie: po kodzie
// urządzenie dostaje krótko ważny token z zakresem; próby są ograniczane, a odwołanie działa natychmiast.

/** Zakresy pilota (§14.2): podgląd, ograniczony pilot materiału, pilot operatora. Odbiornik ekranu ma osobny zakres. */
export const SCOPES = ['view', 'material', 'operator', 'output'] as const;
export type Scope = (typeof SCOPES)[number];

export interface Grant {
  id: string;
  /** Nazwa widoczna na liście połączeń („Prezentacja gościa”). */
  label: string;
  scope: Scope;
  /** Wyjście dla zakresu `output`; znajomość ID wyjścia nie daje dostępu bez tokenu. */
  outputId: string | null;
  code: string;
  /** Kod ważny do tej chwili (ms); po wygaśnięciu trzeba wydać nowy. */
  codeExpires: number;
  revoked: boolean;
}

export interface Session {token: string; grantId: string; scope: Scope; outputId: string | null; expires: number; client: string}

export interface PairingOptions {
  now?: () => number;
  /** Losowe bajty (crypto.getRandomValues albo randomBytes). */
  random: (n: number) => Uint8Array;
  codeLength?: number;
  codeTtlMs?: number;
  tokenTtlMs?: number;
  /** Ile nieudanych prób z jednego adresu w oknie, zanim adres zostanie wstrzymany. */
  maxAttempts?: number;
  attemptWindowMs?: number;
}

export type ClaimResult = {ok: true; session: Session} | {ok: false; error: 'invalid_code' | 'rate_limited' | 'expired'};

const hex = (b: Uint8Array) => [...b].map(x => x.toString(16).padStart(2, '0')).join('');

/**
 * Rejestr parowań jednego hosta. Kody liczbowe o stałej długości (domyślnie 6 cyfr), token 256 bitów.
 * Lista sesji nigdy nie jest dostępna anonimowo: host pokazuje ją tylko operatorowi.
 */
export class PairingRegistry {
  private grants = new Map<string, Grant>();
  private sessions = new Map<string, Session>();
  private attempts = new Map<string, {count: number; since: number}>();
  private o: Required<PairingOptions>;

  constructor(opts: PairingOptions) {
    this.o = {now: Date.now, codeLength: 6, codeTtlMs: 10 * 60_000, tokenTtlMs: 12 * 3600_000, maxAttempts: 5, attemptWindowMs: 60_000, ...opts};
  }

  private newCode(): string {
    const used = new Set([...this.grants.values()].filter(g => !g.revoked).map(g => g.code));
    for (;;) {
      // Bajty ≥ 250 odrzucamy, żeby każda cyfra była równie prawdopodobna.
      let digits = '';
      while (digits.length < this.o.codeLength) for (const b of this.o.random(this.o.codeLength)) if (b < 250 && digits.length < this.o.codeLength) digits += String(b % 10);
      if (!used.has(digits)) return digits;
    }
  }

  /** Nowe uprawnienie z kodem (operator w panelu „Podłącz”). */
  createGrant(label: string, scope: Scope, outputId: string | null = null): Grant {
    if (!SCOPES.includes(scope) || (scope === 'output') !== (outputId !== null)) throw new Error('invalid_scope');
    const g: Grant = {id: hex(this.o.random(8)), label: label.trim().slice(0, 100), scope, outputId, code: this.newCode(),
      codeExpires: this.o.now() + this.o.codeTtlMs, revoked: false};
    this.grants.set(g.id, g);
    return {...g};
  }

  /** Nowy kod dla istniejącego uprawnienia (rotacja); stary kod przestaje działać, połączone urządzenia zostają. */
  rotateCode(grantId: string): Grant | null {
    const g = this.grants.get(grantId);
    if (!g || g.revoked) return null;
    g.code = this.newCode();
    g.codeExpires = this.o.now() + this.o.codeTtlMs;
    return {...g};
  }

  /** Odwołanie: kod i wszystkie tokeny tego uprawnienia przestają działać od razu. */
  revoke(grantId: string): void {
    const g = this.grants.get(grantId);
    if (g) g.revoked = true;
    for (const [t, s] of this.sessions) if (s.grantId === grantId) this.sessions.delete(t);
  }

  /** Wymiana kodu na token (POST /api/v1/pairing/claim). client: adres urządzenia do limitu prób. */
  claim(code: string, client: string): ClaimResult {
    const now = this.o.now();
    const a = this.attempts.get(client);
    if (a && now - a.since < this.o.attemptWindowMs && a.count >= this.o.maxAttempts) return {ok: false, error: 'rate_limited'};
    const g = [...this.grants.values()].find(x => !x.revoked && x.code === String(code).trim());
    if (!g) {
      const fresh = !a || now - a.since >= this.o.attemptWindowMs;
      this.attempts.set(client, fresh ? {count: 1, since: now} : {count: a.count + 1, since: a.since});
      return {ok: false, error: 'invalid_code'};
    }
    if (now > g.codeExpires) return {ok: false, error: 'expired'};
    this.attempts.delete(client);
    const session: Session = {token: hex(this.o.random(32)), grantId: g.id, scope: g.scope, outputId: g.outputId, expires: now + this.o.tokenTtlMs, client};
    this.sessions.set(session.token, session);
    return {ok: true, session: {...session}};
  }

  /** Sesja tokenu, jeśli ważna i nieodwołana; każde polecenie i połączenie sprawdza token od nowa. */
  verify(token: string): Session | null {
    const s = this.sessions.get(token);
    if (!s) return null;
    if (this.o.now() > s.expires || this.grants.get(s.grantId)?.revoked) { this.sessions.delete(token); return null; }
    return {...s};
  }

  /** Lista dla operatora: uprawnienia i połączone urządzenia (widoczna lista połączeń, §22). */
  list(): {grants: Grant[]; sessions: Omit<Session, 'token'>[]} {
    const now = this.o.now();
    return {
      grants: [...this.grants.values()].filter(g => !g.revoked).map(g => ({...g})),
      sessions: [...this.sessions.values()].filter(s => s.expires >= now)
        .map(s => ({grantId: s.grantId, scope: s.scope, outputId: s.outputId, expires: s.expires, client: s.client})),
    };
  }
}

// ── Polecenia (§21.3): typowane, wersjonowane, z ID do idempotencji. ─────────────────────────────

export const COMMAND_VERSION = 1;
export const COMMANDS = {
  next: ['material', 'operator'], previous: ['material', 'operator'], play: ['material', 'operator'], pause: ['material', 'operator'],
  stop: ['material', 'operator'], volume: ['material', 'operator'], blank: ['operator'], show: ['operator'], goto: ['operator'],
} as const satisfies Record<string, readonly Scope[]>;
export type CommandType = keyof typeof COMMANDS;
export interface Command {v: number; id: string; type: CommandType; outputId?: string; value?: number}

export type CommandCheck = {ok: true; command: Command} | {ok: false; error: 'invalid_command' | 'unsupported_version' | 'forbidden'};

/** Walidacja polecenia z sieci i zakresu sesji; zakres sprawdza serwer, nie pilot. */
export function checkCommand(raw: unknown, session: Session): CommandCheck {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {ok: false, error: 'invalid_command'};
  const c = raw as Record<string, unknown>;
  if (c.v !== COMMAND_VERSION) return {ok: false, error: 'unsupported_version'};
  if (typeof c.id !== 'string' || !/^[\w-]{1,64}$/.test(c.id) || typeof c.type !== 'string' || !(c.type in COMMANDS)) return {ok: false, error: 'invalid_command'};
  if (c.outputId !== undefined && typeof c.outputId !== 'string') return {ok: false, error: 'invalid_command'};
  if (c.value !== undefined && (typeof c.value !== 'number' || !Number.isFinite(c.value))) return {ok: false, error: 'invalid_command'};
  if (!(COMMANDS[c.type as CommandType] as readonly Scope[]).includes(session.scope)) return {ok: false, error: 'forbidden'};
  return {ok: true, command: {v: COMMAND_VERSION, id: c.id, type: c.type as CommandType, outputId: c.outputId as string | undefined, value: c.value as number | undefined}};
}

/** Pamięć ostatnich ID poleceń: powtórzone polecenie (ponowienie po zerwaniu) nie wykonuje się drugi raz. */
export class CommandDedup {
  private seen: string[] = [];
  private set = new Set<string>();
  constructor(private size = 500) {}
  /** true: nowe polecenie do wykonania; false: już wykonane. */
  first(sessionGrant: string, id: string): boolean {
    const key = sessionGrant + ':' + id;
    if (this.set.has(key)) return false;
    this.set.add(key);
    this.seen.push(key);
    if (this.seen.length > this.size) this.set.delete(this.seen.shift()!);
    return true;
  }
}

// ── Strona „Podłącz” (ADR-017) ─────────────────────────────────────
/** Długość kodu podłączenia wpisywanego na stronie „Podłącz”. */
export const CONNECT_CODE_LENGTH = 6;

/** Kod z pola albo linku `?k=`: same cyfry (spacje i myślniki pomijamy), dokładnie 6; inaczej null. */
export function parseConnectCode(raw: string | null | undefined): string | null {
  const digits = String(raw ?? '').replace(/[\s-]/g, '');
  return new RegExp(`^\\d{${CONNECT_CODE_LENGTH}}$`).test(digits) ? digits : null;
}

const CONNECT_PATH = /^\/(?:(?:pl|en|uk)\/)?connect\/?$/;
const privateHost = (h: string) =>
  /^(?:10\.\d+|192\.168|172\.(?:1[6-9]|2\d|3[01]))\.\d+\.\d+$/.test(h) || h === 'localhost' || h === '127.0.0.1' || h.endsWith('.local');

/**
 * Adres z kodu QR prowadzi tylko na stronę „Podłącz” (jak w poprzednim projekcie: bez przekierowań na obce adresy).
 * Dozwolone: podane źródła (strona Global) i serwer lokalny desktopu w sieci LAN (`http://adres-prywatny:port/connect/`).
 */
export function connectUrl(raw: string | null | undefined, origins: readonly string[]): URL | null {
  let u: URL;
  try { u = new URL(String(raw ?? '')); } catch { return null; }
  if (!CONNECT_PATH.test(u.pathname)) return null;
  if (origins.includes(u.origin)) return u;
  return u.protocol === 'http:' && privateHost(u.hostname) ? u : null;
}
