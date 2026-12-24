import { expect, test as base, type Page } from '@playwright/test';

// Failed requests, error responses, console errors and uncaught exceptions of a page.
export const problemsOf = (page: Page) => {
    const problems = new Set<string>();
    // Leaving a page cancels its pending requests; those aren't problems.
    page.on('requestfailed', request => {
        if (request.failure()?.errorText !== 'net::ERR_ABORTED') problems.add(`request failed (${request.failure()?.errorText}): ${request.method()} ${request.url()}`);
    });
    page.on('response', response => {
        if (response.status() >= 400) problems.add(`${response.status()} response: ${response.request().method()} ${response.url()}`);
    });
    page.on('console', message => {
        if (message.type() === 'error') problems.add(`console error: ${message.text()}`);
    });
    page.on('pageerror', error => problems.add(`uncaught exception: ${error.message}`));
    return problems;
};

export const test = base.extend<{
    // A slow computer whose screen is at 125%: for a test that asks for it, and every second time any test is repeated
    // (--repeat-each).
    slow: boolean;
    // Page problems a test causes on purpose. Playwright reads a plain array of two as [value, options], so set it as
    // [[/first/, /second/], { scope: 'test' }].
    expectedPageProblems: RegExp[];
}>({
    slow: [async ({}, use, testInfo) => use(testInfo.repeatEachIndex % 2 === 1), { option: true }],
    expectedPageProblems: [[], { option: true }],

    deviceScaleFactor: async ({ deviceScaleFactor, slow }, use) => use(slow ? 1.25 : deviceScaleFactor),

    // A test fails when its page has problems, so a missing script or a broken element doesn't pass unnoticed.
    page: async ({ page, slow, expectedPageProblems }, use, testInfo) => {
        if (slow) await slowComputer(page);
        const all = problemsOf(page);
        await use(page);
        const problems = [...all].filter(problem => !expectedPageProblems.some(x => x.test(problem)));
        if (problems.length) {
            await testInfo.attach('page problems', { body: problems.join('\n'), contentType: 'text/plain' });
            if (testInfo.status === 'passed') expect(problems, 'Problems on the page').toEqual([]);
        }
    },
});

// Presses a button of the test app with a key that is no click, as when the data changes by itself. A click, also one with
// Enter, closes an open tooltip, but for the moment in which it opens.
export const withoutClick = (page: Page, button: string) => page.getByRole('button', { name: button }).press('n');

// Short waits take longer, as on a busy computer.
export const lateTimers = (page: Page) => page.addInitScript(() => {
    const { setTimeout } = window;
    (window as any).setTimeout = (run: () => void, wait = 0, ...rest: any[]) => setTimeout(run, wait && wait < 50 ? wait + 60 : wait, ...rest);
});

// The elements' scripts come late too, after the page is drawn.
const slowComputer = async (page: Page) => {
    await lateTimers(page);
    await page.route('**/elements/**', async route => {
        await new Promise(resolve => setTimeout(resolve, 1_500));
        await route.continue();
    });
};

export { expect };
