/* global window, setTimeout */
// A5 · pomiar Electrona z oknami wyjść (VO-026). Uruchomienie: npm run build:desktop, potem
// xvfb-run -a node tests/perf/a5-electron.mjs [powtórzenia]. Wynik JSON na stdout.
// Mierzy: czas do pierwszego okna, pamięć wszystkich procesów, dwa okna wyjść 1920×1080 z różną treścią,
// opóźnienie od polecenia do klatki z nową treścią (100 zmian na okno) i luki między klatkami animacji.
import {_electron as electron} from '@playwright/test';
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';

const runs = Number(process.argv[2] || 5);
const appDir = resolve(import.meta.dirname, '../../apps/desktop');
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const out = [];

for (let r = 0; r < runs; r++) {
  const userData = mkdtempSync(join(tmpdir(), 'verseon-a5-'));
  const t0 = Date.now();
  const app = await electron.launch({args: [appDir, '--lang=pl-PL'], env: {...process.env, VERSEON_USER_DATA: userData}});
  const win = await app.firstWindow();
  await win.locator('.brand').waitFor();
  const startMs = Date.now() - t0;
  // Dwa okna wyjść: osobne BrowserWindow 1920×1080 z prostym slajdem (tekst + tło), bez mostu.
  await app.evaluate(({BrowserWindow}) => {
    const html = '<!doctype html><meta charset=utf-8><body style="margin:0;background:#050914;color:#fff;font:600 64px system-ui;'
      + 'display:grid;place-items:center;height:100vh"><div id=t>VerseOn</div><div id=a style="position:fixed;left:0;top:0;width:40px;height:40px;background:#c9a95a"></div>'
      + '<script>let last=performance.now(),gaps=[];(function f(n){gaps.push(n-last);last=n;'
      + 'document.getElementById("a").style.transform="translateX("+(n/4%1880)+"px)";requestAnimationFrame(f)})(last);'
      + 'window.show=(s)=>new Promise(res=>{const t=performance.now();document.getElementById("t").textContent=s;'
      + 'requestAnimationFrame(()=>requestAnimationFrame(()=>res(performance.now()-t)))});window.gaps=()=>{const g=gaps;gaps=[];return g}</script>';
    for (const i of [1, 2]) {
      const w = new BrowserWindow({width: 1920, height: 1080, x: 100 * i, y: 50 * i, show: true, title: 'wyjscie' + i,
        webPreferences: {sandbox: true, contextIsolation: true}});
      void w.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
    }
  });
  const outs = [];
  while (outs.length < 2) {
    outs.splice(0, outs.length, ...app.windows().filter(w => w !== win));
    await new Promise(res => setTimeout(res, 100));
  }
  for (const o of outs) await o.waitForFunction(() => typeof window.show === 'function');
  await new Promise(res => setTimeout(res, 1000));
  for (const o of outs) await o.evaluate(() => window.gaps());
  const lat = [];
  for (let i = 0; i < 100; i++) {
    for (const [k, o] of outs.entries()) {
      const t = Date.now();
      await o.evaluate(s => window.show(s), `Werset ${i} na wyjściu ${k + 1}`);
      lat.push(Date.now() - t);
    }
  }
  const gaps = (await Promise.all(outs.map(o => o.evaluate(() => window.gaps())))).flat().slice(1);
  const metrics = await app.evaluate(({app: a}) => a.getAppMetrics().map(m => ({type: m.type, mem: m.memory.workingSetSize, cpu: m.cpu.percentCPUUsage})));
  const texts = await Promise.all(outs.map(o => o.locator('#t').textContent()));
  await app.close();
  rmSync(userData, {recursive: true, force: true});
  out.push({run: r + 1, startMs, memMB: Math.round(metrics.reduce((s, m) => s + m.mem, 0) / 1024), processes: metrics.length,
    cpuPct: Math.round(metrics.reduce((s, m) => s + m.cpu, 0)), switchP50: pct(lat, 0.5), switchP95: pct(lat, 0.95),
    frames: gaps.length, droppedPct: +(100 * gaps.filter(g => g > 33.4).length / Math.max(1, gaps.length)).toFixed(1),
    differentOutputs: texts[0] !== texts[1]});
}
console.log(JSON.stringify(out, null, 1));
