/** Wspólne kontrakty klienta web i desktop. Bez zależności od Electrona i DOM. */

export const CHANNELS = ['production', 'staging'] as const;
export type Channel = (typeof CHANNELS)[number];

export interface ChannelConfig {
  channel: Channel;
  /** Identyfikator aplikacji desktopowej. Kanały instalują się obok siebie. */
  appId: string;
  productName: string;
  /** Adres API środowiska. Testy nigdy nie wskazują produkcji. */
  apiUrl: string;
  siteUrl: string;
  /** Klucz witryny Cloudflare Turnstile (jawny). Jeden widżet dla verseon.app i test.verseon.app. */
  turnstileSiteKey: string;
}

/** Testowy klucz Cloudflare (zawsze przechodzi, token testowy). Dla testów i atrap. */
export const TURNSTILE_TEST_SITEKEY = '1x00000000000000000000AA';
const TURNSTILE_SITEKEY = '0x4AAAAAAGzYId_u8WG-7lf1';

const CONFIG: Record<Channel, ChannelConfig> = {
  production: {
    channel: 'production',
    appId: 'app.verseon.desktop',
    productName: 'VerseOn',
    apiUrl: 'https://api.verseon.app',
    siteUrl: 'https://verseon.app',
    turnstileSiteKey: TURNSTILE_SITEKEY,
  },
  staging: {
    channel: 'staging',
    appId: 'app.verseon.desktop.staging',
    productName: 'VerseOn Test',
    apiUrl: 'https://api-test.verseon.app',
    siteUrl: 'https://test.verseon.app',
    turnstileSiteKey: TURNSTILE_SITEKEY,
  },
};

export function channelConfig(channel: string | undefined): ChannelConfig {
  if (channel === 'production' || channel === 'staging') return CONFIG[channel];
  throw new Error(`Nieznany kanał: ${channel}`);
}

/** Opis ekranu przekazywany z procesu głównego do interfejsu. */
export interface DisplayInfo {
  id: number;
  label: string;
  primary: boolean;
  bounds: {x: number; y: number; width: number; height: number};
  scaleFactor: number;
}

/** API udostępniane interfejsowi przez preload Electrona. */
export interface AppInfo {
  channel: Channel;
  version: string;
  platform: string;
}

export interface DesktopBridge {
  channel: Channel;
  platform: string;
  info(): Promise<AppInfo>;
  displays(): Promise<DisplayInfo[]>;
  /** Logowanie przez stronę w przeglądarce systemowej (127.0.0.1, RFC 8252). Zwraca nową sesję GoTrue. */
  login(lang: string): Promise<DesktopLoginResult>;
  /** Anuluje trwające logowanie w przeglądarce. */
  cancelLogin(): Promise<void>;
  /** Okno narzędziowe (ustawienia, instrukcja) jako natywne okno systemowe nad głównym (ADR-014). */
  openWindow(kind: ToolWindow, lang: string): Promise<void>;
  /** Lokalne dane (§16.1): wersja schematu bazy SQLite w katalogu danych aplikacji. */
  data(): Promise<{schemaVersion: number}>;
  /** Plany w lokalnej bazie (ADR-019: jedyna jednostka porządkowania nabożeństw): działają bez internetu i konta. */
  plans: {
    list(template: boolean): Promise<Plan[]>;
    get(id: string): Promise<Plan | null>;
    save(plan: Plan): Promise<void>;
  };
}

export const TOOL_WINDOWS = ['settings', 'manual', 'contact'] as const;
export type ToolWindow = (typeof TOOL_WINDOWS)[number];

export type DesktopLoginResult =
  | {ok: true; session: {access_token: string; refresh_token: string; expires_in?: number; expires_at?: number}}
  | {ok: false; error: 'login_timeout' | 'login_cancelled' | 'login_busy' | 'network' | 'invalid_session'};

export * from './nav';
export * from './songs';
export * from './bible';
export * from './plans';
import type {Plan} from './plans';
export * from './announcements';
export * from './media';
export * from './outputs';
export * from './pairing';
