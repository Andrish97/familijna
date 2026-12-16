import {describe, expect, it} from 'vitest';
import {LANGS, missingKeys, normalizeLang, translate} from './index';

describe('i18n', () => {
  it('ma komplet kluczy w każdym języku', () => {
    for (const lang of LANGS) expect(missingKeys(lang)).toEqual([]);
  });
  it('rozpoznaje kody języków', () => {
    expect(normalizeLang('en-GB')).toBe('en');
    expect(normalizeLang('ua')).toBe('uk');
    expect(normalizeLang('de')).toBe('pl');
    expect(normalizeLang(null)).toBe('pl');
  });
  it('podstawia parametry i zostawia nieznane', () => {
    expect(translate('en', 'displays.count', {count: 3})).toBe('3 displays');
    expect(translate('pl', 'displays.count')).toBe('{count} ekr.');
  });
});
