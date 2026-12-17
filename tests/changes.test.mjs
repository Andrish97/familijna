import {describe, expect, it} from 'vitest';
import {plan} from './changes.mjs';

describe('wybór zestawów testów', () => {
  it('sama dokumentacja nie uruchamia testów', () => {
    expect(Object.values(plan(['docs/verseon/STAN.md', 'README.md'])).some(Boolean)).toBe(false);
  });
  it('migracja: baza, konta i panel, bez desktopu', () => {
    expect(plan(['infra/migrations/0006_x.sql'])).toMatchObject({db: true, konta: true, panel: true, desktop: false, web: false});
  });
  it('panel admina nie dotyka desktopu ani strony', () => {
    expect(plan(['apps/admin/src/App.tsx'])).toMatchObject({web: true, panel: true, desktop: false, strona: false, konta: false});
  });
  it('wspólne pakiety: wszystko poza bazą', () => {
    expect(plan(['packages/shared-ui/src/Tabs.tsx'])).toMatchObject({web: true, desktop: true, panel: true, strona: true, db: false});
  });
  it('brak bazy albo zmiana silnika testów: wszystko', () => {
    expect(Object.values(plan(null)).every(Boolean)).toBe(true);
    expect(Object.values(plan(['tests/changes.mjs'])).every(Boolean)).toBe(true);
  });
});
