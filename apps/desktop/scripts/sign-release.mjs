// Sumy SHA-256 wszystkich plików wydania i podpis Ed25519 manifestów aktualizacji (*.yml).
// Klucz prywatny PEM w zmiennej UPDATE_SIGNING_KEY. Bez klucza: tylko sumy i kod błędu przy --require-key.
import {createHash, createPrivateKey, sign} from 'node:crypto';
import {readdirSync, readFileSync, statSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';

const dir = process.argv[2];
if (!dir) throw new Error('Użycie: sign-release.mjs <katalog wydania> [--require-key]');
const requireKey = process.argv.includes('--require-key');
const files = readdirSync(dir).filter(f => statSync(join(dir, f)).isFile() && !f.endsWith('.sig') && f !== 'SHA256SUMS' && !f.endsWith('.blockmap'));
const sums = files.sort().map(f => `${createHash('sha256').update(readFileSync(join(dir, f))).digest('hex')}  ${f}`);
writeFileSync(join(dir, 'SHA256SUMS'), sums.join('\n') + '\n');
console.log(`VO OK SHA256SUMS ${files.length}`);
const pem = process.env.UPDATE_SIGNING_KEY;
if (!pem) {
  if (requireKey) throw new Error('Brak UPDATE_SIGNING_KEY');
  console.log('VO WARN brak klucza, manifesty niepodpisane');
  process.exit(0);
}
const key = createPrivateKey(pem);
if (key.asymmetricKeyType !== 'ed25519') throw new Error('Klucz musi być Ed25519');
for (const f of ['SHA256SUMS', ...files.filter(f => f.endsWith('.yml'))]) {
  writeFileSync(join(dir, f + '.sig'), sign(null, readFileSync(join(dir, f)), key).toString('base64') + '\n');
  console.log(`VO OK podpis ${f}`);
}
