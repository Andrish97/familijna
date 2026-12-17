import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import '@verseon/shared-styles/index.css';
import './app.css';
import {loadLang} from '@verseon/i18n';
import {initialLang} from '@verseon/shared-ui';
import {App} from './App';

// Słownik języka użytkownika rusza od razu, równolegle ze startem interfejsu (jak części słownika w poprzednim projekcie).
void loadLang(initialLang()).catch(() => {});

// Service worker (cache plików aplikacji, PWA) tylko na stronie https, nie w aplikacji desktopowej (app://).
if ('serviceWorker' in navigator && window.location.protocol === 'https:') {
  window.addEventListener('load', () => { void navigator.serviceWorker.register('/sw.js').catch(() => {}); });
}

const root = document.getElementById('root');
if (!root) throw new Error('Brak elementu #root');
createRoot(root).render(<StrictMode><App /></StrictMode>);
