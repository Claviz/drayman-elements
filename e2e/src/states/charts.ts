const single = [{ name: 'Alpha', value: 20 }, { name: 'Beta', value: 36 }, { name: 'Gamma', value: 12 }];
const several = [
    { name: 'North', series: single },
    { name: 'South', series: [{ name: 'Alpha', value: 8 }, { name: 'Beta', value: 14 }, { name: 'Delta', value: 30 }] },
];
const points = [{ name: 'North', series: [{ name: 'One', x: 1, y: 5, r: 3 }, { name: 'Two', x: 4, y: 9, r: 6 }] }];
const days = [{ name: 'Visits', series: [1, 2, 9].map(day => ({ name: new Date(Date.UTC(2026, 11, day)), value: day * 3 })) }];
const axes = { xAxis: true, yAxis: true };

export const chartTypes = {
    ...Object.fromEntries(['pie', 'advancedPie', 'pieGrid', 'verticalBar', 'horizontalBar', 'numberCard', 'gauge', 'treeMap']
        .map(type => [type, { type, results: single }])),
    ...Object.fromEntries(['verticalBarGrouped', 'horizontalBarGrouped', 'verticalBarStacked', 'horizontalBarStacked', 'verticalBarNormalized',
        'horizontalBarNormalized', 'area', 'areaNormalized', 'areaStacked', 'line', 'heatMap', 'polarRadar']
        .map(type => [type, { type, results: several, ...axes }])),
    bubble: { type: 'bubble', results: points, ...axes },
    linearGauge: { type: 'linearGauge', value: 40, previousValue: 60 },
};

const still = Object.fromEntries(Object.entries({
    ...chartTypes,
    'bars without data': { type: 'verticalBar', results: [], ...axes, showXAxisLabel: true, xAxisLabel: 'Region' },
    'horizontal bars without data': { type: 'horizontalBar', results: [], ...axes, showYAxisLabel: true, yAxisLabel: 'Region' },
    'bars with a legend, labels and amounts': {
        type: 'verticalBar', results: single, ...axes, legend: true, legendTitle: 'Teams', showDataLabel: true, valueFormat: { style: 'currency', currency: 'EUR' }, locale: 'de',
        customColors: [{ name: 'Beta', value: '#FF4800' }],
    },
    'stacked bars with a legend on the right': { type: 'verticalBarStacked', results: several.slice(1), ...axes, legend: true, legendPosition: 'right', scheme: { domain: ['#123456', '#654321'] } },
    'a line of days': { type: 'line', results: days, ...axes, showGridLines: false },
    'a doughnut with labels': { type: 'pie', results: single, doughnut: true, labels: true },
    'a gauge with its own scale': { type: 'gauge', results: single.slice(1), min: -50, max: 400, units: 'km' },
    'half a gauge without a scale': { type: 'gauge', results: single, showAxis: false, startAngle: -90, angleSpan: 180, textValue: 'Half', bigSegments: 4, smallSegments: 2 },
    'a gauge with margins and no text': { type: 'gauge', results: single, margin: [30, 30, 30, 30], showText: false, legend: true },
    'a linear gauge without the value before': { type: 'linearGauge', value: 25, min: 10, max: 50 },
    'a line with reference lines and a timeline': {
        type: 'line', results: days, ...axes, timeline: true, autoScale: true, showRefLines: true, showRefLabels: false,
        referenceLines: [{ name: 'Low', value: 5 }, { name: 'High', value: 20 }],
    },
    'a line whose reference lines have no list': { type: 'line', results: days, ...axes, showRefLines: true, xScaleMin: new Date(Date.UTC(2026, 10, 25)), xScaleMax: new Date(Date.UTC(2026, 11, 15)) },
    'an area on a scale of its own': { type: 'area', results: several, ...axes, baseValue: 5, yScaleMin: -10, yScaleMax: 60, yAxisTicks: [0, 30, 60], schemeType: 'linear', gradient: true },
    'groups with other bars and axes': {
        type: 'verticalBarGrouped', results: several, ...axes, barPadding: 2, groupPadding: 40, roundEdges: false, noBarWhenZero: false, roundDomains: true, gradient: true,
        showXAxisLabel: true, xAxisLabel: 'Region', showYAxisLabel: true, yAxisLabel: 'Visits', trimXAxisTicks: false, trimYAxisTicks: false, rotateXAxisTicks: false,
        activeEntries: [{ name: 'Beta' }], tooltipDisabled: true,
    },
    'bars with short names and few ticks': { type: 'horizontalBar', results: single, ...axes, maxXAxisTickLength: 3, maxYAxisTickLength: 3, xAxisTicks: [0, 20, 40] },
    'a pie with other slices and long names': { type: 'pie', results: single, labels: true, trimLabels: false, maxLabelLength: 3, explodeSlices: true, arcWidth: 0.5, view: [300, 200] },
    'pies of a given total': { type: 'pieGrid', results: single, designatedTotal: 200, minWidth: 100, label: 'Of 200' },
    'cards in other colours': { type: 'numberCard', results: single, cardColor: '#193232', bandColor: '#FF4800', emptyColor: '#E7E3D9', textColor: '#FFFFFF', innerPadding: 4, designatedTotal: 200 },
    'a heat map with a scale in amounts': { type: 'heatMap', results: several, ...axes, legend: true, valueFormat: { style: 'currency', currency: 'EUR' }, locale: 'de' },
    'bubbles of other sizes': { type: 'bubble', results: points, ...axes, minRadius: 8, maxRadius: 30 },
    'a radar with cut names': { type: 'polarRadar', results: several, ...axes, labelTrimSize: 2, labelTrim: true, yAxisMinScale: 100, showSeriesOnHover: false, rangeFillOpacity: 0.6 },
}).map(([name, state]) => [name, { ...state, animations: false }]));

// By default charts move and count up to what they show. That takes a second or two each time, so these are few: the same type
// with other data, and what is written or placed after it is drawn.
const west = [...several, { name: 'West', series: [{ name: 'Alpha', value: 25 }, { name: 'Beta', value: 5 }, { name: 'Delta', value: 12 }] }];
const large = single.map(x => ({ ...x, value: x.value * 1_234_567 }));
const moving = {
    'pies of a grid': { type: 'pieGrid', results: single },
    'pies of a grid with a label': { type: 'pieGrid', results: single, label: 'Visits' },
    'pies of a grid with amounts': { type: 'pieGrid', results: single, valueFormat: { style: 'currency', currency: 'EUR' }, locale: 'de' },
    'an advanced pie': { type: 'advancedPie', results: single, label: 'Visits' },
    'cards': { type: 'numberCard', results: large },
    'fewer cards': { type: 'numberCard', results: single.slice(1) },
    'areas in a gradient': { type: 'area', results: several, ...axes, gradient: true },
    'more areas in a gradient': { type: 'area', results: west, ...axes, gradient: true },
    'more normalized areas on a scale of colours': { type: 'areaNormalized', results: west, ...axes, schemeType: 'linear' },
    'bars with long labels': { type: 'verticalBar', results: large, ...axes, showDataLabel: true },
    'bars with short labels': { type: 'verticalBar', results: single, ...axes, showDataLabel: true },
    'bars with long names': { type: 'verticalBar', results: 'ABCDEFGH'.split('').map((x, i) => ({ name: `Department ${x}`, value: i + 1 })), ...axes, showDataLabel: true },
    'bars below zero': { type: 'verticalBar', results: single.map(x => ({ ...x, value: -x.value })), ...axes, showDataLabel: true },
    'horizontal groups with long labels': { type: 'horizontalBarGrouped', results: [{ name: 'North', series: large }], ...axes, showDataLabel: true },
    'horizontal groups with short names under the axis': { type: 'horizontalBarGrouped', results: [{ name: 'North', series: single }], ...axes, showDataLabel: true },
    'horizontal groups with labels above and below zero': {
        type: 'horizontalBarGrouped', results: several.map(x => ({ ...x, series: x.series.map((y, i) => ({ ...y, value: i ? y.value : -y.value })) })), ...axes, showDataLabel: true,
    },
    'horizontal groups with amounts': {
        type: 'horizontalBarGrouped', results: [{ name: 'North', series: large }], ...axes, showDataLabel: true, valueFormat: { notation: 'compact' }, locale: 'en',
    },
    'a heat map': { type: 'heatMap', results: west, ...axes },
    'a line': { type: 'line', results: west, ...axes },
};

export const charts = { 'without animations': still, 'with animations': moving };
