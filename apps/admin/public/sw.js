/* global self */
// Service worker panelu admina (krok 6a), jak web/sw.js w poprzednim projekcie: instalacja PWA i powiadomienia push,
// bez pamięci podręcznej (panel ma Cache-Control no-store). Treść powiadomienia (tytuł, treść, adres) składa funkcja
// serwera (verseon-server: functions/main/push.ts); zapis urządzenia: apps/admin/src/Notifications.tsx.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('push', event => {
  let data;
  try { data = event.data ? event.data.json() : {}; } catch { data = {}; }
  event.waitUntil(self.registration.showNotification(data.title || 'VerseOn', {
    body: data.body || '',
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: data.tag,
    data: {url: data.url || '/'},
  }));
});

// Otwiera panel w istniejącym oknie albo w nowym (tylko adresy panelu).
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || '/', self.location.origin);
  if (target.origin !== self.location.origin) return;
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({type: 'window', includeUncontrolled: true});
    const win = wins.find(w => new URL(w.url).origin === self.location.origin);
    if (win) {
      await win.focus();
      if ('navigate' in win) return win.navigate(target.href).catch(() => self.clients.openWindow(target.href));
      return undefined;
    }
    return self.clients.openWindow(target.href);
  })());
});
