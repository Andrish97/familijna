// Service worker strony i aplikacji web (wydajność i PWA, ADR-014, krok 5). Generowany przy buildzie z listą plików wydania.
// Pliki /assets/* (nazwy z wersją z treści) z pamięci podręcznej, strony najpierw z sieci, a bez sieci ostatnia pobrana strona
// (każdy adres to ten sam index.html, widok wybiera interfejs). Nowe wydanie ma nową nazwę pamięci, stare są usuwane.
import {createHash} from 'node:crypto';
import type {Plugin} from 'vite';

const worker = (version: string, files: string[]) => `// VerseOn service worker ${version}
const CACHE = 'verseon-${version}';
const ASSETS = ${JSON.stringify(files.map(f => '/' + f))};
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(keys => Promise.all(keys.filter(k => k.startsWith('verseon-') && k !== CACHE).map(k => caches.delete(k))))
  .then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.pathname === '/version.json') return;
  if (url.pathname.startsWith('/assets/')) {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    })));
    return;
  }
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(res => {
      if (res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(CACHE).then(c => c.put('/__shell', copy)); }
      return res;
    }).catch(() => caches.match('/__shell').then(hit => hit || Response.error())));
  }
});
`;

export function serviceWorker(): Plugin {
  return {
    name: 'verseon-sw',
    apply: 'build',
    generateBundle(_options, bundle) {
      const files = Object.keys(bundle).filter(f => f.startsWith('assets/')).sort();
      const version = createHash('sha256').update(files.join('\n')).digest('hex').slice(0, 12);
      this.emitFile({type: 'asset', fileName: 'sw.js', source: worker(version, files)});
    },
  };
}
