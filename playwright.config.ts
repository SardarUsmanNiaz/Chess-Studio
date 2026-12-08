import { defineConfig } from '@playwright/test'

const url = 'http://127.0.0.1:5173'

export default defineConfig({
  testDir: './e2e',
  workers: 1,
  timeout: 45000,
  use: { baseURL: url, channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome', viewport: { width: 1440, height: 900 } },
  webServer: { command: 'npm run dev', url, reuseExistingServer: true },
})
