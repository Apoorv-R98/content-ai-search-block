import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './test',
  testMatch: '**/*.spec.mjs',
  workers: 2,
  use: { browserName: 'chromium', baseURL: 'http://127.0.0.1:4173', viewport: { width: 1280, height: 900 } },
  webServer: {
    command: 'node test/server.mjs',
    url: 'http://127.0.0.1:4173/test/fixtures/block.html',
    reuseExistingServer: false,
  },
});
