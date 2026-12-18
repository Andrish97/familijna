// Plany w lokalnej bazie desktopu (VO-030): adapter SQLite kontraktu PlanRepository z @verseon/core.
// Zapis planu zastępuje go w całości w jednej transakcji; referencja pozycji jako zwalidowany JSON.
import {type Plan, type PlanCategory, type PlanItem, type PlanRepository, PlanError, assertPlanSavable, comparePlans} from '@verseon/core';
import type {Workspace} from './workspace';

interface PlanRow {id: string; name: string; category_id: string | null; template: number}
interface ItemRow {id: string; ref: string; skipped: number; start: number | null; label: string}

export class SqlitePlanRepository implements PlanRepository {
  constructor(private ws: Workspace) {}

  async saveCategory(c: PlanCategory): Promise<void> {
    this.ws.db.prepare('INSERT INTO plan_categories (id, name) VALUES (?, ?) ON CONFLICT (id) DO UPDATE SET name = excluded.name').run(c.id, c.name);
  }

  async listCategories(): Promise<PlanCategory[]> {
    return (this.ws.db.prepare('SELECT id, name FROM plan_categories').all() as unknown as PlanCategory[])
      .map(c => ({...c})).sort((a, b) => a.name.localeCompare(b.name, 'pl'));
  }

  async deleteCategory(id: string): Promise<void> {
    this.ws.db.prepare('DELETE FROM plan_categories WHERE id = ?').run(id);
  }

  async savePlan(plan: Plan): Promise<void> {
    assertPlanSavable(plan);
    const db = this.ws.db;
    if (plan.categoryId !== null && !db.prepare('SELECT 1 FROM plan_categories WHERE id = ?').get(plan.categoryId)) throw new PlanError('not_found', 'category');
    this.ws.transaction(() => {
      db.prepare(`INSERT INTO plans (id, name, category_id, template) VALUES (?, ?, ?, ?)
        ON CONFLICT (id) DO UPDATE SET name = excluded.name, category_id = excluded.category_id, template = excluded.template`)
        .run(plan.id, plan.name, plan.categoryId, plan.template ? 1 : 0);
      db.prepare('DELETE FROM plan_items WHERE plan_id = ?').run(plan.id);
      const ins = db.prepare('INSERT INTO plan_items (plan_id, position, id, ref, skipped, start, label) VALUES (?, ?, ?, ?, ?, ?, ?)');
      plan.items.forEach((i, pos) => ins.run(plan.id, pos, i.id, JSON.stringify(i.ref), i.skipped ? 1 : 0, i.start, i.label));
    });
  }

  private load(r: PlanRow): Plan {
    const items = (this.ws.db.prepare('SELECT id, ref, skipped, start, label FROM plan_items WHERE plan_id = ? ORDER BY position').all(r.id) as unknown as ItemRow[])
      .map((i): PlanItem => ({id: i.id, ref: JSON.parse(i.ref) as PlanItem['ref'], skipped: i.skipped === 1, start: i.start, label: i.label}));
    return {id: r.id, name: r.name, categoryId: r.category_id, template: r.template === 1, items};
  }

  async getPlan(id: string): Promise<Plan | null> {
    const r = this.ws.db.prepare('SELECT * FROM plans WHERE id = ?').get(id) as PlanRow | undefined;
    return r ? this.load(r) : null;
  }

  async listPlans(f: {template: boolean; categoryId?: string | null}): Promise<Plan[]> {
    const db = this.ws.db;
    const t = f.template ? 1 : 0;
    const rows = f.categoryId === undefined ? db.prepare('SELECT * FROM plans WHERE template = ?').all(t)
      : f.categoryId === null ? db.prepare('SELECT * FROM plans WHERE template = ? AND category_id IS NULL').all(t)
        : db.prepare('SELECT * FROM plans WHERE template = ? AND category_id = ?').all(t, f.categoryId);
    return (rows as unknown as PlanRow[]).map(r => this.load(r)).sort(comparePlans);
  }

  async deletePlan(id: string): Promise<void> {
    this.ws.db.prepare('DELETE FROM plans WHERE id = ?').run(id);
  }
}
