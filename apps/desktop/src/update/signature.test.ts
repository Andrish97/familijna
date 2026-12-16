import {describe, expect, it} from 'vitest';
import {generateKeyPairSync, sign} from 'node:crypto';
import {verifyManifest} from './signature';

const {publicKey, privateKey} = generateKeyPairSync('ed25519');
const pub = publicKey.export({format: 'der', type: 'spki'}).toString('base64');
const manifest = 'version: 0.1.0\npath: VerseOn.exe\nsha512: abc\n';
const sig = sign(null, Buffer.from(manifest), privateKey).toString('base64');

describe('podpis manifestu aktualizacji', () => {
  it('przyjmuje poprawny podpis', () => {
    expect(verifyManifest(manifest, sig, pub)).toBe(true);
  });
  it('odrzuca zmieniony manifest, obcy klucz i brak klucza', () => {
    expect(verifyManifest(manifest.replace('abc', 'abd'), sig, pub)).toBe(false);
    const other = generateKeyPairSync('ed25519').publicKey.export({format: 'der', type: 'spki'}).toString('base64');
    expect(verifyManifest(manifest, sig, other)).toBe(false);
    expect(verifyManifest(manifest, sig, '')).toBe(false);
    expect(verifyManifest(manifest, 'zły', pub)).toBe(false);
  });
});
