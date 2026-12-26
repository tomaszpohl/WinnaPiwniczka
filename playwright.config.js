// Ustawienia testów. Opis: CLAUDE.md, sekcja „Testy”.
'use strict';
const { defineConfig } = require('@playwright/test');

const PORT = 41737;

module.exports = defineConfig({
  testDir: 'testy',
  outputDir: 'test-results',
  reporter: 'list',
  timeout: 30_000,
  expect: { timeout: 7_000 },
  fullyParallel: true,
  workers: 4,
  retries: 0,  // test, który przechodzi dopiero za drugim razem, też jest do wyjaśnienia
  forbidOnly: true,
  use: {
    baseURL: `http://localhost:${PORT}`,
    browserName: 'chromium',
    viewport: { width: 412, height: 915 },
    hasTouch: true,
    isMobile: true,
    locale: 'pl-PL',
    timezoneId: 'Europe/Warsaw',
    serviceWorkers: 'block',  // pamięć offline sprawdza tylko 7-offline.spec.js
    launchOptions: { executablePath: process.env.PRZEGLADARKA_TESTOW || undefined },
  },
  webServer: {
    command: `node testy/serwer.js ${PORT}`,
    url: `http://localhost:${PORT}/pusta-strona-testowa`,
    reuseExistingServer: false,
  },
});
