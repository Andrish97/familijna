import {describe, expect, it} from 'vitest';
import {existsSync, readFileSync, readdirSync} from 'node:fs';
import {join} from 'node:path';

const root = join(__dirname, '..');
interface Font {id: string; family: string; category: string; weights: number[]; italic: boolean; subsets: string[]; polish: boolean; license: string; licenseText: string}
const fonts = JSON.parse(readFileSync(join(root, 'fonts.json'), 'utf8')) as Font[];
const css = readFileSync(join(root, 'src/fonts.css'), 'utf8');

describe('kroje prezentacji (zestaw edytora Makietka)', () => {
  it('55 rodzin, każda z licencją zgodną z deklaracją', () => {
    expect(fonts.length).toBe(55);
    for (const f of fonts) {
      const text = readFileSync(join(root, f.licenseText), 'utf8');
      expect(text).toMatch(f.license === 'Apache-2.0' ? /Apache License/ : /SIL OPEN FONT LICENSE/i);
    }
  });
  it('CSS deklaruje każdą rodzinę i wskazuje istniejące pliki', () => {
    for (const f of fonts) expect(css).toContain(`font-family:'${f.family}'`);
    const urls = [...css.matchAll(/url\(\.\.\/files\/([^)]+)\)/g)].map(m => m[1]!);
    expect(new Set(urls).size).toBe(readdirSync(join(root, 'files')).length);
    for (const u of urls) expect(existsSync(join(root, 'files', u))).toBe(true);
  });
  it('polskie znaki poza jednym wyjątkiem', () => {
    expect(fonts.filter(f => !f.polish).map(f => f.family)).toEqual(['Comic Neue']);
  });
});
