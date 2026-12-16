const {defineConfig} = require('@playwright/test');
module.exports = defineConfig({
  testDir: './e2e',
  use: {
    trace: 'off',
    serviceWorkers: 'block',
    launchOptions: {executablePath: process.env.CHROME_BIN || undefined}
  }
});
