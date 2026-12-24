import { chartTypes } from './charts';
import { graph } from './graph';
import { oddDataFaults } from './known';

// The least each element is shown with, by a name for each kind of data it takes.
const plain: Record<string, Record<string, any>> = {
    'drayman-ngx-charts': Object.fromEntries(Object.entries(chartTypes).map(([type, options]) => [type, { xAxis: true, yAxis: true, legend: true, ...options, animations: false }])),
    'drayman-ngx-graph': { graph: graph.data.groups },
};

// What a query, a file or a form can leave in a field, by what belongs there. A number may come as text, as some databases
// send it, and a field that is left out may come as null.
const odd: Record<string, (value: any) => Record<string, any>> = {
    string: () => ({ 'left out': undefined, 'null': null, 'empty': '', 'zero': 0, 'a year': 2026, 'long': 'A name that is far too long for the place it has here', 'HTML': '<b>Bold</b> & "so"' }),
    number: value => ({ 'left out': undefined, 'null': null, 'as text': String(value), 'an empty text': '', 'another text': 'n/a', 'zero': 0, 'below zero': -7, 'tiny': 0.0004, 'huge': 5e11 }),
    list: value => ({ 'left out': undefined, 'null': null, 'none': [], 'an empty place': [null, ...value], 'the first one twice': [value[0], ...value] }),
};
const kind = (value: any) => Array.isArray(value) ? 'list' : typeof value;
const isRows = (value: any): value is any[] => Array.isArray(value) && value.every(x => typeof x === 'object');
const everywhere = (value: any, field: string, odd: any): any => Array.isArray(value) ? value.map(x => everywhere(x, field, odd))
    : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([key, x]) => [key, key === field ? odd : everywhere(x, field, odd)])) : value;

export type Oddity = {
    options: any;
    // The oddity, or 'right' for the element without any, that this one has to look like.
    like?: string;
    // The same options without what is odd: their names and shapes are there too.
    without?: any;
    // Options with as many shapes, when those are others: an item with an odd name is still drawn.
    shapes?: any;
    // There is nothing to show.
    empty: boolean;
    // It may stand out of its box.
    outside: boolean;
    // A fault the element still has (known.ts).
    known: boolean;
};

const nothing = /^(results|nodes)(\.series)? (left out|null|none)$|^every (value|id) null$/;

// An element's options with one thing odd in its data at a time: a field of a list's first item, or of all items.
const oddities = (options: any) => {
    const all: Record<string, Pick<Oddity, 'options' | 'like' | 'without' | 'shapes'>> = {};
    const add = (name: string, value: any, put: (value: any) => any, without?: any) => {
        for (const [what, odd] of Object.entries(odd_(value))) {
            all[`${name} ${what}`] = {
                options: put(odd), without: /an empty place|twice/.test(what) ? options : without, ...(/\.(name|label)$/.test(name) ? { shapes: options } : {}),
                ...(/^(null|an empty text|another text)$/.test(what) ? { like: `${name} left out` } : what === 'as text' ? { like: 'right' } : {}),
            };
        }
    };
    const odd_ = (value: any) => odd[kind(value)]?.(value) ?? {};
    const walk = (rows: any[], name: string, put: (rows: any[]) => any, none: any) => {
        const [first, ...others] = rows;
        const without = put(others);
        for (const [field, value] of Object.entries(first)) {
            const putField = (value: any) => put([{ ...first, [field]: value }, ...others]);
            add(`${name}.${field}`, value, putField, without);
            if (isRows(value)) walk(value, `${name}.${field}`, putField, none);
            else for (const what of ['null', 'zero']) if (what in odd_(value)) all[`every ${field} ${what}`] = {
                options: everywhere(options, field, odd_(value)[what]),
                // Some charts show items of the same name as one, and a graph those of the same id.
                ...(field === 'label' ? { shapes: options } : /^(name|id)$/.test(field) ? {} : { without: none }),
            };
        }
    };
    for (const [option, value] of Object.entries(options)) {
        const put = (value: any) => ({ ...options, [option]: value });
        if (isRows(value)) walk(value, option, put, put([]));
        if (isRows(value) || typeof value === 'number') add(option, value, put, isRows(value) ? put([]) : undefined);
    }
    return all;
};

const isIn = (list: [RegExp, RegExp][], kind: string, oddity: string) => list.some(([kinds, oddities]) => kinds.test(kind) && oddities.test(oddity));
// What an element has no place for: a share of a total, and an area, can't be below zero. These are not tried.
const limits: [RegExp, RegExp][] = [
    [/Normalized$|^treeMap/, /below zero$/],
    // Along an axis of bubbles that is a name.
    [/^bubble/, /[xy] another text$/],
];
// The first name under a line or an area is at a slant, and a long one begins a few pixels left of the box.
const slanted: [RegExp, RegExp][] = [[/^(line|area)/, /series\.name (long|HTML)$/]];

// Each kind of data an element takes, with its options and everything odd to try.
export const oddData: Record<string, Record<string, { options: any; all: Record<string, Oddity> }>> = Object.fromEntries(Object.entries(plain)
    .map(([element, kinds]) => [element, Object.fromEntries(Object.entries(kinds).map(([kind, options]) => [kind, {
        options,
        all: Object.fromEntries(Object.entries(oddities(options)).filter(([name]) => !isIn(limits, kind, name))
            .map(([name, x]) => [name, { ...x, empty: nothing.test(name), outside: isIn(slanted, kind, name), known: isIn(oddDataFaults, kind, name) }])),
    }]))]));
