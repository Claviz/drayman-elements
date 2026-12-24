import type { Page } from '@playwright/test';
import { oddData } from '../src/states/odd';
import { expect, problemsOf, test } from './fixtures';
import { difference, seen } from './seen';

// Data comes as people and queries leave it: a name is missing, a number comes as text, an item is there twice. An element
// shows the rest of it all the same, writes nothing that isn't in the data, and is right again as soon as its data is.

test.use({ contextOptions: { reducedMotion: 'reduce' } });

// What is still wrong once there was time to draw; nothing as soon as nothing is.
const settled = async (timeout: number, look: () => Promise<string[]>) => {
    const end = Date.now() + timeout;
    let wrong = await look();
    while (wrong.length && Date.now() < end) {
        await new Promise(resolve => setTimeout(resolve, 100));
        wrong = await look();
    }
    return wrong;
};

for (const [element, kinds] of Object.entries(oddData)) for (const [kind, { all }] of Object.entries(kinds)) {
    // What is wrong with the odd data, and after its repair: of all that the element takes, or of one known fault.
    const faults = async (page: Page, timeout: number, known?: string) => {
        const names = known ? [known] : Object.keys(all).filter(x => !all[x].known);
        await page.goto(`/odd-data?element=${element}&kind=${kind}${known ? `&known=${encodeURIComponent(known)}` : ''}`);
        await expect(page.locator('.oddity')).toHaveCount(names.length);
        await expect.poll(async () => (await seen(page.locator('.right'))).right.length).toBeGreaterThan(0);
        const wrong = await settled(timeout, async () => {
            const { right } = await seen(page.locator('.right'));
            const [odd, without] = [await seen(page.locator('.oddity')), await seen(page.locator('.without'))];
            return names.flatMap(name => {
                const oddity = all[name];
                const texts = odd[name].map(x => x.text).filter(x => x !== undefined);
                // What is huge leaves no room for the rest.
                const drawn = (options: any) => options && !name.endsWith(' huge') ? without[JSON.stringify(options)] : [];
                // Names only: the numbers on a scale change with the data.
                const gone = drawn(oddity.without).flatMap(x => x.text !== undefined && JSON.stringify(oddity.without).includes(JSON.stringify(x.text)) && !texts.includes(x.text) ? [x.text] : []);
                const [shapes, expected] = [odd[name], drawn(oddity.shapes ?? oddity.without)].map(x => x.filter(x => x.drawn).length);
                const like = oddity.like ?? '';
                const other = like === 'right' ? right : odd[like];
                return [
                    ...texts.filter(x => /NaN|undefined|null|Infinity|\[object/.test(x)).map(x => `${name}: says "${x}"`),
                    ...gone.length ? [`${name}: ${gone.map(x => `"${x}"`).join(', ')} is gone`] : [],
                    ...shapes < expected ? [`${name}: ${expected - shapes} of ${expected} shapes are gone`] : [],
                    ...!odd[name].length && !oddity.empty ? [`${name}: shows nothing`] : [],
                    ...odd[name].filter(x => x.outside && !oddity.outside && element !== 'drayman-ngx-graph').slice(0, 1).map(x => `${name}: ${x.is} is out of the box at ${x.at}`),
                    ...other ? difference(other, odd[name]).map(x => `${name}: not like ${like}: ${x}`) : [],
                ];
            });
        });
        if (known && wrong.length) return wrong;
        await page.getByRole('button', { name: 'Repair' }).click();
        await expect(page.locator('.repaired')).toHaveCount(names.length);
        return [...wrong, ...await settled(timeout, async () => {
            const { right } = await seen(page.locator('.right'));
            const repaired = await seen(page.locator('.repaired'));
            return names.flatMap(name => difference(right, repaired[name]).map(x => `after ${name}: ${x}`));
        })];
    };

    test(`${element} takes nothing from the rest of its data when something in it is odd: ${kind}`, async ({ page }) => {
        expect(await faults(page, 3_000)).toEqual([]);
    });

    // Each on a page of its own, so that one doesn't hide that another is gone.
    const known = Object.keys(all).filter(x => all[x].known);
    if (known.length) test.fail(`${element} still has the faults with odd data that src/states/known.ts lists: ${kind}`, async ({ context }) => {
        const [left, still, gone]: string[][] = [[...known], [], []];
        await Promise.all([1, 2, 3].map(async () => {
            const page = await context.newPage();
            for (let name = left.pop(); name; name = left.pop()) {
                const problems = problemsOf(page);
                const wrong = [...await faults(page, 500, name), ...problems];
                (wrong.length ? still : gone).push(wrong[0] ?? name);
                page.removeAllListeners();
            }
        }));
        if (gone.length) console.log(`These faults are gone, so take them out of src/states/known.ts: ${kind}, ${gone.join('; ')}`);
        else expect(still, 'Known faults').toEqual([]);
    });
}
