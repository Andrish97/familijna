// Lokalny serwer LAN desktopu (VO-031, ADR-020): HTTP i WebSocket na rejestrze parowań z core. Włączany jawnie przez
// operatora, słucha na jednym adresie sieci lokalnej, zna tylko kilka ścieżek API, odrzuca obce Origin i Host
// (ochrona przed DNS rebinding) i sprawdza token przy każdym poleceniu. Bez Electrona, więc testowany przez prawdziwe gniazdo.
import {createServer, type IncomingMessage, type ServerResponse} from 'node:http';
import {networkInterfaces} from 'node:os';
import type {AddressInfo, Socket} from 'node:net';
import {WebSocketServer, type WebSocket} from 'ws';
import {checkCommand, CommandDedup, type Command, type PairingRegistry, type Session} from '@verseon/core';

export interface LanServerOptions {
  registry: PairingRegistry;
  /** Adres nasłuchu: adres LAN z lanAddress() albo 127.0.0.1 w testach. Nigdy 0.0.0.0. */
  host: string;
  /** 0 = wolny port wybrany przez system. */
  port?: number;
  /** Wykonanie sprawdzonego polecenia (zakres i idempotencja już sprawdzone). */
  onCommand: (command: Command, session: Session) => void;
  /** Czas na wiadomość uwierzytelniającą po otwarciu gniazda. */
  authTimeoutMs?: number;
  maxClients?: number;
}

export interface LanServer {
  /** Źródło serwera, np. http://192.168.1.20:41234; jedyne dozwolone Origin. */
  origin: string;
  /** Odwołanie uprawnienia: rejestr i natychmiastowe zamknięcie jego połączeń. */
  revoke(grantId: string): void;
  close(): Promise<void>;
}

const MAX_BODY = 1024;
const MAX_MESSAGE = 16 * 1024;
const CLAIM_ERRORS = {invalid_code: 400, expired: 410, rate_limited: 429} as const;

const PRIVATE_V4 = /^(?:10\.\d+|192\.168|172\.(?:1[6-9]|2\d|3[01]))\.\d+\.\d+$/;

/** Pierwszy prywatny adres IPv4 tego komputera (Wi-Fi albo kabel); null, gdy nie ma sieci lokalnej. */
export function lanAddress(interfaces = networkInterfaces()): string | null {
  for (const list of Object.values(interfaces)) {
    for (const a of list ?? []) if (a.family === 'IPv4' && !a.internal && PRIVATE_V4.test(a.address)) return a.address;
  }
  return null;
}

function send(res: ServerResponse, status: number, body?: unknown): void {
  res.writeHead(status, {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'});
  res.end(body === undefined ? undefined : JSON.stringify(body));
}

function readBody(req: IncomingMessage): Promise<string | null> {
  return new Promise(resolve => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => {
      size += c.length;
      // Za duże ciało: dalsze dane są odrzucane, a odpowiedź 413 wychodzi normalnie.
      if (size > MAX_BODY) { chunks.length = 0; resolve(null); } else chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', () => resolve(null));
  });
}

const publicSession = (s: Session) => ({scope: s.scope, outputId: s.outputId, expires: s.expires});

export async function startLanServer(o: LanServerOptions): Promise<LanServer> {
  if (o.host === '0.0.0.0' || o.host === '::') throw new Error('lan_host');
  const dedup = new CommandDedup();
  const sockets = new Map<WebSocket, string>();
  let origin = '';
  let host = '';

  // Origin tylko własny (strona /connect/ z tego serwera) albo brak (natywny klient); Host dokładnie nasz.
  const allowed = (req: IncomingMessage) => req.headers.host === host && (req.headers.origin === undefined || req.headers.origin === origin);

  const server = createServer(async (req, res) => {
    if (!allowed(req)) return send(res, 403, {error: 'forbidden'});
    const path = (req.url ?? '').split('?')[0];
    if (path === '/api/v1/pairing/claim') {
      if (req.method !== 'POST') return send(res, 405, {error: 'method'});
      if (!String(req.headers['content-type'] ?? '').startsWith('application/json')) return send(res, 415, {error: 'type'});
      const raw = await readBody(req);
      if (raw === null) return send(res, 413, {error: 'too_large'});
      let code: unknown;
      try { code = (JSON.parse(raw) as {code?: unknown}).code; } catch { code = undefined; }
      if (typeof code !== 'string') return send(res, 400, {error: 'invalid_request'});
      const r = o.registry.claim(code, req.socket.remoteAddress ?? '');
      if (!r.ok) return send(res, CLAIM_ERRORS[r.error], {error: r.error});
      return send(res, 200, {token: r.session.token, ...publicSession(r.session)});
    }
    if (path === '/api/v1/session') {
      if (req.method !== 'GET') return send(res, 405, {error: 'method'});
      const token = /^Bearer ([0-9a-f]{64})$/.exec(String(req.headers.authorization ?? ''))?.[1];
      const s = token ? o.registry.verify(token) : null;
      return s ? send(res, 200, publicSession(s)) : send(res, 401, {error: 'unauthorized'});
    }
    return send(res, 404, {error: 'not_found'});
  });

  const wss = new WebSocketServer({noServer: true, maxPayload: MAX_MESSAGE});
  server.on('upgrade', (req: IncomingMessage, socket: Socket, head: Buffer) => {
    const path = (req.url ?? '').split('?')[0];
    if (path !== '/api/v1/ws' || !allowed(req) || wss.clients.size >= (o.maxClients ?? 64)) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      return;
    }
    wss.handleUpgrade(req, socket, head, ws => onSocket(ws));
  });

  const reply = (ws: WebSocket, msg: unknown) => ws.send(JSON.stringify(msg));

  // Pierwsza wiadomość: {type: 'auth', token}. Token nie trafia do adresu, więc nie zostaje w historii ani logach.
  function onSocket(ws: WebSocket): void {
    let token: string | null = null;
    const timer = setTimeout(() => ws.close(4001, 'auth'), o.authTimeoutMs ?? 5000);
    ws.on('close', () => { clearTimeout(timer); sockets.delete(ws); });
    ws.on('message', (data, binary) => {
      let msg: Record<string, unknown>;
      try { msg = binary ? {} : JSON.parse(String(data)) as Record<string, unknown>; } catch { msg = {}; }
      if (token === null) {
        const s = typeof msg.token === 'string' && msg.type === 'auth' ? o.registry.verify(msg.token) : null;
        if (!s) return ws.close(4001, 'auth');
        clearTimeout(timer);
        token = msg.token as string;
        sockets.set(ws, s.grantId);
        return reply(ws, {type: 'ready', ...publicSession(s)});
      }
      const s = o.registry.verify(token);
      if (!s) return ws.close(4001, 'auth');
      const c = checkCommand(msg.command, s);
      const id = typeof (msg.command as {id?: unknown} | undefined)?.id === 'string' ? (msg.command as {id: string}).id : null;
      if (!c.ok) return reply(ws, {type: 'error', id, error: c.error});
      if (dedup.first(s.grantId, c.command.id)) o.onCommand(c.command, s);
      reply(ws, {type: 'ack', id: c.command.id});
    });
  }

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(o.port ?? 0, o.host, () => resolve());
  });
  const {port} = server.address() as AddressInfo;
  host = `${o.host}:${port}`;
  origin = `http://${host}`;

  return {
    origin,
    revoke(grantId) {
      o.registry.revoke(grantId);
      for (const [ws, g] of sockets) if (g === grantId) ws.close(4003, 'revoked');
    },
    close: () => new Promise<void>(resolve => {
      for (const ws of wss.clients) ws.terminate();
      wss.close();
      server.closeAllConnections();
      server.close(() => resolve());
    }),
  };
}
