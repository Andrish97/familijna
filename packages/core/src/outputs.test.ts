import {describe, expect, it} from 'vitest';
import {SAMPLE_OUTPUTS, columnOutputs, moveOutput} from './outputs';

describe('kolumna „Wyjścia” (ADR-016)', () => {
  it('tylko włączone zwykłe wyjścia; OBS i wyłączone poza kolumną; bez odbiornika jako rozłączone', () => {
    const cards = columnOutputs(SAMPLE_OUTPUTS);
    expect(cards.map(o => o.id)).toEqual(['o-main', 'o-foyer', 'o-chapel', 'o-hall', 'o-stage']);
    expect(cards.find(o => o.id === 'o-foyer')!.state).toBe('disconnected');
  });

  it('kolejność i schowane z Widoków; nowe wyjścia na końcu po nazwie', () => {
    const cards = columnOutputs(SAMPLE_OUTPUTS, {order: ['o-stage', 'o-main'], hidden: ['o-hall']});
    expect(cards.map(o => o.id)).toEqual(['o-stage', 'o-main', 'o-foyer', 'o-chapel']);
  });

  it('strzałki przesuwają o jedną pozycję, na brzegu bez zmiany', () => {
    expect(moveOutput(['a', 'b', 'c'], 'c', -1)).toEqual(['a', 'c', 'b']);
    expect(moveOutput(['a', 'b', 'c'], 'a', -1)).toEqual(['a', 'b', 'c']);
    expect(moveOutput(['a', 'b'], 'x', 1)).toEqual(['a', 'b']);
  });
});
