// Para kluczy Ed25519 dla manifestu aktualizacji. Uruchamiaj poza repozytorium, osobno dla kanału.
// Klucz prywatny (PEM) trafia do sekretu CI, publiczny (base64 SPKI) do src/update/keys.ts.
import {generateKeyPairSync} from 'node:crypto';
import {writeFileSync, mkdirSync} from 'node:fs';
import {join, resolve} from 'node:path';

const out = resolve(process.argv[2] || '');
if (!process.argv[2] || out.startsWith(resolve('.'))) throw new Error('Podaj katalog poza repozytorium');
mkdirSync(out, {recursive: true, mode: 0o700});
const {publicKey, privateKey} = generateKeyPairSync('ed25519');
writeFileSync(join(out, 'update-private.pem'), privateKey.export({format: 'pem', type: 'pkcs8'}), {mode: 0o600});
writeFileSync(join(out, 'update-public.b64'), publicKey.export({format: 'der', type: 'spki'}).toString('base64') + '\n');
console.log(`Zapisano w ${out}. Plik update-private.pem nie trafia do repozytorium ani na czat.`);
