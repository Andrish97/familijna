import {randomBytes} from 'node:crypto';
import {request} from 'node:http';
import {afterEach, describe, expect, it} from 'vitest';
import WebSocket from 'ws';
import {PairingRegistry, type Command} from '@verseon/core';
import {lanAddress, startLanServer, type LanServer} from './server';

const servers: LanServer[] = [];
afterEach(async () => { for (const s of servers.splice(0)) await s.close(); });

async function setup(opts: {authTimeoutMs?: number} = {}) {
  const registry = new PairingRegistry({random: n => randomBytes(n)});
  const commands: Command[] = [];
  const lan = await startLanServer({registry, host: '127.0.0.1', onCommand: c => commands.push(c), ...opts});
  servers.push(lan);
  return {registry, commands, lan};
}

/** Zapytanie przez prawdziwe gniazdo z dowolnymi nagłówkami (fetch nie pozwala ustawić Host i Origin). */
function http(lan: LanServer, method: string, path: string, body?: string, headers: Record<string, string> = {}) {
  return new Promise<{status: number; json: Record<string, unknown>}>((resolve, reject) => {
    const req = request(lan.origin + path, {method, headers: body ? {'content-type': 'application/json', ...headers} : headers}, res => {
      let data = '';
      res.on('data', c => { data += c; });
      res.on('end', () => resolve({status: res.statusCode ?? 0, json: data ? JSON.parse(data) as Record<string, unknown> : {}}));
    });
    req.on('error', reject);
    req.end(body);
  });
}

const claim = (lan: LanServer, code: string, headers?: Record<string, string>) => http(lan, 'POST', '/api/v1/pairing/claim', JSON.stringify({code}), headers);

/** Gniazdo z kolejką wiadomości i kodem zamknięcia. */
function socket(lan: LanServer, headers: Record<string, string> = {}) {
  const ws = new WebSocket(lan.origin.replace('http', 'ws') + '/api/v1/ws', {headers});
  const inbox: Record<string, unknown>[] = [];
  const waiters: (() => void)[] = [];
  ws.on('message', d => { inbox.push(JSON.parse(String(d)) as Record<string, unknown>); waiters.splice(0).forEach(w => w()); });
  const closed = new Promise<number>(resolve => ws.on('close', code => resolve(code)));
  const opened = new Promise<boolean>(resolve => { ws.on('open', () => resolve(true)); ws.on('error', () => resolve(false)); });
  const next = async () => { while (!inbox.length) await new Promise<void>(r => waiters.push(r)); return inbox.shift()!; };
  const send = (m: unknown) => ws.send(JSON.stringify(m));
  return {ws, opened, closed, next, send};
}

describe('serwer LAN desktopu (VO-031)', () => {
  it('kod → token → gniazdo → polecenie wykonane raz mimo ponowienia', async () => {
    const {registry, commands, lan} = await setup();
    const g = registry.createGrant('Pilot kaznodziei', 'material');
    const r = await claim(lan, g.code);
    expect(r.status).toBe(200);
    expect(r.json).toMatchObject({scope: 'material', outputId: null});
    const token = r.json.token as string;
    expect(token).toMatch(/^[0-9a-f]{64}$/);
    expect((await http(lan, 'GET', '/api/v1/session', undefined, {authorization: `Bearer ${token}`})).status).toBe(200);

    const s = socket(lan);
    expect(await s.opened).toBe(true);
    s.send({type: 'auth', token});
    expect(await s.next()).toMatchObject({type: 'ready', scope: 'material'});
    const cmd = {v: 1, id: 'c-1', type: 'next'};
    s.send({command: cmd});
    expect(await s.next()).toEqual({type: 'ack', id: 'c-1'});
    s.send({command: cmd});
    expect(await s.next()).toEqual({type: 'ack', id: 'c-1'});
    expect(commands.map(c => c.id)).toEqual(['c-1']);
    s.send({command: {v: 1, id: 'c-2', type: 'blank'}});
    expect(await s.next()).toEqual({type: 'error', id: 'c-2', error: 'forbidden'});
    s.ws.close();
  });

  it('zły kod, limit prób z adresu i zły kształt zapytania', async () => {
    const {lan} = await setup();
    for (let i = 0; i < 5; i++) expect((await claim(lan, '000000')).json).toEqual({error: 'invalid_code'});
    expect((await claim(lan, '000000')).status).toBe(429);
    expect((await http(lan, 'POST', '/api/v1/pairing/claim', '{"code":1}')).status).toBe(400);
    expect((await http(lan, 'POST', '/api/v1/pairing/claim', 'x'.repeat(5000))).status).toBe(413);
    expect((await http(lan, 'GET', '/api/v1/pairing/claim')).status).toBe(405);
    expect((await http(lan, 'GET', '/api/v1/session')).status).toBe(401);
  });

  it('tylko znane ścieżki, własne Origin i własny Host', async () => {
    const {registry, lan} = await setup();
    for (const p of ['/', '/../etc/passwd', '/%2e%2e/%2e%2e/etc/passwd', '/api/v1/', '/api/v1/pairing/list']) expect((await http(lan, 'GET', p)).status).toBe(404);
    const g = registry.createGrant('Ekran', 'view');
    expect((await claim(lan, g.code, {origin: 'https://evil.example'})).status).toBe(403);
    expect((await claim(lan, g.code, {host: 'evil.example'})).status).toBe(403);
    expect((await claim(lan, g.code, {origin: lan.origin})).status).toBe(200);
    expect(await socket(lan, {origin: 'https://evil.example'}).opened).toBe(false);
    expect(await socket(lan, {}).opened).toBe(true);
  });

  it('gniazdo bez tokenu albo z cudzym tokenem jest zamykane; odwołanie rozłącza od razu', async () => {
    const {registry, lan} = await setup({authTimeoutMs: 200});
    const silent = socket(lan);
    expect(await silent.closed).toBe(4001);
    const bad = socket(lan);
    await bad.opened;
    bad.send({type: 'auth', token: 'f'.repeat(64)});
    expect(await bad.closed).toBe(4001);

    const g = registry.createGrant('Pilot', 'operator');
    const token = (await claim(lan, g.code)).json.token as string;
    const s = socket(lan);
    await s.opened;
    s.send({type: 'auth', token});
    await s.next();
    lan.revoke(g.id);
    expect(await s.closed).toBe(4003);
    expect(registry.verify(token)).toBeNull();
    expect((await claim(lan, g.code)).status).toBe(400);
  });

  it('adres LAN: tylko prywatny IPv4 spoza pętli zwrotnej; nasłuch na wszystkich adresach zabroniony', async () => {
    const lo = {address: '127.0.0.1', family: 'IPv4', internal: true} as const;
    const pub = {address: '8.8.8.8', family: 'IPv4', internal: false} as const;
    const wifi = {address: '192.168.1.20', family: 'IPv4', internal: false} as const;
    const extra = {netmask: '', mac: '', cidr: null};
    expect(lanAddress({lo: [{...lo, ...extra}], eth: [{...pub, ...extra}]})).toBeNull();
    expect(lanAddress({lo: [{...lo, ...extra}], wlan: [{...pub, ...extra}, {...wifi, ...extra}]})).toBe('192.168.1.20');
    const registry = new PairingRegistry({random: n => randomBytes(n)});
    await expect(startLanServer({registry, host: '0.0.0.0', onCommand: () => null})).rejects.toThrow('lan_host');
  });
});
