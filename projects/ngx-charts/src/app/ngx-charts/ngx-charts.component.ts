import { AfterViewChecked, AfterViewInit, ChangeDetectorRef, Component, ElementRef, HostBinding, HostListener, Input, NgZone, OnChanges, OnDestroy, ViewChild } from '@angular/core';
import { TooltipService } from '@swimlane/ngx-charts';

import { DraymanNgxCharts, DraymanNgxChartType } from '../models/ngx-charts-options';
import { knownOrders, writers } from './ngx-charts-fixes';

// Claviz's chart colours (DESIGN.md in claviz-forms-web, "Charts").
const forest = '#193232', canvas = '#E7E3D9', sage = '#82AD94';
const severalSeries = ['#105863', '#82AD94', '#FF4800', '#A7CE5F', '#A1DAB5', '#52805F', '#9E866B', '#FF7322', '#005700', '#6E3025', '#BFBBB4', '#282828'];
// Those that can be seen on forest, after canvas.
const severalSeriesOnDark = [canvas, '#82AD94', '#FF4800', '#A7CE5F', '#A1DAB5', '#9E866B', '#FF7322', '#BFBBB4'];

// Narrower than this, the legend's column on the right (a sixth of the width) has no room for names.
const legendOnRightFrom = 600;

// What a Date becomes on its way to the browser.
const isDate = (value: any) => typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value);
// A day without a time, such as a DATE from a database: midnight on the engine's clock, which is UTC.
const isDay = (value: string) => value.endsWith('T00:00:00.000Z');

const has = (value: any) => value !== undefined && value !== null;
const hasValue = (item: any) => has(item.value);

// Some databases send a number as text, which in a sum is put after the others: 0203612. Another text is no value.
const asNumber = (value: any) => typeof value !== 'string' ? value ?? undefined : value.trim() && isFinite(+value) ? +value : undefined;

// The data without empty places, the numbers this type of chart draws as numbers, and those that are missing left out.
const read = (items: any[], type: DraymanNgxChartType): any[] => items.filter(has).map(item => {
  const result = { ...item };
  const numbers = type === 'bubble' ? ['value', 'x', 'y', 'r'] : /^(area|line)/.test(type) ? ['value', 'min', 'max'] : ['value'];
  for (const field of numbers.filter(x => x in item)) {
    // Along an axis of bubbles there can be dates and names too.
    result[field] = asNumber(item[field]) ?? (/^[xy]$/.test(field) && item[field] || undefined);
  }
  return item.series ? { ...result, series: read(item.series, type) } : result;
});

// What a drawn point knows besides its data. As symbols they don't reach the component with a click.
const shareOfBar = Symbol('share'), withoutSize = Symbol('without size');

// Plain bars: a name without a value keeps its place with no bar. ngx-charts fails on a bar without a value, so it gets
// this one, which draws no bar and which bar labels leave empty.
const noValue = -0;

const escaped = (text: any) => String(text).replace(/[&<>"'`]/g, x => `&#${x.charCodeAt(0)};`);

// Steps from one colour to the other, for a scale of values.
const steps = (from: string, to: string) => {
  const part = (color: string, i: number) => parseInt(color.substr(1 + i * 2, 2), 16);
  return Array.from({ length: 10 }, (_, step) => '#' + [0, 1, 2]
    .map(i => Math.round(part(from, i) + (part(to, i) - part(from, i)) * step / 10).toString(16).padStart(2, '0')).join(''));
};

// Where every chart's tooltip is drawn. ngx-charts keeps one place for all charts on the page: in one of the charts, it
// went away with that chart and no other showed a tooltip any more. This one belongs to the page.
let tooltips: HTMLElement;

@Component({
  selector: 'drayman-ngx-charts-internal',
  templateUrl: './ngx-charts.component.html',
  styleUrls: ['./ngx-charts.component.scss']
})
export class NgxChartsComponent implements OnChanges, AfterViewInit, AfterViewChecked, OnDestroy {

  @ViewChild('box', { static: true }) private box: ElementRef<HTMLElement>;

  @Input() onSelect?: (data: any) => Promise<void>;
  @Input() onActivate?: (data: any) => Promise<void>;
  @Input() onDeactivate?: (data: any) => Promise<void>;
  @Input() onDblClick?: (data: any) => Promise<void>;
  @Input() type: DraymanNgxChartType;
  @Input() results?: any[];
  @Input() view?: [number, number];
  @Input() legendTitle?: string;
  @Input() scheme?: any;
  @Input() animations?: boolean;
  @Input() legend?: boolean;
  @Input() labels?: boolean;
  @Input() customColors?: any;
  @Input() schemeType?: 'ordinal' | 'linear';
  @Input() explodeSlices?: boolean;
  @Input() doughnut?: boolean;
  @Input() arcWidth?: number;
  @Input() gradient?: boolean;
  @Input() activeEntries?: any[];
  @Input() tooltipDisabled?: boolean;
  @Input() tooltipText?: any;
  @Input() trimLabels?: boolean;
  @Input() maxLabelLength?: number;
  @Input() xAxis?: boolean;
  @Input() yAxis?: boolean;
  @Input() showXAxisLabel?: boolean;
  @Input() showYAxisLabel?: boolean;
  @Input() xAxisLabel?: string;
  @Input() yAxisLabel?: string;
  @Input() showGridLines?: boolean;
  @Input() trimXAxisTicks?: boolean;
  @Input() trimYAxisTicks?: boolean;
  @Input() rotateXAxisTicks?: boolean;
  @Input() maxXAxisTickLength?: number;
  @Input() maxYAxisTickLength?: number;
  @Input() xAxisTickFormatting?: any;
  @Input() yAxisTickFormatting?: any;
  @Input() axisTickFormatting?: any;
  @Input() xAxisTicks?: any[];
  @Input() yAxisTicks?: any[];
  @Input() barPadding?: number;
  @Input() groupPadding?: number;
  @Input() roundDomains?: boolean;
  @Input() roundEdges?: boolean;
  @Input() noBarWhenZero?: boolean;
  @Input() xScaleMax?: any;
  @Input() xScaleMin?: any;
  @Input() yScaleMax?: number;
  @Input() yScaleMin?: number;
  @Input() showDataLabel?: boolean;
  @Input() dataLabelFormatting?: any;
  @Input() valueFormat?: Intl.NumberFormatOptions;
  @Input() locale?: string;
  @Input() cardColor?: string;
  @Input() bandColor?: string;
  @Input() emptyColor?: string;
  @Input() innerPadding?: number | number[];
  @Input() textColor?: string;
  @Input() legendPosition?: 'right' | 'below';
  @Input() min?: number;
  @Input() max?: number;
  @Input() units?: string;
  @Input() bigSegments?: number;
  @Input() smallSegments?: number;
  @Input() showAxis?: boolean;
  @Input() showText?: boolean;
  @Input() textValue?: string;
  @Input() margin?: number[];
  @Input() startAngle?: number;
  @Input() angleSpan?: number;
  @Input() timeline?: boolean;
  @Input() autoScale?: boolean;
  @Input() rangeFillOpacity?: number;
  @Input() showRefLines?: boolean;
  @Input() referenceLines?: any[];
  @Input() showRefLabels?: boolean;
  @Input() baseValue?: number | 'auto';
  @Input() value?: number;
  @Input() previousValue?: number;
  @Input() maxRadius?: number;
  @Input() minRadius?: number;
  @Input() label?: string;
  @Input() minWidth?: number;
  @Input() designatedTotal?: number;
  @Input() valueFormatting?: any;
  @Input() nameFormatting?: any;
  @Input() percentageFormatting?: any;
  @Input() labelFormatting?: any;
  @Input() showSeriesOnHover?: boolean;
  @Input() yAxisMinScale?: number;
  @Input() labelTrim?: boolean;
  @Input() labelTrimSize?: number;

  chart: DraymanNgxCharts;

  // The box the chart fills, and how much of it a legend below takes.
  private size: [number, number] = [0, 0];
  private legendHeight = 0;
  // The wider number at the ends of a scale of colours.
  private scaleWidth = 0;
  private resized: ResizeObserver;
  private dark = false;
  // Got options while it was hidden: to be drawn again once it is shown.
  private outdated = false;

  constructor(
    tooltipService: TooltipService,
    private host: ElementRef<HTMLElement>,
    private changes: ChangeDetectorRef,
    private zone: NgZone,
  ) {
    if (!tooltips?.isConnected) {
      tooltips = document.body.appendChild(document.createElement('div'));
      // Above everything a chart can be in: modals and pop-ups too.
      tooltips.style.cssText = 'position: fixed; z-index: 1000001;';
    }
    tooltipService.injectionService.setRootViewContainer({ element: { nativeElement: tooltips } } as any);
  }

  // A chart that does nothing on a click shows no hand.
  // (These are attributes because a changed className takes the element's classes away.)
  @HostBinding('attr.data-static') get static(): '' | null {
    return this.onSelect || this.type === 'pie' && this.onDblClick ? null : '';
  }

  // A chart given its own view is that size: it neither fills its place nor takes the default height.
  @HostBinding('attr.data-sized-by-view') get sizedByView(): '' | null {
    return this.view ? '' : null;
  }

  // What the chart lies on turned dark or light: the default colours follow.
  @HostListener('transitionend', ['$event']) textColorChanged(event: TransitionEvent) {
    if (event.target === this.host.nativeElement && event.propertyName === 'color') {
      this.followBackground();
    }
  }

  private followBackground() {
    if (this.onDark() !== this.dark) {
      this.ngOnChanges();
      this.changes.detectChanges();
    }
  }

  /** The most a legend below takes of the chart's height; it scrolls beyond that. */
  get legendMaxHeight(): string {
    return `${Math.floor((this.view?.[1] ?? this.size[1]) / 3)}px`;
  }

  /**
   * The type to draw now: none before the chart has a size, nor for the types that fail without data to draw. It comes from the
   * chart, not from this.type: a page that changes both sets the type before the new data is made ready to draw.
   */
  get drawn(): DraymanNgxChartType | null {
    const { type, view, results } = this.chart ?? {} as DraymanNgxCharts;
    const failsEmpty = type === 'treeMap' || type === 'polarRadar';
    return view && !(failsEmpty && !results.some(x => !x.series || x.series.length)) ? type : null;
  }

  ngAfterViewInit() {
    this.resized = new ResizeObserver(() => this.zone.run(() => this.measure()));
    this.resized.observe(this.box.nativeElement);
  }

  ngAfterViewChecked() {
    if (this.hidden) {
      return;
    }
    const legend = this.chart?.legendPosition === 'below' ? this.box.nativeElement.querySelector('.chart-legend') : null;
    const height = legend ? Math.ceil(legend.getBoundingClientRect().height) : 0;
    const ends = Array.from(this.box.nativeElement.querySelectorAll('.scale-legend-label span'), x => Math.ceil(x.getBoundingClientRect().width));
    const scaleWidth = Math.max(0, ...ends);
    if (height !== this.legendHeight || scaleWidth !== this.scaleWidth) {
      this.legendHeight = height;
      this.scaleWidth = scaleWidth;
      this.fit();
    }
  }

  ngOnDestroy() {
    this.resized?.disconnect();
  }

  // In a closed tab, for example. Texts have no size there, so what is drawn then has no room for them.
  private get hidden(): boolean {
    return !this.box.nativeElement.getClientRects().length;
  }

  private measure() {
    const box = this.box.nativeElement;
    if (this.hidden) {
      return;
    }
    const { paddingLeft, paddingRight, paddingTop, paddingBottom } = getComputedStyle(box);
    const width = box.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight);
    const height = box.clientHeight - parseFloat(paddingTop) - parseFloat(paddingBottom);
    if (width !== this.size[0] || height !== this.size[1]) {
      this.size = [width, height];
      if (!this.outdated) {
        this.fit();
      }
    }
    if (this.outdated) {
      this.ngOnChanges();
      this.changes.detectChanges();
    }
    // Hidden, an element has no transition that tells of it.
    this.followBackground();
  }

  private fit() {
    if (!this.chart) {
      return;
    }
    this.chart = { ...this.chart, view: this.fittedView(), legendPosition: this.legendPosition ?? this.fittedLegendPosition() };
    this.changes.detectChanges();
  }

  // ngx-charts draws the plot as high as its view and a legend below under it: the plot gets what the legend leaves.
  // A scale of colours beside it gets a twelfth of the view: when its numbers need more, the view is smaller by that.
  private fittedView(): [number, number] | undefined {
    const [width, height] = this.view ?? this.size;
    if (!width || !height) {
      return undefined;
    }
    const beside = (this.legendPosition ?? this.fittedLegendPosition()) === 'right' && this.scaleWidth > Math.floor(width / 12);
    return [beside ? Math.max(40, Math.floor((width - this.scaleWidth) * 12 / 11)) : width, this.view ? height : Math.max(40, height - this.legendHeight)];
  }

  private fittedLegendPosition(): 'right' | 'below' {
    return (this.view?.[0] ?? this.size[0]) < legendOnRightFrom ? 'below' : 'right';
  }

  // Light text means a dark background.
  private onDark(): boolean {
    const [red, green, blue] = (getComputedStyle(this.host.nativeElement).color.match(/[\d.]+/g) ?? []).map(Number);
    return red * 0.299 + green * 0.587 + blue * 0.114 > 128;
  }

  // The brand's colours, on what the chart lies on.
  private defaultScheme(results: any[]) {
    const main = this.dark ? canvas : forest;
    if (this.type === 'heatMap' || this.schemeType === 'linear') {
      return { domain: steps(sage, main) };
    }
    // Plain bars are one series, unless a legend tells their colours apart.
    const oneSeries = ['numberCard', 'linearGauge'].includes(this.type) || ['verticalBar', 'horizontalBar'].includes(this.type) && !this.legend;
    // Bars in groups have a colour per name in the group, everything else per result.
    const names = /^(vertical|horizontal)Bar./.test(this.type) ? [].concat(...results.map(x => x.series.map(point => point.name))) : results.map(x => x.name);
    return { domain: oneSeries || new Set(names.map(String)).size < 2 ? [main] : this.dark ? severalSeriesOnDark : severalSeries };
  }

  // Whether every date in the data is a day without a time, and how dates are written.
  private wholeDays = false;
  private dates: Intl.DateTimeFormat;

  private readDates(results: any[]) {
    const dates: string[] = [];
    for (const result of results) {
      for (const { name, x, y } of [result, ...(result.series ?? [])]) {
        dates.push(...[name, x, y].filter(isDate));
      }
    }
    this.wholeDays = dates.every(isDay);
    const moments = this.wholeDays ? [] : dates.map(x => new Date(x));
    // Times say what tells them apart, short enough for an axis.
    this.dates = new Intl.DateTimeFormat(this.language, this.wholeDays ? {} : {
      ...(new Set(moments.map(x => x.getFullYear())).size > 1 && { year: 'numeric' }),
      month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
      ...(moments.some(x => x.getSeconds()) && { second: '2-digit' }),
      ...(moments.some(x => x.getMilliseconds()) && { second: '2-digit', fractionalSecondDigits: 3 }),
    } as any);
  }

  // A date to draw. A day is that day for every viewer; a time is in the viewer's time zone.
  private date(value: any): any {
    if (!isDate(value)) {
      return value;
    }
    const [year, month, day] = value.split(/\D/).map(Number);
    const drawn = this.wholeDays && isDay(value) ? new Date(year, month - 1, day) : new Date(value);
    // Events give it back as it was given.
    drawn.toJSON = () => value;
    return drawn;
  }

  // Dates and numbers that name bars, slices, series … are drawn as text, and a missing name as an empty one: the text of a
  // name, by the name as given, and the name as given, by its text.
  private texts = new Map<string, string>();
  private given = new Map<string, any>();

  private text(name: any): any {
    const text = isDate(name) || typeof name === 'number' ? this.name(this.date(name)) : name ?? '';
    if (text !== name) {
      this.texts.set(String(name), text);
      this.given.set(text, name);
    }
    return text;
  }

  // The data as ngx-charts can draw it: names on a time or number axis as they are, others as text, and no point without
  // a value or a place.
  private drawable(results: any[]): any[] {
    this.texts.clear();
    this.given.clear();
    const named = (item: any) => ({ ...item, name: this.text(item.name) });
    if (this.type === 'numberCard') {
      // A card without a value is an empty one.
      return results.map(x => ({ ...named(x), value: x.value ?? null }));
    }
    if (this.type === 'verticalBar' || this.type === 'horizontalBar') {
      return results.map(x => ({ ...named(x), value: x.value ?? noValue }));
    }
    const points = [].concat(...results.map(x => x.series ?? []));
    const names = points.filter(x => hasValue(x) && has(x.name)).map(x => x.name);
    const alongScale = names.length && (names.every(x => typeof x === 'number') && /^(area|line|polarRadar)/.test(this.type)
      || names.every(isDate) && /^(area|line)/.test(this.type));
    const drawn = (item: any) => this.type === 'bubble' ? has(item.x) && has(item.y) : hasValue(item) && (has(item.name) || !alongScale);
    // A bubble without a size is as small as the smallest one.
    const sizes = points.map(x => x.r).filter(has);
    const smallest = sizes.length ? Math.min(...sizes) : 1;
    const point = (item: any) => this.type === 'bubble'
      ? { ...named(item), x: this.date(item.x), y: this.date(item.y), ...(!has(item.r) && { r: smallest, [withoutSize]: true }) }
      : /^(area|line)/.test(this.type) && has(item.name) ? { ...item, name: this.date(item.name) }
      // Numbers around a radar are angles.
      : this.type === 'polarRadar' && typeof item.name === 'number' ? item : named(item);
    // The share a normalized bar shows in its tooltip.
    const shares = (items: any[]) => {
      const total = items.reduce((sum, x) => sum + x.value, 0);
      return items.map(x => ({ ...x, [shareOfBar]: total > 0 ? x.value / total : 0 }));
    };
    // Areas on top of each other have one height at each name. Items of the same name, or without one, add up to it.
    const joined = (items: any[]) => {
      const byName = new Map<number | string, any>();
      for (const x of items) {
        const name = x.name instanceof Date ? +x.name : x.name;
        byName.set(name, byName.has(name) ? { ...byName.get(name), value: byName.get(name).value + x.value } : x);
      }
      return [...byName.values()];
    };
    const drawable = results.filter(x => x.series || hasValue(x)).map(x => {
      const series = x.series?.filter(drawn).map(point);
      return series ? { ...named(x), series: this.type?.endsWith('BarNormalized') ? shares(series) : /^area./.test(this.type) ? joined(series) : series } : named(x);
    });
    knownOrders.set(drawable, this.orderOfValues(results));
    return drawable;
  }

  // Dates and numbers drawn as text, in the order of their values when every series has them in that order, up or down.
  private orderOfValues(results: any[]): string[] {
    const value = (name: any) => isDate(name) ? Date.parse(name) : typeof name === 'number' ? name : NaN;
    const all = results.map(x => (x.series ?? []).map(point => value(point.name)) as number[]);
    const names = [].concat(...results.map(x => (x.series ?? []).map(point => point.name)));
    const direction = names.some(x => isNaN(value(x))) ? undefined
      : [1, -1].find(step => all.every(values => values.every((x, i) => !i || (x - values[i - 1]) * step >= 0)));
    return direction ? names.sort((a, b) => (value(a) - value(b)) * direction).map(x => this.drawnName(x)) : [];
  }

  // A name that a setting or a tick refers to, as it is drawn.
  private drawnName(name: any): any {
    return this.texts.get(String(name)) ?? name;
  }

  // The language numbers and dates are written in: the browser's when none is given or it doesn't know the one given.
  private language: string | undefined;

  private readLanguage() {
    try {
      this.language = this.locale ? Intl.NumberFormat.supportedLocalesOf(this.locale)[0] : undefined;
    } catch (error) {
      console.error(error);
      this.language = undefined;
    }
  }

  private numberFormat(options: Intl.NumberFormatOptions | null | undefined): Intl.NumberFormat {
    try {
      // An option that a page takes away again is null, which Intl refuses.
      return new Intl.NumberFormat(this.language, options ?? undefined);
    } catch (error) {
      // An option the browser doesn't know: the chart is still drawn, with numbers in their plain form.
      console.error(error);
      return new Intl.NumberFormat(this.language);
    }
  }

  private numbers: Intl.NumberFormat;
  private nameNumbers: Intl.NumberFormat;
  private shares: Intl.NumberFormat;

  write(value: any): string {
    return typeof value === 'number' ? this.numbers.format(value + 0) : this.name(value);
  }

  name(name: any): string {
    return name instanceof Date ? this.dates.format(name) : typeof name === 'number' ? this.nameNumbers.format(name + 0) : String(name ?? '');
  }

  /** What a tooltip says: the point's name, after its series in charts with several. */
  pointName(point: any, between = ', '): string {
    return [point.series, point.name].map(x => this.name(x)).filter(Boolean).join(between);
  }

  /** What part of its bar a point is, in the tooltips of normalized bars. */
  pointShare(point: any): string {
    return this.shares.format(point[shareOfBar]);
  }

  bubbleSize(point: any): string {
    return point[withoutSize] ? '' : this.write(point.r);
  }

  pointValue({ value, min, max }: any): string {
    const range = min !== undefined && max !== undefined ? ` (${this.write(min)} - ${this.write(max)})`
      : min !== undefined ? ` (\u2265${this.write(min)})` : max !== undefined ? ` (\u2264${this.write(max)})` : '';
    // Normalized areas give their share as text, such as "58.06%".
    return (this.type === 'areaNormalized' && typeof value === 'string' ? this.shares.format(parseFloat(value) / 100) : this.write(value)) + range;
  }

  // Tooltips of the types that take text; the other types take the template's.
  private tooltipTextOf() {
    const text = (point: any) => `<span class="tooltip-label">${escaped(this.pointName(point))}</span><span class="tooltip-val">${escaped(this.pointValue(point))}</span>`;
    if (this.type === 'heatMap') {
      return cell => text({ series: cell.series, name: cell.label, value: cell.data });
    }
    return ({ data }) => text({ name: data.name, value: data.value });
  }

  // A point as it is in the data, with names that were drawn as text as they were given.
  private asGiven(point: any): any {
    const given = (name: any) => this.given.has(name) ? this.given.get(name) : name;
    return point && typeof point === 'object'
      ? { ...point, ...('name' in point && { name: given(point.name) }), ...('series' in point && { series: given(point.series) }),
        ...(point[withoutSize] && { r: undefined, radius: undefined }) } : point;
  }

  // A name in the legend comes as text.
  selected(data: any) {
    this.onSelect?.(this.asGiven(typeof data === 'string' ? { name: data } : data));
  }

  activated({ value, entries }: any) {
    this.onActivate?.({ value: this.asGiven(value), entries: entries?.map(x => this.asGiven(x)) });
  }

  deactivated({ value, entries }: any) {
    this.onDeactivate?.({ value: this.asGiven(value), entries: entries?.map(x => this.asGiven(x)) });
  }

  // Besides a slice's double click, Angular passes on the browser's own from anywhere in the chart, such as the legend.
  doubleClicked(event: any) {
    if (event.data) {
      this.onDblClick?.({ data: this.asGiven(event.data) });
    }
  }

  ngOnChanges() {
    this.outdated = this.hidden;
    // One with its own size is drawn all the same: it may be there for print only.
    if (this.outdated && !this.view) {
      return;
    }
    this.dark = this.onDark();
    this.readLanguage();
    this.numbers = this.numberFormat(this.valueFormat);
    // Numbers that name points are often years: 2026, but 12,000.
    this.nameNumbers = this.numberFormat({ maximumSignificantDigits: 15, useGrouping: 'min2' as any });
    this.shares = this.numberFormat({ style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const given = read(this.results ?? [], this.type);
    this.readDates(given);
    const results = this.drawable(given);
    const [value, previousValue] = [asNumber(this.value), asNumber(this.previousValue)];
    const isGauge = this.type === 'gauge' || this.type === 'linearGauge';
    // The gauge's own scale grows with a value beyond it and never shrinks back, so it is given one that holds them all.
    const gaugeValues = (this.type === 'gauge' ? results.map(x => x.value) : [value, previousValue]).filter(x => typeof x === 'number');
    const min = isGauge ? Math.min(this.min ?? 0, ...gaugeValues) : this.min;
    const max = isGauge ? Math.max(this.max ?? 100, ...gaugeValues) : this.max;

    const written = this.valueFormat || this.locale ? (value: any) => this.write(value) : undefined;
    const gridShares = this.numberFormat({ style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 });
    writers.set(results, { value: this.type?.endsWith('Normalized') ? undefined : written, share: value => gridShares.format(value) });
    const barLabels = (value: any) => Object.is(value, noValue) ? '' : this.write(value);
    // Ticks as they are, 1 as 1: ngx-charts rounds them all to the decimals of an axis with more ticks than it draws.
    const plain = this.numberFormat({ maximumSignificantDigits: 15 });
    // (The + 0 writes -0, where an axis with only missing or negative values can start, as 0.)
    const plainTicks = (value: any) => typeof value === 'number' ? plain.format(value + 0) : String(value);
    const nameTicks = (value: any) => this.name(value);
    const valueTicks = this.valueFormat && !this.type?.endsWith('Normalized') ? written : plainTicks;
    const horizontal = this.type?.startsWith('horizontal');
    const across = this.alongAxis(results, 'x');
    const datesUp = this.alongAxis(results, 'y') === 'times';
    const xTicks = horizontal ? valueTicks : across === 'numbers' ? nameTicks : across === 'times' ? this.timeTicks() : undefined;
    const yTicks = horizontal || this.type === 'heatMap' ? undefined : datesUp ? this.timeTicks() : valueTicks;
    const namedTick = (tick: any) => /^(area|line|bubble)/.test(this.type) ? this.date(tick) : this.drawnName(tick);

    // Dates with a time are not cut: their ends tell them apart. Results are along one axis, a heat map's points up the other.
    const tickLength = (items: any[]) => !this.wholeDays && items.some(x => isDate(x.name)) ? 40 : 16;
    const points = this.type === 'heatMap' ? [].concat(...given.map(x => x.series ?? [])) : [];
    // A gauge's scale to about three digits of a step: 16.7 and 33.3, but also 0.0005 and 0.001.
    const stepDigits = 2 - Math.floor(Math.log10((max - min) / (this.bigSegments ?? 10)));
    const gaugeTicks = this.numberFormat({ maximumFractionDigits: Math.min(Math.max(stepDigits, 0), 20) || 0 });

    const chart: DraymanNgxCharts = {
      type: this.type,
      results,
      view: this.fittedView(),
      legendTitle: this.legendTitle ?? '',
      scheme: this.scheme ?? this.defaultScheme(results),
      // These count their numbers up, starting before they have the format, and never write them in it.
      animations: ['advancedPie', 'pieGrid', 'treeMap'].includes(this.type) && written ? false : this.animations ?? true,
      legend: this.legend ?? false,
      labels: this.labels ?? false,
      customColors: this.customColors?.map(x => ({ ...x, name: String(this.drawnName(x.name)) })),
      schemeType: this.schemeType ?? 'ordinal',
      explodeSlices: this.explodeSlices ?? false,
      doughnut: this.doughnut ?? false,
      arcWidth: this.arcWidth ?? 0.25,
      gradient: this.gradient ?? false,
      activeEntries: (this.activeEntries ?? []).map(x => ({ ...x, name: this.drawnName(x.name), ...('series' in x && { series: this.drawnName(x.series) }) })),
      tooltipDisabled: this.tooltipDisabled ?? false,
      tooltipText: this.tooltipText ?? this.tooltipTextOf(),
      trimLabels: this.trimLabels ?? true,
      maxLabelLength: this.maxLabelLength ?? 10,
      xAxis: this.xAxis,
      yAxis: this.yAxis,
      showXAxisLabel: this.showXAxisLabel,
      showYAxisLabel: this.showYAxisLabel,
      xAxisLabel: this.xAxisLabel,
      yAxisLabel: this.yAxisLabel,
      showGridLines: this.showGridLines ?? true,
      trimXAxisTicks: this.trimXAxisTicks ?? true,
      trimYAxisTicks: this.trimYAxisTicks ?? true,
      rotateXAxisTicks: this.rotateXAxisTicks ?? true,
      maxXAxisTickLength: this.maxXAxisTickLength ?? tickLength(horizontal ? [] : given),
      maxYAxisTickLength: this.maxYAxisTickLength ?? tickLength(horizontal ? given : points),
      xAxisTickFormatting: this.xAxisTickFormatting ?? xTicks,
      yAxisTickFormatting: this.yAxisTickFormatting ?? yTicks,
      axisTickFormatting: this.axisTickFormatting ?? (this.valueFormat ? written : value => gaugeTicks.format(value)),
      xAxisTicks: horizontal ? this.xAxisTicks : this.xAxisTicks?.map(namedTick),
      yAxisTicks: horizontal || this.type === 'heatMap' || datesUp ? this.yAxisTicks?.map(namedTick) : this.yAxisTicks,
      barPadding: this.barPadding ?? 8,
      groupPadding: this.groupPadding ?? 16,
      roundDomains: this.roundDomains ?? false,
      roundEdges: this.roundEdges ?? true,
      noBarWhenZero: this.noBarWhenZero ?? true,
      xScaleMax: this.date(this.xScaleMax),
      xScaleMin: this.date(this.xScaleMin),
      yScaleMax: this.yScaleMax,
      yScaleMin: this.yScaleMin,
      showDataLabel: this.showDataLabel ?? false,
      dataLabelFormatting: this.dataLabelFormatting ?? barLabels,
      cardColor: this.cardColor,
      bandColor: this.bandColor,
      emptyColor: this.emptyColor ?? 'rgba(0, 0, 0, 0)',
      innerPadding: this.innerPadding ?? (this.type === 'heatMap' ? 8 : 15),
      textColor: this.textColor,
      legendPosition: this.legendPosition ?? this.fittedLegendPosition(),
      min,
      max,
      units: this.units ?? '',
      bigSegments: this.bigSegments ?? 10,
      smallSegments: this.smallSegments ?? 5,
      showAxis: this.showAxis ?? true,
      showText: this.showText ?? true,
      textValue: this.textValue,
      // What a gauge takes when it is new. It keeps its first margins, whatever becomes of its scale.
      margin: this.margin ?? (this.showAxis ?? true ? [60, 100, 60, 100] : [10, 20, 10, 20]),
      startAngle: this.startAngle ?? -120,
      angleSpan: this.angleSpan ?? 240,
      timeline: this.timeline,
      autoScale: this.autoScale,
      rangeFillOpacity: this.rangeFillOpacity ?? 0.15,
      showRefLines: this.showRefLines ?? false,
      // Without a list the area between the last lines would stay.
      referenceLines: this.referenceLines ?? [],
      showRefLabels: this.showRefLabels ?? true,
      baseValue: this.baseValue ?? 'auto',
      value: value ?? 0,
      previousValue,
      maxRadius: this.maxRadius ?? 10,
      minRadius: this.minRadius ?? 3,
      label: this.label ?? 'Total',
      minWidth: this.minWidth ?? 150,
      designatedTotal: this.designatedTotal,
      valueFormatting: this.valueFormatting ?? (this.type === 'numberCard' && written ? card => written(card.value) : written),
      nameFormatting: this.nameFormatting,
      percentageFormatting: this.percentageFormatting ?? Math.round,
      labelFormatting: this.labelFormatting,
      showSeriesOnHover: this.showSeriesOnHover ?? true,
      yAxisMinScale: this.yAxisMinScale ?? 0,
      labelTrim: this.labelTrim ?? true,
      labelTrimSize: this.labelTrimSize ?? 10,
    };
    // An option that a page takes away again is null. For ngx-charts only undefined is an option that isn't there.
    for (const name of Object.keys(chart)) {
      chart[name] = chart[name] ?? undefined;
    }
    this.chart = chart;
  }

  // A time axis: each tick says what is new there, a time, a day, a month or a year.
  private timeTicks() {
    const format = (options: any) => new Intl.DateTimeFormat(this.language, options);
    const time = { hour: 'numeric', minute: '2-digit' };
    const [seconds, minutes, day, month, year] = [
      format({ ...time, second: '2-digit' }), format(time), format({ month: 'short', day: 'numeric' }), format({ month: 'long' }), format({ year: 'numeric' }),
    ];
    return (date: Date) => (date.getSeconds() ? seconds : date.getHours() || date.getMinutes() ? minutes
      : date.getDate() > 1 ? day : date.getMonth() ? month : year).format(date);
  }

  // What lies along an axis of numbers or of time: the names in lines and areas, the places of bubbles.
  private alongAxis(results: any[], axis: 'x' | 'y'): 'numbers' | 'times' | undefined {
    if (!(this.type === 'bubble' || axis === 'x' && /^(area|line)/.test(this.type))) {
      return undefined;
    }
    const values = [].concat(...results.map(x => x.series.map(point => this.type === 'bubble' ? point[axis] : point.name)));
    return !values.length ? undefined : values.every(x => typeof x === 'number') ? 'numbers' : values.every(x => x instanceof Date) ? 'times' : undefined;
  }
}
