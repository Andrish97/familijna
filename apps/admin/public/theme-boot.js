/* global localStorage, window, document */
// Motyw przed pierwszą klatką (bez mignięcia ciemnego tła w jasnym motywie). Ten sam klucz co ThemeProvider.
(function () {
  var pref = 'auto';
  try { pref = localStorage.getItem('verseon.theme') || 'auto'; } catch { /* tryb prywatny */ }
  var light = pref === 'light' || (pref !== 'dark' && window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches);
  document.documentElement.dataset.theme = light ? 'light' : 'dark';
})();
