import type { Locator } from '@playwright/test';

export type Mark = { is: string; at: number[]; path: number[]; off: number; text?: string; drawn: boolean; outside: boolean };

// What a person sees in each box, by the box's title: every shape and text, its colours and its place in the box.
export const seen = (boxes: Locator) => boxes.evaluateAll(all => Object.fromEntries(all.map(box => {
    const { x: left, y: top, right, bottom } = box.getBoundingClientRect();
    const marks: Mark[] = [];
    const scrolls = (node: Element | null): boolean => !!node && node !== box && (/auto|scroll/.test(getComputedStyle(node).overflow) || scrolls(node.parentElement));
    const number = /-?\d+(\.\d+)?(e-?\d+)?/g;
    const add = (node: Element, place: DOMRect, path: string, ...is: string[]) => marks.push({
        is: [path.replace(number, '#'), ...is].join(' | '), at: [place.x - left, place.y - top, place.width, place.height].map(Math.round), path: (path.match(number) ?? []).map(Number),
        // How far a path may be off. Elements round sizes down, so on a screen at 125% one that is measured a hair smaller is a
        // pixel smaller.
        off: devicePixelRatio === 1 ? 0.01 : 1,
        // A shape made of the data: a scale's lines come and go with it.
        drawn: node instanceof SVGGeometryElement && node.tagName !== 'line' && !!(place.width || place.height),
        // What a chart cuts off itself, such as a line at its scale's end, or can be scrolled to is not outside.
        outside: !!(place.width || place.height) && !node.closest('[clip-path]') && !scrolls(node) && (place.x < left - 1 || place.y < top - 1 || place.right > right + 1 || place.bottom > bottom + 1),
    });
    const nodes = document.createTreeWalker(box, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    for (let node = nodes.nextNode(); node; node = nodes.nextNode()) {
        const element = node instanceof Element ? node : node.parentElement!;
        if (element.closest('defs') || !element.getClientRects().length || !element.checkVisibility({ opacityProperty: true })) continue;
        const { color, fill, stroke, opacity, backgroundColor } = getComputedStyle(element);
        if (node instanceof Text && node.data.trim()) {
            const range = document.createRange();
            range.selectNodeContents(node);
            marks[add(element, range.getBoundingClientRect(), '', 'text', node.data.trim(), element instanceof SVGElement ? fill : color) - 1].text = node.data.trim();
        } else if (node instanceof SVGGeometryElement) {
            // A gradient's id is made up for each shape.
            add(node, node.getBoundingClientRect(), node.getAttribute('d') ?? '', node.tagName, fill.replace(/url\(.*?\)/, 'gradient'), stroke, opacity);
        } else if (node instanceof HTMLElement && backgroundColor !== 'rgba(0, 0, 0, 0)') {
            add(node, node.getBoundingClientRect(), '', node.tagName, backgroundColor);
        }
    }
    return [box.getAttribute('title')!, marks];
})));

// Places are rounded here and by the browser. A text that is scaled to its room is up to two pixels off, because Linux and
// Windows draw letters in whole pixels.
const near = (a: number[], b: number[], by: number) => a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) <= by);
const same = (a: Mark | undefined, b: Mark | undefined, off = a?.off ?? 0) => !!a && !!b && a.is === b.is && near(a.at, b.at, a.text === undefined ? 1 : 2) && near(a.path, b.path, off);

// The first shape or text of a changed element that a new one has elsewhere, otherwise or not at all. off: how far a path
// may be off, when that isn't what the test is about.
export const difference = (fresh: Mark[], changed: Mark[], off?: number) => {
    const at = Array.from({ length: Math.max(fresh.length, changed.length) }).findIndex((_, i) => !same(fresh[i], changed[i], off));
    const say = (mark?: Mark) => mark ? `${mark.is} at ${mark.at} ${mark.path.map(x => Math.round(x * 10) / 10)}` : 'nothing';
    return at < 0 ? [] : [`a new one has ${say(fresh[at])}, the changed one ${say(changed[at])}`];
};
