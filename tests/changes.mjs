// Wybór zestawów testów według zmienionych plików (silnik testów, ADR-013).
//   node tests/changes.mjs --base <ref> [--head <ref>] [--github]
// Wypisuje JSON {zestaw: true|false}. Z --github dopisuje wynik do GITHUB_OUTPUT.
// Zestawy CI: web (lint, typy, jednostkowe, build, e2e, zrzuty), db (migracje), desktop (3 systemy).
// Zestawy stagingu (prywatny workflow testów): konta, panel, strona.
// Pusta baza albo nieznany commit bazowy oznacza wszystkie zestawy.
import {execFileSync} from 'node:child_process';
import {appendFileSync} from 'node:fs';

const RULES = {
  // Wszystko poza dokumentacją i migracjami może wpłynąć na lint, typy, build i e2e.
  web: f => !/^docs\//.test(f) && !/\.md$/.test(f) && !/^infra\//.test(f) && !/^tests\/staging\//.test(f),
  db: f => /^infra\//.test(f),
  desktop: f => /^(apps\/(desktop|web)|packages|tests\/desktop)\//.test(f) || /^(package(-lock)?\.json|tsconfig\.json)$/.test(f),
  konta: f => /^(infra\/migrations|packages\/i18n)\//.test(f) || /^tests\/staging\/(accounts\.test|lib)\.mjs$/.test(f),
  panel: f => /^(apps\/admin|packages|infra\/migrations)\//.test(f) || /^tests\/staging\/(admin\.spec|lib|playwright\.config)\.mjs$/.test(f) || /^package(-lock)?\.json$/.test(f),
  strona: f => /^(apps\/web|packages)\//.test(f) || /^(package(-lock)?\.json|tests\/(site-server\.mjs|e2e\/routes\.spec\.ts))$/.test(f),
};
// Zmiana silnika testów albo CI uruchamia wszystko.
const ALL = f => /^(tests\/(changes|budget)\.mjs|\.github\/workflows\/verseon-ci\.yml)$/.test(f);

const arg = name => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : ''; };
const git = (...a) => execFileSync('git', a, {encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore']}).trim();

export function plan(files) {
  const all = files === null || files.some(ALL);
  return Object.fromEntries(Object.entries(RULES).map(([name, rule]) => [name, all || files.some(rule)]));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const base = arg('--base'), head = arg('--head') || 'HEAD';
  let files = null;
  if (base && !/^0+$/.test(base)) {
    try { files = git('diff', '--name-only', `${base}...${head}`).split('\n').filter(Boolean); } catch { files = null; }
  }
  const result = plan(files);
  console.log(JSON.stringify({base: base || null, files: files?.length ?? 'wszystkie', ...result}));
  if (process.argv.includes('--github') && process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, Object.entries(result).map(([k, v]) => `${k}=${v}\n`).join(''));
  }
}
