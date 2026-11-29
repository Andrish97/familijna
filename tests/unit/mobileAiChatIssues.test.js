// Testy TDD (test first) dla usterki czatu AI i wskazywania na urządzeniach mobilnych:
// 1. Android VirtualKeyboard overlaysContent: applyVisualViewport musi pomniejszać --vv-h o wysokość klawiatury.
// 2. fitInput w panel.js: zachowanie pozycji kursora (selectionStart/End) bez skakania na koniec.
// 3. Relacja warstw z-index: .overlay.uni-overlay musi mieć z-index wyższy niż var(--z-sheet).
// 4. Relacja warstw z-index: .ai-pointer i .ai-pointer-note muszą mieć z-index wyższy niż var(--z-mobile-menu).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");

test("1. Android VirtualKeyboard: applyVisualViewport pomniejsza --vv-h o wysokość klawiatury przy overlaysContent", () => {
  const code = read("web/shared/js/core/device-attrs.js");

  // Wyciągamy samą funkcję applyVisualViewport z device-attrs.js
  const fnMatch = code.match(/function\s+applyVisualViewport\s*\(\)\s*\{([\s\S]*?)\n\}/);
  assert.ok(fnMatch, "Nie znaleziono funkcji applyVisualViewport w device-attrs.js");
  const fnBody = fnMatch[1];

  // Przygotowujemy środowisko z mockami
  const props = new Map();
  const mockRoot = {
    style: {
      setProperty: (k, v) => props.set(k, String(v)),
      getPropertyValue: (k) => props.get(k) || "",
    },
  };
  const mockWindow = {
    innerHeight: 800,
    visualViewport: { offsetTop: 0, height: 800 },
  };
  const mockVk = {
    overlaysContent: true,
    boundingRect: { height: 300 },
  };

  // Uruchamiamy wyciągniętą funkcję z mockami
  const runApply = new Function(
    "window",
    "document",
    "vk",
    "editableFocused",
    fnBody,
  );

  runApply(mockWindow, { documentElement: mockRoot }, mockVk, () => true);

  // --vv-h MUSI wynosić 500px (800px - 300px), a nie 800px!
  assert.equal(
    props.get("--vv-h"),
    "500px",
    `applyVisualViewport powinno ustawić --vv-h na 500px (800 - 300), a ustawiło: ${props.get("--vv-h")}`,
  );
});

test("2. fitInput w panel.js: zachowuje i przywraca selectionStart/End (setSelectionRange)", () => {
  const code = read("web/shared/js/ai/panel.js");

  const fitInputMatch = code.match(/const\s+fitInput\s*=\s*\(\)\s*=>\s*\{([\s\S]*?)\};/);
  assert.ok(fitInputMatch, "panel.js musi zawierać funkcję fitInput");
  const fitInputBody = fitInputMatch[1];

  // Musi zawierać wywołanie setSelectionRange przywracające pozycję kursora
  assert.ok(
    fitInputBody.includes("setSelectionRange"),
    "panel.js fitInput: funkcja musi wywoływać input.setSelectionRange(...), aby przywrócić pozycję kursora",
  );
  assert.ok(
    fitInputBody.includes("selectionStart"),
    "panel.js fitInput: funkcja musi odczytywać input.selectionStart przed dopasowaniem wysokości",
  );
});

test("3. Warstwy z-index: potwierdzenie usunięcia (.overlay.uni-overlay) ma z-index wyższy niż arkusz czatu (.modal--sheet)", () => {
  const css = read("web/shared/style/components.css");

  // Znajdujemy regułę dla .overlay.uni-overlay
  const ruleMatch = css.match(/\.overlay\.uni-overlay\s*\{([^}]*)\}/);
  assert.ok(ruleMatch, "components.css musi zawierać regułę dla .overlay.uni-overlay");
  const ruleBody = ruleMatch[1];

  // Reguła musi definiować z-index wyższy niż var(--z-sheet) (np. calc(var(--z-sheet) + 20))
  const hasHigherZIndex = /z-index:\s*calc\(\s*var\(--z-sheet\)\s*\+\s*\d+\s*\)/.test(ruleBody)
    || /z-index:\s*var\(--z-top\)/.test(ruleBody);

  assert.ok(
    hasHigherZIndex,
    `.overlay.uni-overlay musi posiadać z-index wyższy niż var(--z-sheet) (np. calc(var(--z-sheet) + 20)), aktualna reguła: ${ruleBody.trim()}`,
  );
});

test("4. Warstwy z-index: wskazywanie AI (.ai-pointer, .ai-pointer-note) ma z-index wyższy niż menu mobilne (.topbar-mobile-overlay)", () => {
  const css = read("web/shared/style/components.css");

  const pointerMatch = css.match(/\.ai-pointer\s*\{([^}]*)\}/);
  const noteMatch = css.match(/\.ai-pointer-note\s*\{([^}]*)\}/);
  assert.ok(pointerMatch, "components.css musi zawierać regułę dla .ai-pointer");
  assert.ok(noteMatch, "components.css musi zawierać regułę dla .ai-pointer-note");

  const pointerBody = pointerMatch[1];
  const noteBody = noteMatch[1];

  // --z-top to 9999, podczas gdy --z-mobile-menu to 10050.
  // Reguła musi mieć z-index wyższy niż menu mobilne (np. calc(var(--z-topbar-menu) + 10) lub calc(var(--z-mobile-menu) + 10))
  const pointerAboveMenu = /z-index:\s*calc\(\s*var\(--z-(?:mobile-menu|topbar-menu)\)\s*\+\s*\d+\s*\)/.test(pointerBody);
  const noteAboveMenu = /z-index:\s*calc\(\s*var\(--z-(?:mobile-menu|topbar-menu)\)\s*\+\s*\d+\s*\)/.test(noteBody);

  assert.ok(
    pointerAboveMenu,
    `.ai-pointer musi mieć z-index nad menu mobilnym (np. calc(var(--z-topbar-menu) + 10)), aktualna treść: ${pointerBody.trim()}`,
  );
  assert.ok(
    noteAboveMenu,
    `.ai-pointer-note musi mieć z-index nad menu mobilnym (np. calc(var(--z-topbar-menu) + 10)), aktualna treść: ${noteBody.trim()}`,
  );
});

test("5. Pole czatu mieści się ściśle między linią rozdzielającą nagłówka a klawiaturą: góra okna zakotwiczona, czat kurczy się nad klawiaturę", () => {
  const css = read("web/shared/style/components.css");

  // Sprawdzamy reguły dla modal--fill w arkuszu
  const hasTopAnchor = /:has\(\.modal--fill\)[\s\S]*?justify-content:\s*flex-start/.test(css)
    || /\.modal--fill[\s\S]*?margin-top:/.test(css);
  assert.ok(hasTopAnchor, "components.css: okno .modal--fill musi mieć zakotwiczoną górę (justify-content: flex-start / margin-top), aby góra okna nie zjeżdżała");

  const hasKeyboardCap = /\.modal--fill[\s\S]*?max-height:[^;]*--keyboard-h/.test(css)
    || /\[data-keyboard\][\s\S]*?\.modal--fill[\s\S]*?max-height:/.test(css);
  assert.ok(hasKeyboardCap, "components.css: .modal--fill musi ograniczać max-height o --keyboard-h, aby pole stało bezpośrednio nad klawiaturą bez odstępu");
});

test("6. Gradient rozmycia góra-dół w polu czatu (scroll-fade jak na liście gier): .ai-log posiada klasę .scroll-fade i rejestr w scroll-fade.js", () => {
  const panelJs = read("web/shared/js/ai/panel.js");
  const scrollFadeJs = read("web/shared/js/core/scroll-fade.js");

  // .ai-log w panel.js musi mieć klasę scroll-fade
  assert.ok(
    /ai-log[^"']*scroll-fade/.test(panelJs),
    "panel.js: element log (.ai-log) musi mieć klasę .scroll-fade dla gradientu rozmycia góra-dół",
  );

  // .ai-log musi być w SCROLL_FADE_SELECTOR w scroll-fade.js
  assert.ok(
    scrollFadeJs.includes(".ai-log"),
    "scroll-fade.js: SCROLL_FADE_SELECTOR musi zawierać .ai-log dla automatycznej obsługi gradientu",
  );
});

