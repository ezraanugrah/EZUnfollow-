import { defineConfig, devices } from '@playwright/test';

/**
 * Tes e2e berjalan terhadap BUILD PRODUKSI (`vite preview`), sehingga meta CSP
 * `connect-src 'none'` ikut teruji. Port khusus agar tidak memakai server lain.
 */
const PORT = 4193;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const RESPONSIVE = /responsive\.spec\.ts$/;

/**
 * `E2E_CHANNEL=chrome npm run test:e2e` memakai Google Chrome yang sudah
 * terpasang, tanpa mengunduh browser Playwright. Proyek WebKit dilewati pada
 * mode ini karena WebKit hanya tersedia lewat `npx playwright install webkit`.
 */
const channel = process.env.E2E_CHANNEL || undefined;

export default defineConfig({
  testDir: './tests/e2e',
  outputDir: './test-results',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  timeout: 30_000,
  expect: { timeout: 7_000 },
  use: {
    baseURL: BASE_URL,
    locale: 'id-ID',
    timezoneId: 'Asia/Jakarta',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel, viewport: { width: 1280, height: 800 } } },
    {
      name: 'tablet',
      testMatch: RESPONSIVE,
      use: { ...devices['Desktop Chrome'], channel, viewport: { width: 768, height: 1024 }, hasTouch: true },
    },
    {
      name: 'mobile',
      testMatch: RESPONSIVE,
      use: { ...devices['Pixel 7'], channel, viewport: { width: 375, height: 812 } },
    },
    // Mesin kedua: memastikan impor, IndexedDB, dan tata letak juga benar di WebKit (Safari).
    ...(channel
      ? []
      : [{ name: 'webkit', testMatch: /(import|responsive)\.spec\.ts$/, use: { ...devices['Desktop Safari'] } }]),
  ],
  webServer: {
    command: `npm run build && npx vite preview --port ${PORT} --strictPort --host 127.0.0.1`,
    url: BASE_URL,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
