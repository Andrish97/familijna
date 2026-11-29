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

test("5. Podnoszenie pola nad klawiaturę w arkuszu: gotowe rozwiązanie silnika stylów (.keyboard-lift) unosi .sheet-modal-body, a góra okna zostaje w miejscu", () => {
  const css = read("web/shared/style/components.css");

  // Sprawdzamy regułę dla .keyboard-lift w arkuszu (.modal--sheet.sheet-active)
  const matchModal = css.match(/\.overlay\.modal--sheet\.sheet-active\.keyboard-lift\s*>\s*\.modal\s*\{([^}]*)\}/);
  const matchBody = css.match(/\.overlay\.modal--sheet\.sheet-active\.keyboard-lift\s+\.sheet-modal-body\s*\{([^}]*)\}/);

  assert.ok(matchModal, "components.css musi zawierać regułę zerującą translate dla .modal w arkuszu z .keyboard-lift");
  assert.ok(matchBody, "components.css musi zawierać regułę podnoszącą .sheet-modal-body dla .keyboard-lift");

  const modalBody = matchModal[1];
  const bodyText = matchBody[1];

  // Modal ma translate: none (góra zostaje w miejscu)
  assert.ok(
    /translate:\s*none/.test(modalBody),
    `W arkuszu .modal musi mieć translate: none, aby góra i nagłówek zostały w miejscu, aktualnie: ${modalBody.trim()}`,
  );

  // sheet-modal-body ma translate z --keyboard-lift i transition
  assert.ok(
    /translate:[^;]*--keyboard-lift/.test(bodyText),
    `.sheet-modal-body musi być unoszone przez translate z --keyboard-lift, aktualnie: ${bodyText.trim()}`,
  );
  assert.ok(
    /transition:[^;]*translate/.test(bodyText),
    `.sheet-modal-body musi posiadać transition: translate dla płynnej animacji, aktualnie: ${bodyText.trim()}`,
  );
});

