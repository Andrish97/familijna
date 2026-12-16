import {createPublicKey, verify} from 'node:crypto';

/**
 * Podpis manifestu aktualizacji (Ed25519). Niezależny od podpisu systemowego instalatora.
 * Klucz publiczny: base64 SPKI DER. Podpis: base64 w pliku <manifest>.sig.
 * Brak klucza albo niezgodny podpis oznacza odrzucenie aktualizacji.
 */
export function verifyManifest(manifest: Buffer | string, signatureB64: string, publicKeyB64: string): boolean {
  if (!publicKeyB64 || !signatureB64) return false;
  try {
    const key = createPublicKey({key: Buffer.from(publicKeyB64, 'base64'), format: 'der', type: 'spki'});
    if (key.asymmetricKeyType !== 'ed25519') return false;
    return verify(null, Buffer.from(manifest), key, Buffer.from(signatureB64.trim(), 'base64'));
  } catch {
    return false;
  }
}
