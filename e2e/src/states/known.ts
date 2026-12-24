// Faults the elements still have. The tests of these have to fail: once one passes, its fault is gone, and so is its line.

// Odd data that an element doesn't take, by its kind of data and the oddity (tests/odd-data.spec.ts).
export const oddDataFaults: [RegExp, RegExp][] = [
    // Without a name the chart breaks, and so do others on its page.
    [/^(?!numberCard|linearGauge|graph)/, /name (left out|null)$/],
    [/^(?!linearGauge|graph)/, /an empty place$/],
    [/^treeMap/, /name empty$/],
    [/^bubble/, /[xyr] (left out|null)$/],
    // 0NaN
    [/^polarRadar/, /every value null$/],
    // Totals and stacks put the texts one after another: 0203612.
    [/^(advancedPie|pieGrid|gauge|heatMap)|Stacked$|Normalized$/, /value as text$/],
    [/^bubble/, /[xy] as text$/],
    // A name twice in one group: NaN in the console, and the area has no shape there.
    [/^area(Stacked|Normalized)/, /series the first one twice$|every name zero$/],
];

// What a graph writes in the console when it leaves the page (tests/graph.spec.ts).
export const graphLeaving = /attribute \w+: Expected (number|length), "(translate\()?NaN/;
