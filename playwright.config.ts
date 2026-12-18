import { defineConfig, devices } from '@playwright/test';

const baseURL = 'http://127.0.0.1:4173/filefree/';
export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  workers: 2,
  forbidOnly: !!process.env.CI,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { baseURL, trace: 'retain-on-failure', locale: 'en-US' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
    { name: 'iphone-webkit', testMatch: /(?:mobile|quick|pdf-preview|pdf-export|scan|native-bridge|library|document|ocr|workflow)\.spec\.ts/, use: { ...devices['iPhone 15'] } },
  ],
  webServer: {
    command: 'npm run build && npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',
    env: { BASE_PATH: '/filefree/', SITE_URL: 'https://example.org/filefree/', VITE_GITHUB_URL: 'https://github.com/example/filefree' },
    url: baseURL,
    timeout: 120_000,
    reuseExistingServer: false,
  },
});
