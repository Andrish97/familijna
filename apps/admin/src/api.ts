// Klient API panelu: ten sam host (admin.verseon.app / admin-test), trasy /api/* za Cloudflare Access.
// Funkcja serwera odpowiada {ok, ...}; błąd sieci albo ok:false rzuca ApiError z kodem.

export class ApiError extends Error {
  constructor(public code: string, public status = 0) { super(code); }
}

async function parse<T>(res: Response): Promise<T> {
  let data: {ok?: boolean; error?: string} | null = null;
  try { data = await res.json(); } catch { /* nie JSON, np. logowanie Access */ }
  if (!res.ok || !data?.ok) throw new ApiError(data?.error || (res.status === 401 || res.status === 403 ? 'forbidden' : 'network'), res.status);
  return data as T;
}

export async function get<T>(path: string, params: Record<string, string | number | null | undefined> = {}): Promise<T> {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== null && v !== undefined && v !== '') q.set(k, String(v));
  const qs = q.toString();
  let res: Response;
  try { res = await fetch('/api' + path + (qs ? '?' + qs : ''), {credentials: 'same-origin', headers: {Accept: 'application/json'}}); }
  catch { throw new ApiError('network'); }
  return parse<T>(res);
}

export async function post<T>(path: string, body: unknown = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch('/api' + path, {method: 'POST', credentials: 'same-origin',
      headers: {'Content-Type': 'application/json', Accept: 'application/json'}, body: JSON.stringify(body)});
  } catch { throw new ApiError('network'); }
  return parse<T>(res);
}

export async function uploadFile(file: File): Promise<Uploaded> {
  let res: Response;
  try {
    res = await fetch('/api/attachments/upload', {method: 'POST', credentials: 'same-origin', body: file,
      headers: {'Content-Type': file.type || 'application/octet-stream', 'X-File-Name': encodeURIComponent(file.name)}});
  } catch { throw new ApiError('network'); }
  return parse<Uploaded>(res);
}

export type Folder = 'inbox' | 'unread' | 'sent' | 'trash';
export interface MessageRow {
  id: string; source: string; direction: 'inbound' | 'outbound'; from_email: string | null; to_email: string | null; subject: string;
  body_preview: string; report_id: string | null; ticket_number: string | null; report_status: string | null; is_read: boolean;
  attachments: number; created_at: string; deleted_at: string | null;
}
export interface Message {
  id: string; source: string; direction: 'inbound' | 'outbound'; from_email: string | null; to_email: string | null; subject: string;
  body: string; body_html: string | null; report_id: string | null; ticket_number: string | null; report_status: string | null;
  report_subject: string | null; provider: string | null; is_read: boolean; created_at: string; deleted_at: string | null;
}
export interface AttachmentInfo {id: string; message_id?: string; filename: string; mime_type: string; size: number; inline: boolean; viewable: boolean}
export interface ReportRow {
  id: string; ticket_number: string; status: 'open' | 'closed'; subject: string; lang: string; created_at: string;
  message_count: number; unread: number; last_message_at: string | null; author_email: string | null; author_account_deleted_at: string | null;
}
export interface Report {id: string; ticket_number: string; status: 'open' | 'closed'; subject: string; lang: string; created_at: string;
  author_email: string | null; author_account_deleted_at: string | null}
export interface ThreadMessage {id: string; source: string; direction: 'inbound' | 'outbound'; from_email: string | null; to_email: string | null;
  subject: string; body: string; body_html: string | null; provider: string | null; created_at: string}
export interface Counts {unread: number; open_reports: number; trash: number}
export interface Provider {name: string; label: string; priority: number; daily_limit: number; used_today: number; is_active: boolean; configured: boolean}
export interface Cooldown {action_key: string; cooldown_seconds: number; enforce: boolean; description: string}
export interface MailSettings {env: 'production' | 'staging'; providers: Provider[]; cooldowns: Cooldown[];
  stats: {sent_24h: number; failed_24h: number; cooldown_24h: number}}
export interface LogRow {id: number; created_at: string; function_name: string; level: 'info' | 'warn' | 'error'; event: string;
  action_key: string | null; recipient: string | null; provider: string | null; status: string | null; error: string | null}
export interface Uploaded {path: string; name: string; type: string; size: number}

/** Krótkotrwały link do załącznika (5 min), do podglądu albo pobrania. */
export async function attachmentUrl(id: string, download = false): Promise<string> {
  const {url} = await get<{url: string}>('/attachments/link', {id});
  return download ? url + '&download=1' : url;
}

export const ERRORS: Record<string, string> = {
  network: 'Brak połączenia z serwerem.',
  forbidden: 'Brak dostępu. Zaloguj się ponownie przez Cloudflare Access.',
  server_error: 'Serwer nie wykonał operacji. Spróbuj ponownie.',
  send_failed: 'Żaden dostawca nie przyjął wiadomości. Sprawdź ustawienia maili i logi.',
  cooldown: 'Blokada czasowa dla tego adresu.',
  not_report_author: 'W zgłoszeniu można odpowiadać tylko na adres autora.',
  invalid_body: 'Uzupełnij adres i treść.',
  file_too_large: 'Plik jest większy niż 10 MB.',
  attachments_too_large: 'Załączniki razem przekraczają 15 MB.',
  not_in_trash: 'Najpierw przenieś wiadomość do kosza.',
  link_expired: 'Link wygasł. Otwórz załącznik ponownie.',
};
export const errorText = (e: unknown) => {
  const code = e && typeof e === 'object' && 'code' in e ? String((e as {code: unknown}).code) : 'network';
  return ERRORS[code] || ERRORS.server_error!;
};
