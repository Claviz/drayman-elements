import { expect, test } from './fixtures';

// drayman-grid. Each test opens a component with a grid (src/components/grid-*.tsx) and reads it as a person sees it.

// A cell takes a short colour transition for hover. One that fades in from transparent when the grid adds it lets the
// cells under it show through, as values of scrolled-away columns showed through a pivot's row names.
test('cells the grid adds while scrolling appear with their background at once', async ({ page }) => {
    await page.goto('/grid-scroll');
    await expect(page.getByText('Row name 0', { exact: true })).toBeVisible();

    // Every frame, note each cell (row names and values) and the cells whose computed background isn't white yet.
    // Their inline background is white from the start, so only a fade shows here; the inline style and
    // elementFromPoint don't.
    await page.evaluate(() => {
        const frames = (window as any).gridFrames = { frames: 0, seen: new Set<string>(), fading: new Set<string>() };
        const look = () => {
            frames.frames++;
            for (const cell of document.querySelectorAll<HTMLElement>('drayman-grid :is(.sticky-grid-container, .virtual-grid-container) > div > .selectable')) {
                const text = cell.textContent?.trim() ?? '';
                frames.seen.add(text);
                if (getComputedStyle(cell).backgroundColor !== 'rgb(255, 255, 255)') frames.fading.add(text);
            }
            requestAnimationFrame(look);
        };
        requestAnimationFrame(look);
    });

    // Scrolled fully right, as when the overlap showed, then down a few rows at a time, waiting for each new page: its
    // last row is 29 rows below the top row.
    const box = page.locator('drayman-grid .wrapper');
    await box.evaluate(x => { x.scrollLeft = x.scrollWidth; });
    for (let step = 1; step <= 15; step++) {
        await box.evaluate((x, top) => { x.scrollTop = top; }, step * 4 * 30);
        await expect(page.getByText(`Row name ${step * 4 + 29}`, { exact: true })).toBeAttached();
        // A fading cell shows in the first frames after it appears.
        const frames = await page.evaluate(() => (window as any).gridFrames.frames);
        await expect.poll(() => page.evaluate(() => (window as any).gridFrames.frames)).toBeGreaterThan(frames + 5);
    }

    const result = await page.evaluate(() => {
        const frames = (window as any).gridFrames;
        return { frames: frames.frames, seen: [...frames.seen], fading: [...frames.fading] };
    });
    // The sampler saw the row names and values that only the last pages brought.
    expect(result.seen).toEqual(expect.arrayContaining(['Row name 89', 'Value 65.39']));
    expect(result.frames).toBeGreaterThan(30);
    expect(result.fading).toEqual([]);
});

// The grid measures its box only when the box's size changes, so a box that grows must still fill with rows.
test('a grid whose box grows shows the rows that now fit', async ({ page }) => {
    await page.goto('/grid-grows');
    await expect(page.getByText('Cell 0.0', { exact: true })).toBeVisible();
    await expect(page.getByText('Cell 28.0', { exact: true })).toHaveCount(0);

    await page.locator('.growing-box').evaluate(x => { x.style.height = '900px'; });
    await expect(page.getByText('Cell 28.0', { exact: true })).toBeVisible();
});

for (const rowsChangeWhenShown of [false, true]) {
    test(`a grid that loaded hidden says which rows it shows once it is shown, so their cells come${rowsChangeWhenShown ? ', also when the render that shows it changes its rows' : ''}`, async ({ page }) => {
        await page.goto(`/grid-hidden${rowsChangeWhenShown ? '?rowsChangeWhenShown=yes' : ''}`);
        await page.getByRole('button', { name: 'Show the grid' }).click();
        // Before, it told only onLoad, while hidden, that it showed no rows, and nothing came until a scroll.
        await expect(page.getByText('Cell 0.0', { exact: true })).toBeVisible();
        await expect(page.getByText('Cell 9.2', { exact: true })).toBeVisible();
    });
}

test('a grid given more columns shows them at once, without a scroll', async ({ page }) => {
    await page.goto('/grid-columns');
    await expect(page.getByText('Cell 0.2', { exact: true })).toBeVisible();
    await expect(page.getByText('Cell 0.5', { exact: true })).toHaveCount(0);

    await page.getByRole('button', { name: 'Six columns' }).click();
    await expect(page.getByText('Cell 0.5', { exact: true })).toBeVisible();
});
