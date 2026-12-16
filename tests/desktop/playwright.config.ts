import {defineConfig} from '@playwright/test';

// Smoke aplikacji desktopowej: uruchamia zbudowany Electron (apps/desktop/dist) przez Playwright.
export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.ts',
  outputDir: '../test-results/desktop',
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  workers: 1,
});
