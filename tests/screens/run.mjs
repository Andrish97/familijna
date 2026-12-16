// Zrzuty scen na danych syntetycznych z galerią.
//   npm run screens -- --changed [--base=origin/main]   sceny zmienione względem bazy i niezacommitowane
//   npm run screens -- --all | --scenes=start,start-offline
//   opcje: --lang=pl|en|uk|all (domyślnie all), --devices=desktop,phone, --out=katalog
import {execFileSync, spawnSync} from 'node:child_process';
import {mkdirSync, readdirSync, rmSync, writeFileSync, existsSync} from 'node:fs';
import {join} from 'node:path';

const args = Object.fromEntries(process.argv.slice(2).map(a => {
  const [k, v] = a.replace(/^--/, '').split('=');
  return [k, v ?? true];
}));
const out = args.out || 'tests/screens/out';
const scenesSrc = (await import('node:fs')).readFileSync('tests/screens/scenes.ts', 'utf8');
const all = [...scenesSrc.matchAll(/id: '([a-z0-9-]+)',\s*path: '[^']*',\s*sources: \[([^\]]*)\]/g)].map(m => ({id: m[1], sources: [...m[2].matchAll(/'([^']+)'/g)].map(x => x[1])}));

let selected = all.map(s => s.id);
if (args.scenes) selected = String(args.scenes).split(',');
else if (args.changed) {
  const base = args.base || 'origin/main';
  const git = (...a) => execFileSync('git', a, {encoding: 'utf8'}).split('\n').filter(Boolean);
  const changed = [...git('diff', '--name-only', `${base}...HEAD`), ...git('diff', '--name-only', 'HEAD'), ...git('ls-files', '--others', '--exclude-standard')];
  selected = all.filter(s => s.sources.some(src => changed.some(f => f.startsWith(src)))).map(s => s.id);
  if (!selected.length) {
    console.log('VO OK brak zmienionych scen');
    process.exit(0);
  }
}
rmSync(out, {recursive: true, force: true});
mkdirSync(out, {recursive: true});
const env = {...process.env, SCREENS_SCENES: selected.join(','), SCREENS_OUT: out,
  SCREENS_LANGS: !args.lang || args.lang === 'all' ? '' : String(args.lang), SCREENS_DEVICES: args.devices ? String(args.devices) : ''};
const run = spawnSync('npx', ['playwright', 'test', '--config', 'tests/playwright.config.ts', '--project=screens'], {stdio: 'inherit', env, shell: process.platform === 'win32'});

const rows = [];
for (const scene of existsSync(out) ? readdirSync(out, {withFileTypes: true}).filter(d => d.isDirectory()) : []) {
  const imgs = readdirSync(join(out, scene.name)).filter(f => f.endsWith('.png')).sort();
  rows.push(`<section><h2>${scene.name}</h2>${imgs.map(i => `<figure><img src="${scene.name}/${i}" loading="lazy"><figcaption>${i}</figcaption></figure>`).join('')}</section>`);
}
writeFileSync(join(out, 'index.html'), `<!doctype html><meta charset="utf-8"><title>VerseOn · zrzuty</title>
<style>body{font:14px system-ui;background:#111;color:#eee;margin:20px}section{margin-bottom:32px}figure{display:inline-block;margin:0 12px 12px 0;vertical-align:top}img{max-width:420px;border:1px solid #333;display:block}</style>
<h1>Zrzuty: ${selected.join(', ')}</h1>${rows.join('\n')}`);
console.log(`VO ${run.status === 0 ? 'OK' : 'FAIL'} zrzuty ${selected.join(',')} → ${out}/index.html`);
process.exit(run.status ?? 1);
