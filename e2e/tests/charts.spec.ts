import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';

// drayman-ngx-charts. Each test opens a component with a few charts (src/components/chart-*.tsx), each in a box of its
// own to find it by, and reads them as a person sees them.

const texts = (chart: Locator) => chart.locator('svg text').allTextContents().then(all => all.map(x => x.trim()));
const tooltip = (page: Page) => page.locator('.ngx-charts-tooltip-content');

// How far what a chart draws reaches past its box, to the right and below.
const spill = (box: Locator) => box.evaluate(x => {
    const place = x.getBoundingClientRect();
    const drawn = [...x.querySelectorAll('svg, .chart-legend, .advanced-pie-legend-wrapper')].map(y => y.getBoundingClientRect());
    return Math.round(Math.max(0, ...drawn.flatMap(y => [y.right - place.right, y.bottom - place.bottom])));
});

test('a chart shows its tooltips after another chart on the page is gone', async ({ page }) => {
    await page.goto('/chart-tooltips');
    await expect(page.locator('.second path.bar')).toHaveCount(3);
    await page.getByRole('button', { name: 'Remove the second chart' }).click();
    await expect(page.locator('.second')).toBeHidden();
    // Before, every chart's tooltips were drawn in the newest chart and went away with it.
    await page.locator('.first path.bar').nth(1).hover();
    await expect(tooltip(page)).toHaveText(/Beta\s*3/);
});

test('a tooltip shows a name with HTML in it as text', async ({ page }) => {
    await page.goto('/chart-tooltip-html');
    for (const [mark, name] of [['.slices path.arc', 'Alpha'], ['.heat .cell', 'Mon']]) {
        await page.locator(mark).first().hover();
        await expect(tooltip(page).filter({ hasText: `<b class="injected">${name}</b>` })).toBeVisible();
        await expect(page.locator('.injected')).toHaveCount(0);
    }
});

test('a chart in a place without a height is 300 pixels high and stays so when the window changes', async ({ page }) => {
    await page.goto('/chart-height');
    const chart = page.locator('drayman-ngx-charts');
    const height = () => chart.locator('svg').evaluate(x => x.getBoundingClientRect().height);
    const width = () => chart.locator('svg').evaluate(x => x.getBoundingClientRect().width);
    await expect(chart.locator('path.bar')).toHaveCount(3);
    await expect.poll(height).toBe(300);
    // Before, each change made it higher: it measured a parent that the chart itself had stretched.
    const window = page.viewportSize()!;
    for (const less of [40, 80, 120]) {
        await page.setViewportSize({ width: window.width - less, height: window.height });
        // The chart is drawn again at its new width.
        await expect.poll(width).toBe((window.width - less) / 2);
        expect(await height()).toBe(300);
    }
    expect((await chart.boundingBox())!.height).toBe(300);
});

test('a chart is drawn in a place as wide as its content, and is no wider than a place that is narrower', async ({ page }) => {
    await page.goto('/chart-width');
    const widths = (box: string) => page.locator(`.${box} svg.ngx-charts`).evaluateAll(all => all.map(x => x.getBoundingClientRect().width));
    for (const box of ['row', 'centred', 'inline']) {
        await expect.poll(() => widths(box), box).toEqual([400]);
    }
    await expect.poll(() => widths('narrow')).toEqual([150, 150]);
});

test('a chart fits its box with its legend, which scrolls when it has many names', async ({ page }) => {
    await page.goto('/chart-legend-fit');
    for (const box of ['slices', 'bars', 'heat', 'advanced', 'many']) {
        await expect(page.locator(`.${box} svg`).first()).toBeVisible();
        // Before, a legend below hung up to 55 pixels out of the box.
        await expect.poll(() => spill(page.locator(`.${box}`)), box).toBe(0);
    }
    // Every name can be reached, and the plot keeps most of the box.
    const last = page.locator('.many .legend-label', { hasText: 'Product 39' });
    await last.scrollIntoViewIfNeeded();
    await expect(last).toBeInViewport();
    expect((await page.locator('.many svg').first().boundingBox())!.height).toBeGreaterThan(120);
});

test('a legend is below a narrow chart and on the right of a wide one, unless the script says where', async ({ page }) => {
    await page.goto('/chart-legend-place');
    const place = async (box: string) => {
        const [plot, legend] = await Promise.all([page.locator(`.${box} svg`).first().boundingBox(), page.locator(`.${box} .chart-legend`).boundingBox()]);
        return !plot || !legend ? null : legend.y >= plot.y + plot.height - 1 ? 'below' : 'right';
    };
    await expect.poll(() => place('narrow')).toBe('below');
    await expect.poll(() => place('wide')).toBe('right');
    await expect.poll(() => place('told')).toBe('right');
    // Before, a narrow chart cut its names to "Al…", and every legend had the title "Legend".
    const cut = await page.locator('.narrow .legend-label-text').evaluateAll(all => all.filter(x => x.scrollWidth > x.clientWidth).length);
    expect(cut).toBe(0);
    await expect(page.locator('.legend-title')).toHaveCount(0);
});

test('dates given as names are drawn along a time axis', async ({ page }) => {
    await page.goto('/chart-time-axis');
    const box = page.locator('.dates');
    await expect(box.locator('path.line')).toHaveCount(1);
    // Before, the axis had the dates as text, "2026-12-01T00:00...", all the same distance apart.
    expect((await texts(box)).join(' ')).not.toContain('T0');
    const x = await box.locator('path.line').first().evaluate(line => [...line.getAttribute('d')!.matchAll(/[ML]([\d.]+)/g)].map(m => Number(m[1])));
    expect(x).toHaveLength(4);
    expect((x[3] - x[2]) / (x[1] - x[0])).toBeCloseTo(8, 0);
});

test.describe('a viewer west of UTC, the server\'s clock: midnight there is still the evening before', () => {
    test.use({ timezoneId: 'America/New_York' });

    test('a day is that day on every chart, a time tells its hour, and a click gives the date as it was given', async ({ page }) => {
        await page.goto('/chart-days');
        const names = ['12/1/2026', '12/2/2026', '12/3/2026'];
        for (const box of ['bars', 'stacked', 'heat', 'radar']) {
            await expect.poll(() => texts(page.locator(`.${box}`)), box).toEqual(expect.arrayContaining(names));
        }
        // Each in a place of its own.
        const places = (marks: string, side: 'x' | 'y') => page.locator(marks).evaluateAll((all, side) => new Set(all.map(x => Math.round(x.getBoundingClientRect()[side]))).size, side);
        await expect.poll(() => places('.stacked path.bar', 'x')).toBe(3);
        await expect.poll(() => places('.heat .cell', 'y')).toBe(3);
        await expect(page.locator('.bars path.bar').nth(1)).toHaveAttribute('fill', '#FF4800');
        await page.locator('.bars path.bar').nth(1).click();
        await expect(page.locator('.log')).toContainText('"name":"2026-12-02T00:00:00.000Z"');
        // The axis ends with the last day: drawn on the evening before, a day would lack its tick.
        await expect.poll(() => texts(page.locator('.trend'))).toEqual(expect.arrayContaining(['Dec 2', 'Dec 3']));
        await page.locator('.trend').scrollIntoViewIfNeeded();
        const line = (await page.locator('.trend path.line').first().boundingBox())!;
        // The bar's click gave the second day too, so the log has to tell the series.
        await page.mouse.move(line.x + line.width / 2, line.y + line.height / 4);
        await page.locator('.trend circle').last().click();
        await expect(page.locator('.log')).toContainText('"series":"South"');
        await expect(page.locator('.log')).toContainText('"name":"2026-12-02T00:00:00.000Z"');
        expect((await texts(page.locator('.hours'))).map(x => x.replace(/\s/g, ' '))).toEqual(expect.arrayContaining(['Dec 1, 8:00 AM', 'Dec 1, 9:00 AM', 'Dec 1, 10:00 AM']));
        // Nor is a long one cut before its time.
        expect((await texts(page.locator('.night'))).map(x => x.replace(/\s/g, ' '))).toEqual(expect.arrayContaining(['Dec 31, 2026, 10:00 PM', 'Dec 31, 2026, 10:30 PM', 'Jan 1, 2027, 1:00 AM']));
        // Other names still are, so they leave the chart its place.
        await expect.poll(async () => (await texts(page.locator('.departments'))).map(x => x.replace(/\s/g, ' '))).toEqual(expect.arrayContaining(['Dec 1, 8:00 AM', 'Customer support...']));
        await page.locator('.shares').scrollIntoViewIfNeeded();
        const plot = (await page.locator('.shares path.area').first().boundingBox())!;
        await page.mouse.move(plot.x + plot.width / 2, plot.y + plot.height / 2);
        await page.locator('.shares circle').last().hover();
        await expect(tooltip(page).filter({ hasText: /(North|South), Dec 1, 9:00\sAM/ })).toBeVisible();
    });
});

test('names that only some series have keep their order', async ({ page }) => {
    await page.goto('/chart-name-order');
    const legend = async (box: string) => (await page.locator(`.${box} .legend-label-text`).allTextContents()).map(x => x.trim());
    await expect.poll(() => texts(page.locator('.later'))).toEqual(['Jan', 'Feb', 'Mar']);
    await expect.poll(async () => (await texts(page.locator('.area'))).slice(0, 3)).toEqual(['Apr', 'May', 'Jun']);
    await expect.poll(() => legend('years')).toEqual(['2024', '2025', '2026']);
    await expect.poll(() => legend('apart')).toEqual(['2023', '2024', '2025', '2026']);
    await expect.poll(() => legend('newest')).toEqual(['2026', '2025', '2024']);
    // A heat map's rows go up from the bottom.
    const rows = async () => (await page.locator('.days text').evaluateAll(all => all.map(x => [x.getBoundingClientRect().y, x.textContent!.trim()] as const)))
        .filter(x => x[1].includes('2026')).sort((a, b) => b[0] - a[0]).map(x => x[1]);
    await expect.poll(rows).toEqual(['12/1/2026', '12/2/2026', '12/3/2026']);
});

test('a chart follows its class, its padding and what it lies on when they change', async ({ page }) => {
    await page.goto('/chart-follows');
    const size = async (box: string) => { const place = (await page.locator(`.${box} svg`).boundingBox())!; return [place.width, place.height]; };
    const fill = (box = 'card') => page.locator(`.${box} path.bar`).first().getAttribute('fill');
    await expect.poll(() => fill()).toBe('#193232');
    await expect.poll(() => size('padded')).toEqual([400, 300]);
    await page.getByRole('button', { name: 'Change' }).click();
    await expect(page.locator('.sized .after')).toBeVisible();
    expect((await page.locator('.sized').boundingBox())!.height).toBe(200);
    await expect(page.locator('.sized path.bar').first()).toHaveCSS('cursor', 'default');
    await expect.poll(() => fill()).toBe('#E7E3D9');
    expect(await fill('tab')).toBe('#193232');
    await page.getByRole('button', { name: 'Next' }).click();
    await expect(page.locator('.tab')).toBeHidden();
    await page.getByRole('button', { name: 'Next' }).click();
    await expect.poll(() => fill('tab')).toBe('#E7E3D9');
});

test('a click on a name in the legend gives the component that name, and a double click there gives nothing', async ({ page }) => {
    await page.goto('/chart-legend-clicks');
    const log = page.locator('.log');
    await page.locator('.slices .legend-label', { hasText: 'Alpha' }).click();
    // Before, the name came cut into letters: {"0":"A","1":"l",…}.
    await expect(log).toHaveText('select {"name":"Alpha"}');
    await page.locator('.slices .legend-label', { hasText: 'Beta' }).dblclick();
    await expect(log).toHaveText(/(select \{"name":"Beta"\}\s*){2}$/);
    await page.locator('.slices path.arc').nth(1).dblclick();
    await expect(log).toContainText('double {"data":{"name":"Beta","value":3');
    // The slice's double click came last, so one from the legend would be here by now. Before, it sent a mouse event.
    expect((await log.innerText()).split('\n').filter(x => x.startsWith('double'))).toHaveLength(1);
});

test('a gauge goes back to its own scale after a value beyond it, and a linear gauge needs no units', async ({ page }) => {
    await page.goto('/chart-gauge-scale');
    await expect.poll(() => texts(page.locator('.round'))).toContain('150');
    await page.getByRole('button', { name: 'Fifty' }).click();
    // Before, 150 stayed the end of both scales, and a linear gauge without units drew nothing.
    await expect.poll(() => texts(page.locator('.round'))).toEqual(expect.arrayContaining(['0', '50', '100']));
    expect(await texts(page.locator('.round'))).not.toContain('150');
    await expect.poll(() => page.locator('.linear path.bar').evaluateAll(all => {
        const [scale, value] = all.map(x => x.getBoundingClientRect().width).sort((a, b) => b - a);
        return Math.round(value / scale * 100);
    })).toBe(50);
});

test('a chart leaves out points without a value, keeps the names in order and clears when its data is gone', async ({ page }) => {
    await page.goto('/chart-missing-values');
    await expect(page.locator('.map .cell')).toHaveCount(3);
    await page.getByRole('button', { name: 'Empty' }).click();
    // Before, the tree map kept its old cells and the pie grid drew nothing at all.
    await expect(page.locator('.map .cell')).toHaveCount(0);
    await expect.poll(() => texts(page.locator('.grid'))).toContain('Beta');
    for (const box of ['line', 'area', 'radar']) {
        await expect.poll(() => texts(page.locator(`.${box}`)), box).toContain('April');
        await expect.poll(() => page.locator(`.${box} path`).evaluateAll(all => all.filter(x => /NaN/.test(x.getAttribute('d') ?? '')).length), box).toBe(0);
    }
    // April is missing from the first series only, and is still before May.
    expect((await texts(page.locator('.line'))).slice(0, 3)).toEqual(['April', 'May', 'June']);
    // A bar without a value keeps its name, with no bar and no label.
    expect(await texts(page.locator('.bars'))).toEqual(expect.arrayContaining(['April', 'May']));
    expect((await page.locator('.bars text.textDataLabel').allTextContents()).map(x => x.trim()).filter(Boolean)).toEqual(['2']);
    await expect.poll(() => page.locator('.bars path.bar').evaluateAll(all => all.filter(x => x.getBoundingClientRect().height > 1).length)).toBe(1);
});

test('numbers are written plainly, or in the format and language the script gives', async ({ page }) => {
    await page.goto('/chart-number-format');
    // Before: 0.0 1.0 2.0 3.0.
    await expect.poll(() => texts(page.locator('.plain'))).toEqual(expect.arrayContaining(['0', '1', '2', '3']));
    await expect.poll(() => texts(page.locator('.money'))).toEqual(expect.arrayContaining(['€10,000', '€12,500', '€30,000']));
    await expect.poll(async () => (await texts(page.locator('.german'))).map(x => x.replace(/\s/g, ' '))).toContain('10.000 €');
    await expect(page.locator('.map')).toContainText('€12,500');
    // On the gauge's scale too.
    await expect.poll(() => texts(page.locator('.gauge'))).toEqual(expect.arrayContaining(['€0', '€20,000', '€40,000']));
    await expect.poll(() => texts(page.locator('.rate'))).toEqual(expect.arrayContaining(['0', '0.0005', '0.0015', '0.005']));
    await expect.poll(() => texts(page.locator('.thirds'))).toEqual(expect.arrayContaining(['0', '16.7', '33.3', '50', '100']));
    await expect.poll(() => texts(page.locator('.frost'))).toEqual(expect.arrayContaining(['-20', '-10', '0', '10', '40']));
    // A time axis is in the given language too.
    await expect.poll(() => texts(page.locator('.months'))).toEqual(expect.arrayContaining(['februāris', 'marts']));
    await expect.poll(() => texts(page.locator('.cards'))).toContain('€12,500');
    await expect(page.locator('.total .total-value')).toHaveText('€42,500');
    await expect.poll(async () => (await texts(page.locator('.years'))).some(x => x === '2025')).toBe(true);
    await page.locator('.money path.bar').first().hover();
    await expect(tooltip(page)).toHaveText(/Alpha\s*€12,500/);
});

test('a chart is in the default chart colours and its box\'s text colour, unless it has a scheme', async ({ page }) => {
    await page.goto('/chart-colours');
    const fills = (box: string, mark: string) => page.locator(`.${box} ${mark}`).evaluateAll(all => [...new Set(all.map(x => x.getAttribute('fill')!.toLowerCase()))]);
    await expect.poll(() => fills('one', 'path.bar')).toEqual(['#193232']);
    await expect.poll(() => fills('several', 'path.arc')).toEqual(['#105863', '#82ad94', '#ff4800']);
    // Bars that a legend names can be told apart.
    await expect.poll(() => fills('told', 'path.bar')).toEqual(['#105863', '#82ad94', '#ff4800']);
    // From sage at 0, or at the script's min, to forest for the highest value (a rounding away from its 25, 50, 50).
    await expect.poll(() => fills('close', '.cell rect')).toEqual(['rgb(130, 173, 148)', 'rgb(26, 49, 50)']);
    const [low, high] = await fills('scale', '.cell rect');
    expect(high).toBe('rgb(26, 49, 50)');
    expect(low).not.toBe('rgb(130, 173, 148)');
    await expect.poll(() => fills('own', 'path.bar')).toEqual(['#123456']);
    // On a dark box, forest bars and black text could not be seen.
    await expect.poll(() => fills('dark', 'path.bar')).toEqual(['#e7e3d9']);
    await expect.poll(() => fills('darkSeveral', 'path.arc')).toEqual(['#e7e3d9', '#82ad94', '#ff4800']);
    await expect(page.locator('.dark svg text').first()).toHaveCSS('fill', 'rgb(231, 227, 217)');
    await expect(page.locator('.dark .legend-label').first()).toHaveCSS('color', 'rgb(231, 227, 217)');
});

test('only a chart that does something on a click shows a hand', async ({ page }) => {
    await page.goto('/chart-cursor');
    for (const mark of ['path.bar', '.legend-label']) {
        await expect(page.locator(`.silent ${mark}`).first()).toHaveCSS('cursor', 'default');
        await expect(page.locator(`.clicked ${mark}`).first()).toHaveCSS('cursor', 'pointer');
    }
});
