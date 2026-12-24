import fs from 'node:fs';
import path from 'node:path';
import type { Locator, Page } from '@playwright/test';
import { states } from '../src/states';
import { graphLeaving } from '../src/states/known';
import { expect, test, withoutClick } from './fixtures';
import { difference, seen } from './seen';

// An element that is changed while it is open, or in a closed tab, has to end up the same as a new one with the same options.

// What moves on its own is in another place each time it is looked at.
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const components = path.join(__dirname, '../src/components');
// Their tests are older than this one.
const withoutStates = ['drayman-button', 'drayman-grid', 'drayman-table'];

test('every element with tests has states to change between', () => {
    const elements = new Set(fs.readdirSync(components).flatMap(name => fs.readFileSync(path.join(components, name), 'utf8').match(/(?<=<)drayman-[\w-]+/g) ?? []));
    expect([...elements].filter(x => !states[x] && !withoutStates.includes(x)), 'Add their states to src/states').toEqual([]);
});

for (const [element, all] of Object.entries(states)) {
    test(`every option of ${element} is in one of its states`, () => {
        const name = element.replace('drayman-', '');
        const file = fs.readFileSync(path.join(__dirname, `../../projects/${name}/src/app/models/${name}-options.ts`), 'utf8');
        const type = `Drayman${name.replace(/(^|-)(\w)/g, (_, __, letter) => letter.toUpperCase())}`;
        const options = [...file.split(`export interface ${type} {`)[1].split(/^}/m)[0].matchAll(/^    (\w+)\??:/gm)].map(x => x[1]);
        expect(options.length).toBeGreaterThan(0);
        const used = new Set(Object.values(all).flatMap(x => Object.values(x)).flatMap(x => Object.keys(x)));
        // What takes a function has tests of its own.
        expect(options.filter(x => !used.has(x) && !/^on[A-Z]|Formatting$|^tooltipText$/.test(x)), 'Add them to src/states').toEqual([]);
    });
}

// Other options each time, mixed from the element's states. An even seed is a slow computer whose screen is at 125%: the
// element's script and short waits come late, and options change again before the last ones are drawn. A failure names its
// seed: E2E_SEEDS=7 runs that one again, and E2E_SEEDS=1-20 a longer series.
const [first, last = first] = (process.env.E2E_SEEDS ?? '1-2').split('-').map(Number);
for (const element of Object.keys(states)) test.describe(() => {
    if (element === 'drayman-ngx-graph') test.use({ expectedPageProblems: [[graphLeaving], { scope: 'test' }] });

    for (let seed = first; seed <= last; seed++) test.describe(() => {
        if (seed % 2 === 0) test.use({ slow: true });

        test(`${element} changed in any order is the same as a new one: seed ${seed}${seed % 2 === 0 ? ', a slow computer' : ''}`, async ({ page, slow }) => {
            test.setTimeout(60_000);
            await page.goto(`/changed-in-any-order?element=${element}&seed=${seed}${slow ? '' : '&still=true'}`);
            const change = page.getByRole('button', { name: 'Change' });
            const shown = async () => JSON.parse(await page.locator('script[type="application/json"]').last().textContent() ?? '[]');
            await expect(page.locator('.step')).toHaveText('0');
            // With their animations charts take a second to be drawn, without them there is time for more changes.
            const [changes, clicks] = slow ? [8, 2] : [24, 1];
            for (let step = clicks, before = await shown(); step <= changes * clicks; step += clicks) {
                for (let i = 0; i < clicks; i++) await change.click();
                await expect(page.locator('.step')).toHaveText(String(step));
                const options = await shown();
                // Until the late waits are over, what is drawn can be right for a moment.
                if (slow) await page.waitForTimeout(150);
                await expect(async () => {
                    const [fresh, changed] = [await seen(page.locator('.new')), await seen(page.locator('.changed'))];
                    expect([Object.keys(fresh).length, Object.keys(changed).length], 'New and changed boxes').toEqual([options.length, options.length]);
                    expect(options.filter((x: any, i: number) => !fresh[i].length && (x.nodes ?? x.results ?? [x.value]).length), 'New ones with data that show nothing').toEqual([]);
                    const wrong = Object.keys(fresh).flatMap(i => difference(fresh[i], changed[i]).map(x => `${JSON.stringify(before[+i])} to ${JSON.stringify(options[+i])}: ${x}`));
                    expect(wrong, `Seed ${seed}, change ${step}: the first shape or text that differs`).toEqual([]);
                }).toPass({ timeout: 5_000, intervals: [50, 100, 200] });
                before = options;
            }
        });
    });

    // A pointer that rests on an element while it changes is told nothing, or what a new one tells at that place. So is one that
    // comes back, and once it is gone, nothing of it is left. Not on a graph: nearly every change moves its nodes away from the
    // pointer, so graph.spec.ts has tests for its tooltips.
    if (element !== 'drayman-ngx-graph') test(`${element} changed under a resting pointer tells it nothing old: seed ${first}`, async ({ page }) => {
        test.setTimeout(60_000);
        await page.goto(`/changed-in-any-order?element=${element}&seed=${first}&still=true`);
        const boxes = page.locator('.changed');
        // Tooltips are beside the page's own element.
        const told = () => page.evaluate(() => [...document.body.children].filter(x => !x.querySelector('.changed') && x.checkVisibility()).map(x => (x as HTMLElement).innerText.trim()).filter(Boolean).join());
        const tooltip = async (box: Locator, at: { x: number; y: number }, wait: number) => {
            await box.evaluate(x => x.scrollIntoView({ block: 'center' }));
            const { x, y } = (await box.boundingBox())!;
            await page.mouse.move(x + at.x, y + at.y);
            // It opens after a moment.
            for (const end = Date.now() + wait; Date.now() < end && !await told();) await page.waitForTimeout(50);
            return told();
        };
        const leave = async () => {
            await page.mouse.move(1, 1);
            await expect.poll(told, 'What a pointer that is gone is told').toBe('');
        };
        await expect(page.locator('.step')).toHaveText('0');
        await expect.poll(async () => Object.values(await seen(boxes)).filter(x => x.length).length).toBeGreaterThan(4);
        // Now, because it scrolls to the button.
        await page.getByRole('button', { name: 'Change' }).focus();
        let step = 0;
        let opened = 0;
        for (let i = 0; step < 24 && opened < 5; i = (i + 1) % 8) {
            // On its largest shape that is no background, once in each box.
            const at = await boxes.nth(i).evaluate(box => {
                const { x: left, y: top, width: w, height: h } = box.getBoundingClientRect();
                const shapes = [...box.querySelectorAll('path, rect, circle')].filter(x => getComputedStyle(x).fill !== 'none').map(x => x.getBoundingClientRect()).filter(x => x.width > 6 && x.height > 6);
                const { x, y, width, height } = shapes.sort((a, b) => b.width * b.height - a.width * a.height)[shapes.length > 1 ? 1 : 0] ?? { x: left, y: top, width: w, height: h };
                return { x: x - left + width / 2, y: y - top + height / 2 };
            });
            const before = await tooltip(boxes.nth(i), at, 300);
            await withoutClick(page, 'Change');
            await expect(page.locator('.step')).toHaveText(String(++step));
            // They are drawn in the next frame.
            await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
            if (!before) continue;
            opened++;
            // A tooltip whose place is gone takes half a second to close.
            await page.waitForTimeout(1_000);
            const resting = await told();
            await leave();
            const right = await tooltip(page.locator('.new').nth(i), at, 1_000);
            await leave();
            const back = await tooltip(boxes.nth(i), at, 1_000);
            await leave();
            expect({ resting, back }, `Seed ${first}, change ${step}, box ${i}, which said "${before}"`).toEqual({ resting: resting && right, back: right });
            await expect(async () => {
                const [fresh, changed] = [await seen(page.locator('.new')), await seen(boxes)];
                expect(difference(fresh[i], changed[i], 1), `Seed ${first}, change ${step}, box ${i}: what is left of the pointer`).toEqual([]);
            }).toPass({ timeout: 5_000, intervals: [50, 100, 200] });
        }
        expect(opened, 'Tooltips that were open while the element changed').toBeGreaterThan(2);
    });
});

for (const [element, group, all] of Object.entries(states).flatMap(([element, groups]) => Object.entries(groups).map(([group, all]) => [element, group, all] as const))) {
    const names = Object.keys(all);
    const open = async (page: Page) => {
        await page.goto(`/changed-while-open?element=${element}&group=${encodeURIComponent(group)}`);
        // Every one is there and drawn, not only the page: the elements' script may come later.
        for (const boxes of [page.locator('.new'), page.locator('.changed')]) {
            await expect(boxes).toHaveCount(names.length);
            await expect.poll(async () => Object.entries(await seen(boxes)).filter(([name, marks]) => name !== 'nothing' && !marks.length)).toEqual([]);
        }
    };
    const change = async (page: Page, step: number) => {
        await page.getByRole('button', { name: 'Change' }).click();
        await expect(page.locator('.step')).toHaveText(String(step));
    };
    // The state that was there before the last change, which moved everything by that many places.
    const before = (i: number, places: number) => names[(i + names.length - places) % names.length];
    const expectSame = (page: Page, steps: number) => expect(async () => {
        const [fresh, changed] = [await seen(page.locator('.new')), await seen(page.locator('.changed'))];
        const wrong = names.flatMap((name, i) => {
            return difference(fresh[name], changed[name]).map(x => `"${before(i, steps)}" to "${name}": ${x}`);
        });
        expect(wrong, 'The first shape or text that differs').toEqual([]);
    }).toPass({ timeout: 5_000 });

    test(`${element} changed while open is the same as a new one: ${group}`, async ({ page }) => {
        // Each state is drawn once after every other.
        test.setTimeout(names.length * 5_000);
        await open(page);
        for (let step = 1; step < names.length; step++) {
            await change(page, step);
            await expectSame(page, step);
        }
    });

    test(`${element} changed while hidden is the same as a new one once it is shown: ${group}`, async ({ page }) => {
        await open(page);
        const { width, height } = page.viewportSize()!;
        for (const step of [1, 2, 3]) {
            await page.getByRole('button', { name: 'Hide' }).click();
            await expect(page.locator('.all-changed')).toBeHidden();
            await change(page, step);
            // Longer than drawing takes.
            await page.waitForTimeout(500);
            await page.getByRole('button', { name: 'Show' }).click();
            await expectSame(page, step);
            // Only the window changes: the elements keep their size.
            await page.getByRole('button', { name: 'Hide' }).click();
            await expect(page.locator('.all-changed')).toBeHidden();
            await page.setViewportSize({ width, height: height - step * 20 });
            await page.waitForTimeout(500);
            await page.getByRole('button', { name: 'Show' }).click();
            await expectSame(page, step);
        }
    });
}
