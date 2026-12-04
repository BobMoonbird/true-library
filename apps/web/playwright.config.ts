import { defineConfig, devices } from '@playwright/test'

// E2E runs against the production build served under the GitHub Pages base path.
export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: 'http://127.0.0.1:4173/true-library/',
    trace: 'on-first-retry',
    // Optional: point at a locally installed Chrome when Playwright's own browser can't be downloaded.
    ...(process.env.PW_CHROME_PATH ? { launchOptions: { executablePath: process.env.PW_CHROME_PATH } } : {}),
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: 'pnpm build && pnpm preview',
    url: 'http://127.0.0.1:4173/true-library/',
    reuseExistingServer: !process.env.CI,
  },
})
