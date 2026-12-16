import type {Channel} from '@verseon/core';

/**
 * Klucze publiczne manifestu aktualizacji, osobne dla kanałów.
 * Pusty klucz blokuje aktualizacje danego kanału. Klucze prywatne są wyłącznie w sekretach CI.
 * Generowanie: node apps/desktop/scripts/update-keygen.mjs <katalog poza repo>.
 */
export const UPDATE_PUBLIC_KEYS: Record<Channel, string> = {
  production: '',
  staging: '',
};
