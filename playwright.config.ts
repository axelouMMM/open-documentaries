import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  reporter: 'list',
  use: { baseURL: 'http://localhost:4321/open-documentaries/' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'npm run build:demo && npm run preview -- --port 4321',
    url: 'http://localhost:4321/open-documentaries/',
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
