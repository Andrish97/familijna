import {describe, expect, it} from 'vitest';
import {CHANNELS, channelConfig} from './index';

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
