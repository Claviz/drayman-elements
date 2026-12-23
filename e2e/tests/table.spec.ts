import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

// drayman-table. Each test opens a component with a table (src/components/table-*.tsx) and reads it as a person sees it.

// The table fits its rows to a new height in the frame after it sees it: two frames on, that is done.
const twoFrames = (page: Page) => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));

// Whether what read() returns changes within ms: a window to see that something that used to repeat no longer does.
const changesWithin = <T>(read: () => Promise<T>, ms: number, now: T) =>
    expect.poll(read, { timeout: ms }).not.toEqual(now).then(() => true, () => false);

const shownNames = (page: Page) => page.locator('drayman-table tr.mat-row td.cdk-column-name').allTextContents()
    .then(names => names.map(name => name.trim()));

test('a table that fits its page size shows as many rows as its height holds, and no pager once every row fits', async ({ page }) => {
    await page.goto('/table-fits-page');
    // Before, a page had 5 rows, the first of the page sizes, however tall the table was.
    await expect.poll(() => page.locator('drayman-table tr.mat-row').count()).toBeGreaterThan(8);
    // The rows fill the table: no scrollbar, and less than a row's room left under them.
    const body = page.locator('drayman-table .table-body');
    await expect.poll(() => body.evaluate(x => {
        const row = x.querySelector('tr.mat-row')!.getBoundingClientRect().height;
        const left = x.clientHeight - x.querySelector('table')!.offsetHeight;
        return x.scrollHeight <= x.clientHeight && left < row;
    })).toBe(true);
    // The size follows the height, so there is no size to pick.
    await expect(page.getByText('Items per page')).toBeHidden();

    await page.getByRole('button', { name: 'Keep six rows' }).click();
    await expect.poll(() => shownNames(page)).toEqual(['Row 0', 'Row 1', 'Row 2', 'Row 3', 'Row 4', 'Row 5']);
    await expect(page.getByLabel('Table paginator')).toBeHidden();
});

test('rows that miss the table\'s height by a few pixels fit it without a scrollbar', async ({ page }) => {
    await page.goto('/table-short-box');
    await expect(page.getByText('Row 4', { exact: true })).toBeVisible();
    const body = page.locator('drayman-table .table-body');
    // A few pixels short of what the header and rows take at their usual padding.
    const needed = await body.evaluate(x => x.querySelector('table')!.offsetHeight);
    await page.locator('.short-box').evaluate((x, height) => { x.style.height = `${height}px`; }, needed - 12);
    await expect.poll(() => body.evaluate(x => x.scrollHeight - x.clientHeight)).toBeLessThanOrEqual(0);
    // Rows far too many for the height still scroll.
    await page.locator('.short-box').evaluate(x => { x.style.height = '80px'; });
    await expect.poll(() => body.evaluate(x => x.scrollHeight - x.clientHeight)).toBeGreaterThan(0);
});

test('rows that miss the table\'s height by more than a little, or have a height of their own, scroll instead', async ({ page }) => {
    await page.goto('/table-tall-rows');
    const rowHeights = (table: string) => page.locator(`.${table} tr.mat-row`).evaluateAll(rows => rows.map(x => (x as HTMLElement).offsetHeight));
    const body = (table: string) => page.locator(`.${table} .table-body`);
    await expect(page.locator('.tall tr.mat-row')).toHaveCount(5);
    const usual = (await rowHeights('many'))[0];
    // Ten rows need 150px more than the place has: before, every row gave up a third of its height.
    await body('many').evaluate((x, height) => { (x.closest('.many') as HTMLElement).style.height = `${height}px`; },
        await body('many').evaluate(x => x.querySelector('table')!.offsetHeight - 150));
    await twoFrames(page);
    expect(await body('many').evaluate(x => x.scrollHeight - x.clientHeight)).toBeGreaterThan(0);
    expect(await rowHeights('many')).toEqual(Array(10).fill(usual));
    // Rows a screen made 70px high stay so when the place is a few pixels short.
    await body('tall').evaluate(x => { (x.closest('.tall') as HTMLElement).style.height = `${x.querySelector('table')!.offsetHeight - 10}px`; });
    await twoFrames(page);
    expect(await body('tall').evaluate(x => x.scrollHeight - x.clientHeight)).toBeGreaterThan(0);
    expect(await rowHeights('tall')).toEqual(Array(5).fill(70));
});

test('a right-aligned column has its heading on the right, and a text cell with lines shows no more of them', async ({ page }) => {
    await page.goto('/table-headings');
    // Before, the heading stayed on the left of its column above numbers on the right.
    for (const name of ['Amount', 'Total']) {
        const heading = page.locator(`drayman-table th.cdk-column-${name.toLowerCase()}`);
        await expect(heading).toBeVisible();
        const [cell, label] = await Promise.all([heading.boundingBox(), heading.getByText(name).boundingBox()]);
        expect(label!.x + label!.width / 2).toBeGreaterThan(cell!.x + cell!.width / 2);
    }

    const note = page.locator('drayman-table td.cdk-column-note');
    const lineHeight = await note.evaluate(x => parseFloat(getComputedStyle(x).lineHeight) || 20);
    const text = await note.locator('span').first().boundingBox();
    expect(text!.height).toBeLessThanOrEqual(lineHeight * 2 + 2);
});

test('a click on a row reaches the component at once when the table has no double-click to wait for', async ({ page }) => {
    await page.goto('/table-row-clicks');
    await expect(page.getByText('Row 2', { exact: true })).toBeVisible();
    // Two rows clicked one right after the other: before, the table took the two clicks for a double click and the
    // component heard of neither.
    await page.locator('drayman-table td.cdk-column-name').evaluateAll((cells: HTMLElement[]) => { cells[0].click(); cells[2].click(); });
    // The two calls run side by side, so either may be first.
    await expect(page.getByText(/^Clicked: (0, 2|2, 0)$/)).toBeVisible();
    // A click alone reaches it without waiting for a second one (the table waited 400 ms for one).
    // Timed to the event leaving the browser, so the server's speed doesn't count.
    const sent = page.waitForRequest(request => request.url().includes('/api/componentEvent'));
    const clickedAt = await page.locator('drayman-table td.cdk-column-name').nth(1).evaluate((x: HTMLElement) => { x.click(); return Date.now(); });
    expect((await sent).timing().startTime - clickedAt).toBeLessThan(400);
    await expect(page.getByText(/^Clicked: (0, 2|2, 0), 1$/)).toBeVisible();
    // A double-click out of habit is one click, not two.
    await page.getByText('Row 0', { exact: true }).dblclick();
    await expect(page.getByText(/^Clicked: (0, 2|2, 0), 1, 0$/)).toBeVisible();
    await page.getByText('Row 1', { exact: true }).click();
    await expect(page.getByText(/^Clicked: (0, 2|2, 0), 1, 0, 1$/)).toBeVisible();
});

test('only the rows a click does something on show a hand', async ({ page }) => {
    await page.goto('/table-clickable-rows');
    const cursor = (table: string, row: number) => page.locator(`.${table} tr.mat-row`).nth(row).evaluate(x => getComputedStyle(x).cursor);
    await expect.poll(() => cursor('clickable', 0)).toBe('pointer');
    expect(await cursor('clickable', 1)).not.toBe('pointer');
    expect(await cursor('plain', 0)).not.toBe('pointer');
    // A click beside the checkbox or the drag handle does nothing.
    const cellCursor = (column: string) => page.locator(`.handles td.cdk-column-${column}`).first().evaluate(x => getComputedStyle(x).cursor);
    expect(await cellCursor('name')).toBe('pointer');
    expect(await cellCursor('__select__')).toBe('default');
    expect(await cellCursor('__drag_handle__')).toBe('default');
});

test('a click or a double-click on a row that is not clickable reaches no component, and a button in it still does', async ({ page }) => {
    await page.goto('/table-clickable-clicks');
    const cell = (table: string, row: number) => page.locator(`.${table} td.cdk-column-name`).nth(row);
    const said = (table: string) => page.locator(`.${table} .said`);
    // Each row that isn't clickable is clicked before one that is, so a click it sent would come first.
    for (const [row, all] of [[1, ''], [0, 'click 0'], [3, 'click 0'], [4, 'click 0'], [2, 'click 0, click 2'], [5, 'click 0, click 2, click 5']] as const) {
        await cell('single', row).click();
        await expect(said('single')).toHaveText(all);
    }
    await page.locator('.single td.cdk-column-act button').nth(1).click();
    await expect(said('single')).toHaveText('click 0, click 2, click 5, button 1');

    await cell('double', 1).dblclick();
    await cell('double', 0).dblclick();
    await expect(said('double')).toHaveText('double-click 0');
    // With a double-click to wait for, a click is sent 400 ms after it.
    await cell('double', 3).click();
    await cell('double', 2).click();
    await expect(said('double')).toHaveText('double-click 0, click 2');
});

test('using a button or a field in a clickable row is no click on the row', async ({ page }) => {
    await page.goto('/table-field-clicks');
    const said = page.locator('.said');
    const cell = (field: string) => page.locator(`td.cdk-column-${field}`);
    await expect(cell('name')).toBeVisible();
    for (const [field, control] of [['act', 'button'], ['off', 'button'], ['paid', '.mat-checkbox-inner-container'], ['note', 'input'], ['amount', 'input'], ['size', '.mat-select-trigger'], ['day', 'input'], ['time', 'input'], ['file', 'drayman-file-uploader-internal']]) {
        // Anything a field opens (a list, a calendar) is closed again; a disabled button is clicked too.
        await cell(field).locator(control).first().click({ force: true });
        await page.keyboard.press('Escape');
    }
    // Sent after the others, so a click one of them sent would be named before it.
    await cell('name').click();
    await expect(said).toHaveText('paid, name');
    // On a control itself, no hand promises a click on the row.
    for (const field of ['act', 'paid', 'note']) {
        expect(await cell(field).locator('> *').evaluate(control => getComputedStyle(control).cursor), field).toBe('default');
    }
});

test('two quick clicks on different rows are two clicks, not a double-click', async ({ page }) => {
    await page.goto('/table-clickable-clicks');
    await expect(page.locator('.double td.cdk-column-name').first()).toBeVisible();
    await page.locator('.double td.cdk-column-name').evaluateAll((cells: HTMLElement[]) => { cells[0].click(); cells[2].click(); });
    await expect(page.locator('.double .said')).toHaveText('click 0, click 2');
});

test('a disabled text field in a cell can\'t be typed in', async ({ page }) => {
    await page.goto('/table-disabled-field');
    const field = (row: number) => page.locator('drayman-table td.cdk-column-note input').nth(row);
    await expect(field(0)).toBeEnabled();
    await expect(field(1)).toBeDisabled();
});

test('a toolbar shows none of the items or buttons that were taken away', async ({ page }) => {
    await page.goto('/table-toolbar-emptied');
    const item = page.locator('drayman-table').getByRole('button', { name: 'Archive all' });
    const button = page.locator('drayman-table').getByRole('button', { name: 'Pay all' });
    await expect(button).toBeVisible();
    await item.click();
    await expect(page.getByText('Archived', { exact: true })).toBeVisible();
    await expect(item).toHaveCount(0);
    // Its items now hold only a button that waits for a selected row.
    await expect(button).toHaveCount(0);
});

test('a table\'s cells and pinned columns take the padding and background it is given', async ({ page }) => {
    await page.goto('/table-padding');
    const padding = (column: string) => page.locator(`drayman-table tr.mat-row td.cdk-column-${column}`)
        .evaluate(x => [getComputedStyle(x).paddingLeft, getComputedStyle(x).paddingRight]);
    await expect.poll(() => padding('name')).toEqual(['24px', '12px']);
    expect(await padding('a')).toEqual(['12px', '12px']);
    expect(await padding('b')).toEqual(['12px', '24px']);
    // The pinned column covers the columns that scroll under it.
    expect(await page.locator('drayman-table tr.mat-row td.cdk-column-name').evaluate(x => getComputedStyle(x).backgroundColor))
        .toBe('rgb(250, 240, 230)');
});

test('a search on a later page shows what it finds from the first page', async ({ page }) => {
    await page.goto('/table-search');
    await page.getByLabel('Table paginator').getByRole('button', { name: 'Last page' }).click();
    await expect.poll(() => shownNames(page)).toEqual(['Row 25', 'Row 26', 'Row 27', 'Row 28', 'Row 29']);
    await page.getByLabel('Search field input').first().fill('Row 1');
    // Before, the last page stayed open, and the 11 rows found have none there.
    await expect.poll(() => shownNames(page)).toEqual(['Row 1', 'Row 10', 'Row 11', 'Row 12', 'Row 13']);
});

test('a column sorts numbers by size and words in natural order, with rows that lack a value last', async ({ page }) => {
    await page.goto('/table-sort');
    const sortBy = (label: string) => page.locator('drayman-table th').filter({ hasText: label }).locator('.mat-sort-header-container').click();
    await expect(page.getByText('No amount', { exact: true })).toBeVisible();

    // Before, a row without the column stopped the sort with an error, and "1000" came before "20".
    await sortBy('Amount');
    await expect.poll(() => shownNames(page)).toEqual(['Item 1', 'Item 2', 'Item 10', 'No amount']);
    await sortBy('Amount');
    await expect.poll(() => shownNames(page)).toEqual(['Item 10', 'Item 2', 'Item 1', 'No amount']);
    // Cleared, the rows are as given again.
    await sortBy('Amount');
    await expect.poll(() => shownNames(page)).toEqual(['Item 10', 'Item 2', 'No amount', 'Item 1']);

    await sortBy('Name');
    await expect.poll(() => shownNames(page)).toEqual(['Item 1', 'Item 2', 'Item 10', 'No amount']);
});

test('the header of selected rows is in the theme\'s colours', async ({ page }) => {
    await page.goto('/table-selection-colours');
    // A theme of colours no default has, so the header can only show them by reading the theme.
    await page.locator('drayman-table').evaluate(x => {
        x.style.setProperty('--text-color', 'rgb(1, 2, 3)');
        x.style.setProperty('--hover-color', 'rgb(4, 5, 6)');
    });
    await page.locator('drayman-table tr.mat-row mat-checkbox').first().click();
    const header = page.locator('drayman-table .table-header-selection-active');
    await expect(header).toBeVisible();
    // Before, it was pink with magenta words, whatever the theme.
    await expect(header).toHaveCSS('color', 'rgb(1, 2, 3)');
    await expect(header).toHaveCSS('background-color', 'rgb(4, 5, 6)');
});

test('toolbar text shows its markup but runs no script', async ({ page }) => {
    await page.goto('/table-toolbar-markup');
    await expect(page.locator('drayman-table b', { hasText: 'Shown in bold' })).toBeVisible();
    // Once the image has loaded (its address answers with no picture), its error handler would have run.
    await expect.poll(() => page.locator('drayman-table img').evaluate(x => (x as HTMLImageElement).complete)).toBe(true);
    expect(await page.evaluate(() => document.body.dataset.ran)).toBeUndefined();
});

test('a page size the server answers with another is not asked for again', async ({ page }) => {
    await page.goto('/table-server-page-size');
    // It asks for the rows that fit (more than 8), and once more when the answer is a new size.
    await expect(page.locator('.asked')).toHaveText(/^Asked: (\d+), \1$/);
    const asked = await page.locator('.asked').textContent();
    expect(Number(asked!.split(': ')[1].split(',')[0])).toBeGreaterThan(8);
    await expect(page.locator('drayman-table tr.mat-row')).toHaveCount(8);
    // Before, each answer of 8 rows brought the same question again, about every second.
    expect(await changesWithin(() => page.locator('.asked').textContent(), 2500, asked)).toBe(false);
});

test('a server that goes back to its own page size is asked for the size that fits again', async ({ page }) => {
    await page.goto('/table-server-size-reset');
    await expect(page.locator('.asked')).toHaveText(/^Asked: \d+$/);
    const fitting = Number((await page.locator('.asked').textContent())!.split(': ')[1]);
    await expect(page.locator('drayman-table tr.mat-row')).toHaveCount(fitting);
    // Before, the size it had asked for once was never asked for again, and 25 rows scrolled.
    await page.getByRole('button', { name: 'Back to 25' }).click();
    await expect(page.locator('.asked')).toHaveText(`Asked: ${fitting}, ${fitting}`);
    await expect(page.locator('drayman-table tr.mat-row')).toHaveCount(fitting);
});

test('a live change to a row that set a fitted page\'s size keeps the size when the table has more than text', async ({ page }) => {
    await page.goto('/table-live-change');
    await expect(page.locator('drayman-table tr.mat-row')).toHaveCount(11);
    // Room for another usual row is left: only the cap that row 11 set keeps pages at eleven.
    expect(await page.locator('drayman-table .table-body').evaluate(x =>
        x.clientHeight - x.querySelector('table')!.offsetHeight >= x.querySelector<HTMLElement>('tr.mat-row')!.offsetHeight)).toBe(true);
    // The most rows a page shows from here on.
    await page.evaluate(() => {
        (window as any).mostRows = 11;
        new MutationObserver(() => {
            (window as any).mostRows = Math.max((window as any).mostRows, document.querySelectorAll('drayman-table tr.mat-row').length);
        }).observe(document.querySelector('drayman-table')!, { childList: true, subtree: true });
    });
    const mostRows = () => page.evaluate(() => (window as any).mostRows as number);
    for (let update = 1; update <= 3; update++) {
        await page.getByRole('button', { name: 'Update' }).click();
    }
    // Before, each change to row 11 lifted the cap, showed twelve rows and took them back.
    expect(await changesWithin(mostRows, 2000, 11)).toBe(false);
    await expect(page.locator('drayman-table tr.mat-row')).toHaveCount(11);
});

test('a row that a click does nothing on stays so on any page and in any order', async ({ page }) => {
    await page.goto('/table-clickable-pages');
    const cursor = (name: string) => page.locator('drayman-table tr.mat-row').filter({ has: page.getByText(name, { exact: true }) })
        .evaluate(x => getComputedStyle(x).cursor);
    // Row 11 is on page 3 at the page's second place: before, it took the second row's hand.
    await page.getByLabel('Table paginator').getByRole('button', { name: 'Last page' }).click();
    await expect(page.getByText('Row 11', { exact: true })).toBeVisible();
    expect(await cursor('Row 11')).toBe('auto');
    expect(await cursor('Row 10')).toBe('pointer');
    // Sorted with the largest first, row 11 is first on page 1.
    await page.getByLabel('Table paginator').getByRole('button', { name: 'First page' }).click();
    await page.locator('drayman-table th').filter({ hasText: 'Amount' }).locator('.mat-sort-header-container').click();
    await page.locator('drayman-table th').filter({ hasText: 'Amount' }).locator('.mat-sort-header-container').click();
    await expect.poll(() => shownNames(page)).toEqual(['Row 11', 'Row 10', 'Row 9', 'Row 8', 'Row 7']);
    expect(await cursor('Row 11')).toBe('auto');
    expect(await cursor('Row 10')).toBe('pointer');
});

test('select all selects the page\'s rows and keeps those of other pages', async ({ page }) => {
    await page.goto('/table-select-all');
    const selectAll = page.locator('drayman-table th mat-checkbox');
    await selectAll.click();
    await expect(page.getByText('5 row(s) selected')).toBeVisible();
    await page.getByLabel('Table paginator').getByRole('button', { name: 'Next page' }).click();
    await expect.poll(() => shownNames(page)).toEqual(['Row 5', 'Row 6', 'Row 7', 'Row 8', 'Row 9']);
    // Before, five selected anywhere counted as all of this page, and the click cleared them.
    await expect(selectAll).not.toHaveClass(/mat-checkbox-checked/);
    await selectAll.click();
    await expect(page.getByText('10 row(s) selected')).toBeVisible();
    await selectAll.click();
    await expect(page.getByText('5 row(s) selected')).toBeVisible();
});

test('a cell event names its row by the row\'s place in data on any page and in any search', async ({ page }) => {
    await page.goto('/table-row-index');
    // Scripts look the row up in their data by rowIndex: before, it was the row's place on the page, so a click on
    // page 2 or in a search named another row.
    await page.getByLabel('Table paginator').getByRole('button', { name: 'Next page' }).click();
    await expect.poll(() => shownNames(page)).toEqual(['Row 5', 'Row 6', 'Row 7', 'Row 8', 'Row 9']);
    await page.getByText('Row 7', { exact: true }).click();
    await expect(page.getByText('Clicked: Row 7')).toBeVisible();
    // A cell's button names its row the same way.
    await page.locator('drayman-table tr.mat-row').filter({ has: page.getByText('Row 8', { exact: true }) }).getByRole('button', { name: 'Open' }).click();
    await expect(page.getByText('Opened: Row 8')).toBeVisible();
    await page.getByLabel('Search field input').first().fill('Row 1');
    await expect.poll(() => shownNames(page)).toEqual(['Row 1', 'Row 10', 'Row 11']);
    await page.getByText('Row 11', { exact: true }).click();
    await expect(page.getByText('Clicked: Row 11')).toBeVisible();
});

test.describe('dragging rows', () => {
    // Angular CDK's drag, as in 1.95.2, logs this on every mouse move while a row is dragged; the drag itself works.
    test.use({ expectedPageProblems: [[/Unable to preventDefault inside passive event listener/], { scope: 'test' }] });

    test('a dragged row keeps naming its place in data when the component leaves its rows as they are', async ({ page }) => {
        await page.goto('/table-row-drag');
        await expect.poll(() => shownNames(page)).toEqual(['Row 0', 'Row 1', 'Row 2']);
        const handle = (name: string) => page.locator('drayman-table tr.mat-row').filter({ has: page.getByText(name, { exact: true }) })
            .locator('td').first();
        const from = (await handle('Row 2').boundingBox())!;
        const to = (await handle('Row 0').boundingBox())!;
        await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
        await page.mouse.down();
        await page.mouse.move(to.x + to.width / 2, to.y + 2, { steps: 12 });
        await page.mouse.up();
        // Before, the cells kept showing the rows in their old order until the component sent its rows again.
        await expect.poll(() => shownNames(page)).toEqual(['Row 2', 'Row 0', 'Row 1']);
        // The moved row is still Row 2 in the component's rows, not the first.
        await page.getByText('Row 2', { exact: true }).click();
        await expect(page.getByText('Clicked: Row 2 as Row 2')).toBeVisible();
    });
});

test('a toolbar button names each selected row by its place in data, whichever page it was selected on', async ({ page }) => {
    await page.goto('/table-toolbar-selection');
    const box = (name: string) => page.locator('drayman-table tr.mat-row')
        .filter({ has: page.getByText(name, { exact: true }) }).locator('mat-checkbox');
    await box('Row 1').click();
    await page.getByLabel('Table paginator').getByRole('button', { name: 'Next page' }).click();
    await expect.poll(() => shownNames(page)).toEqual(['Row 5', 'Row 6', 'Row 7', 'Row 8', 'Row 9']);
    await box('Row 6').click();
    await expect(page.getByText('2 row(s) selected')).toBeVisible();
    // Before, Row 6 came as 1 (its place on the page) and Row 1, selected on another page, as -1.
    await page.getByRole('button', { name: 'Delete selected' }).click();
    await expect(page.getByText('Chosen: Row 1, Row 6')).toBeVisible();
});

test('a table that pages itself shows the next page when it also tells the component of it', async ({ page }) => {
    await page.goto('/table-own-pages');
    await expect.poll(() => shownNames(page)).toEqual(['Row 0', 'Row 1', 'Row 2', 'Row 3', 'Row 4']);
    await page.getByLabel('Table paginator').getByRole('button', { name: 'Next page' }).click();
    // Before, a handler that changed nothing left the first page's rows under "6 – 10 of 12".
    await expect.poll(() => shownNames(page)).toEqual(['Row 5', 'Row 6', 'Row 7', 'Row 8', 'Row 9']);
});

test('a server that takes the page size without sending it back pages by that size', async ({ page }) => {
    await page.goto('/table-server-size-unsaid');
    await expect.poll(() => page.locator('drayman-table tr.mat-row').count()).toBeGreaterThan(5);
    const fitting = await page.locator('drayman-table tr.mat-row').count();
    const range = page.locator('.mat-paginator-range-label');
    // Before, the pager said 5 a page under the fitted rows, and its next page had 5.
    await expect(range).toHaveText(`1 – ${fitting} of 40`);
    await page.getByLabel('Table paginator').getByRole('button', { name: 'Next page' }).click();
    await expect(range).toHaveText(`${fitting + 1} – ${2 * fitting} of 40`);
    // The server's second page, by the fitted size.
    await expect.poll(() => shownNames(page)).toEqual(Array.from({ length: fitting }, (_, i) => `Row ${fitting + i}`));
});

test('page sizes the server answers out of order end with the size that fits', async ({ page }) => {
    await page.goto('/table-slow-answers');
    const shown = page.locator('drayman-table tr.mat-row');
    await expect.poll(() => shown.count()).toBeGreaterThan(5);
    const asked = () => page.locator('.asked').textContent().then(text => text!.split(': ')[1].split(', '));
    await page.getByRole('button', { name: 'Answer the next one slowly' }).click();
    // Shorter: the size for 500px is answered slowly; then shorter still, answered at once, before it.
    await page.locator('.box').evaluate(x => { x.style.height = '500px'; });
    await expect.poll(async () => (await asked()).length).toBe(2);
    await page.locator('.box').evaluate(x => { x.style.height = '400px'; });
    await expect.poll(async () => (await asked()).length).toBe(3);
    const fitting = Number((await asked())[2]);
    // Before, the slow answer's longer page stayed and scrolled.
    await expect.poll(async () => (await asked()).length, { timeout: 10_000 }).toBe(4);
    await expect(shown).toHaveCount(fitting);
    const body = page.locator('drayman-table .table-body');
    expect(await body.evaluate(x => x.scrollHeight <= x.clientHeight)).toBe(true);
});
