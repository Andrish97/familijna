import {randomBytes} from 'node:crypto';
import {describe, expect, it} from 'vitest';
import {CommandDedup, PairingRegistry, checkCommand, connectUrl, parseConnectCode} from './pairing';

const setup = () => {
  let t = 1_000_000;
  const reg = new PairingRegistry({now: () => t, random: n => new Uint8Array(randomBytes(n))});
  return {reg, tick: (ms: number) => { t += ms; }};
};

describe('parowanie (§14.1, §22)', () => {
  it('kod daje token z zakresem; token działa do odwołania, odwołanie działa od razu', () => {
    const {reg} = setup();
    const g = reg.createGrant('Prezentacja gościa', 'material');
    expect(g.code).toMatch(/^\d{6}$/);
    const c = reg.claim(g.code, '192.168.1.20');
    expect(c.ok).toBe(true);
    const token = c.ok ? c.session.token : '';
    expect(token).toMatch(/^[0-9a-f]{64}$/);
    expect(reg.verify(token)!.scope).toBe('material');
    expect(reg.list().sessions[0]).not.toHaveProperty('token');
    reg.revoke(g.id);
    expect(reg.verify(token)).toBeNull();
    expect(reg.claim(g.code, '192.168.1.20')).toEqual({ok: false, error: 'invalid_code'});
  });

  it('limit prób z jednego adresu, potem wstrzymanie; inny adres niezależny; okno mija', () => {
    const {reg, tick} = setup();
    const g = reg.createGrant('Pilot', 'operator');
    const wrong = g.code === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i++) expect(reg.claim(wrong, 'a').ok).toBe(false);
    expect(reg.claim(g.code, 'a')).toEqual({ok: false, error: 'rate_limited'});
    expect(reg.claim(g.code, 'b').ok).toBe(true);
    tick(60_000);
    expect(reg.claim(g.code, 'a').ok).toBe(true);
  });

  it('kod wygasa, rotacja daje nowy kod; token wygasa po czasie', () => {
    const {reg, tick} = setup();
    const g = reg.createGrant('Ekran sali', 'output', 'o-main');
    const s = reg.claim(g.code, 'x');
    tick(10 * 60_000 + 1);
    expect(reg.claim(g.code, 'y')).toEqual({ok: false, error: 'expired'});
    const r = reg.rotateCode(g.id)!;
    expect(reg.claim(r.code, 'y').ok).toBe(true);
    tick(12 * 3600_000);
    expect(reg.verify(s.ok ? s.session.token : '')).toBeNull();
    expect(() => reg.createGrant('Zły', 'output')).toThrow(/invalid_scope/);
  });
});

describe('polecenia (§21.3)', () => {
  const session = (scope: 'view' | 'material' | 'operator') => ({token: 't', grantId: 'g', scope, outputId: null, expires: 0, client: 'c'});

  it('wersja, kształt i zakres sprawdza serwer', () => {
    expect(checkCommand({v: 1, id: 'a1', type: 'next'}, session('material')).ok).toBe(true);
    expect(checkCommand({v: 1, id: 'a1', type: 'blank'}, session('material'))).toEqual({ok: false, error: 'forbidden'});
    expect(checkCommand({v: 1, id: 'a1', type: 'next'}, session('view'))).toEqual({ok: false, error: 'forbidden'});
    expect(checkCommand({v: 2, id: 'a1', type: 'next'}, session('operator'))).toEqual({ok: false, error: 'unsupported_version'});
    expect(checkCommand({v: 1, id: 'a1', type: 'rm -rf'}, session('operator'))).toEqual({ok: false, error: 'invalid_command'});
    expect(checkCommand({v: 1, id: 'a1', type: 'volume', value: 'głośno'}, session('operator'))).toEqual({ok: false, error: 'invalid_command'});
  });

  it('powtórzone polecenie (ponowienie po zerwaniu) wykonuje się raz', () => {
    const d = new CommandDedup(2);
    expect(d.first('g', '1')).toBe(true);
    expect(d.first('g', '1')).toBe(false);
    expect(d.first('h', '1')).toBe(true);
    d.first('g', '2');
    expect(d.first('g', '1')).toBe(true);
  });
});

describe('strona „Podłącz”', () => {
  it('kod: same cyfry, dokładnie 6', () => {
    expect(parseConnectCode('123456')).toBe('123456');
    expect(parseConnectCode(' 123 456 ')).toBe('123456');
    expect(parseConnectCode('123-456')).toBe('123456');
    expect(parseConnectCode('12345')).toBeNull();
    expect(parseConnectCode('1234567')).toBeNull();
    expect(parseConnectCode('12a456')).toBeNull();
    expect(parseConnectCode(null)).toBeNull();
  });
  it('QR: tylko strona „Podłącz” na własnym źródle albo w sieci lokalnej', () => {
    const own = ['https://verseon.app'];
    expect(connectUrl('https://verseon.app/pl/connect/?k=123456', own)?.searchParams.get('k')).toBe('123456');
    expect(connectUrl('https://verseon.app/connect/', own)).not.toBeNull();
    expect(connectUrl('http://192.168.1.20:5173/connect/?k=1', own)).not.toBeNull();
    expect(connectUrl('http://10.0.0.5/connect', own)).not.toBeNull();
    expect(connectUrl('https://evil.example/connect/', own)).toBeNull();
    expect(connectUrl('https://verseon.app/pl/login/', own)).toBeNull();
    expect(connectUrl('http://8.8.8.8/connect/', own)).toBeNull();
    expect(connectUrl('javascript:alert(1)', own)).toBeNull();
    expect(connectUrl('nie adres', own)).toBeNull();
  });
});
