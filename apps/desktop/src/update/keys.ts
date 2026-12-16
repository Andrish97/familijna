import type {Channel} from '@verseon/core';

/**
 * Klucze publiczne manifestu aktualizacji, osobne dla kanałów.
 * Pusty klucz blokuje aktualizacje danego kanału. Klucze prywatne są wyłącznie w sekretach CI.
 * Generowanie: node apps/desktop/scripts/update-keygen.mjs <katalog poza repo>.
 */
export const UPDATE_PUBLIC_KEYS: Record<Channel, string> = {
  production: 'MCowBQYDK2VwAyEArBBpHHIkIkoXdqRllhn6m7s0xq6qkTHdxthx/BMFI/c=',
  staging: 'MCowBQYDK2VwAyEAzZfWgX5xlQE6h5uTH3f8A1YPFMaYw4a3VleaJ9Lkua0=',
};
