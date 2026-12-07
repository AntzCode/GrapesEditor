import { defineConfig } from '@playwright/test';

// End-to-end tests against the lab Joomla site (see docs/13). Credentials come from the environment:
//   GJSBUILDER_BASE_URL (default https://joomla54.localhost), GJSBUILDER_ADMIN_USER, GJSBUILDER_ADMIN_PASSWORD
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  workers: 1,
  // One retry, for the host rather than the code: Chrome aborts loads with net::ERR_NETWORK_CHANGED when Docker
  // adds or removes network interfaces. A test that only passes on retry is still reported, as "flaky".
  retries: 1,
  use: {
    baseURL: process.env.GJSBUILDER_BASE_URL ?? 'https://joomla54.localhost',
    ignoreHTTPSErrors: true,
    viewport: { width: 1600, height: 1000 },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  outputDir: 'test-results',
});
