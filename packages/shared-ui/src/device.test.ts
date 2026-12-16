import {describe, expect, it} from 'vitest';
import {deviceProfile, guardState, sheetLayout, type Env} from './device';
import {placeDropdown, placeUnder} from './position';

const env = (o: Partial<Env>): Env => ({innerWidth: 1440, innerHeight: 900, screen: {width: 1440, height: 900}, coarse: false, hover: true,
  hasTouch: false, userAgent: 'Mozilla/5.0', editableFocused: false, ...o});
const phone = {screen: {width: 390, height: 844}, coarse: true, hover: false, hasTouch: true};
const tablet = {screen: {width: 820, height: 1180}, coarse: true, hover: false, hasTouch: true};

describe('profil urządzenia', () => {
  it('rozpoznaje komputer, telefon, tablet i TV', () => {
    expect(deviceProfile(env({})).formFactor).toBe('desktop');
    expect(deviceProfile(env({...phone, innerWidth: 390, innerHeight: 844})).formFactor).toBe('phone');
    expect(deviceProfile(env({...tablet, innerWidth: 820, innerHeight: 1180})).formFactor).toBe('tablet');
    expect(deviceProfile(env({userAgent: 'Mozilla/5.0 (SMART-TV; Tizen)'})).formFactor).toBe('tv');
    // laptop z ekranem dotykowym: precyzyjny wskaźnik i najechanie
    expect(deviceProfile(env({hasTouch: true})).formFactor).toBe('desktop');
  });
  it('arkusz od dołu na dotyku i w wąskim oknie', () => {
    expect(sheetLayout(deviceProfile(env({})))).toBe(false);
    expect(sheetLayout(deviceProfile(env({innerWidth: 560})))).toBe(true);
    expect(sheetLayout(deviceProfile(env({...tablet, innerWidth: 1180, innerHeight: 820})))).toBe(true);
  });
});

describe('kontrola rozmiaru okna', () => {
  const g = (o: Partial<Env>, rule = {}) => guardState(deviceProfile(env(o)), rule);
  it('duże okno komputera przechodzi', () => expect(g({})).toBe('ok'));
  it('za wąskie i za niskie okno komputera', () => {
    expect(g({innerWidth: 900})).toBe('narrow');
    expect(g({innerHeight: 500})).toBe('small');
  });
  it('mały monitor to wymagany większy ekran', () => expect(g({innerWidth: 800, screen: {width: 800, height: 600}})).toBe('screen'));
  it('telefon jest blokowany, chyba że widok go dopuszcza', () => {
    expect(g({...phone, innerWidth: 390, innerHeight: 844})).toBe('phone');
    expect(g({...phone, innerWidth: 390, innerHeight: 844}, {allowPhone: true, minWidth: 0, minHeight: 0})).toBe('ok');
  });
  it('tablet w pionie dostaje prośbę o obrót, w poziomie przechodzi', () => {
    expect(g({...tablet, innerWidth: 820, innerHeight: 1180})).toBe('rotate');
    expect(g({...tablet, innerWidth: 1180, innerHeight: 820})).toBe('ok');
  });
  it('widok dzielony tabletu to za wąskie okno', () =>
    expect(g({...tablet, screen: {width: 1024, height: 1366}, innerWidth: 700, innerHeight: 1024})).toBe('narrow'));
  it('klawiatura ekranowa nie oznacza za małego okna', () =>
    expect(g({...tablet, screen: {width: 1024, height: 1366}, innerWidth: 1366, innerHeight: 500, editableFocused: true})).toBe('ok'));
});

describe('położenie wyskakujących elementów', () => {
  const view = {w: 1000, h: 800};
  const rect = (left: number, top: number, width = 200, height = 36) => ({left, top, width, height, right: left + width, bottom: top + height});
  it('lista pod polem, a przy dolnej krawędzi nad nim', () => {
    expect(placeUnder(rect(100, 100), view)).toMatchObject({left: 100, top: 142, width: 200});
    const up = placeUnder(rect(100, 740), view);
    expect(up.top).toBeUndefined();
    expect(up.bottom).toBe(800 - 740 + 6);
  });
  it('menu nie wychodzi poza okno', () => {
    const p = placeDropdown(rect(950, 100, 40), {width: 220, height: 120}, view);
    expect(p.left).toBe(990 - 220); // do prawej krawędzi przycisku
    expect(placeDropdown(rect(985, 100, 15), {width: 220, height: 120}, view).left).toBe(1000 - 220 - 8);
    expect(placeDropdown(rect(10, 100, 40), {width: 220, height: 120}, view, 'start').left).toBe(10);
  });
});
