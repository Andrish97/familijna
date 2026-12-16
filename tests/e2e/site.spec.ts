import {test, expect} from '@playwright/test';
import {pathToFileURL} from 'node:url';
import path from 'node:path';

test('Pusta strona VerseOn nie łączy się z usługami', async ({page}) => {
  const calls: string[] = [];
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
