import { defineConfig } from '@playwright/test';

// Uses the installed Chrome by default (no browser download needed offline).
// Override with PW_CHANNEL=chromium if Playwright's own browser is installed.
// The app must already be running: npm run dev (API :4000, web :5174).
export default defineConfig({
  testDir: './tasks',
  timeout: 30_000,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://localhost:5174',
    channel: process.env.PW_CHANNEL ?? 'chrome',
    trace: 'retain-on-failure',
  },
});
