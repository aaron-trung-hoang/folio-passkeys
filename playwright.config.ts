import { defineConfig } from '@playwright/test'
const baseURL = 'http://localhost:5198'
export default defineConfig({
  testDir: './tests',
  use: { baseURL, channel: 'chrome' },
  webServer: { command: 'npm run dev', env: { PORT: '5198' }, url: baseURL, timeout: 30_000 },
})
