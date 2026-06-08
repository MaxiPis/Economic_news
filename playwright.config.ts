import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  // Uses the installed Google Chrome, to avoid downloading another browser.
  use: { baseURL: 'http://127.0.0.1:4173', channel: 'chrome' },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1280, height: 900 } } },
    { name: 'phone', use: { viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true } },
  ],
  webServer: {
    command: 'node e2e/server.ts',
    url: 'http://127.0.0.1:4173/api/health',
    gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 },
  },
});
