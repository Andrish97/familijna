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

/** Testowy klucz Cloudflare (zawsze przechodzi, token testowy). Do czasu założenia widżetu. */
export const TURNSTILE_TEST_SITEKEY = '1x00000000000000000000AA';
const TURNSTILE_SITEKEY = TURNSTILE_TEST_SITEKEY;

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
}
