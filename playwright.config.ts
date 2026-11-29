import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  timeout: 90_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:4391', trace: 'off', screenshot: 'off' },
  webServer: { command: 'npx vite preview --port 4391 --strictPort', port: 4391, reuseExistingServer: false, timeout: 60_000 },
  projects: [
    { name: 'iphone-pro-max', use: { ...devices['iPhone 15 Pro Max'], browserName: 'webkit' } },
    { name: 'iphone-se', use: { ...devices['iPhone SE'], browserName: 'webkit' } },
    { name: 'iphone-landscape', use: { ...devices['iPhone 15 Pro Max landscape'], browserName: 'webkit' }, testMatch: /app\.spec/ },
    { name: 'desktop', use: { browserName: 'webkit', viewport: { width: 1440, height: 900 } } },
  ],
});
