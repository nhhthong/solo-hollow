import { defineConfig } from '@playwright/test';

const PORT = 4173;
export default defineConfig({
  timeout: 180_000, // software-rendered headless Chromium runs the game well below 60 fps, and CI machines differ by 2x
  testDir: 'tests/e2e',
  fullyParallel: false,
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    viewport: { width: 1100, height: 900 },
    // Set CHROMIUM_PATH to use a Chromium that is not managed by Playwright.
    launchOptions: process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
  },
  webServer: {
    command: `node tests/e2e/server.mjs ${PORT}`,
    url: `http://127.0.0.1:${PORT}/index.html`,
    reuseExistingServer: true,
  },
});
