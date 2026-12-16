// Ikony z ruchomymi częściami (data-icon-part), przeniesione z archiwum.
// Stan animacji ustawia rodzic: aria-expanded (menu, disclosure), aria-pressed
// (password), aria-busy (save, copy), data-icon-state="saved" (save); steam
// uruchamia useIconMotion w widocznym obszarze. Style: shared-styles/base.css.
export const ICON_PARTS: Readonly<Record<string, {animation: string; markup: string}>> = {
  "hamburger": {
    "animation": "menu",
    "markup": "<g fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><g data-icon-part=\"top\"><path d=\"M4 6h16\"/></g><g data-icon-part=\"middle\"><path d=\"M4 12h16\"/></g><g data-icon-part=\"bottom\"><path d=\"M4 18h16\"/></g></g>"
  },
  "coffee": {
    "animation": "steam",
    "markup": "<g fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path data-icon-part=\"cup\" d=\"M4.5 10h11v3.5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5Z\"/><path d=\"M15.5 11.5h1.25a2.25 2.25 0 0 1 0 4.5H15\"/><path data-icon-part=\"saucer\" d=\"M3 21h15\"/><path data-icon-part=\"steam-1\" d=\"M7.5 8 C5.0 6.5 9.5 4.5 7.5 2\"><animate attributeName=\"d\" begin=\"indefinite\" dur=\"2.8s\" repeatCount=\"indefinite\" calcMode=\"spline\" keyTimes=\"0;0.5;1\" keySplines=\"0.45 0 0.55 1;0.45 0 0.55 1\" values=\"M7.5 8 C5.0 6.5 9.5 4.5 7.5 2;M7.5 8 C10.0 6.5 5.5 4.5 7.5 2;M7.5 8 C5.0 6.5 9.5 4.5 7.5 2\"/></path><path data-icon-part=\"steam-2\" d=\"M11.5 8 C9.0 6.5 13.5 4.5 11.5 2\"><animate attributeName=\"d\" begin=\"indefinite\" dur=\"3.4s\" repeatCount=\"indefinite\" calcMode=\"spline\" keyTimes=\"0;0.5;1\" keySplines=\"0.45 0 0.55 1;0.45 0 0.55 1\" values=\"M11.5 8 C9.0 6.5 13.5 4.5 11.5 2;M11.5 8 C14.0 6.5 9.5 4.5 11.5 2;M11.5 8 C9.0 6.5 13.5 4.5 11.5 2\"/></path></g>"
  },
  "caret-down": {
    "animation": "disclosure",
    "markup": "<g fill=\"currentColor\"><path data-icon-part=\"chevron\" d=\"M6.6 9h10.8a.9.9 0 0 1 .7 1.5l-5.4 6.1a.9.9 0 0 1-1.4 0l-5.4-6.1A.9.9 0 0 1 6.6 9Z\"/></g>"
  },
  "eye": {
    "animation": "password",
    "markup": "<g fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path data-icon-part=\"outline\" d=\"M2.1 12.3a1 1 0 0 1 0-.6 10.7 10.7 0 0 1 19.8 0 1 1 0 0 1 0 .6 10.7 10.7 0 0 1-19.8 0\"/><circle data-icon-part=\"iris\" cx=\"12\" cy=\"12\" r=\"3\"/><path data-icon-part=\"slash\" d=\"M3 3l18 18\" pathLength=\"1\" stroke-dasharray=\"1\" stroke-dashoffset=\"1\" opacity=\"0\"/></g>"
  },
  "save": {
    "animation": "save",
    "markup": "<g fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path data-icon-part=\"case\" d=\"M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z\"/><path data-icon-part=\"label\" d=\"M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7\"/><path data-icon-part=\"slot\" d=\"M7 3v4a1 1 0 0 0 1 1h7\"/><path data-icon-part=\"check\" d=\"M9 16l2 2 4-4\" pathLength=\"1\" stroke-dasharray=\"1\" stroke-dashoffset=\"1\" opacity=\"0\"/></g>"
  },
  "copy": {
    "animation": "copy",
    "markup": "<g fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\">\n  <defs>\n    <!-- Tylna kartka urywa się przed obrysem przedniej, tak jak w ikonach zaznaczania. -->\n    <mask id=\"behind-front-card\" maskUnits=\"userSpaceOnUse\" x=\"0\" y=\"0\" width=\"24\" height=\"24\" mask-type=\"luminance\">\n      <rect width=\"24\" height=\"24\" fill=\"white\"/>\n      <rect x=\"7.1\" y=\"7.1\" width=\"14.8\" height=\"14.8\" rx=\"3.2\" fill=\"black\"/>\n    </mask>\n  </defs>\n  <g data-icon-part=\"back\" mask=\"url(#behind-front-card)\">\n    <rect x=\"3\" y=\"3\" width=\"13\" height=\"13\" rx=\"3\"/>\n  </g>\n  <g data-icon-part=\"front\"><rect x=\"8\" y=\"8\" width=\"13\" height=\"13\" rx=\"2.5\"/>\n  </g>\n</g>"
  },
  "duplicate": {
    "animation": "copy",
    "markup": "<g fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\">\n  <defs>\n    <!-- Tylna kartka urywa się przed obrysem przedniej, tak jak w ikonach zaznaczania. -->\n    <mask id=\"behind-front-card\" maskUnits=\"userSpaceOnUse\" x=\"0\" y=\"0\" width=\"24\" height=\"24\" mask-type=\"luminance\">\n      <rect width=\"24\" height=\"24\" fill=\"white\"/>\n      <rect x=\"7.1\" y=\"7.1\" width=\"14.8\" height=\"14.8\" rx=\"3.2\" fill=\"black\"/>\n    </mask>\n  </defs>\n  <g data-icon-part=\"back\" mask=\"url(#behind-front-card)\">\n    <rect x=\"3\" y=\"3\" width=\"13\" height=\"13\" rx=\"3\"/>\n  </g>\n  <g data-icon-part=\"front\"><rect x=\"8\" y=\"8\" width=\"13\" height=\"13\" rx=\"2.5\"/>\n  <path d=\"M14.5 11.5v6M11.5 14.5h6\"/>\n  </g>\n</g>"
  }
};
