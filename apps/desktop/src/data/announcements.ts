// Ogłoszenia w lokalnej bazie desktopu (VO-030): adapter SQLite kontraktu AnnouncementRepository z @verseon/core.
// Zapis z kontrolą revision w jednej transakcji; treść jako zwalidowany JSON.
import {type Announcement, type AnnouncementCategory, type AnnouncementRepository, AnnouncementError, assertAnnouncementSavable,
  nextTimestamp} from '@verseon/core';
import type {Workspace} from './workspace';

interface Row {id: string; title: string; category_id: string | null; doc: string; status: Announcement['status']; revision: number; updated_at: string}

const toAnnouncement = (r: Row): Announcement => ({id: r.id, title: r.title, categoryId: r.category_id, doc: JSON.parse(r.doc) as Announcement['doc'],
  status: r.status, revision: r.revision, updatedAt: r.updated_at});

export class SqliteAnnouncementRepository implements AnnouncementRepository {
  constructor(private ws: Workspace) {}

  async saveCategory(c: AnnouncementCategory): Promise<void> {
    this.ws.db.prepare('INSERT INTO announcement_categories (id, name) VALUES (?, ?) ON CONFLICT (id) DO UPDATE SET name = excluded.name').run(c.id, c.name);
  }

  async listCategories(): Promise<AnnouncementCategory[]> {
    return (this.ws.db.prepare('SELECT id, name FROM announcement_categories').all() as unknown as AnnouncementCategory[])
      .map(c => ({...c})).sort((a, b) => a.name.localeCompare(b.name, 'pl'));
  }

  async deleteCategory(id: string): Promise<void> {
    this.ws.db.prepare('DELETE FROM announcement_categories WHERE id = ?').run(id);
  }

  async saveAnnouncement(a: Announcement): Promise<Announcement> {
    assertAnnouncementSavable(a);
    const db = this.ws.db;
    return this.ws.transaction(() => {
      if (a.categoryId !== null && !db.prepare('SELECT 1 FROM announcement_categories WHERE id = ?').get(a.categoryId)) {
        throw new AnnouncementError('not_found', 'category');
      }
      const stored = db.prepare('SELECT revision FROM announcements WHERE id = ?').get(a.id) as {revision: number} | undefined;
      if ((stored?.revision ?? 0) !== a.revision) throw new AnnouncementError('conflict', String(stored?.revision ?? 0));
      const last = db.prepare('SELECT max(updated_at) AS t FROM announcements').get() as {t: string | null};
      const saved: Announcement = {...a, revision: a.revision + 1, updatedAt: nextTimestamp(last.t ?? undefined)};
      db.prepare(`INSERT INTO announcements (id, title, category_id, doc, status, revision, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (id) DO UPDATE SET title = excluded.title, category_id = excluded.category_id, doc = excluded.doc, status = excluded.status,
        revision = excluded.revision, updated_at = excluded.updated_at`)
        .run(saved.id, saved.title, saved.categoryId, JSON.stringify(saved.doc), saved.status, saved.revision, saved.updatedAt);
      return saved;
    });
  }

  async getAnnouncement(id: string): Promise<Announcement | null> {
    const r = this.ws.db.prepare('SELECT * FROM announcements WHERE id = ?').get(id) as Row | undefined;
    return r ? toAnnouncement(r) : null;
  }

  async listAnnouncements(categoryId?: string | null): Promise<Announcement[]> {
    const db = this.ws.db;
    const rows = categoryId === undefined ? db.prepare('SELECT * FROM announcements ORDER BY updated_at DESC, title').all()
      : categoryId === null ? db.prepare('SELECT * FROM announcements WHERE category_id IS NULL ORDER BY updated_at DESC, title').all()
        : db.prepare('SELECT * FROM announcements WHERE category_id = ? ORDER BY updated_at DESC, title').all(categoryId);
    return (rows as unknown as Row[]).map(toAnnouncement);
  }

  async deleteAnnouncement(id: string): Promise<void> {
    this.ws.db.prepare('DELETE FROM announcements WHERE id = ?').run(id);
  }
}
