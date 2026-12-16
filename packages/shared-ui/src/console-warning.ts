// Ostrzeżenie w konsoli przed wklejaniem kodu (self-XSS), raz na sesję, w języku interfejsu.
const TEXT = {
  pl: ['Stop!', 'Ta konsola jest dla programistów. Jeśli ktoś kazał Ci tu coś wkleić, to próba przejęcia Twojego konta.'],
  en: ['Stop!', 'This console is for developers. If someone told you to paste something here, it is an attempt to take over your account.'],
  uk: ['Стоп!', 'Ця консоль для розробників. Якщо хтось попросив тебе щось сюди вставити, це спроба заволодіти твоїм акаунтом.'],
} as const;
export function consoleWarning(lang: keyof typeof TEXT) {
  const key = 'verseon.console-warning';
  try { if (sessionStorage.getItem(key)) return; sessionStorage.setItem(key, '1'); } catch { /* bez sessionStorage */ }
  const [title, body] = TEXT[lang];
  console.log('%c' + title, 'color:#e5484d;font-size:32px;font-weight:900');
  console.log('%c' + body, 'font-size:15px');
}
