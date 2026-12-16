// Pobiera kroje z paczek @fontsource (npm) do files/ i licenses/, generuje fonts.json i src/fonts.css.
// Lista krojów odpowiada zestawowi edytora Makietka. Uruchom: node packages/fonts/scripts/fetch.mjs
// Podzbiory: latin, latin-ext (polski), cyrillic (ukraiński). Grubości 400 i 700, kursywa gdy istnieje.
import {execFileSync} from 'node:child_process';
import {copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const FAMILIES = {
  'sans-serif': ['Inter', 'Open Sans', 'Montserrat', 'Lato', 'Roboto', 'Source Sans 3', 'Nunito', 'Poppins', 'Raleway', 'Work Sans',
    'IBM Plex Sans', 'Fira Sans', 'Rubik', 'DM Sans', 'Barlow', 'Josefin Sans', 'Quicksand'],
  condensed: ['Oswald', 'Barlow Condensed', 'Roboto Condensed', 'Bebas Neue', 'Anton'],
  serif: ['Lora', 'Merriweather', 'Playfair Display', 'Source Serif 4', 'EB Garamond', 'Cormorant Garamond', 'Libre Baskerville',
    'Crimson Pro', 'PT Serif', 'Spectral', 'Literata', 'Alegreya', 'Bitter', 'Roboto Slab', 'Zilla Slab', 'DM Serif Display', 'Abril Fatface'],
  handwriting: ['Caveat', 'Dancing Script', 'Pacifico', 'Kalam', 'Patrick Hand', 'Amatic SC', 'Comic Neue', 'Pangolin', 'Great Vibes',
    'Sacramento', 'Courgette', 'Lobster'],
  display: ['Bangers'],
  monospace: ['JetBrains Mono', 'Courier Prime', 'IBM Plex Mono'],
};
const SUBSETS = ['latin', 'latin-ext', 'cyrillic'];
const WANT_WEIGHTS = [400, 700];

const id = family => family.toLowerCase().replace(/ /g, '-');
const tmp = mkdtempSync(join(tmpdir(), 'verseon-fonts-'));
for (const dir of ['files', 'licenses']) { rmSync(join(ROOT, dir), {recursive: true, force: true}); mkdirSync(join(ROOT, dir)); }
const manifest = [];
let css = '/* Wygenerowane przez scripts/fetch.mjs z paczek @fontsource. Nie edytować ręcznie. */\n';

for (const [category, families] of Object.entries(FAMILIES)) {
  for (const family of families) {
    const name = id(family);
    const work = join(tmp, name);
    mkdirSync(work);
    const tgz = execFileSync('npm', ['pack', '@fontsource/' + name, '--silent'], {cwd: work, encoding: 'utf8'}).trim().split('\n').pop();
    execFileSync('tar', ['xzf', tgz], {cwd: work});
    const pkg = join(work, 'package');
    const meta = JSON.parse(readFileSync(join(pkg, 'metadata.json'), 'utf8'));
    const version = JSON.parse(readFileSync(join(pkg, 'package.json'), 'utf8')).version;
    const weights = WANT_WEIGHTS.filter(w => meta.weights.includes(w));
    if (!weights.length) weights.push(meta.weights.includes(400) ? 400 : meta.weights[0]);
    const styles = meta.styles.filter(s => s === 'normal' || s === 'italic');
    const subsets = SUBSETS.filter(s => meta.subsets.includes(s));
    for (const weight of weights) {
      for (const style of styles) {
        const source = readFileSync(join(pkg, weight + (style === 'italic' ? '-italic' : '') + '.css'), 'utf8');
        for (const block of source.split('@font-face').slice(1)) {
          const subset = subsets.find(s => block.includes(`${name}-${s}-${weight}-${style}.woff2`));
          if (!subset) continue;
          const file = `${name}-${subset}-${weight}-${style}.woff2`;
          copyFileSync(join(pkg, 'files', file), join(ROOT, 'files', file));
          const range = /unicode-range:\s*([^;]+);/.exec(block)?.[1];
          css += `@font-face{font-family:'${meta.family}';font-style:${style};font-weight:${weight};font-display:swap;` +
            `src:url(../files/${file}) format('woff2');${range ? 'unicode-range:' + range + ';' : ''}}\n`;
        }
      }
    }
    const license = readdirSync(pkg).find(f => /^LICEN[CS]E/i.test(f));
    if (!license) throw Error(family + ': brak licencji');
    copyFileSync(join(pkg, license), join(ROOT, 'licenses', name + '.txt'));
    manifest.push({id: name, family: meta.family, category, weights, italic: styles.includes('italic'), subsets,
      polish: subsets.includes('latin-ext'), ukrainian: subsets.includes('cyrillic'),
      license: meta.license?.type || 'OFL-1.1', licenseText: 'licenses/' + name + '.txt', source: '@fontsource/' + name + '@' + version});
    console.log('OK', family, weights.join('/'), styles.join('/'), subsets.join(','));
  }
}
writeFileSync(join(ROOT, 'fonts.json'), JSON.stringify(manifest, null, 1) + '\n');
writeFileSync(join(ROOT, 'src', 'fonts.css'), css);
rmSync(tmp, {recursive: true, force: true});
console.log('Kroje:', manifest.length);
if (!existsSync(join(ROOT, 'files'))) process.exit(1);
