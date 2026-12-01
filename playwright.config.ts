import { defineConfig } from '@playwright/test';

/**
 * Responsive checks. Runs against npm start (demo mode, no backend needed);
 * the dev server is started automatically. Uses the installed Google Chrome.
 */
export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  retries: 0,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:4200', channel: 'chrome', trace: 'retain-on-failure' },
  webServer: {
    command: 'npx ng serve --port 4200',
    url: 'http://localhost:4200',
    reuseExistingServer: true,
    timeout: 180_000,
  },
  projects: [
    { name: 'phone-360', use: { viewport: { width: 360, height: 760 }, isMobile: true, hasTouch: true } },
    { name: 'desktop-1440', use: { viewport: { width: 1440, height: 900 } } },
  ],
});
