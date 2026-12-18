/* global document */
// Cloudflare Turnstile (tryb jawny): skrypt ładowany raz, widżet w kontenerze .contact-captcha.
// Token jest jednorazowy: po każdej próbie formularz woła reset(), a widżet wydaje nowy.
import {forwardRef, useEffect, useImperativeHandle, useRef} from 'react';
import {useI18n, useTheme} from '@verseon/shared-ui';
import {config} from './api';

type Turnstile = {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
};
declare global { interface Window { turnstile?: Turnstile } }

const SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let loading: Promise<Turnstile> | null = null;
function load(): Promise<Turnstile> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = SRC;
    s.async = true;
    s.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('turnstile')));
    s.onerror = () => { loading = null; reject(new Error('turnstile')); };
    document.head.appendChild(s);
  });
  return loading;
}

export type CaptchaHandle = {reset: () => void};

export const Captcha = forwardRef<CaptchaHandle, {action: string; onToken: (token: string) => void; testId?: string; theme?: 'light' | 'dark'; appearance?: 'always' | 'interaction-only'}>(
  function Captcha({action, onToken, testId, theme: forced, appearance = 'interaction-only'}, ref) {
    const {lang} = useI18n();
    const ui = useTheme().theme;
    const theme = forced ?? ui;
    const box = useRef<HTMLDivElement>(null);
    const id = useRef<string | null>(null);
    const cb = useRef(onToken);
    cb.current = onToken;
    useImperativeHandle(ref, () => ({reset: () => { cb.current(''); if (id.current) window.turnstile?.reset(id.current); }}), []);
    useEffect(() => {
      let alive = true;
      const el = box.current;
      if (!el) return;
      el.dataset.turnstile = 'pending';
      load().then(t => {
        if (!alive || !box.current) return;
        id.current = t.render(box.current, {
          sitekey: config().turnstileSiteKey, action, language: lang, theme, appearance,
          callback: (token: string) => cb.current(token),
          'expired-callback': () => cb.current(''),
          'error-callback': () => cb.current(''),
          'before-interactive-callback': () => { if (box.current) box.current.dataset.turnstile = 'visible'; },
        });
      }).catch(() => { if (el) el.dataset.turnstile = 'error'; });
      return () => {
        alive = false;
        if (id.current) window.turnstile?.remove(id.current);
        id.current = null;
      };
    }, [action, lang, theme, appearance]);
    return <div ref={box} className="contact-captcha" data-testid={testId} />;
  });
