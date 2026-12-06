import { defineConfig } from '@playwright/test';

// End-to-end tests against the lab Joomla site (see docs/13). Credentials come from the environment:
//   TRELLIS_BASE_URL (default https://joomla54.localhost), TRELLIS_ADMIN_USER, TRELLIS_ADMIN_PASSWORD
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  workers: 1,
  use: {
    baseURL: process.env.TRELLIS_BASE_URL ?? 'https://joomla54.localhost',
    ignoreHTTPSErrors: true,
    viewport: { width: 1600, height: 1000 },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  outputDir: 'test-results',
});
