import {test} from '@playwright/test';
import {DEVICES, LANGS, SCENES} from './scenes';

// Wybór scen, języków i urządzeń z run.mjs przez zmienne środowiska.
const pick = (env: string | undefined, all: readonly string[]) => (env ? env.split(',').filter(x => all.includes(x)) : [...all]);
const scenes = SCENES.filter(s => pick(process.env.SCREENS_SCENES, SCENES.map(x => x.id)).includes(s.id));
const langs = pick(process.env.SCREENS_LANGS, LANGS);
const devices = pick(process.env.SCREENS_DEVICES, Object.keys(DEVICES)) as (keyof typeof DEVICES)[];
const out = process.env.SCREENS_OUT || 'tests/screens/out';

for (const scene of scenes) {
  for (const device of devices) {
    test.describe(`${scene.id} ${device}`, () => {
      test.use({...DEVICES[device], locale: 'pl-PL', timezoneId: 'Europe/Warsaw', colorScheme: 'dark'});
      for (const lang of langs) {
        test(lang, async ({page}) => {
          await page.route(url => !['127.0.0.1', 'localhost'].includes(url.hostname), route => route.abort());
          await scene.before?.(page);
          if (scene.session) await page.addInitScript(() => localStorage.setItem('verseon.session', JSON.stringify({access_token: 'at', refresh_token: 'rt', expires_at: 4102444800})));
          await page.goto(scene.path + (scene.path.includes('?') ? '&' : '?') + `lang=${lang}`);
          await page.locator('.brand').waitFor();
          await scene.prepare?.(page);
          await page.evaluate(() => document.fonts.ready);
          await page.screenshot({path: `${out}/${scene.id}/${lang}-${device}.png`, fullPage: true, animations: 'disabled'});
        });
      }
    });
  }
}
