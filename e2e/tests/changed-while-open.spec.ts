import fs from 'node:fs';
import path from 'node:path';
import type { Locator, Page } from '@playwright/test';
import { states } from '../src/states';
import { expect, test } from './fixtures';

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

type Mark = { is: string; at: number[] };

// What a person sees in each box, by the box's title: every shape and text, its colours and its place in the box.
const seen = (boxes: Locator) => boxes.evaluateAll(all => Object.fromEntries(all.map(box => {
    const { x: left, y: top } = box.getBoundingClientRect();
    const marks: Mark[] = [];
    const add = ({ x, y, width, height }: DOMRect, ...is: (string | null)[]) => marks.push({ is: is.join(' | '), at: [x - left, y - top, width, height].map(Math.round) });
    const nodes = document.createTreeWalker(box, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    for (let node = nodes.nextNode(); node; node = nodes.nextNode()) {
        const element = node instanceof Element ? node : node.parentElement!;
        if (element.closest('defs') || !element.getClientRects().length || !element.checkVisibility({ opacityProperty: true })) continue;
        const { color, fill, stroke, opacity, backgroundColor } = getComputedStyle(element);
        if (node instanceof Text && node.data.trim()) {
            const range = document.createRange();
            range.selectNodeContents(node);
            add(range.getBoundingClientRect(), 'text', node.data.trim(), element instanceof SVGElement ? fill : color);
        } else if (node instanceof SVGGeometryElement) {
            // A gradient's id is made up for each shape.
            add(node.getBoundingClientRect(), node.tagName, node.getAttribute('d'), fill.replace(/url\(.*?\)/, 'gradient'), stroke, opacity);
        } else if (node instanceof HTMLElement && backgroundColor !== 'rgba(0, 0, 0, 0)') {
            add(node.getBoundingClientRect(), node.tagName, backgroundColor);
        }
    }
    return [box.getAttribute('title')!, marks];
})));

// Places are rounded here and by the browser.
const same = (a: Mark | undefined, b: Mark | undefined) => a?.is === b?.is && !!a?.at.every((x, i) => Math.abs(x - b!.at[i]) <= 1);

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
            const [a, b] = [fresh[name], changed[name]];
            const at = Array.from({ length: Math.max(a.length, b.length) }).findIndex((_, i) => !same(a[i], b[i]));
            return at < 0 ? [] : { from: before(i, steps), to: name, new: a[at] ?? 'nothing', changed: b[at] ?? 'nothing' };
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
