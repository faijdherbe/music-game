import {defineConfig} from '@playwright/test'

const PORT = 4179

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  expect: {timeout: 20_000},
  workers: 2,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', {open: 'never'}]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}/`,
    trace: 'retain-on-failure',
    // Optional: use a browser that is already installed.
    launchOptions: {
      ...(process.env.CHROMIUM_PATH ? {executablePath: process.env.CHROMIUM_PATH} : {}),
      // A fake microphone that beeps, so recording can be tested anywhere.
      args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream']
    }
  },
  webServer: [
    {command: 'node tests/e2e/relay.mjs', port: 8787, reuseExistingServer: !process.env.CI},
    {command: `npx vite build --mode e2e && npx vite preview --mode e2e --outDir dist-e2e --port ${PORT} --strictPort`, port: PORT, reuseExistingServer: false}
  ]
})
