import { defineConfig, devices } from '@playwright/test';
import { API_URL, WEB_PORT } from './e2e/env.mjs';

/**
 * Browser tests: the real web app, production build, against a real backend on
 * a throwaway database. Needs Postgres on localhost and the backend checked
 * out next to this repository (see e2e/env.mjs).
 *
 *   npm run test:e2e
 *
 * Uses the installed Google Chrome, so there is no browser to download.
 */
const outDir = 'node_modules/.cache/e2e-web';

export default defineConfig({
    testDir: './e2e',
    testMatch: '*.e2e.ts',
    outputDir: 'node_modules/.cache/e2e-results',
    workers: 1,
    timeout: 60_000,
    expect: { timeout: 15_000 },
    reporter: 'list',
    use: {
        ...devices['Desktop Chrome'],
        channel: 'chrome',
        baseURL: `http://localhost:${WEB_PORT}`,
        serviceWorkers: 'block',
        // The cookie question is already answered, except where it is the test.
        storageState: { cookies: [], origins: [{ origin: `http://localhost:${WEB_PORT}`, localStorage: [{ name: 'salePilot.analyticsConsent', value: 'no' }] }] },
        screenshot: 'only-on-failure',
        trace: 'retain-on-failure',
    },
    webServer: [
        { command: 'node e2e/backend.mjs', url: `${API_URL}/health`, timeout: 180_000, stdout: 'ignore' },
        {
            command: `npx vite build --outDir ${outDir} --emptyOutDir --logLevel warn && npx vite preview --outDir ${outDir} --port ${WEB_PORT} --strictPort`,
            url: `http://localhost:${WEB_PORT}`, timeout: 180_000, env: { VITE_API_URL: API_URL },
        },
    ],
});
