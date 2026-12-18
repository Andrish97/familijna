// Budżet rozmiaru paczki web (wydajność, krok 5; wzorzec: progi Lighthouse w poprzednim projekcie).
// Liczy gzip pierwszego ładowania: index.html, wejście JS i CSS. Przekroczenie progu zatrzymuje CI.
//   node tests/budget.mjs [katalog dist]
import {readFileSync, readdirSync} from 'node:fs';
import {join} from 'node:path';
import {gzipSync} from 'node:zlib';

const dist = process.argv[2] || 'apps/web/dist';
const BUDGET = {entryJs: 110_000, css: 30_000, lazyJs: 40_000, onDemandJs: 50_000};
// Biblioteki pobierane dopiero po czynności użytkownika, nie przy otwarciu widoku: jsQR tylko przy skanowaniu QR
// na urządzeniu bez BarcodeDetector (iOS, strona „Podłącz”). Mają własny próg.
const ON_DEMAND = [/^assets\/jsQR-/];
const html = readFileSync(join(dist, 'index.html'), 'utf8');
const gz = file => gzipSync(readFileSync(join(dist, file))).length;
const entry = [...html.matchAll(/(?:src|href)="\/(assets\/[^"]+\.js)"/g)].map(m => m[1]);
const css = [...html.matchAll(/href="\/(assets\/[^"]+\.css)"/g)].map(m => m[1]);
const lazy = readdirSync(join(dist, 'assets')).filter(f => f.endsWith('.js')).map(f => 'assets/' + f).filter(f => !entry.includes(f));
const sum = list => list.reduce((n, f) => n + gz(f), 0);
const onDemand = lazy.filter(f => ON_DEMAND.some(r => r.test(f)));
const views = lazy.filter(f => !onDemand.includes(f));
const result = {entryJs: sum(entry), css: sum(css), lazyJs: Math.max(0, ...views.map(gz)), onDemandJs: Math.max(0, ...onDemand.map(gz))};
let ok = true;
for (const [k, v] of Object.entries(result)) {
  const pass = v <= BUDGET[k];
  ok &&= pass;
  console.log(`${pass ? 'VO OK' : 'VO FAIL'} budżet ${k} ${(v / 1000).toFixed(1)} kB gzip (próg ${BUDGET[k] / 1000} kB)`);
}
if (!entry.length) { console.log('VO FAIL brak wejścia JS w index.html'); ok = false; }
process.exit(ok ? 0 : 1);
