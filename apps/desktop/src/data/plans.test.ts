import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {afterAll, describe, expect, it} from 'vitest';
import {planRepositoryContract, samplePlan} from '@verseon/core/plans.contract';
import {SqlitePlanRepository} from './plans';
import {Workspace} from './workspace';

const opened: Workspace[] = [];
const roots: string[] = [];
const dir = () => { const d = mkdtempSync(join(tmpdir(), 'verseon-plans-')); roots.push(d); return d; };
const open = () => { const ws = Workspace.open(dir()); opened.push(ws); return ws; };
afterAll(() => { for (const ws of opened) ws.close(); for (const d of roots) rmSync(d, {recursive: true, force: true}); });

planRepositoryContract('SQLite (desktop)', () => new SqlitePlanRepository(open()));

describe('plany w SQLite', () => {
  it('baza sama nie przyjmie referencji spoza znanych rodzajów; usunięcie planu zabiera pozycje', async () => {
    const ws = open();
    const repo = new SqlitePlanRepository(ws);
    const p = samplePlan('Plan');
    await repo.savePlan(p);
    expect(() => ws.db.prepare('INSERT INTO plan_items (plan_id, position, id, ref, label) VALUES (?, 99, ?, ?, ?)').run(p.id, 'x', '{"kind":"video"}', '')).toThrow();
    await repo.deletePlan(p.id);
    expect(ws.db.prepare('SELECT count(*) AS n FROM plan_items').get()).toEqual({n: 0});
  });

  it('plan zostaje po ponownym otwarciu bazy', async () => {
    const d = dir();
    const ws = Workspace.open(d);
    const p = samplePlan('Niedziela');
    await new SqlitePlanRepository(ws).savePlan(p);
    ws.close();
    const again = Workspace.open(d); opened.push(again);
    expect(await new SqlitePlanRepository(again).getPlan(p.id)).toEqual(p);
  });
});
