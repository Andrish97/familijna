const {test, expect} = require('@playwright/test');
const {pathToFileURL} = require('node:url');
const path = require('node:path');
test('Pusta strona VerseOn nie łączy się z usługami', async ({page}) => {
  const calls = [];
  await page.route(/^https?:/, route => {
    calls.push(route.request().resourceType());
    return route.abort();
  });
  await page.goto(pathToFileURL(path.resolve(__dirname, '../../verseon/site/index.html')).href);
  await expect(page).toHaveTitle('VerseOn');
  await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', /noindex/);
  await expect(page.locator('body')).toBeEmpty();
  expect(calls).toEqual([]);
});
