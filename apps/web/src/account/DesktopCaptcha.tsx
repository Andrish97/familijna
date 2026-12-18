/* global window, document */
// Strona samego widżetu CAPTCHA dla okna logowania aplikacji desktopowej (ADR-018): /xx/desktop-captcha/?action=login.
// Ładuje ją widok WebContentsView pod formularzem okna (osobna sesja, bez mostu). Bez paska, stopki i przycisków,
// przezroczyste tło. Widżet zawsze widoczny (zajmuje miejsce zostawione pod formularzem). Jedyny kanał do aplikacji: token we fragmencie adresu (#token=…), po wygaśnięciu pusty fragment.
import {useEffect} from 'react';
import {Captcha} from './Captcha';

export function DesktopCaptchaPage() {
  const q = new URL(window.location.href).searchParams;
  const theme = q.get('theme') === 'light' ? 'light' : 'dark';
  useEffect(() => {
    document.documentElement.classList.add('captcha-only');
    return () => document.documentElement.classList.remove('captcha-only');
  }, []);
  const onToken = (token: string) => window.location.replace(token ? '#token=' + encodeURIComponent(token) : '#');
  return <main className="captcha-only-main" data-testid="desktop-captcha"><Captcha action="login" theme={theme} appearance="always" onToken={onToken} /></main>;
}
