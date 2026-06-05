import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  // Usa el Google Chrome instalado, para no descargar otro navegador.
  use: { baseURL: 'http://127.0.0.1:4173', channel: 'chrome' },
  projects: [
    { name: 'escritorio', use: { viewport: { width: 1280, height: 900 } } },
    { name: 'telefono', use: { viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true } },
  ],
  webServer: {
    command: 'node e2e/servidor.ts',
    url: 'http://127.0.0.1:4173/api/health',
    gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 },
  },
});
