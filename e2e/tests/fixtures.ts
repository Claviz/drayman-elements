import { expect, test as base } from '@playwright/test';

export const test = base.extend<{
    // Page problems a test causes on purpose. Playwright reads a plain array of two as [value, options], so set it as
    // [[/first/, /second/], { scope: 'test' }].
    expectedPageProblems: RegExp[];
}>({
    expectedPageProblems: [[], { option: true }],

    // A test fails when its page has failed requests, error responses, console errors or uncaught exceptions, so a
    // missing script or a broken element doesn't pass unnoticed.
    page: async ({ page, expectedPageProblems }, use, testInfo) => {
        const problems: string[] = [];
        const add = (problem: string) => {
            if (!expectedPageProblems.some(x => x.test(problem))) problems.push(problem);
        };
        // Leaving a page cancels its pending requests; those aren't problems.
        page.on('requestfailed', request => {
            if (request.failure()?.errorText !== 'net::ERR_ABORTED') add(`request failed (${request.failure()?.errorText}): ${request.method()} ${request.url()}`);
        });
        page.on('response', response => {
            if (response.status() >= 400) add(`${response.status()} response: ${response.request().method()} ${response.url()}`);
        });
        page.on('console', message => {
            if (message.type() === 'error') add(`console error: ${message.text()}`);
        });
        page.on('pageerror', error => add(`uncaught exception: ${error.message}`));
        await use(page);
        if (problems.length) {
            await testInfo.attach('page problems', { body: problems.join('\n'), contentType: 'text/plain' });
            if (testInfo.status === testInfo.expectedStatus) expect(problems, 'Problems on the page').toEqual([]);
        }
    },
});

export { expect };
