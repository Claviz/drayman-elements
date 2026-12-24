import type { Locator, Page } from '@playwright/test';
import { expect, lateTimers, test, withoutClick } from './fixtures';

type Box = { x: number; y: number; width: number; height: number };

const boxes = (all: Locator): Promise<Box[]> => all.evaluateAll(x => x.map(e => e.getBoundingClientRect().toJSON()));
const box = async (one: Locator): Promise<Box> => (await one.boundingBox())!;
const middle = ({ x, y, width, height }: Box) => ({ x: x + width / 2, y: y + height / 2 });
const around = (all: Box[]): Box => {
    const [x, y] = [Math.min(...all.map(b => b.x)), Math.min(...all.map(b => b.y))];
    return { x, y, width: Math.max(...all.map(b => b.x + b.width)) - x, height: Math.max(...all.map(b => b.y + b.height)) - y };
};
const inside = (a: Box, b: Box) => a.x >= b.x - 1 && a.y >= b.y - 1 && a.x + a.width <= b.x + b.width + 1 && a.y + a.height <= b.y + b.height + 1;
const overlap = (a: Box, b: Box) => a.x < b.x + b.width - 1 && b.x < a.x + a.width - 1 && a.y < b.y + b.height - 1 && b.y < a.y + a.height - 1;
const node = (page: Page, label: string) => page.locator('.node', { hasText: label });
const exact = (page: Page, label: string) => page.locator('.node', { hasText: new RegExp(`^${label}$`) });
async function open(page: Page, path: string, nodes: number) {
    await page.goto(path);
    await expect(page.locator('.node')).toHaveCount(nodes);
}
const view = (page: Page, length: number, options = {}) => open(page, `/graph-view?length=${length}&options=${encodeURIComponent(JSON.stringify(options))}`, length);
const steps = async (page: Page, ...all: object[]) => {
    await page.goto(`/graph-steps?steps=${encodeURIComponent(JSON.stringify(all))}`);
    await expect(page.locator('drayman-ngx-graph svg').first()).toBeAttached();
};
const chain = (length: number) => ({
    nodes: Array.from({ length }, (_, i) => ({ id: `s${i}`, label: `Step ${i + 1}` })),
    links: Array.from({ length: length - 1 }, (_, i) => ({ id: `l${i}`, source: `s${i}`, target: `s${i + 1}` })),
});
const click = (page: Page, name: string) => page.getByRole('button', { name }).click();

async function drag(page: Page, from: { x: number; y: number }, dx: number, dy: number) {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x + dx / 2, from.y + dy / 2);
    await page.mouse.move(from.x + dx, from.y + dy);
    await page.mouse.up();
}

test('nodes and links may have any id, and a click gives it back as it was', async ({ page }) => {
    await page.goto('/graph-ids');
    // Without the link to a node that isn't there, and the nodes without an id.
    await expect(page.locator('.node')).toHaveText(['Zero', 'The first of the orders', 'Any text', '']);
    await expect(page.locator('.link-label')).toHaveText(['plain', 'spaced', 'without an id']);
    const clicked = page.locator('.clicked');
    await node(page, 'Zero').click();
    await expect(clicked).toHaveText('{"nodeId":0}');
    await page.getByText('spaced').click();
    await expect(clicked).toHaveText('{"sourceNodeId":0,"targetNodeId":"a:b c\\"#1","id":"x 1"}');
    // Without an id of its own it is its place in the list.
    await page.getByText('without an id').click();
    await expect(clicked).toHaveText('{"sourceNodeId":"a:b c\\"#1","targetNodeId":1,"id":4}');
});

test('a label shows text as it is, runs nothing and stays inside its node', async ({ page }) => {
    await page.goto('/graph-labels');
    const lines = (at: number) => page.locator('.node').nth(at).locator('text > tspan').allTextContents();
    await expect(page.locator('.node').first()).toContainText('List<C> & <img src=x');
    expect(await lines(1)).toEqual(['Failed twice', 'R&D']);
    expect(await lines(2)).toEqual(['First', 'second']);
    expect((await lines(3)).join(' ')).toBe('Load the orders of every shop into the warehouse and check them');
    expect((await lines(3)).length).toBeGreaterThan(1);
    // What only looks like markup.
    expect(await Promise.all([4, 5, 6].map(lines))).toEqual([['when a<b and c>d'], ['List<B> of rows'], ['x&copy=1 & y']]);
    await expect(page.getByText('Failed')).toHaveCSS('fill', 'rgb(255, 0, 0)');
    await expect(page.getByText('to <b>b</b>')).toBeVisible();
    await expect(page.getByText('Bold')).toHaveCSS('font-weight', '700');
    await expect(page.getByText('slanted')).toHaveCSS('font-style', 'italic');
    const [rects, texts] = [await boxes(page.locator('.node rect')), await boxes(page.locator('.node text'))];
    expect(texts.filter((text, i) => !inside(text, rects[i]))).toEqual([]);
    // Longer than an image takes to fail.
    await page.waitForTimeout(500);
    expect(await page.title()).not.toBe('1234');
});

test('graphs on one page keep their own labels and arrows', async ({ page }) => {
    await open(page, '/graph-two', 4);
    for (const graph of await page.locator('.frame').all()) {
        const [a, b] = await boxes(graph.locator('.node'));
        const label = middle(await box(graph.getByText('then')));
        expect(Math.abs(label.x - (a.x + a.width + b.x) / 2)).toBeLessThan(2);
    }
    const arrows = await page.locator('.line').evaluateAll(all => all.map(x => x.closest('.frame')!.contains(document.querySelector(x.getAttribute('marker-end')!.slice(4, -1)))));
    expect(arrows).toEqual([true, true]);
});

/** The nodes that a line goes through, point by point. */
const crossed = async (page: Page) => {
    const nodes = await boxes(page.locator('.node rect'));
    return page.locator('.line').evaluateAll((all, nodes) => (all as SVGPathElement[]).flatMap(line => {
        const matrix = line.getScreenCTM()!;
        const points = Array.from({ length: 200 }, (_, i) => line.getPointAtLength(line.getTotalLength() * i / 199).matrixTransform(matrix));
        return nodes.filter(n => points.some(p => p.x > n.x + 2 && p.x < n.x + n.width - 2 && p.y > n.y + 2 && p.y < n.y + n.height - 2));
    }), nodes);
};

/**
 * What is wrong with each line, in the browser: a sharp turn, an arrow that doesn't lie on its line, or a line through its own
 * nodes. Two nodes that lie on each other have no line to look at.
 */
const hooksOf = (all: Element[]) => (all as SVGPathElement[]).flatMap((line, i) => {
    if (!line.getAttribute('d')) return [];
    const [length, matrix] = [line.getTotalLength(), line.getScreenCTM()!];
    const at = (x: number) => line.getPointAtLength(Math.max(0, Math.min(length, x))).matrixTransform(matrix);
    const angle = (from: number, to: number) => Math.atan2(at(to).y - at(from).y, at(to).x - at(from).x) * 180 / Math.PI;
    const turn = (a: number, b: number) => Math.abs((a - b + 540) % 360 - 180);
    const wrong: string[] = [];
    // A corner has a radius of 8px: it turns 90 degrees in 12px and more.
    for (let x = 4; x < length - 4; x += 2) if (turn(angle(x - 4, x), angle(x, x + 4)) > 70) wrong.push(`turns ${Math.round(turn(angle(x - 4, x), angle(x, x + 4)))} degrees at ${x}`);
    if (length > 12 && turn(angle(length - 9, length - 4), angle(length - 2, length)) > 15) wrong.push('its arrow is on a bend');
    const nodes = [...line.closest('svg')!.querySelectorAll('.node rect')].map(x => x.getBoundingClientRect());
    const inside = nodes.filter(box => [0.02, 0.25, 0.5, 0.75, 0.98].every(part => {
        const { x, y } = at(length * part);
        return x > box.x + 1 && x < box.right - 1 && y > box.y + 1 && y < box.bottom - 1;
    }));
    if (inside.length) wrong.push('it is inside a node');
    return wrong.slice(0, 1).map(what => ({ line: i, what }));
});

test('no line crosses a wide node beside it', async ({ page }) => {
    const nodes = ['a', 'b', 'c', 'd', 'e'].map(id => ({ id, label: `${id}, a node with a label that is wide` }));
    const links = ['ab', 'bc', 'ac', 'cd', 'ad', 'ae'].map(([source, target]) => ({ source, target }));
    for (const orientation of ['LR', 'TB']) for (const lines of ['curved', 'right-angled', 'straight']) {
        await steps(page, { nodes, links, orientation, lines, labelMaxWidth: 300, place: { width: '1200px', height: '600px' } });
        await expect(page.locator('.node')).toHaveCount(5);
        expect(await crossed(page)).toEqual([]);
    }
});

for (const orientation of ['LR', 'RL', 'TB', 'BT']) for (const lines of ['curved', 'right-angled', 'straight']) {
    test(`groups hold their nodes only, and no line crosses a node: ${orientation}, ${lines}`, async ({ page }) => {
        await page.goto(`/graph-groups?orientation=${orientation}&lines=${lines}`);
        await expect(page.locator('.group')).toHaveCount(3);
        const groups = await boxes(page.locator('.group rect'));
        const names = await boxes(page.locator('.group-name'));
        const nodes = await boxes(page.locator('.node rect'));
        const labels = await boxes(page.locator('.link-label'));
        // The group each node is in: the last one is in none.
        const groupOf = [0, 0, 0, 1, 1, 2, 2, -1];
        expect(nodes.map(x => groups.findIndex(group => inside(x, group)))).toEqual(groupOf);
        expect(nodes.flatMap((x, i) => groups.filter((group, g) => g !== groupOf[i] && overlap(x, group)))).toEqual([]);
        expect(groups.filter((x, i) => groups.slice(i + 1).some(y => overlap(x, y)) || !inside(names[i], x))).toEqual([]);
        expect([...labels, ...names].filter(x => nodes.some(y => overlap(x, y)))).toEqual([]);
        // Lines are cut out behind a label and a name.
        const holes = (await page.locator('clipPath path').getAttribute('d'))!.split('M').length - 2;
        expect(holes).toBe(labels.length + names.length);
        expect(await crossed(page)).toEqual([]);
        // Each arrow lies on a straight end of its line.
        const across = orientation === 'LR' || orientation === 'RL' ? 'y' : 'x';
        const bends = await page.locator('.line').evaluateAll((all, across) => (all as SVGPathElement[]).map(line => {
            const [tip, back] = [0, 8].map(before => line.getPointAtLength(line.getTotalLength() - before));
            return Math.abs(tip[across] - back[across]);
        }), across as 'x' | 'y');
        expect(bends.filter(bend => bend > 0.5)).toEqual([]);
    });
}

test('a graph is in the middle of its place, also after the place changed', async ({ page }) => {
    await view(page, 3);
    const offCentre = async () => {
        const [first, , last] = await boxes(page.locator('.node'));
        const place = middle(await box(page.locator('.frame')));
        return Math.max(Math.abs((first.x + last.x + last.width) / 2 - place.x), Math.abs(middle(first).y - place.y));
    };
    await expect.poll(offCentre).toBeLessThan(2);
    await click(page, 'Wider');
    await expect(page.locator('.frame')).toHaveCSS('width', '800px');
    await expect.poll(offCentre).toBeLessThan(2);
});

test('a graph that does not fit starts readable at its first node, and autoZoom shows all of it', async ({ page }) => {
    await view(page, 20);
    const place = await box(page.locator('.frame'));
    const first = await box(node(page, 'Step 1').first());
    expect(first.x - place.x).toBeCloseTo(16, 0);
    // 14px × 0.7.
    expect((await box(node(page, 'Step 1').first().locator('text'))).height).toBeGreaterThan(9);
    await view(page, 20, { autoZoom: true });
    await expect.poll(async () => (await boxes(page.locator('.node'))).every(x => inside(x, place))).toBe(true);
});

test('a graph that does not fit starts where its links start, whatever node is first in the list', async ({ page }) => {
    const { nodes, links } = chain(20);
    const late = { nodes: [{ id: 'late', label: 'Late' }, ...nodes], links: [...links, { source: 'late', target: 's19' }] };
    // One node that leads to forty: the first of the list is far below it.
    const leaves = Array.from({ length: 40 }, (_, i) => ({ id: i, label: `Leaf ${i + 1}` }));
    const wide = { nodes: [leaves[0], nodes[0], ...leaves.slice(1)], links: leaves.map(({ id }) => ({ source: 's0', target: id })) };
    for (const options of [wide, late, { ...late, orientation: 'BT' }]) {
        await steps(page, options);
        await expect.poll(async () => inside(await box(exact(page, 'Step 1')), await box(page.locator('.frame')))).toBe(true);
    }
});

test('preserveView keeps the first node in the middle of the side the graph starts at', async ({ page }) => {
    for (const orientation of ['LR', 'RL']) {
        await steps(page, { ...chain(20), preserveView: true, orientation });
        const place = await box(page.locator('.frame'));
        const first = await box(exact(page, 'Step 1'));
        expect(orientation === 'LR' ? first.x - place.x : place.x + place.width - first.x - first.width).toBeCloseTo(16, 0);
        expect(middle(first).y).toBeCloseTo(middle(place).y, 0);
        expect(first.height).toBeCloseTo(35, 0);
    }
});

test('autoZoom that is turned off before the graph was seen still shows all of it once', async ({ page }) => {
    const hidden = { display: 'none' };
    for (const before of [[{ nodes: [], autoZoom: true }], [{ ...chain(20), autoZoom: true, place: hidden }, { ...chain(20), autoZoom: false, place: hidden }]]) {
        await steps(page, ...before, { ...chain(20), autoZoom: false }, { ...chain(20), place: { width: '900px' } });
        for (const _ of before) await click(page, 'Next');
        await expect(exact(page, 'Step 20')).toBeVisible();
        const place = await box(page.locator('.frame'));
        await expect.poll(async () => (await boxes(page.locator('.node'))).every(x => x.width > 0 && inside(x, place))).toBe(true);
        const shown = await boxes(page.locator('.node'));
        await click(page, 'Next');
        await expect(page.locator('.frame')).toHaveCSS('width', '900px');
        expect(await boxes(page.locator('.node'))).toEqual(shown);
    }
});

test("orientation 'auto' takes the larger way, and does not turn after a person moved the graph", async ({ page }) => {
    const place = { width: '300px', height: '500px' };
    const down = async () => {
        const [a, b] = await boxes(page.locator('.node'));
        return Math.abs(a.x - b.x) < 5;
    };
    for (const moved of [false, true]) {
        await steps(page, { ...chain(2), orientation: 'auto', place }, { ...chain(9), orientation: 'auto', place });
        await expect(page.locator('.node')).toHaveCount(2);
        expect(await down()).toBe(false);
        if (moved) await drag(page, middle(await box(node(page, 'Step 1'))), 0, 50);
        await click(page, 'Next');
        await expect(page.locator('.node')).toHaveCount(9);
        expect(await down()).toBe(!moved);
    }
    // Chosen anew for the first place that is seen.
    const options = { ...chain(9), orientation: 'auto' };
    await steps(page, { ...options, autoZoom: true, place: { display: 'none' } }, { ...options, place: { display: 'none' } }, { ...options, place: { width: '1100px', height: '200px' } });
    await click(page, 'Next');
    await click(page, 'Next');
    await expect(exact(page, 'Step 9')).toBeVisible();
    expect(await down()).toBe(false);
});

test('the view a person moved to stays until autoCenter shows another graph', async ({ page }) => {
    for (const autoCenter of [false, true]) {
        await view(page, 3, { autoCenter, clicks: true });
        const before = await box(node(page, 'Step 1'));
        // From a node too, and that is no click on it.
        await drag(page, middle(before), 40, 60);
        const moved = await box(node(page, 'Step 1'));
        expect([moved.x - before.x, moved.y - before.y].map(Math.round)).toEqual([40, 60]);
        await click(page, 'Again');
        await expect(page.locator('.times')).toHaveText('1');
        expect(await box(node(page, 'Step 1'))).toEqual(moved);
        await click(page, 'Add');
        await expect(page.locator('.node')).toHaveCount(4);
        const after = await box(node(page, 'Step 1'));
        if (autoCenter) expect(Math.round(after.y)).toBe(Math.round(before.y));
        else expect(after).toEqual(moved);
        await node(page, 'Step 1').click();
        await expect(page.locator('.times')).toHaveText('101');
    }
});

// As the log of a run does that shows all of it once, and then lets the person look while the run goes on.
test('turning autoZoom off keeps the view while the graph changes, unless nothing of it is in view', async ({ page }) => {
    await view(page, 15);
    const readable = await box(node(page, 'Step 1').first());
    await click(page, 'Fit');
    await expect.poll(async () => (await box(node(page, 'Step 1').first())).width).toBeLessThan(readable.width * 0.8);
    const whole = await box(node(page, 'Step 1').first());
    await click(page, 'Fit');
    await click(page, 'Add');
    await expect(page.locator('.node')).toHaveCount(16);
    expect(await box(node(page, 'Step 1').first())).toEqual(whole);
    const place = await box(page.locator('.frame'));
    await drag(page, { x: place.x + 550, y: place.y + 280 }, 0, 400);
    await expect(node(page, 'Step 1').first()).toHaveCSS('opacity', '1');
    expect(inside(await box(node(page, 'Step 1').first()), place)).toBe(false);
    await click(page, 'Add');
    await expect.poll(async () => inside(await box(node(page, 'Step 1').first()), place)).toBe(true);
});

test('the wheel zooms around the pointer', async ({ page }) => {
    await view(page, 3);
    const before = await box(node(page, 'Step 3'));
    await page.mouse.move(before.x + 5, before.y + 5);
    await page.mouse.wheel(0, -200);
    // On a screen at 125% the wheel's 200 are 160 of the page's.
    const wheel = 200 / await page.evaluate(() => devicePixelRatio);
    await expect.poll(async () => (await box(node(page, 'Step 3'))).width / before.width).toBeCloseTo(Math.exp(wheel * 0.002), 1);
    const after = await box(node(page, 'Step 3'));
    expect(Math.abs((before.x + 5 - after.x) / after.width - 5 / before.width)).toBeLessThan(0.01);
});

test('a highlight too long for the view is shown from its start', async ({ page }) => {
    const place = () => box(page.locator('.frame'));
    for (const [orientation, first] of [['LR', 'Step 3'], ['RL', 'Step 3']]) {
        await steps(page, { ...chain(20), orientation, focus: true, highlight: { nodes: ['s18', 's2'] } });
        await expect(page.locator('.node.faded')).toHaveCount(18);
        expect(inside(await box(exact(page, first)), await place()), orientation).toBe(true);
    }
});

test('a wheel that counts lines, a pinch and the ends of the zoom', async ({ page }) => {
    await view(page, 3);
    const first = node(page, 'Step 1');
    const zoomed = async (options: object, times = 1) => {
        const before = (await box(first)).width;
        const kept = await page.locator('.canvas').evaluate((canvas, [options, times]) => {
            const { x, y, width, height } = canvas.getBoundingClientRect();
            return Array.from({ length: times as number }, () => canvas.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, clientX: x + width / 2, clientY: y + height / 2, ...options as object })));
        }, [options, times] as const);
        // The page doesn't scroll along.
        expect(kept).not.toContain(true);
        return (await box(first)).width / before;
    };
    expect(await zoomed({ deltaY: -100 })).toBeCloseTo(Math.exp(0.2), 2);
    expect(await zoomed({ deltaY: 100 })).toBeCloseTo(Math.exp(-0.2), 2);
    expect(await zoomed({ deltaY: -3, deltaMode: 1 })).toBeCloseTo(Math.exp(0.096), 2);
    expect(await zoomed({ deltaY: 3, deltaMode: 1 })).toBeCloseTo(Math.exp(-0.096), 2);
    expect(await zoomed({ deltaY: -10, ctrlKey: true })).toBeCloseTo(Math.exp(0.1), 2);
    expect(await zoomed({ deltaY: 10, ctrlKey: true })).toBeCloseTo(Math.exp(-0.1), 2);
    expect(await zoomed({ deltaY: -500 }, 20)).toBeCloseTo(4, 1);
    expect(await zoomed({ deltaY: 500 }, 20)).toBeCloseTo(0.1 / 4, 2);
});

test('only the first finger and the left button move the graph, and a hand that shakes still clicks', async ({ page }) => {
    await view(page, 3, { clicks: true });
    const before = await box(node(page, 'Step 1'));
    const { x, y } = middle(before);
    const press = (options: object) => page.locator('.canvas').evaluate((canvas, [x, y, options]) => {
        const fire = (target: EventTarget, type: string, by: number) => target.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 5, isPrimary: true, buttons: 1, clientX: x as number + by, clientY: y as number, ...options as object }));
        fire(canvas, 'pointerdown', 0);
        fire(window, 'pointermove', 50);
        fire(window, 'pointerup', 50);
    }, [x, y, options] as const);
    await press({ button: 2, buttons: 2 });
    await press({ isPrimary: false });
    expect(await box(node(page, 'Step 1'))).toEqual(before);
    await press({});
    expect((await box(node(page, 'Step 1'))).x - before.x).toBeCloseTo(50, 0);
    await page.mouse.move(x + 50, y);
    await page.mouse.down();
    await page.mouse.move(x + 52, y + 1);
    await page.mouse.up();
    await expect(page.locator('.times')).toHaveText('100');
});

test('a dragged node stays where it is put when the page is drawn again', async ({ page }) => {
    await view(page, 3, { draggingEnabled: true, clicks: true });
    const [first, before] = await boxes(page.locator('.node'));
    await drag(page, middle(before), 0, 80);
    const moved = await box(node(page, 'Step 2'));
    expect(Math.round(moved.y - before.y)).toBe(80);
    await click(page, 'Again');
    await expect(page.locator('.times')).toHaveText('1');
    expect(await box(node(page, 'Step 2'))).toEqual(moved);
    expect(first).toMatchObject(await box(node(page, 'Step 1')));
    // Its lines came along; an arrow is 8px wide.
    const line = await box(page.locator('.line').first());
    expect(Math.abs(line.y + line.height - middle(moved).y)).toBeLessThan(5);
});

test('a dragged node stays where it is put when the same graph comes in another order', async ({ page }) => {
    const { nodes, links } = chain(4);
    // Without ids, as a query gives them.
    const plain = links.map(({ source, target }) => ({ source, target }));
    await steps(page, { nodes, links: plain, draggingEnabled: true }, { nodes: [...nodes].reverse(), links: [...plain].reverse(), draggingEnabled: true });
    await drag(page, middle(await box(node(page, 'Step 2'))), 0, 60);
    const moved = await box(node(page, 'Step 2'));
    await click(page, 'Next');
    await expect(page.locator('.node').first()).toHaveText('Step 4');
    expect(await box(node(page, 'Step 2'))).toEqual(moved);
});

test('groups, highlighted links and links without ids may come in another order', async ({ page }) => {
    const nodes = ['r', 'a', 'b', 'c'].map(id => ({ id, label: id }));
    const links = [...['a', 'b', 'c'].map(target => ({ source: 'r', target })), { source: 'r', target: 'a', label: 'a much longer one' }, { source: 'r', target: 'a', label: 'x' }];
    const options = (childNodeIds: string[]) => ({ nodes, orientation: 'TB', draggingEnabled: true, clusters: [{ id: 1, label: 'A name that says all there is to say about these nodes', childNodeIds }] });
    await steps(page, { ...options(['a', 'b']), links }, { ...options(['b', 'a']), links: [...links].reverse() });
    await expect(page.locator('.node')).toHaveCount(4);
    await drag(page, middle(await box(exact(page, 'r'))), 40, 0);
    const before = [await box(page.locator('.group rect')), ...await boxes(page.locator('.node'))];
    await click(page, 'Next');
    await expect(page.locator('.link-label').first()).toHaveText('x');
    expect([await box(page.locator('.group rect')), ...await boxes(page.locator('.node'))]).toEqual(before);

    const lit = (...ids: string[]) => ({ ...chain(4), focus: true, highlight: { links: ids }, orientation: 'LR' });
    await steps(page, lit('l0', 'l2'), { ...lit('l2', 'l0'), nodes: chain(4).nodes.reverse(), links: chain(4).links.reverse() });
    await drag(page, middle(await box(exact(page, 'Step 1'))), 0, 80);
    const moved = await box(exact(page, 'Step 1'));
    await click(page, 'Next');
    await expect(page.locator('.node').first()).toHaveText('Step 4');
    expect(await box(exact(page, 'Step 1'))).toEqual(moved);
});

test('after a highlight the view goes back to where it was left', async ({ page }) => {
    const options = { ...chain(20), focus: true };
    const highlight = { links: ['l15'] };
    await steps(page, { ...options, autoZoom: true }, options, { ...options, highlight }, options, { ...options, ...chain(21) });
    const first = () => box(exact(page, 'Step 1'));
    const place = await box(page.locator('.frame'));
    await expect.poll(async () => (await boxes(page.locator('.node'))).every(x => inside(x, place))).toBe(true);
    const whole = await first();
    await click(page, 'Next');
    await click(page, 'Next');
    await expect.poll(async () => (await first()).x).toBeLessThan(0);
    await click(page, 'Next');
    await expect.poll(first).toEqual(whole);
    await click(page, 'Next');
    await expect(page.locator('.node')).toHaveCount(21);
    expect(await first()).toEqual(whole);
});

// Each ends without a highlight, and then shows what it showed without one.
const whole = { chain: 20, focus: true };
const [on, highlight] = [{ autoZoom: true }, { links: ['l15'] }];
const hidden = { place: { display: 'none' } };
const afterHighlight: Record<string, { steps: object[]; act: (page: Page, next: () => Promise<void>) => Promise<void> }> = {
    'autoZoom goes with the highlight': {
        steps: [{ ...whole, ...on, highlight }, whole],
        act: async (_, next) => { await next(); },
    },
    'the highlight goes, comes and goes in the middle of its glides': {
        steps: [{ ...whole, ...on }, whole, { ...whole, highlight }, whole, { ...whole, highlight }, whole],
        act: async (page, next) => {
            await next();
            await next();
            await page.waitForTimeout(600);
            // All three at once: the glide takes half a second.
            await page.getByRole('button', { name: 'Next' }).evaluate(async (button: HTMLElement) => {
                for (let i = 0; i < 3; i++) {
                    button.click();
                    await new Promise(resolve => setTimeout(resolve, 120));
                }
            });
        },
    },
    'the person moves the highlight before autoZoom is turned off': {
        steps: [{ ...whole, ...on }, { ...whole, ...on, highlight }, { ...whole, highlight }, whole],
        act: async (page, next) => {
            await next();
            await page.waitForTimeout(600);
            const { x, y } = middle(await box(page.locator('.frame')));
            await drag(page, { x, y: y + 80 }, 40, 0);
            await next();
            await next();
        },
    },
    'autoZoom is turned off while the graph is hidden': {
        steps: [{ ...whole, ...on, highlight, ...hidden }, { ...whole, highlight, ...hidden }, { ...whole, highlight }, whole],
        act: async (page, next) => { await next(); await next(); await expect(exact(page, 'Step 16')).toBeVisible(); await next(); },
    },
    'the graph is emptied in the middle of the glide': {
        steps: [{ ...whole, ...on }, { ...whole, ...on, highlight }, { nodes: [], links: [], focus: true, ...on }, whole],
        act: async (page, next) => { await next(); await page.waitForTimeout(100); await next(); await page.waitForTimeout(100); await next(); },
    },
};
for (const [title, { steps: all, act }] of Object.entries(afterHighlight)) {
    test(`the whole graph is shown again after a highlight: ${title}`, async ({ page }) => {
        await steps(page, ...all, { ...whole, chain: 30 });
        await expect(page.locator('.node')).toHaveCount(20);
        await act(page, () => click(page, 'Next'));
        // Longer than a glide.
        await page.waitForTimeout(700);
        const place = await box(page.locator('.frame'));
        await expect(page.locator('.node')).toHaveCount(20);
        expect((await boxes(page.locator('.node'))).filter(x => !inside(x, place))).toEqual([]);
        // And it stays there when the graph changes.
        const first = await box(exact(page, 'Step 1'));
        await click(page, 'Next');
        await expect(page.locator('.node')).toHaveCount(30);
        expect((await box(exact(page, 'Step 1'))).width).toBe(first.width);
    });
}

test("orientation 'auto' turns with the data that lets it, not at a later update", async ({ page }) => {
    const options = { orientation: 'auto', autoZoom: true, focus: true, place: { width: '300px', height: '500px' } };
    const lit = { highlight: { nodes: ['s0', 's1'] } };
    await steps(page, { ...options, ...chain(2) }, { ...options, ...chain(2), ...lit }, { ...options, ...chain(9), ...lit }, { ...options, ...chain(9), ...lit, flow: true });
    await drag(page, middle(await box(exact(page, 'Step 1'))), 0, 50);
    const down = async () => {
        const [a, b] = await boxes(page.locator('.node'));
        return Math.abs(a.x - b.x) < 5;
    };
    await click(page, 'Next');
    await page.waitForTimeout(600);
    expect(await down()).toBe(false);
    await click(page, 'Next');
    await expect(page.locator('.node')).toHaveCount(9);
    expect(await down()).toBe(true);
    await click(page, 'Next');
    await expect(page.locator('.flow').first()).toBeAttached();
    expect(await down()).toBe(true);
});

test("orientation 'auto' does not turn a graph whose view stays from the same update on", async ({ page }) => {
    const options = { orientation: 'auto', place: { width: '400px', height: '400px' } };
    await steps(page, { ...options, chain: 3, autoZoom: true }, { ...options, chain: 5 });
    await expect(page.locator('.node')).toHaveCount(3);
    const first = await box(exact(page, 'Step 1'));
    await click(page, 'Next');
    await expect(page.locator('.node')).toHaveCount(5);
    const [a, b] = await boxes(page.locator('.node'));
    expect(a.y).toBeCloseTo(b.y, 0);
    expect(await box(exact(page, 'Step 1'))).toEqual(first);
});

test('a label that changes on a highlighted link leaves the view to the person', async ({ page }) => {
    const options = (label: string) => ({ nodes: chain(3).nodes, links: [{ source: 's0', target: 's1', label }, { source: 's1', target: 's2' }], focus: true, highlight: { nodes: ['s0', 's1'] } });
    await steps(page, options('1 rows'), options('2 rows'));
    await drag(page, middle(await box(exact(page, 'Step 1'))), 40, 60);
    const moved = await box(exact(page, 'Step 1'));
    await click(page, 'Next');
    await expect(page.locator('.link-label')).toHaveText('2 rows');
    expect(await box(exact(page, 'Step 1'))).toEqual(moved);
});

test('a line between nodes that were dragged close goes straight to the other one', async ({ page }) => {
    const ab = { nodes: ['a', 'b'].map(id => ({ id, label: id })), links: [{ source: 'a', target: 'b', label: 'a long label here' }], draggingEnabled: true };
    for (const lines of ['right-angled', 'curved', 'straight']) {
        await steps(page, { ...ab, lines });
        await drag(page, middle(await box(exact(page, 'b'))), -150, 60);
        const [a, b] = await boxes(page.locator('.node rect'));
        const points = await page.locator('.line').evaluate((line: SVGPathElement) => Array.from({ length: 100 }, (_, i) => {
            const { x, y } = line.getPointAtLength(line.getTotalLength() * i / 99).matrixTransform(line.getScreenCTM()!);
            return { x, y };
        }));
        const within = (box: Box) => points.filter(p => p.x > box.x + 1 && p.x < box.x + box.width - 1 && p.y > box.y + 1 && p.y < box.y + box.height - 1);
        expect([...within(a), ...within(b)]).toEqual([]);
        expect(points.filter((p, i) => i && p.x < points[i - 1].x - 0.1)).toEqual([]);
    }
});

test('a graph that is emptied while the pointer is down is no trouble, and another one after it is shown anew', async ({ page }) => {
    const other = { nodes: chain(3).nodes.map(x => ({ ...x, id: `t${x.id}` })), links: chain(3).links.map(x => ({ ...x, source: `t${x.source}`, target: `t${x.target}` })), showMiniMap: true };
    await steps(page, { ...chain(3), showMiniMap: true }, { nodes: [], links: [], showMiniMap: true }, other);
    const errors: Error[] = [];
    page.on('pageerror', error => errors.push(error));
    const before = await box(exact(page, 'Step 1'));
    const map = middle(await box(page.locator('.mini-map-back')));
    for (const from of [middle(before), map]) {
        await page.mouse.move(from.x, from.y);
        await page.mouse.down();
        await page.mouse.move(from.x + 30, from.y + 30);
        await withoutClick(page, 'Next');
        await expect(page.locator('.node')).toHaveCount(0);
        await page.mouse.move(from.x + 60, from.y + 60);
        await page.mouse.up();
        await withoutClick(page, 'Next');
        await expect(page.locator('.node')).toHaveCount(3);
        expect(await box(exact(page, 'Step 1'))).toEqual(before);
        await steps(page, { ...chain(3), showMiniMap: true }, { nodes: [], links: [], showMiniMap: true }, other);
    }
    expect(errors).toEqual([]);
});

// All around it, near and far, and on top of it.
const everywhere = [30, 75, 150, 260].flatMap(distance => Array.from({ length: 8 }, (_, i) => [Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4)].map(x => Math.round(x * distance))));
for (const orientation of ['LR', 'RL', 'TB', 'BT']) for (const lines of ['curved', 'straight', 'right-angled']) {
    test(`lines to a dragged node or group have no hooks, wherever it is dragged: ${orientation}, ${lines}`, async ({ page }) => {
        test.setTimeout(60_000);
        // One line with a label, one without, one that goes around a node, and one from a group.
        const nodes = ['a', 'bb', 'moved', 'd'].map(id => ({ id, label: id }));
        const links = [{ source: 'a', target: 'bb' }, { source: 'bb', target: 'moved' }, { source: 'a', target: 'moved' }, { source: 'moved', target: 'd', label: 'reads' }];
        await steps(page, { nodes, links, clusters: [{ id: 'g', label: 'Group', childNodeIds: ['bb', 'moved'] }], orientation, lines, draggingEnabled: true, place: { width: '1200px', height: '700px' } });
        await expect(page.locator('.node')).toHaveCount(4);
        const wrong: object[] = [];
        for (const what of ['.node:has-text("moved")', '.group-name']) {
            const start = middle(await box(page.locator(what)));
            await page.mouse.move(start.x, start.y);
            await page.mouse.down();
            for (const [dx, dy] of everywhere) {
                await page.mouse.move(start.x + dx, start.y + dy);
                wrong.push(...(await page.locator('.line').evaluateAll(hooksOf)).map(x => ({ what, dx, dy, ...x })));
            }
            await page.mouse.move(start.x, start.y);
            await page.mouse.up();
        }
        expect(wrong).toEqual([]);
    });
}

for (const lines of ['curved', 'straight', 'right-angled']) {
    test(`a label stays in a gap of its line when a node is dragged: ${lines}`, async ({ page }) => {
        const nodes = ['a', 'bb', 'cc', 'dd', 'ee'].map(id => ({ id, label: id }));
        const links = [['a', 'bb'], ['a', 'cc'], ['a', 'dd'], ['bb', 'ee'], ['a', 'ee']].map(([source, target]) => ({ source, target, label: `${source} to ${target}` }));
        await steps(page, { nodes, links, lines, draggingEnabled: true });
        const label = page.locator('.link-label');
        const aside = () => page.locator('.line').evaluateAll(all => (all as SVGPathElement[]).map((line, i) => {
            const label = document.querySelectorAll('.link-label')[i].getBoundingClientRect();
            const [x, y] = [label.x + label.width / 2, label.y + label.height / 2];
            const cut = !document.elementsFromPoint(x, y).some(found => found.matches('.line, .reach'));
            const distances = Array.from({ length: 600 }, (_, k) => line.getPointAtLength(line.getTotalLength() * k / 599).matrixTransform(line.getScreenCTM()!)).map(p => Math.hypot(p.x - x, p.y - y));
            return cut && Math.min(...distances) < 2;
        }));
        await expect(label).toHaveCount(5);
        expect(await aside()).toEqual([true, true, true, true, true]);
        await drag(page, middle(await box(node(page, 'bb').first())), 45, -30);
        await drag(page, middle(await box(node(page, 'ee').first())), -30, 50);
        expect(await aside()).toEqual([true, true, true, true, true]);
    });
}

test('a graph that comes back after loading is as the person left it', async ({ page }) => {
    const graph = { ...chain(3), draggingEnabled: true };
    await steps(page, graph, { nodes: [], links: [] }, graph);
    await drag(page, { x: 60, y: 60 }, 40, 70);
    await drag(page, middle(await box(exact(page, 'Step 2'))), 0, -80);
    const moved = await boxes(page.locator('.node'));
    await click(page, 'Next');
    await expect(page.locator('.node')).toHaveCount(0);
    await click(page, 'Next');
    await expect(page.locator('.node')).toHaveCount(3);
    expect(await boxes(page.locator('.node'))).toEqual(moved);
    // Also where a highlight was in view.
    const lit = { ...chain(12), focus: true, highlight: { nodes: ['s1'] } };
    await steps(page, lit, { nodes: [], links: [] }, lit);
    await drag(page, { x: 60, y: 60 }, 40, 70);
    const there = await box(exact(page, 'Step 2'));
    await click(page, 'Next');
    await expect(page.locator('.node')).toHaveCount(0);
    await click(page, 'Next');
    await expect(page.locator('.node')).toHaveCount(12);
    expect(await box(exact(page, 'Step 2'))).toEqual(there);
});

test('a long right-angled line gets no steps when one of its ends is dragged', async ({ page }) => {
    const { nodes, links } = chain(5);
    await steps(page, { nodes, links: [...links, { id: 'back', source: 's4', target: 's0' }], lines: 'right-angled', draggingEnabled: true });
    const corners = async () => (await page.locator('.line').last().getAttribute('d'))!.split('Q').length - 1;
    const before = await corners();
    await drag(page, middle(await box(exact(page, 'Step 1'))), 0, -6);
    expect(await corners()).toBeLessThanOrEqual(before);
});

test('a press takes the focus from a field, and one whose end the page is not told ends at the next move', async ({ page }) => {
    await steps(page, chain(3));
    await page.locator('.field').focus();
    const first = middle(await box(node(page, 'Step 1')));
    await page.mouse.click(first.x, first.y);
    await expect(page.locator('.field')).not.toBeFocused();
    const before = await box(node(page, 'Step 1'));
    await page.mouse.move(first.x, first.y);
    await page.mouse.down();
    await page.evaluate(([x, y]) => window.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, buttons: 0, clientX: x + 50, clientY: y })), [first.x, first.y]);
    await page.mouse.move(first.x + 80, first.y);
    await page.mouse.up();
    expect(await box(node(page, 'Step 1'))).toEqual(before);
});

test('a group with a long name covers no other node, and a loop stays at its node', async ({ page }) => {
    const nodes = ['r', 'a', 'b', 'c'].map(id => ({ id, label: id }));
    const links = [...['a', 'b', 'c'].map(target => ({ source: 'r', target })), { source: 'a', target: 'a' }];
    const clusters = [{ id: 1, label: 'A name that says all there is to say about the few nodes that are in this group of nodes', childNodeIds: ['a', 'b'] }];
    for (const orientation of ['TB', 'LR']) {
        await steps(page, { nodes, links, clusters, orientation });
        await expect(page.locator('.node')).toHaveCount(4);
        const group = await box(page.locator('.group rect'));
        const [r, a, b, c] = await boxes(page.locator('.node rect'));
        expect([a, b].every(x => inside(x, group)) && inside(await box(page.locator('.group-name')), group)).toBe(true);
        expect([r, c].filter(x => overlap(x, group))).toEqual([]);
        const ends = await page.locator('.line').last().evaluate((line: SVGPathElement) => [0, line.getTotalLength()].map(at => {
            const { x, y } = line.getPointAtLength(at).matrixTransform(line.getScreenCTM()!);
            return { x, y, width: 0, height: 0 };
        }));
        expect(ends.map(end => inside(end, { x: a.x - 20, y: a.y - 20, width: a.width + 40, height: a.height + 40 }))).toEqual([true, true]);
    }
});

test('a group and a node may have any id', async ({ page }) => {
    await steps(page, { nodes: ['1', 'group 1', 'node 1'].map(id => ({ id, label: id })), links: [{ source: '1', target: 'group 1' }], clusters: [{ id: 1, label: 'One', childNodeIds: ['1', 'group 1'] }] });
    await expect(page.locator('.node')).toHaveCount(3);
    const [a, b, c] = await boxes(page.locator('.node'));
    expect(overlap(a, b) || overlap(b, c) || overlap(a, c)).toBe(false);
});

test('spacing, label size and label width are as given', async ({ page }) => {
    const nodes = ['a', 'b', 'c'].map(id => ({ id, label: `${id} is a node` }));
    const links = ['b', 'c'].map(target => ({ source: 'a', target }));
    const measured = async (options: object) => {
        await steps(page, { nodes, links, ...options });
        await expect(page.locator('.node')).toHaveCount(3);
        const [a, b, c] = await boxes(page.locator('.node rect'));
        return [b.x - a.x - a.width, Math.abs(c.y - b.y) - b.height, await page.locator('.node text').first().evaluate(x => parseFloat(getComputedStyle(x).fontSize)), await page.locator('.node').first().locator('text > tspan').count()].map(Math.round);
    };
    expect(await measured({})).toEqual([72, 20, 14, 1]);
    expect(await measured({ rankPadding: 30, nodePadding: 50, labelSize: 18, labelMaxWidth: 50 })).toEqual([30, 50, 18, 2]);
});

test('lines are straight up to their arrow, curved or right-angled, with rounded corners', async ({ page }) => {
    const nodes = ['a', 'b', 'c'].map(id => ({ id, label: id }));
    for (const [lines, shape] of [['straight', /^M[^A-Z]+L[^A-Z]+Q[^A-Z]+L[^A-Z]+$/], ['curved', /^M[^A-Z]+(C[^A-Z]+)+$/], ['right-angled', /^M[^A-Z]+(L[^A-Z]+Q[^A-Z]+){2}L[^A-Z]+$/]] as const) {
        await steps(page, { nodes, links: ['b', 'c'].map(target => ({ source: 'a', target })), lines });
        await expect(page.locator('.line').first()).toHaveAttribute('d', shape);
        // Q x,y: the corner itself, and before it where the line leaves it.
        const corners = [...(await page.locator('.line').first().getAttribute('d'))!.matchAll(/([\d.-]+),([\d.-]+)Q([\d.-]+),([\d.-]+)/g)].map(x => x.slice(1).map(Number));
        expect(corners.filter(([x, y, cornerX, cornerY]) => Math.hypot(x - cornerX, y - cornerY) < 4)).toEqual([]);
    }
});

test('right-angled lines that cross turn apart from each other, whatever the widths of their nodes', async ({ page }) => {
    for (const [c, d, options] of [['Report A', 'Report BB', {}], ['Reports', 'Reports', { rankPadding: 50 }]] as const) {
        const nodes = [['a', 'orders'], ['b', 'customers'], ['c', c], ['d', d]].map(([id, label]) => ({ id, label }));
        const links = ['ac', 'ad', 'bc', 'bd'].map(([source, target]) => ({ source, target }));
        await steps(page, { nodes, links, lines: 'right-angled', ...options });
        await expect(page.locator('.line')).toHaveCount(4);
        // Where the lines a-d and b-c turn: the first corner of each.
        const [, down, up] = await page.locator('.line').evaluateAll(all => all.map(line => parseFloat(line.getAttribute('d')!.split('Q')[1])));
        expect(Math.abs(down - up)).toBeGreaterThanOrEqual(7.9);
    }
});

test('a line has room to turn between its label and its node, and a loop takes no more than its label', async ({ page }) => {
    const nodes = ['a', 'b', 'c'].map(id => ({ id, label: id }));
    const links = [{ source: 'a', target: 'b', label: 'reads' }, { source: 'b', target: 'c' }];
    await steps(page, { nodes, links }, { nodes, links: [...links, { source: 'b', target: 'b', label: 'tries it once more' }] });
    const [, b] = await boxes(page.locator('.node rect'));
    const reads = await box(page.locator('.link-label'));
    expect(b.x - reads.x - reads.width).toBeGreaterThan(45);
    await click(page, 'Next');
    await expect(page.locator('.link-label')).toHaveCount(2);
    const [, from, to] = await boxes(page.locator('.node rect'));
    const loop = await box(page.locator('.link-label').last());
    expect(to.x - from.x - from.width - (loop.width - from.width) / 2).toBeLessThan(72 + 10);
});

test('ids, sizes and lists may be empty or not what they should be, and the graph is still drawn', async ({ page }) => {
    const { nodes, links } = chain(3);
    const odd: Record<string, object> = {
        'links with an empty id': { nodes, links: links.map(link => ({ ...link, id: '' })) },
        'sizes as text': { nodes: nodes.map(x => ({ ...x, dimension: { width: '100px', height: 'auto' } })), links, rankPadding: '30px', nodePadding: 'x', labelSize: '1.5em', labelMaxWidth: '' },
        'text for a list': { nodes, links, clusters: [{ id: 1, label: 'g', childNodeIds: 's0' }], highlight: { nodes: 's0', links: 'l0' } },
    };
    for (const [name, options] of Object.entries(odd)) {
        await steps(page, options, { nodes: 'none', links: {} });
        await expect(page.locator('.node'), name).toHaveCount(3);
        await expect(page.locator('.line'), name).toHaveCount(2);
        const place = await box(page.locator('.frame'));
        expect((await boxes(page.locator('.node'))).filter(x => !inside(x, place) || x.height < 25), name).toEqual([]);
        await click(page, 'Next');
        await expect(page.locator('.node'), name).toHaveCount(0);
    }
});

test('a node is at least as large as given and never smaller than its label, and a very long word breaks', async ({ page }) => {
    const labels = ['Payment checked by the accounting department', 'https://example.com/a/very/long/address/without/any/space/in/it/that/goes/on', '每个部门的销售报告都会在月底之前发送给所有的客户和供应商以及合作伙伴并存档',
        '12 ฝ่ายบัญชีตรวจสอบใบแจ้งหนี้และยืนยันการชำระเงินก่อนส่งมอบสินค้า', '🇱🇻'.repeat(12), '👩‍🔧'.repeat(12), 'किताबों'.repeat(15), 'ok'];
    const nodes = labels.flatMap((label, i) => [{ id: `${i} free`, label }, { id: `${i} sized`, label, dimension: { width: 120, height: 30 } }]);
    // The place writes its texts in another way, and the labels stay as they are measured.
    await steps(page, { nodes, links: [], orientation: 'TB', autoZoom: true, place: { width: '1200px', textTransform: 'uppercase', letterSpacing: '3px', fontStyle: 'italic' } });
    await expect(page.locator('.node')).toHaveCount(16);
    const [rects, texts] = [await boxes(page.locator('.node rect')), await boxes(page.locator('.node text'))];
    expect(texts.filter((text, i) => !inside(text, rects[i]))).toEqual([]);
    const size = await page.locator('.node rect').evaluateAll(all => all.map(x => ['width', 'height'].map(y => Number(x.getAttribute(y)))));
    expect(size.filter(([width]) => width > 224)).toEqual([]);
    expect(size[15]).toEqual([120, 30]);
    expect(size[1][0]).toBe(120);
    expect(size[1][1]).toBeGreaterThan(50);
    await expect(page.locator('.node').nth(15)).toHaveText('ok');
    // Every line has a row of its own, and no letter is cut in two.
    const rows = await page.locator('.node-label').evaluateAll(all => all.map(label => [...label.children].map(line => ({ text: line.textContent!, y: Math.round(line.getBoundingClientRect().y) }))));
    expect(rows.filter(lines => new Set(lines.map(line => line.y)).size < lines.length)).toEqual([]);
    expect(rows.flat().filter(({ text }) => /^[\u093e-\u094d\u0e31\u0e34-\u0e3a\u0e47-\u0e4e\u200d]|\u200d$/u.test(text) || [...text].filter(x => /[\u{1f1e6}-\u{1f1ff}]/u.test(x)).length % 2)).toEqual([]);
});

test('a node is in the first group that names it, and a group needs no id', async ({ page }) => {
    const { nodes, links } = chain(3);
    await steps(page, { nodes, links, clusters: [{ label: 'First', childNodeIds: ['s0', 's1'] }, { label: 'Second', childNodeIds: ['s1', 's2'] }] });
    await expect(page.locator('.group-name')).toHaveText(['First', 'Second']);
    const groups = await boxes(page.locator('.group rect'));
    expect((await boxes(page.locator('.node'))).map(x => groups.map(group => inside(x, group)))).toEqual([[true, false], [true, false], [false, true]]);
    // And they leave room between each other, however close the nodes may be.
    for (const orientation of ['LR', 'RL', 'TB', 'BT']) for (const padding of [0, 10, 20]) {
        const more = { nodes: [...nodes, { id: 'x', label: 'Beside' }], links: [...links, { source: 's0', target: 'x' }] };
        await steps(page, { ...more, orientation, rankPadding: padding, nodePadding: padding, clusters: [
            { id: 1, label: 'First', childNodeIds: ['s0'] }, { id: 2, label: 'Second', childNodeIds: ['s1', 's2'] }, { id: 3, label: 'Third', childNodeIds: ['x'] },
        ] });
        await expect(page.locator('.group')).toHaveCount(3);
        const all = await boxes(page.locator('.group rect'));
        expect(all.filter((x, i) => all.slice(i + 1).some(y => overlap(x, y))), `${orientation} ${padding}`).toEqual([]);
    }
});

test('a highlight fades the groups that have no part in it', async ({ page }) => {
    const { nodes, links } = chain(3);
    const clusters = [{ id: 1, label: 'First', childNodeIds: ['s0', 's1'] }, { id: 2, label: 'Second', childNodeIds: ['s2'] }];
    await steps(page, { nodes, links, clusters, highlight: { nodes: ['s0'] } }, { nodes, links, clusters });
    await expect(page.locator('.group.faded')).toHaveText(['Second']);
    await expect(page.locator('.group.faded')).toHaveCSS('opacity', '0.25');
    await click(page, 'Next');
    await expect(page.locator('.group.faded')).toHaveCount(0);
});

test('dragging a node moves no view: the graph still follows its data and its place', async ({ page }) => {
    const fan = (length: number) => ({ nodes: chain(length).nodes, links: chain(length).nodes.slice(1).map(x => ({ source: 's0', target: x.id })), draggingEnabled: true });
    const place = { width: '700px', height: '400px' };
    await steps(page, fan(2), fan(8), { ...fan(8), flow: true }, { ...fan(8), place });
    await drag(page, middle(await box(exact(page, 'Step 2'))), 0, 60);
    await click(page, 'Next');
    await expect(page.locator('.node')).toHaveCount(8);
    const shown = await boxes(page.locator('.node'));
    const all = around(shown);
    const frame = await box(page.locator('.frame'));
    expect(middle(all).x).toBeCloseTo(middle(frame).x, 0);
    expect(inside(all, frame)).toBe(true);
    // The page draws the same graph again: nothing moves.
    await drag(page, middle(shown[7]), 100, 0);
    const dragged = await boxes(page.locator('.node'));
    expect(Math.round(dragged[7].x - shown[7].x)).toBe(100);
    await click(page, 'Next');
    await expect(page.locator('.flow')).toHaveCount(7);
    expect(await boxes(page.locator('.node'))).toEqual(dragged);
    // Its place changes: all of it is shown there, and the node keeps its place in the graph.
    await click(page, 'Next');
    await expect(page.locator('.frame')).toHaveCSS('width', '700px');
    await expect.poll(async () => middle(around(await boxes(page.locator('.node')))).x).toBeCloseTo(middle(await box(page.locator('.frame'))).x, 0);
    const [first, , , , , , , last] = await boxes(page.locator('.node'));
    const [before, now] = [(dragged[7].x - dragged[0].x) / dragged[0].width, (last.x - first.x) / first.width];
    expect(now).toBeCloseTo(before, 1);
    // Asked to show all of it, the graph is shown with its dragged node.
    await steps(page, { ...chain(3), draggingEnabled: true }, { ...chain(3), autoZoom: true });
    await drag(page, middle(await box(exact(page, 'Step 3'))), 60, 130);
    await click(page, 'Next');
    await expect.poll(async () => middle(around(await boxes(page.locator('.node')))).y).toBeCloseTo(middle(await box(page.locator('.frame'))).y, 0);
});

// Guards what already worked: it passes on older versions too. Without forgetting where nodes were dragged to when the graph
// changes it fails.
test('nodes that were dragged are laid out anew with another graph, another size of a node, a group or another direction', async ({ page }) => {
    const inLine = async (side: 'x' | 'y') => new Set((await boxes(page.locator('.node'))).map(x => Math.round(x[side] + (side === 'x' ? x.width : x.height) / 2))).size === 1;
    const larger = chain(4).nodes.map((x, i) => i === 3 ? { ...x, label: 'A step with a long name' } : x);
    await steps(page, { ...chain(3), draggingEnabled: true }, { ...chain(4), draggingEnabled: true }, { ...chain(4), nodes: larger, draggingEnabled: true },
        { ...chain(4), nodes: larger, draggingEnabled: true, clusters: [{ id: 'g', label: 'Group', childNodeIds: [larger[0].id] }] }, { ...chain(4), orientation: 'TB' });
    await drag(page, middle(await box(exact(page, 'Step 2'))), 0, 60);
    expect(await inLine('y')).toBe(false);
    await click(page, 'Next');
    await expect(page.locator('.node')).toHaveCount(4);
    expect(await inLine('y')).toBe(true);
    // A box of another size, and a group.
    for (const _ of ['size', 'group']) {
        await drag(page, middle(await box(exact(page, 'Step 2'))), 0, 60);
        expect(await inLine('y')).toBe(false);
        await click(page, 'Next');
        await expect.poll(() => inLine('y')).toBe(true);
    }
    await drag(page, middle(await box(exact(page, 'Step 2'))), 30, 60);
    await click(page, 'Next');
    await expect.poll(() => inLine('x')).toBe(true);
});

test('lines between the same two nodes keep their labels apart, wherever a node is dragged', async ({ page }) => {
    const nodes = ['a', 'b'].map(id => ({ id, label: `Node ${id}` }));
    const links = [['a', 'b', 'reads'], ['a', 'b', 'writes every day'], ['b', 'a', 'asks']].map(([source, target, label]) => ({ source, target, label }));
    for (const lines of ['curved', 'straight', 'right-angled']) {
        await steps(page, { nodes, links, lines, draggingEnabled: true, place: { width: '1000px', height: '800px' } });
        const home = middle(await box(exact(page, 'Node b')));
        const wrong = [];
        for (const [dx, dy] of [[-60, 220], [-160, 220], [-160, -220], [-400, 160], [-520, 0], [60, -250], [-250, 120], [-40, 0], [-60, 0]]) {
            const at = middle(await box(exact(page, 'Node b')));
            await drag(page, at, home.x + dx - at.x, home.y + dy - at.y);
            const labels = await boxes(page.locator('.link-label'));
            const paths = await page.locator('.line').evaluateAll(all => all.map(x => x.getAttribute('d')));
            const nodesNow = await boxes(page.locator('.node'));
            if (labels.some((x, i) => labels.slice(i + 1).some(y => overlap(x, y))) || new Set(paths).size < 3
                || !dy && labels.some(x => nodesNow.some(y => overlap(x, y)))) {
                wrong.push([dx, dy]);
            }
        }
        expect(wrong, lines).toEqual([]);
    }
});

test('no dot is left where a line has no room', async ({ page }) => {
    await steps(page, { ...chain(3), flow: true, draggingEnabled: true });
    await expect(page.locator('.flow')).toHaveCount(2);
    const [at, onto] = [middle(await box(exact(page, 'Step 3'))), middle(await box(exact(page, 'Step 2')))];
    await drag(page, at, onto.x - at.x + 8, 4);
    await expect(page.locator('.flow')).toHaveCount(1);
});

test('a graph in a folded panel keeps its view for when that opens', async ({ page }) => {
    const [open, folded] = [{ display: 'grid', height: '300px' }, { display: 'grid', height: '0px', overflow: 'hidden' }];
    const style = { height: '100%', minHeight: '0' };
    await steps(page, { ...chain(12), style, autoZoom: true, place: folded }, { ...chain(12), style, place: folded }, { ...chain(12), style, place: open });
    await click(page, 'Next');
    await click(page, 'Next');
    await expect(page.locator('.frame')).toHaveCSS('height', '300px');
    const all = async () => around(await boxes(page.locator('.node')));
    await expect.poll(async () => (await all()).width).toBeGreaterThan(500);
    expect(inside(await all(), await box(page.locator('.frame')))).toBe(true);
});

test('a view comes back with the size of its place, also where nothing of it was in sight in between', async ({ page }) => {
    const low = { place: { height: '60px' } };
    const lit = { ...chain(12), focus: true, highlight: { nodes: ['s1'] } };
    for (const options of [chain(12), lit]) {
        await steps(page, options, { ...options, ...low }, options);
        await drag(page, { x: 60, y: 60 }, 40, 90);
        const moved = await box(exact(page, 'Step 2'));
        await click(page, 'Next');
        await expect(page.locator('.frame')).toHaveCSS('height', '60px');
        await expect.poll(async () => inside(await box(exact(page, 'Step 2')), await box(page.locator('.frame')))).toBe(true);
        await click(page, 'Next');
        await expect(page.locator('.frame')).toHaveCSS('height', '300px');
        await expect.poll(() => box(exact(page, 'Step 2'))).toEqual(moved);
    }
});

test('a panel that folds step by step and opens again shows its graph as before', async ({ page }) => {
    const style = { height: '100%', minHeight: '0' };
    const at = (height: number, options: object) => ({ ...options, style, place: { display: 'grid', overflow: 'hidden', height: `${height}px` } });
    const all = async () => around(await boxes(page.locator('.node')));
    const next = async (height: number) => {
        await click(page, 'Next');
        await expect(page.locator('.frame')).toHaveCSS('height', `${height}px`);
        // The graph has seen its new place by the next frame.
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    };
    // Its data has loaded in the meantime.
    const [loading, loaded] = [{ ...chain(12), autoZoom: true }, chain(12)];
    await steps(page, at(300, loading), at(8, loading), at(0, loading), at(0, loaded), at(8, loaded), at(300, loaded));
    const whole = await all();
    for (const height of [8, 0, 0, 8, 300]) await next(height);
    expect(await all()).toEqual(whole);
    // It got a node in the meantime.
    await steps(page, at(300, chain(3)), at(8, chain(3)), at(0, chain(3)), at(0, chain(4)), at(300, chain(4)));
    await drag(page, { x: 60, y: 60 }, 30, 70);
    const moved = await box(exact(page, 'Step 1'));
    for (const height of [8, 0, 0, 300]) await next(height);
    await expect(page.locator('.node')).toHaveCount(4);
    expect(await box(exact(page, 'Step 1'))).toEqual(moved);
});

test('a node dragged where the place got smaller does not bring back the view from before that', async ({ page }) => {
    const small = { ...chain(2), draggingEnabled: true, place: { width: '500px' } };
    await steps(page, { ...small, place: { width: '1200px' } }, small, { ...small, flow: true });
    await drag(page, { x: 60, y: 60 }, 75, 0);
    await click(page, 'Next');
    await expect(page.locator('.frame')).toHaveCSS('width', '500px');
    await expect.poll(async () => inside(await box(exact(page, 'Step 2')), await box(page.locator('.frame')))).toBe(true);
    await drag(page, middle(await box(exact(page, 'Step 1'))), -110, 60);
    const dragged = await boxes(page.locator('.node'));
    await click(page, 'Next');
    await expect(page.locator('.flow')).toHaveCount(1);
    expect(await boxes(page.locator('.node'))).toEqual(dragged);
});

test('a graph that a smaller place would leave out of sight is shown again', async ({ page }) => {
    const small = { ...chain(2), place: { width: '400px' } };
    await steps(page, { ...chain(2), place: { width: '1200px' } }, small);
    const { x, y } = await box(page.locator('.frame'));
    await drag(page, { x: x + 60, y: y + 60 }, 400, 0);
    expect((await box(exact(page, 'Step 1'))).x).toBeGreaterThan(x + 400);
    await click(page, 'Next');
    await expect(page.locator('.frame')).toHaveCSS('width', '400px');
    await expect.poll(async () => inside(around(await boxes(page.locator('.node'))), await box(page.locator('.frame')))).toBe(true);
});

test('the view stands still when the same nodes come in another order, and when a tab opens again after a drag', async ({ page }) => {
    const fan = { nodes: [...chain(20).nodes, { id: 'end', label: 'End' }], links: chain(20).nodes.map(x => ({ source: x.id, target: 'end' })), draggingEnabled: true };
    await steps(page, fan, { ...fan, nodes: [...fan.nodes].reverse(), flow: true }, { ...fan, place: { display: 'none' } }, fan);
    const before = await box(exact(page, 'End'));
    await click(page, 'Next');
    await expect(page.locator('.flow')).toHaveCount(20);
    expect(await box(exact(page, 'End'))).toEqual(before);
    await drag(page, middle(await box(exact(page, 'Step 1'))), -120, 0);
    const dragged = [await box(exact(page, 'End')), await box(exact(page, 'Step 1'))];
    await click(page, 'Next');
    await expect(page.locator('.frame')).toBeHidden();
    await click(page, 'Next');
    await expect(exact(page, 'End')).toBeVisible();
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    expect([await box(exact(page, 'End')), await box(exact(page, 'Step 1'))]).toEqual(dragged);
});

test("orientation 'auto' keeps its way after a node was dragged, until the graph changes", async ({ page }) => {
    const auto = (length: number, place: object) => ({ ...chain(length), orientation: 'auto', draggingEnabled: true, place });
    const [wide, tall] = [{ width: '900px', height: '150px' }, { width: '200px', height: '600px' }];
    await steps(page, auto(5, wide), auto(5, tall), auto(6, tall));
    const down = async () => {
        const [first, , , , last] = await boxes(page.locator('.node'));
        return last.y - first.y > last.x - first.x;
    };
    expect(await down()).toBe(false);
    await drag(page, middle(await box(exact(page, 'Step 2'))), 0, 30);
    await click(page, 'Next');
    await expect(page.locator('.frame')).toHaveCSS('width', '200px');
    // The graph has seen its new place by the next frame.
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    expect(await down()).toBe(false);
    await click(page, 'Next');
    await expect(page.locator('.node')).toHaveCount(6);
    await expect.poll(down).toBe(true);
});

test('a dragged group takes its nodes along', async ({ page }) => {
    await view(page, 3, { draggingEnabled: true, clusters: [{ id: 'g', label: 'Both', childNodeIds: ['s0', 's1'] }] });
    const before = await boxes(page.locator('.node'));
    const name = await box(page.locator('.group-name'));
    await drag(page, middle(name), 30, 50);
    const after = await boxes(page.locator('.node'));
    expect(after.map((x, i) => [x.x - before[i].x, x.y - before[i].y].map(Math.round))).toEqual([[30, 50], [30, 50], [0, 0]]);
});

test('the small map shows where the view is and moves it', async ({ page }) => {
    await view(page, 20, { showMiniMap: true });
    const map = await box(page.locator('.mini-map-back'));
    const shown = () => box(page.locator('.mini-map-shown'));
    const place = await box(page.locator('.frame'));
    await expect(node(page, 'Step 20')).not.toBeInViewport();
    expect(inside(map, place)).toBe(true);
    const before = await shown();
    await page.mouse.click(map.x + map.width - 8, map.y + map.height / 2);
    await expect.poll(async () => inside(await box(node(page, 'Step 20')), place)).toBe(true);
    expect((await shown()).x).toBeGreaterThan(before.x);
    // In a small place it is small, and its frame is no larger than the map.
    await steps(page, { ...chain(3), showMiniMap: true, orientation: 'TB', place: { width: '600px', height: '100px' } });
    const [small, frame, low] = [await box(page.locator('.mini-map-back')), await shown(), await box(page.locator('.frame'))];
    expect(inside(small, low) && inside(frame, small)).toBe(true);
    expect(small.height).toBeLessThanOrEqual(41);
});

test('a highlight fades the rest in place, and focus takes the view there', async ({ page }) => {
    await view(page, 12, { flow: true });
    await expect(page.locator('.flow')).toHaveCount(11);
    const before = await box(node(page, 'Step 1').first());
    await click(page, 'Highlight');
    await expect(page.locator('.node.faded')).toHaveCount(10);
    await expect(page.locator('.node.faded').first()).toHaveCSS('opacity', '0.25');
    await expect(page.locator('.link.lit')).toHaveCount(1);
    await expect(page.locator('.flow')).toHaveCount(1);
    expect(await box(node(page, 'Step 1').first())).toEqual(before);
    await view(page, 12, { focus: true });
    await click(page, 'Highlight');
    const place = await box(page.locator('.frame'));
    await expect.poll(async () => inside(await box(node(page, 'Step 12')), place)).toBe(true);
    await click(page, 'Highlight');
    await expect.poll(async () => (await box(node(page, 'Step 1').first())).x).toBeCloseTo(before.x, 0);
});

test('the view glides to a highlight, also when the page is drawn again on its way, and jumps for those who asked for less motion', async ({ page }) => {
    // Time goes by only when the test says so.
    await page.addInitScript(() => {
        let now = 0;
        performance.now = () => now;
        Object.assign(window, { later: (time: number) => { now += time; } });
    });
    const later = (time: number) => page.evaluate(time => new Promise(resolve => {
        (window as any).later(time);
        requestAnimationFrame(() => requestAnimationFrame(resolve));
    }), time);
    const options = { ...chain(20), focus: true };
    const lit = { ...options, highlight: { nodes: ['s15'] } };
    const x = async () => (await box(exact(page, 'Step 16'))).x;
    await steps(page, options, lit, { ...lit, showMiniMap: true });
    const start = await x();
    await click(page, 'Next');
    await expect(page.locator('.node.faded')).toHaveCount(19);
    expect(await x()).toBe(start);
    await later(250);
    const halfway = await x();
    expect(halfway).toBeLessThan(start - 100);
    await click(page, 'Next');
    await expect(page.locator('.mini-map')).toBeVisible();
    expect(await x()).toBe(halfway);
    await later(300);
    const end = await x();
    expect(end).toBeLessThan(halfway - 100);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await steps(page, options, lit);
    await click(page, 'Next');
    await expect(page.locator('.node.faded')).toHaveCount(19);
    expect(await x()).toBe(end);
});

test('a highlight whose view a person moved is shown again once nothing of the graph is in view', async ({ page }) => {
    const lit = (length: number) => ({ ...chain(length), focus: true, highlight: { nodes: ['s0'] } });
    await steps(page, lit(12), lit(13), lit(2));
    const place = await box(page.locator('.frame'));
    // As far to the left as the pointer gets, twice: only the end of the graph is in view.
    for (const _ of [1, 2]) await drag(page, { x: place.x + 590, y: place.y + 290 }, -580, 0);
    const moved = await box(exact(page, 'Step 12'));
    await click(page, 'Next');
    await expect(page.locator('.node')).toHaveCount(13);
    expect(await box(exact(page, 'Step 12'))).toEqual(moved);
    await click(page, 'Next');
    await expect(page.locator('.node')).toHaveCount(2);
    expect(inside(await box(exact(page, 'Step 1')), place)).toBe(true);
});

test('a view that a person moved is kept while the graph changes in a closed tab', async ({ page }) => {
    const closed = { place: { display: 'none' } };
    await steps(page, chain(3), { ...chain(3), ...closed }, { ...chain(4), ...closed }, chain(4));
    await drag(page, middle(await box(exact(page, 'Step 1'))), 30, 70);
    const moved = await box(exact(page, 'Step 1'));
    for (const _ of [1, 2, 3]) await click(page, 'Next');
    await expect(exact(page, 'Step 4')).toBeVisible();
    await expect.poll(() => box(exact(page, 'Step 1'))).toEqual(moved);
});

test('a graph is in the middle of what its padding leaves, also after a closed tab', async ({ page }) => {
    const padded = { ...chain(3), style: { padding: '0 0 60px 150px', boxSizing: 'border-box' } };
    await steps(page, padded, { ...padded, place: { display: 'none' } }, padded);
    const place = await box(page.locator('.frame'));
    const inTheMiddle = async () => {
        const { x, y } = middle(around(await boxes(page.locator('.node'))));
        expect(x).toBeCloseTo(place.x + 150 + (place.width - 150) / 2, 0);
        expect(y).toBeCloseTo(place.y + (place.height - 60) / 2, 0);
    };
    await inTheMiddle();
    await click(page, 'Next');
    await expect(page.locator('.frame')).toBeHidden();
    await click(page, 'Next');
    await expect(inTheMiddle).toPass({ timeout: 3_000 });
});

test('labels are measured again when their font has loaded', async ({ page }) => {
    await view(page, 2);
    const before = await box(page.locator('.node rect').first());
    // As a font of the page that arrives late.
    await page.locator('drayman-ngx-graph').evaluate((graph: HTMLElement) => {
        graph.style.fontFamily = 'monospace';
        graph.style.fontWeight = '700';
        document.fonts.dispatchEvent(new Event('loadingdone'));
    });
    await expect.poll(async () => (await box(page.locator('.node rect').first())).width).toBeGreaterThan(before.width + 5);
    const [rects, texts] = [await boxes(page.locator('.node rect')), await boxes(page.locator('.node text'))];
    expect(texts.filter((text, i) => !inside(text, rects[i]))).toEqual([]);
});

test('highlighted links light their ends, a dot runs along the links that are named, and focus follows them', async ({ page }) => {
    const { nodes } = chain(3);
    const links = [{ id: 'l0', source: 's0', target: 's1' }, { id: 'l1', source: 's0', target: 's1' }, { id: 'l2', source: 's1', target: 's2' }];
    await steps(page, { nodes, links, highlight: { links: ['l0'] }, flow: ['l2'], focus: true }, { nodes, links, highlight: { links: ['l1'] }, flow: ['l2'], focus: true });
    await expect(page.locator('.node:not(.faded)')).toHaveText(['Step 1', 'Step 2']);
    await expect(page.locator('.link').nth(2).locator('.flow')).toHaveCSS('fill', 'rgb(255, 72, 0)');
    await expect(page.locator('.flow')).toHaveCount(1);
    const before = await box(node(page, 'Step 1'));
    await drag(page, middle(before), 0, 60);
    await click(page, 'Next');
    await expect.poll(async () => Math.round((await box(node(page, 'Step 1'))).y)).toBe(Math.round(before.y));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(page.locator('.flow')).toBeHidden();
});

test('a tooltip closes when its node goes away under the pointer', async ({ page }) => {
    const tipped = (length: number, options = {}) => ({ ...chain(length), nodes: chain(length).nodes.map(x => ({ ...x, data: { tooltip: `About ${x.label}` } })), ...options });
    const tooltip = page.locator('.mat-tooltip');
    const open = async () => {
        await page.mouse.move(5, 5);
        await exact(page, 'Step 2').hover();
        await expect(tooltip).toHaveText('About Step 2');
    };
    await steps(page, tipped(3), tipped(3, { flow: true }), tipped(3, { orientation: 'TB' }));
    // Drawn again in the same place, it stays.
    await open();
    await withoutClick(page, 'Next');
    await expect(page.locator('.flow')).toHaveCount(2);
    await expect(tooltip).toHaveText('About Step 2');
    // Moved by its data, by the wheel, and with the graph.
    await withoutClick(page, 'Next');
    await expect(tooltip).toHaveCount(0);
    await open();
    await page.mouse.wheel(0, -200);
    await expect(tooltip).toHaveCount(0);
    // Also where the person keeps the view and only the graph in it changes.
    await steps(page, tipped(3), tipped(3, { rankPadding: 100 }));
    await drag(page, { x: 30, y: 60 }, 0, 40);
    await open();
    await withoutClick(page, 'Next');
    await expect(tooltip).toHaveCount(0);
    for (const draggingEnabled of [false, true]) {
        await steps(page, tipped(3, { draggingEnabled }));
        await open();
        // Less than would take the pointer off the node.
        await drag(page, middle(await box(exact(page, 'Step 2'))), 8, 0);
        await expect(tooltip).toHaveCount(0);
    }
});

// Guards what already worked: it passes on older versions too.
test('an open tooltip follows its node', async ({ page }) => {
    await view(page, 3);
    await node(page, 'Step 2').hover();
    const tooltip = page.locator('.mat-tooltip');
    await expect(tooltip).toHaveText('Step 2 is waiting, 0');
    await withoutClick(page, 'Again');
    await expect(tooltip).toHaveText('Step 2 is waiting, 1');
    expect(middle(await box(tooltip)).x).toBeCloseTo(middle(await box(node(page, 'Step 2'))).x, -1);
});

test('only what a click opens shows a hand', async ({ page }) => {
    await view(page, 2);
    await expect(node(page, 'Step 1')).not.toHaveCSS('cursor', 'pointer');
    await view(page, 2, { clicks: true });
    await expect(node(page, 'Step 1')).toHaveCSS('cursor', 'pointer');
    await expect(page.locator('.link')).not.toHaveCSS('cursor', 'pointer');
});

test('colours can be read on light and on dark, and nodes take their own', async ({ page }) => {
    await page.goto('/graph-colours');
    const looks = (card: string) => page.locator(`.${card} .node`).evaluateAll(all => all.map(x => ['rect', 'text'].map(y => getComputedStyle(x.querySelector(y)!).fill)));
    const [forest, canvas, white] = ['rgb(25, 50, 50)', 'rgb(231, 227, 217)', 'rgb(255, 255, 255)'];
    const own = [['rgb(130, 173, 148)', forest], ['rgb(0, 0, 128)', 'rgb(255, 255, 0)']];
    // On a node that is see-through the text is as on what lies behind it.
    const clear = (text: string) => ['rgba(0, 0, 0, 0)', text];
    for (const card of ['open', 'tab']) await expect.poll(() => looks(card)).toEqual([[forest, white], ...own, clear(forest)]);
    await expect(page.locator('.open .node rect').first()).toHaveAttribute('rx', '8');
    await expect(page.locator('.open .group rect')).toHaveAttribute('rx', '14');
    await expect(page.locator('.open .group-name')).toHaveCSS('font-weight', '500');
    await click(page, 'Next');
    await expect.poll(() => looks('open')).toEqual([[canvas, forest], ...own, clear(canvas)]);
    // A wash: the name is in the text colour, also on a group of the same colour.
    await expect(page.locator('.open .group rect')).toHaveCSS('fill-opacity', '0.25');
    await expect(page.locator('.open .link-label')).toHaveCSS('fill', canvas);
    await click(page, 'Next');
    await expect.poll(() => looks('tab')).toEqual([[canvas, forest], ...own, clear(canvas)]);
});

test('a graph is as high as its place, or has a height of its own', async ({ page }) => {
    await open(page, '/graph-height', 6);
    const heights = async () => (await boxes(page.locator('drayman-ngx-graph'))).map(x => x.height);
    await expect.poll(heights).toEqual([300, 120, 220]);
    for (const width of [1000, 900, 1100]) await page.setViewportSize({ width, height: 700 });
    await page.waitForTimeout(300);
    expect(await heights()).toEqual([300, 120, 220]);
});

// Guards what already worked: it passes on older versions too.
test('a graph on a scaled display is the same size and its labels fit', async ({ browser, page: usual }) => {
    await open(usual, '/graph-labels', 9);
    const context = await browser.newContext({ deviceScaleFactor: 1.25, viewport: { width: 1000, height: 660 } });
    const page = await context.newPage();
    await open(page, '/graph-labels', 9);
    const [rects, texts] = [await boxes(page.locator('.node rect')), await boxes(page.locator('.node text'))];
    expect(texts.filter((text, i) => !inside(text, rects[i]))).toEqual([]);
    const usualRects = await boxes(usual.locator('.node rect'));
    expect(rects.filter((x, i) => Math.abs(x.width - usualRects[i].width) > 1 || Math.abs(x.height - usualRects[i].height) > 1)).toEqual([]);
    await context.close();
});

test('a graph that leaves the page writes nothing in the console', async ({ page }) => {
    // The page is drawn again before the graph is cleaned up.
    await lateTimers(page);
    await page.goto('/graph-leaves');
    await expect(node(page, 'Orders')).toBeVisible();
    await click(page, 'Close');
    await expect(page.getByText('Closed')).toBeVisible();
    await page.waitForTimeout(200);
});
