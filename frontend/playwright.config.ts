import { defineConfig } from '@playwright/test';
const port = Number(process.env.CUSTERRA_TEST_PORT ?? 3000);
export default defineConfig({ testDir: './e2e', workers: 1, use: { baseURL: `http://127.0.0.1:${port}`, channel: process.env.PLAYWRIGHT_CHANNEL || undefined },
  webServer: { command: `npm run start -- --hostname 127.0.0.1 --port ${port}`, url: `http://127.0.0.1:${port}`, reuseExistingServer: process.env.CUSTERRA_REUSE_TEST_SERVER === 'true' },
});
