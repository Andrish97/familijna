import {describe, expect, it} from 'vitest';
import {join} from 'node:path';
import {contentType, resolveAppPath} from './protocol';

const root = join('/opt', 'verseon', 'web');

describe('protokół app://', () => {
  it('serwuje pliki interfejsu', () => {
    expect(resolveAppPath(root, 'app://verseon/')).toBe(join(root, 'index.html'));
    expect(resolveAppPath(root, 'app://verseon/assets/a.js')).toBe(join(root, 'assets', 'a.js'));
  });
  it('odrzuca wyjście poza katalog i obce hosty', () => {
    // Parser URL normalizuje ../ do korzenia, więc ścieżka zostaje wewnątrz interfejsu.
    expect(resolveAppPath(root, 'app://verseon/../secret')).toBe(join(root, 'secret'));
    expect(resolveAppPath(root, 'app://verseon/..%2f..%2fetc%2fpasswd')).toBeNull();
    expect(resolveAppPath(root, 'app://verseon/a%00.js')).toBeNull();
    expect(resolveAppPath(root, 'app://other/index.html')).toBeNull();
    expect(resolveAppPath(root, 'file:///etc/passwd')).toBeNull();
  });
  it('zna typy plików', () => {
    expect(contentType('x.css')).toContain('text/css');
    expect(contentType('x.bin')).toBe('application/octet-stream');
  });
});
