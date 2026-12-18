import {describe, expect, it} from 'vitest';
import {CHANNELS, captchaToken, channelConfig} from './index';

describe('kanały', () => {
  it('rozdzielają identyfikatory i adresy', () => {
    const [prod, test] = CHANNELS.map(c => channelConfig(c));
    expect(prod!.appId).not.toBe(test!.appId);
    expect(test!.apiUrl).not.toBe(prod!.apiUrl);
    expect(test!.apiUrl).toContain('api-test.');
  });
  it('odrzuca nieznany kanał', () => {
    expect(() => channelConfig('beta')).toThrow();
  });
});

describe('kanał tokenu CAPTCHA (ADR-018)', () => {
  const site = 'https://verseon.app';
  const tok = 'XXXX.DUMMY.TOKEN.XXXX';
  it('token tylko ze strony kanału i ścieżki desktop-captcha', () => {
    expect(captchaToken(`${site}/pl/desktop-captcha/#token=${tok}`, site)).toBe(tok);
    expect(captchaToken(`${site}/uk/desktop-captcha/?action=login#token=${tok}`, site)).toBe(tok);
    expect(captchaToken(`https://test.verseon.app/pl/desktop-captcha/#token=${tok}`, site)).toBeNull();
    expect(captchaToken(`https://evil.example/pl/desktop-captcha/#token=${tok}`, site)).toBeNull();
    expect(captchaToken(`${site}/pl/login/#token=${tok}`, site)).toBeNull();
  });
  it('brak albo zły token daje null', () => {
    expect(captchaToken(`${site}/pl/desktop-captcha/`, site)).toBeNull();
    expect(captchaToken(`${site}/pl/desktop-captcha/#token=`, site)).toBeNull();
    expect(captchaToken(`${site}/pl/desktop-captcha/#token=<script>`, site)).toBeNull();
    expect(captchaToken('nie adres', site)).toBeNull();
  });
});
