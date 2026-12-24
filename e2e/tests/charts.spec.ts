import type { Locator, Page } from '@playwright/test';
import { expect, lateTimers, test } from './fixtures';

// drayman-ngx-charts. Each test opens a component with a few charts (src/components/chart-*.tsx), each in a box of its
// own to find it by, and reads them as a person sees them.

const texts = (chart: Locator) => chart.locator('svg text').allTextContents().then(all => all.map(x => x.trim()));
const tooltip = (page: Page) => page.locator('.ngx-charts-tooltip-content');

// How far what a chart draws reaches past its box, to the right and below.
const spill = (box: Locator) => box.evaluate(x => {
    const place = x.getBoundingClientRect();
    const drawn = [...x.querySelectorAll('svg, .chart-legend, .scale-legend-label span, .advanced-pie-legend-wrapper')].map(y => y.getBoundingClientRect());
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

// Beta's shape in charts that draw their shapes each in its own way; lines and areas have one tooltip for the whole chart.
const betas = {
    pie: 'path.arc >> nth=1', treeMap: '.cell >> nth=1', heatMap: '.cell >> nth=2', bubble: 'circle >> nth=1',
    verticalBar: 'path.bar >> nth=1', horizontalBarStacked: 'path.bar >> nth=1', line: '.tooltip-area', areaStacked: '.tooltip-area',
};
for (const [type, beta] of Object.entries(betas)) {
    test(`an open tooltip follows the data: ${type}`, async ({ page }) => {
        await page.goto(`/chart-tooltip-follows?type=${type}`);
        const place = page.locator(`.chart ${beta}`);
        // Above the dots of a line, which have tooltips of their own.
        await place.hover(beta === '.tooltip-area' ? { position: { x: (await place.boundingBox())!.width / 2, y: 3 } } : {});
        await expect(tooltip(page)).toContainText('20');
        await page.getByPlaceholder('Beta').fill('36');
        // Before, it said 20 until the pointer left and came back.
        await expect(tooltip(page)).toContainText('36');
        await expect(tooltip(page)).not.toContainText('20');
        const open = await tooltip(page).elementHandle();
        await page.getByPlaceholder('Beta').fill('');
        // Alpha or Gamma can take Beta's place under the pointer, with a tooltip of its own.
        await expect.poll(() => open!.evaluate(x => x.isConnected), 'the tooltip is still open').toBe(false);
    });
}

test('an open tooltip stays right above its bar when the bar grows', async ({ page }) => {
    await page.goto('/chart-tooltip-follows?type=verticalBar');
    const bar = page.locator('.chart path.bar').nth(1);
    await bar.hover();
    await expect(tooltip(page)).toContainText('20');
    const height = (await bar.boundingBox())!.height;
    await page.getByPlaceholder('Beta').fill('36');
    await expect.poll(async () => (await bar.boundingBox())!.height).toBeGreaterThan(height * 1.5);
    await expect.poll(async () => {
        const [above, below] = [(await tooltip(page).boundingBox())!, (await bar.boundingBox())!];
        return Math.abs(below.y - above.y - above.height - 10);
    }).toBeLessThan(3);
});

// Guards the fix that lets open tooltips follow the data: 1.97.1 passes, as its tooltips never changed. Without the cells'
// own trackBy (ngx-charts-fixes.ts) it fails.
test("a heat map's open tooltip stays with its cell when names come and go", async ({ page }) => {
    await page.goto('/chart-tooltip-follows?type=heatMap');
    // Each cell is a group with a shape in it.
    const cells = page.locator('.chart .cell .cell');
    // The rows get other heights: near its end, the pointer is then on another name's cell.
    const alpha = cells.first();
    await alpha.hover({ position: { x: 20, y: (await alpha.boundingBox())!.height - 3 } });
    await expect(tooltip(page)).toHaveText(/North, Alpha\s*30/);
    // What the tooltip says from now on: without the fix's trackBy, Delta's value for a moment, as Delta takes the first cell's place.
    await tooltip(page).evaluate(x => {
        const said = (window as any).said = [] as string[];
        new MutationObserver(() => said.push(x.textContent!)).observe(x, { childList: true, subtree: true, characterData: true });
    });
    await page.getByPlaceholder('More').fill('Delta');
    await expect(cells).toHaveCount(8);
    await page.mouse.move(5, 5);
    await expect(tooltip(page)).toHaveCount(0);
    expect(await page.evaluate(() => (window as any).said.filter((x: string) => !/Alpha/.test(x)))).toEqual([]);

    await page.getByPlaceholder('More').fill('');
    await expect(cells).toHaveCount(6);
    const beta = cells.nth(1);
    await expect(async () => {
        await page.mouse.move(5, 5);
        await beta.hover({ position: { x: 20, y: (await beta.boundingBox())!.height - 3 } });
        await expect(tooltip(page)).toHaveText(/North, Beta\s*20/, { timeout: 1_000 });
    }).toPass();
    const open = await tooltip(page).elementHandle();
    await page.getByPlaceholder('Beta').fill('0');
    // Without it, the tooltip stays and gives Gamma's value.
    await expect(cells).toHaveCount(4);
    await expect.poll(() => open!.evaluate(x => x.isConnected), 'the tooltip is still open').toBe(false);
});

// Marks that stay where they are, or nearly, when Beta gets a little more: a pie of a grid, a radar's point, the dot on a line.
for (const [type, beta] of [['pieGrid', '[ngx-charts-pie-grid-series] >> nth=1'], ['polarRadar', '.polar-charts-series circle >> nth=1'], ['line', '[ngx-charts-circle-series] circle >> nth=0']]) {
    test(`an open tooltip doesn't close and open again when the data changes: ${type}`, async ({ page }) => {
        await page.goto(`/chart-tooltip-follows?type=${type}`);
        if (type === 'line') {
            // The dots are there while the pointer is over the line's place.
            const place = page.locator('.chart .tooltip-area');
            await place.hover({ position: { x: (await place.boundingBox())!.width / 2, y: 3 } });
        }
        // Again until the chart has drawn itself.
        await expect(async () => {
            const { x, y, width, height } = (await page.locator(`.chart ${beta}`).boundingBox())!;
            // A pie of a grid is a thin ring, Beta's part of it a little right of the top.
            const [right, up] = type === 'pieGrid' ? [Math.sin(0.5) * 0.475, Math.cos(0.5) * 0.475] : [0, 0];
            await page.mouse.move(x + width * (0.5 + right), y + height * (0.5 - up));
            // South's point, one more than North's, lies over it on a radar.
            await expect(tooltip(page)).toHaveText(/Beta\s*2[01]$/, { timeout: 1_000 });
        }).toPass();
        const open = await tooltip(page).elementHandle();
        await page.getByPlaceholder('Beta').fill('20.1');
        await expect(tooltip(page)).toHaveText(/Beta\s*2[01]\.1$/);
        expect(await open!.evaluate(x => x.isConnected), 'the same tooltip').toBe(true);
    });
}

// Guards the fix that lets open tooltips follow the data: 1.97.1 passes, as it placed a tooltip once. Without setting the tooltip's side again each time it fails.
test('an open tooltip with no room above or below its bar stays on one side when the data changes', async ({ page }) => {
    await page.setViewportSize({ width: 600, height: 330 });
    await page.goto('/chart-tooltip-follows?type=verticalBar&height=300px');
    await page.locator('.chart path.bar').nth(2).hover();
    await expect(tooltip(page)).toHaveText(/Gamma\s*40/);
    // Where it is at each frame.
    await tooltip(page).evaluate(x => {
        const sides = (window as any).sides = new Set<string>();
        const look = () => { sides.add(/position-\w+/.exec(x.className)![0]); requestAnimationFrame(look); };
        look();
    });
    await page.getByPlaceholder('Beta').fill('21');
    await expect(page.locator('.chart path.bar').nth(1)).toBeVisible();
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => [...(window as any).sides])).toHaveLength(1);
});

test("a bar that goes right after the pointer came to it doesn't open its tooltip", async ({ page }) => {
    await page.goto('/chart-tooltip-follows?type=verticalBar');
    const bars = page.locator('.chart path.bar');
    await expect(bars).toHaveCount(3);
    // At once, within the tenth of a second that a tooltip waits before it opens.
    await page.locator('.chart drayman-ngx-charts').evaluate((chart: any) => {
        const bar = chart.querySelectorAll('path.bar')[1];
        for (let x = bar; x !== chart; x = x.parentElement) x.dispatchEvent(new MouseEvent('mouseenter'));
        chart.results = chart.results.filter((x: any) => x.name !== 'Beta');
    });
    await expect(bars).toHaveCount(2);
    await page.waitForTimeout(500);
    // Before, it opened and nothing closed it.
    await expect(tooltip(page)).toHaveCount(0);
});

test('a part picked on the timeline stays while the data has it, and goes with the data or the timeline', async ({ page }) => {
    await page.goto('/chart-timeline');
    const ticks = () => page.locator('g[ngx-charts-x-axis] text').allTextContents().then(all => all.map(x => x.trim()));
    const picked = page.locator('.brush .selection');
    const timeline = page.locator('.brush .overlay');
    const pick = async () => {
        const { x, y, width } = (await timeline.boundingBox())!;
        await page.mouse.move(x + width * 0.5, y + 10);
        await page.mouse.down();
        await page.mouse.move(x + width * 0.75, y + 10, { steps: 5 });
        await page.mouse.up();
    };
    await expect(timeline).toBeVisible();
    const all = await ticks();
    await pick();
    await expect.poll(ticks).not.toEqual(all);
    const part = await ticks();
    const { x, width } = (await picked.boundingBox())!;

    // Twice as many days: the same dates, on half the place.
    await page.getByRole('button', { name: 'Until December' }).click();
    await expect.poll(async () => (await picked.boundingBox())!.width / width).toBeCloseTo(0.5, 1);
    expect((await picked.boundingBox())!.x).toBeLessThan(x);
    expect(await ticks()).toEqual(part);

    // Before, the chart stayed at the days in November.
    await page.getByRole('button', { name: 'March' }).click();
    await expect.poll(async () => (await ticks()).filter(x => !x.startsWith('Mar'))).toEqual([]);
    await expect(picked).toBeHidden();

    await pick();
    await expect(picked).toBeVisible();
    await page.getByRole('button', { name: 'No timeline' }).click();
    await expect.poll(ticks).toEqual(all);
});

test('letting go of the part picked on the timeline shows new days too', async ({ page }) => {
    await page.goto('/chart-timeline');
    const last = () => page.locator('g[ngx-charts-x-axis] text').last().textContent();
    const { x, y, width } = (await page.locator('.brush .overlay').boundingBox())!;
    await page.mouse.move(x + width * 0.2, y + 10);
    await page.mouse.down();
    await page.mouse.move(x + width * 0.3, y + 10, { steps: 5 });
    await page.mouse.up();
    await expect(page.locator('.brush .selection')).toBeVisible();
    await page.mouse.click(x + width * 0.8, y + 10);
    await expect(page.locator('.brush .selection')).toBeHidden();
    await page.getByRole('button', { name: 'Until December' }).click();
    // Before, the axis ended at 17 November, the last day at the time.
    await expect.poll(last).toMatch(/Nov 29|Dec/);
});

test('a card that is still counting up when its number changes ends on the new one', async ({ page }) => {
    await page.goto('/chart-tooltip-follows?type=numberCard');
    const numbers = page.locator('.chart .value-text');
    await expect(numbers).toHaveCount(3);
    // At once, within the second that counting takes.
    await page.locator('.chart drayman-ngx-charts').evaluate((chart: any) => {
        chart.results = chart.results.map((x: any) => ({ ...x, value: x.value + 500 }));
    });
    // Longer than counting takes: before, 530 was there at first, then 30.
    await page.waitForTimeout(1_500);
    expect((await numbers.allTextContents()).map(x => x.trim())).toEqual(['530', '520', '540']);
});

test('a card whose number changes twice in quick succession makes the last one as large as on a new card', async ({ page }) => {
    await lateTimers(page);
    await page.goto('/chart-tooltip-follows?type=numberCard');
    const heights = () => page.locator('.chart .value-text').evaluateAll(all => all.map(x => Math.round(x.getBoundingClientRect().height)));
    await expect(page.locator('.chart .value-text')).toHaveText(['30', '20', '40']);
    // Longer than counting takes.
    await page.waitForTimeout(1_500);
    const before = await heights();
    await page.locator('.chart drayman-ngx-charts').evaluate(async (chart: any) => {
        const { results } = chart;
        chart.results = results.map((x: any) => ({ ...x, value: x.value * 1_234_567 }));
        for (let frame = 0; frame < 2; frame++) await new Promise(requestAnimationFrame);
        chart.results = results;
    });
    // Longer than the late waits: until then the heights can be the right ones for a moment.
    await page.waitForTimeout(500);
    await expect(page.locator('.chart .value-text')).toHaveText(['30', '20', '40']);
    await expect.poll(heights).toEqual(before);
});

test('the numbers beside a chart have as much room whatever their width, and so has the title', async ({ page }) => {
    await page.goto('/chart-axis-room');
    const boxes = page.locator('[title^="Up to"]');
    await expect(boxes.locator('.y.axis text')).not.toHaveCount(0);
    // What is free left of the title, and between it and the numbers. Numbers 15 pixels wide had 15 less.
    const room = () => boxes.evaluateAll(all => all.map(box => {
        const { left } = box.getBoundingClientRect();
        const title = box.querySelector('[ngx-charts-axis-label] text')?.getBoundingClientRect();
        const numbers = box.querySelector('[ngx-charts-y-axis-ticks] > g')?.getBoundingClientRect();
        return { box: box.getAttribute('title'), title: title && title.left - left, numbers: numbers && title && numbers.left - title.right };
    }));
    await expect(async () => {
        const [first, ...others] = await room();
        expect(first.title).toBeGreaterThan(0);
        for (const other of others) {
            expect(Math.abs(other.title! - first.title!), `${other.box}: left of the title`).toBeLessThan(2);
            expect(Math.abs(other.numbers! - first.numbers!), `${other.box}: between the title and the numbers`).toBeLessThan(2);
        }
    }).toPass({ timeout: 5_000 });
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
    for (const box of ['slices', 'bars', 'heat', 'scale', 'scale-sized', 'advanced', 'many']) {
        await expect(page.locator(`.${box} svg`).first()).toBeVisible();
        // Before, a legend below hung up to 55 pixels out of the box.
        await expect.poll(() => spill(page.locator(`.${box}`)), box).toBe(0);
    }
    // The numbers of a scale beside a chart are beside it, not over it.
    for (const box of ['scale', 'scale-sized']) {
        const plot = (await page.locator(`.${box} svg`).first().boundingBox())!;
        const numbers = await page.locator(`.${box} .scale-legend-label span`).evaluateAll(all => all.map(x => x.getBoundingClientRect().left));
        expect(numbers.map(x => x >= plot.x + plot.width - 1), box).toEqual([true, true]);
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

// Guards the fix that leaves a hidden chart undrawn until it is shown (the closed tab here): 1.97.1 passes, as it drew every chart at once. Without
// `outdated` in ngx-charts.component.ts, or without the exception for a chart with its own view, it fails.
test('a chart follows its class, its padding and what it lies on when they change, and is drawn once a closed tab opens', async ({ page }) => {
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
    // One with its own size can be there for print only, which waits for nothing.
    await expect(page.locator('.first-hidden')).toBeHidden();
    expect(await page.locator('.first-hidden path.bar').count()).toBeGreaterThan(0);
    await page.getByRole('button', { name: 'Next' }).click();
    await expect.poll(() => fill('tab')).toBe('#E7E3D9');
    await expect.poll(() => size('first-hidden')).toEqual([400, 200]);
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

test('totals, shares and the ends of a scale are in the format and language the script gives too', async ({ page }) => {
    // Languages differ in the space before a sign.
    const plain = (all: string[]) => all.map(x => x.replace(/\s+/g, ' ').trim());
    const legend = (box: string) => page.locator(`.${box} .scale-legend-label`).allTextContents().then(plain);
    await page.goto('/chart-shares');
    // Before: Total: 12,500 and 29.4%.
    await expect.poll(() => texts(page.locator('.pies')).then(plain)).toEqual(['29,4 %', 'Alpha', 'Verkauf: 12.500 €', '70,6 %', 'Beta', 'Verkauf: 30.000 €']);
    await expect.poll(() => texts(page.locator('.still')).then(plain)).toEqual(expect.arrayContaining(['29.4%', 'Total: 12,500']));
    await expect.poll(() => legend('map')).toEqual(['30.000 €', '0 €']);
    await expect.poll(() => legend('bars')).toEqual(['30.000 €', '0 €']);
    await expect.poll(() => legend('upright')).toEqual(['100', '0']);
    for (const [box, says] of [['upright', 'Nord • Alpha 29,41 %'], ['flat', 'Nord • Alpha 29,41 %'], ['english', 'Nord • Alpha 29.41%']]) {
        await page.locator(`.${box} path.bar`).first().hover();
        await expect(tooltip(page).filter({ hasText: says.slice(-7) }), box).toHaveText(new RegExp(says.replace(/[ ]/g, '\\s*')));
    }
    const area = (await page.locator('.areas .tooltip-area').boundingBox())!;
    await page.mouse.move(area.x + 1, area.y + area.height / 2);
    await expect(tooltip(page).filter({ hasText: 'Süd' })).toHaveText(/Nord:\s*80,65\s%\s*Süd:\s*19,35\s%/);
});

test('a click gives a missing name as it is, a number that came as text as a number, and no size of its own for a bubble', async ({ page }) => {
    await page.goto('/chart-odd-clicks');
    const clicked = page.locator('.clicked');
    // A bar without a name, whose value came as text.
    await page.locator('.bars path.bar').first().click();
    await expect(clicked).toHaveText('{"name":null,"value":20,"label":""}');
    await page.locator('.shares path.bar').first().click();
    await expect.poll(async () => Object.keys(JSON.parse(await clicked.textContent() ?? '')).sort()).toEqual(['label', 'name', 'series', 'value']);
    // A card without a name looks like the others.
    await expect.poll(() => page.locator('.cards rect.card').evaluateAll(all => all.map(x => getComputedStyle(x).fill))).toEqual(['rgb(25, 50, 50)', 'rgb(25, 50, 50)']);
    await page.locator('.own path.bar').click();
    await expect.poll(async () => JSON.parse(await clicked.textContent() ?? '')).toMatchObject({ value: 5, x: '0012', r: 'North', min: 'low' });
    await expect(page.locator('.ranges path.line')).toHaveAttribute('d', /^M[\d.]+,[\d.]+L[\d.]+,[\d.]+$/);
    // A bubble without a size is drawn in the smallest one and says none.
    await expect.poll(() => page.locator('.bubbles circle').evaluateAll(all => all.map(x => x.getAttribute('r')))).toEqual(['3', '3', '10']);
    await page.locator('.bubbles circle').first().hover();
    await expect(tooltip(page).filter({ hasText: 'One' })).toHaveText(/^\s*Nord, One\s*1\s*5\s*$/);
    await page.locator('.bubbles circle').first().click();
    await expect.poll(async () => JSON.parse(await clicked.textContent() ?? '')).toEqual({ name: 'One', series: 'Nord', x: 1, y: 5, value: 5 });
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
