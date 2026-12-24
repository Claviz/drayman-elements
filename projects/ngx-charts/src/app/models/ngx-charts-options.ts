export type DraymanNgxChartType =
    | 'pie'
    | 'advancedPie'
    | 'pieGrid'
    | 'verticalBar'
    | 'horizontalBar'
    | 'verticalBarGrouped'
    | 'horizontalBarGrouped'
    | 'verticalBarStacked'
    | 'horizontalBarStacked'
    | 'verticalBarNormalized'
    | 'horizontalBarNormalized'
    | 'numberCard'
    | 'gauge'
    | 'linearGauge'
    | 'area'
    | 'areaNormalized'
    | 'areaStacked'
    | 'line'
    | 'bubble'
    | 'heatMap'
    | 'treeMap'
    | 'polarRadar';

export interface DraymanNgxChartDataItem {
    name: string | number | Date;
    value: number;
    extra?: any;
    min?: number;
    max?: number;
}

export interface DraymanNgxChartBubbleDataItem {
    name: string | number | Date;
    x: number | Date;
    y: number | Date;
    r: number;
    extra?: any;
}

export interface DraymanNgxChartSeries {
    name: string | number;
    series: Array<DraymanNgxChartDataItem | DraymanNgxChartBubbleDataItem>;
}

/** What was clicked: the data point as it is in `results`. A name in the legend comes as its `name` alone. */
export interface DraymanNgxChartSelection {
    /** As it is in `results`. A name given as a Date comes as its ISO text. */
    name: any;
    value?: number;
    /** The series the point belongs to, in charts with several. */
    series?: any;
    /** The name as the chart writes it. */
    label?: string;
    extra?: any;
    /** A bubble's place and size. */
    x?: any;
    y?: any;
    r?: number;
}

export interface DraymanNgxCharts {
    /**
     * Executed when a data point or a name in the legend is clicked. Without it (and without onDblClick on a pie) the
     * chart shows no hand.
     */
    onSelect?: ElementEvent<DraymanNgxChartSelection>;
    /**
     * Executed when the pointer enters a data point: `value` is the point, `entries` every point that is active.
     */
    onActivate?: ElementEvent<{ value: any; entries: any[] }>;
    /**
     * Executed when the pointer leaves a data point: `value` is the point, `entries` every point still active.
     */
    onDeactivate?: ElementEvent<{ value: any; entries: any[] }>;
    /**
     * Executed when a pie slice is double-clicked: `data` is the slice.
     */
    onDblClick?: ElementEvent<{ data: DraymanNgxChartSelection }>;
    type: DraymanNgxChartType;
    /**
     * Chart data. Most charts accept either a single series of `{ name, value }`
     * items or a multi-series array of `{ name, series }` items. Bubble charts
     * use `{ name, x, y, r }` points. Linear gauges use `value` instead.
     *
     * A name (or a bubble's x or y) given as a Date is drawn as a date, on lines, areas and bubbles along a time axis. When
     * every Date is midnight UTC, as a DATE from a database is, they are days, the same for every viewer; otherwise times
     * are in the viewer's time zone. A point without a value is left out; in plain bars its name keeps its place. So is a bubble
     * without an x or y; one without an r is as small as the smallest. A missing name is an empty one; on lines and areas
     * along dates or numbers its point is left out. A number may come as text such as '12.5'; a click gives it as a number.
     */
    results?: any[];
    /**
     * Fixed chart dimensions `[width, height]`. When omitted, the whole chart, with its legend, fills the element, which
     * takes its height from its own style or its parent, or is 300px high when neither gives one.
     */
    view?: [number, number];
    /** A heading over the legend. None by default. */
    legendTitle?: string;
    /**
     * Colours of the chart: `{ domain: ['#193232', '#82AD94'] }` or the name of an ngx-charts scheme, such as 'cool'. By default
     * Claviz's chart colours: forest for one series, the brand's order for several (also for plain bars with a legend), sage to
     * forest for a scale of values (heat maps and schemeType 'linear'). When the element's text colour is light, the colours
     * are those that can be seen on forest.
     */
    scheme?: any;
    /**
     * Enable animations. Advanced pies, pie grids and tree maps with a `valueFormat` or `locale` stand still.
     */
    animations?: boolean;
    /**
     * Show or hide the legend.
     */
    legend?: boolean;
    /**
     * Show or hide pie labels.
     */
    labels?: boolean;
    customColors?: any;
    schemeType?: 'ordinal' | 'linear';
    explodeSlices?: boolean;
    doughnut?: boolean;
    arcWidth?: number;
    gradient?: boolean;
    activeEntries?: any[];
    tooltipDisabled?: boolean;
    tooltipText?: any;
    trimLabels?: boolean;
    maxLabelLength?: number;
    xAxis?: boolean;
    yAxis?: boolean;
    showXAxisLabel?: boolean;
    showYAxisLabel?: boolean;
    xAxisLabel?: string;
    yAxisLabel?: string;
    showGridLines?: boolean;
    trimXAxisTicks?: boolean;
    trimYAxisTicks?: boolean;
    rotateXAxisTicks?: boolean;
    maxXAxisTickLength?: number;
    maxYAxisTickLength?: number;
    xAxisTickFormatting?: any;
    yAxisTickFormatting?: any;
    axisTickFormatting?: any;
    xAxisTicks?: any[];
    yAxisTicks?: any[];
    barPadding?: number;
    groupPadding?: number;
    roundDomains?: boolean;
    roundEdges?: boolean;
    noBarWhenZero?: boolean;
    xScaleMax?: any;
    xScaleMin?: any;
    yScaleMax?: number;
    yScaleMin?: number;
    showDataLabel?: boolean;
    dataLabelFormatting?: any;
    /**
     * How values are written on the value axis, on a scale of colours, in data labels, tooltips, cards, tree maps, advanced
     * pies, pie grids and gauges: Intl.NumberFormat options, such as `{ style: 'currency', currency: 'EUR',
     * maximumFractionDigits: 0 }`. Shares in percent (normalized charts, pie grids) follow `locale` only.
     */
    valueFormat?: Intl.NumberFormatOptions;
    /** The language numbers and dates are written in, such as 'lv-LV'. The browser's by default. */
    locale?: string;
    cardColor?: string;
    bandColor?: string;
    emptyColor?: string;
    innerPadding?: number | number[];
    textColor?: string;
    /** By default the legend is on the right of a chart 600px wide or more and below a narrower one. */
    legendPosition?: 'right' | 'below';
    min?: number;
    max?: number;
    units?: string;
    bigSegments?: number;
    smallSegments?: number;
    showAxis?: boolean;
    showText?: boolean;
    textValue?: string;
    margin?: number[];
    startAngle?: number;
    angleSpan?: number;
    timeline?: boolean;
    autoScale?: boolean;
    rangeFillOpacity?: number;
    showRefLines?: boolean;
    referenceLines?: any[];
    showRefLabels?: boolean;
    /**
     * Baseline used by the standard area chart.
     */
    baseValue?: number | 'auto';
    /**
     * Numeric value rendered by a linear gauge.
     */
    value?: number;
    /**
     * Comparison marker rendered by a linear gauge.
     */
    previousValue?: number;
    maxRadius?: number;
    minRadius?: number;
    label?: string;
    minWidth?: number;
    designatedTotal?: number;
    valueFormatting?: any;
    nameFormatting?: any;
    percentageFormatting?: any;
    labelFormatting?: any;
    showSeriesOnHover?: boolean;
    yAxisMinScale?: number;
    labelTrim?: boolean;
    labelTrimSize?: number;
}
