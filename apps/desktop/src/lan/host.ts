// Gospodarz serwera LAN w procesie głównym (VO-031, ADR-020): jeden rejestr parowań na czas działania aplikacji,
// serwer uruchamiany i zatrzymywany przez operatora. Dane z interfejsu są niezaufane, więc kształt sprawdzamy tutaj.
import {randomBytes} from 'node:crypto';
import {PairingRegistry, SCOPES, type Command, type Grant, type LanStatus, type Scope, type Session} from '@verseon/core';
import {lanAddress, startLanServer, type LanServer} from './server';

export class LanHost {
  private registry = new PairingRegistry({random: n => randomBytes(n)});
  private server: LanServer | null = null;
  private starting: Promise<LanStatus> | null = null;

  /** testHost: 127.0.0.1 tylko w testach; inaczej adres sieci lokalnej komputera. */
  constructor(private testHost: string | null = null, private onCommand: (c: Command, s: Session) => void = () => undefined) {}

  status(): LanStatus {
    return {running: this.server !== null, origin: this.server?.origin ?? null, ...this.registry.list()};
  }

  start(): Promise<LanStatus> {
    if (this.server) return Promise.resolve(this.status());
    this.starting ??= (async () => {
      const host = this.testHost ?? lanAddress();
      if (!host) throw new Error('no_lan');
      try {
        this.server = await startLanServer({registry: this.registry, host, onCommand: this.onCommand});
      } finally {
        this.starting = null;
      }
      return this.status();
    })();
    return this.starting;
  }

  /** Zatrzymanie rozłącza urządzenia; uprawnienia zostają, więc po ponownym włączeniu tokeny nadal działają do wygaśnięcia. */
  async stop(): Promise<LanStatus> {
    const s = this.server;
    this.server = null;
    await s?.close();
    return this.status();
  }

  grant(label: unknown, scope: unknown, outputId: unknown): Grant {
    if (typeof label !== 'string' || !label.trim() || !(SCOPES as readonly unknown[]).includes(scope)) throw new Error('invalid_grant');
    if (outputId !== null && (typeof outputId !== 'string' || !/^[\w-]{1,64}$/.test(outputId))) throw new Error('invalid_grant');
    return this.registry.createGrant(label, scope as Scope, outputId);
  }

  revoke(grantId: string): LanStatus {
    if (this.server) this.server.revoke(grantId);
    else this.registry.revoke(grantId);
    return this.status();
  }
}
