import {describe, expect, it} from 'vitest';
import {existsSync, readFileSync} from 'node:fs';
import {join} from 'node:path';

const root = join(__dirname, '..');
const fonts = JSON.parse(readFileSync(join(root, 'fonts.json'), 'utf8')) as {id: string; family: string; file: string; license: string; licenseText: string}[];

describe('kroje prezentacji', () => {
  it('każdy plik ma tekst licencji zgodny z deklaracją', () => {
    expect(fonts.length).toBe(30);
    for (const f of fonts) {
      expect(existsSync(join(root, f.file))).toBe(true);
      const text = readFileSync(join(root, f.licenseText), 'utf8');
      expect(text).toMatch(f.license === 'Apache-2.0' ? /Apache License/ : /SIL OPEN FONT LICENSE/i);
    }
  });
  it('CSS deklaruje każdą rodzinę', () => {
    const css = readFileSync(join(root, 'src/fonts.css'), 'utf8');
    for (const f of fonts) expect(css).toContain(`font-family: '${f.family}'`);
  });
});
