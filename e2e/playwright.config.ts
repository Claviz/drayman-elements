import { defineConfig, devices } from '@playwright/test';
import { port } from './drayman.config.js';

const ci = !!process.env.CI;

export default defineConfig({
    testDir: './tests',
    // The components of one page share nothing with those of another, so tests run side by side on one server.
    fullyParallel: true,
    workers: ci ? '100%' : undefined,
    forbidOnly: ci,
    retries: ci ? 2 : 0,
    // The retries show whether a test fails always or now and then; the run fails either way.
    failOnFlakyTests: ci,
    expect: { timeout: 10_000 },
    reporter: ci ? [['list'], ['github'], ['html', { open: 'never' }]] : [['list'], ['html', { open: 'never' }], ['./record.mjs']],
    use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1250, height: 825 },
        baseURL: `http://localhost:${port}`,
        actionTimeout: 10_000,
        trace: 'retain-on-failure',
        screenshot: 'only-on-failure',
    },
    webServer: {
        command: 'npx drayman-framework start',
        // An app already there may be another checkout's: the run then stops and says that the port is used.
        port,
        stdout: 'pipe',
    },
});
