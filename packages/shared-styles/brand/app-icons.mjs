#!/usr/bin/env node
/* global Buffer, document */
// Ikony aplikacji z jednego źródła: brand/app-icon.svg (książka z ekranem).
// Renderuje w Chromium (Playwright) i zapisuje:
//   apps/web/public: favicon.svg, icon-192.png, icon-512.png (zaokrąglone rogi),
//                    icon-maskable-512.png (pełne tło, rysunek w strefie 80%),
//                    apple-touch-icon.png 180 px (pełne tło, iOS sam zaokrągla);
//   apps/desktop/build/icon.png 1024 px (electron-builder robi z niego .ico/.icns).
// Użycie: node packages/shared-styles/brand/app-icons.mjs
import {readFileSync, writeFileSync, copyFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, '../../..');
const src = readFileSync(join(here, 'app-icon.svg'), 'utf8');
const bg = src.match(/<rect[^>]*fill="([^"]+)"/)[1];
const art = src.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/<rect[^>]*rx="112"[^>]*\/>/, '');
const full = (scale) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="${bg}"/><g transform="translate(256 256) scale(${scale}) translate(-256 -256)">${art}</g></svg>`;

const web = join(repo, 'apps/web/public');
const jobs = [
  [src, 192, true, join(web, 'icon-192.png')],
  [src, 512, true, join(web, 'icon-512.png')],
  [full(0.8), 512, false, join(web, 'icon-maskable-512.png')],
  [full(0.9), 180, false, join(web, 'apple-touch-icon.png')],
  [src, 1024, true, join(repo, 'apps/desktop/build/icon.png')],
];

const browser = await chromium.launch();
const page = await browser.newPage({deviceScaleFactor: 1});
for (const [svg, size, transparent, out] of jobs) {
  await page.setViewportSize({width: size, height: size});
  await page.setContent(`<html><body style="margin:0;background:transparent"><img style="display:block;width:${size}px;height:${size}px" src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}"></body></html>`);
  await page.waitForFunction(() => document.images[0]?.complete);
  writeFileSync(out, await page.screenshot({omitBackground: transparent}));
  console.log(`${size}px → ${out.slice(repo.length + 1)}`);
}
await browser.close();
copyFileSync(join(here, 'app-icon.svg'), join(web, 'favicon.svg'));
console.log('favicon.svg → apps/web/public');
