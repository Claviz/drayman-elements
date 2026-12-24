import {
  AreaChartComponent, AreaChartNormalizedComponent, AreaChartStackedComponent, AreaComponent, BarComponent, BarHorizontal2DComponent,
  BarHorizontalComponent, BarHorizontalNormalizedComponent, BarHorizontalStackedComponent, BarLabelComponent, BarVertical2DComponent, BarVerticalComponent,
  BarVerticalNormalizedComponent, BarVerticalStackedComponent, BaseChartComponent, BubbleChartComponent, CardComponent, CardSeriesComponent,
  CountUpDirective, GaugeAxisComponent, HeatCellSeriesComponent, HeatMapComponent, LineChartComponent, PieGridComponent, PolarChartComponent, PolarSeriesComponent, Timeline,
  TooltipArea, TooltipDirective, TreeMapCellSeriesComponent, XAxisComponent, XAxisTicksComponent, YAxisComponent, count, decimalChecker, invertColor,
} from '@swimlane/ngx-charts';

// What ngx-charts itself gets wrong, corrected in its own methods. Importing this file is enough.

// A chart was drawn again whenever the window's size changed, also a hidden one, whose texts have no size to make room for.
// It follows the size of its own place instead (ngx-charts.component.ts, measure).
BaseChartComponent.prototype['bindWindowResizeEvent'] = () => {};

/** How the numbers of some results are written where ngx-charts has no option for it: values when the script says how, and shares. */
export const writers = new WeakMap<any[], { value?: (value: number) => string; share: (share: number) => string }>();
const { ngOnChanges: baseChanges } = BaseChartComponent.prototype;
BaseChartComponent.prototype.ngOnChanges = function(changes: any) {
  if (changes.results) {
    this.writers = writers.get(changes.results.currentValue);
  }
  baseChanges.call(this, changes);
};

// The ends of a scale of colours.
for (const chart of [
  AreaChartComponent, AreaChartNormalizedComponent, AreaChartStackedComponent, BarHorizontalComponent, BarHorizontal2DComponent,
  BarHorizontalNormalizedComponent, BarHorizontalStackedComponent, BarVerticalComponent, BarVertical2DComponent, BarVerticalNormalizedComponent,
  BarVerticalStackedComponent, BubbleChartComponent, HeatMapComponent, LineChartComponent, PolarChartComponent,
] as any[]) {
  const { getLegendOptions } = chart.prototype;
  chart.prototype.getLegendOptions = function() {
    const options = getLegendOptions.call(this);
    return options.scaleType !== 'ordinal' && this.writers?.value ? { ...options, domain: options.domain.map(this.writers.value) } : options;
  };
}

/** The order of the names in some results, where the data tells it better than the places the names have in it. */
export const knownOrders = new WeakMap<any[], string[]>();

/**
 * Every name in the series, in one order: a name that the series before lacked goes before the next name they share, or
 * to the end when there is none. May and June, then April and May, are April, May, June.
 */
function namesInOrder(allSeries: any[][]): Map<string, number> {
  let names: string[] = [];
  for (const series of allSeries) {
    const before = new Set(names);
    const seen = new Set<string>();
    const added = new Map<string | undefined, string[]>();
    let next: string | undefined;
    for (const point of [...series].reverse()) {
      const name = String(point.name);
      if (before.has(name)) {
        next = name;
      } else if (!seen.has(name)) {
        seen.add(name);
        if (!added.has(next)) {
          added.set(next, []);
        }
        added.get(next).push(name);
      }
    }
    if (added.size) {
      names = [].concat(...names.map(name => [...(added.get(name) ?? []).reverse(), name]), (added.get(undefined) ?? []).reverse());
    }
  }
  return new Map(names.map((name, i) => [name, i] as [string, number]));
}

// ngx-charts places names in the order it meets them, so a name that the first series lacks went to the end: May, June,
// April. Each chart asks one method of its own for its names. The order comes from the data as given: the charts
// themselves add missing points to the end of a series.
for (const [chart, method] of [
  [AreaChartComponent, 'getXDomain'], [AreaChartNormalizedComponent, 'getXDomain'], [AreaChartStackedComponent, 'getXDomain'],
  [LineChartComponent, 'getXDomain'], [PolarChartComponent, 'getXDomain'], [HeatMapComponent, 'getYDomain'],
  [BarVertical2DComponent, 'getInnerDomain'], [BarVerticalStackedComponent, 'getInnerDomain'], [BarVerticalNormalizedComponent, 'getInnerDomain'],
  [BarHorizontal2DComponent, 'getInnerDomain'], [BarHorizontalStackedComponent, 'getInnerDomain'], [BarHorizontalNormalizedComponent, 'getInnerDomain'],
] as [any, string][]) {
  const { ngOnChanges, [method]: names } = chart.prototype;
  chart.prototype.ngOnChanges = function(changes: any) {
    if (changes.results) {
      const results = changes.results.currentValue ?? [];
      const known = (knownOrders.get(results) ?? []).map(name => ({ name }));
      this.namesInOrder = namesInOrder([known, ...results.map(x => x.series ?? [])]);
    }
    ngOnChanges.call(this, changes);
  };
  chart.prototype[method] = function(...args: any[]) {
    const domain: any[] = names.apply(this, args);
    // Numbers and dates have an order of their own.
    if (domain.every(x => typeof x === 'string')) {
      domain.sort((a, b) => this.namesInOrder.get(a) - this.namesInOrder.get(b));
    }
    return domain;
  };
}

// A gauge gives its formatter numbers already written, rounded to three decimals: 0.0005 and 0.001 both as "0.001".
const { getTicks } = GaugeAxisComponent.prototype;
GaugeAxisComponent.prototype.getTicks = function() {
  const ticks = getTicks.call(this);
  // A full circle has no first number: the last one is in its place.
  const first = this.angleSpan === 360 ? 1 : 0;
  const [min, max] = this.valueScale.domain();
  ticks.big.forEach((tick, i) => {
    const value = this.valueScale.invert((i + first) * this.angleSpan / this.bigSegments);
    // Zero within a scale comes as a number such as -4e-15, written as -0.
    tick.text = this.tickFormatting(Math.abs(value) < (max - min) * 1e-9 ? 0 : Number(value.toPrecision(15)));
  });
  return ticks;
};

// A tooltip was filled and placed once, when it opened. An open one now follows its mark when the data changes; one whose
// mark is gone closes by itself. The marks take up to 750 ms to get to their new places.
const marksMove = 800;
(TooltipDirective.prototype as any).ngDoCheck = function() {
  const tooltip = this.component?.instance;
  if (!tooltip || tooltip.title === this.tooltipTitle && tooltip.context === this.tooltipContext) {
    return;
  }
  tooltip.title = this.tooltipTitle;
  tooltip.context = this.tooltipContext;
  const until = performance.now() + marksMove;
  cancelAnimationFrame(this.following);
  const follow = () => {
    if (this.component?.instance === tooltip) {
      this.component.changeDetectorRef.detectChanges();
      // Its side is chosen from the first one each time: from the last one, a tooltip with no room on either changes sides at each step.
      tooltip.placement = this.tooltipPlacement;
      tooltip.position();
      if (performance.now() < until) {
        this.following = requestAnimationFrame(follow);
      }
    }
  };
  this.following = requestAnimationFrame(follow);
};

// A mark that went away right after the pointer came to it still opened its tooltip, which nothing closed.
const { ngOnDestroy } = TooltipDirective.prototype;
TooltipDirective.prototype.ngOnDestroy = function() {
  clearTimeout(this.timeout);
  ngOnDestroy.call(this);
};

// Cells were told apart by a text they don't have, so by their place: with a name more or less, a cell and its tooltip
// became another name's.
HeatCellSeriesComponent.prototype.trackBy = (_, cell: any) => JSON.stringify([cell.series, cell.label]);

// A cell with an empty name had none at all, and no cell was drawn.
const { getCells } = TreeMapCellSeriesComponent.prototype;
TreeMapCellSeriesComponent.prototype.getCells = function() {
  for (const cell of this.data.children ?? []) {
    cell.id = cell.id ?? '';
  }
  return getCells.call(this);
};

/** The new items, each in the object that an item of its name had before: Angular then keeps what it drew for it. */
function kept(before: any[] = [], after: any[]): any[] {
  const old = [...before];
  return after.map(item => {
    const i = old.findIndex(x => String(x.name) === String(item.name));
    return i < 0 ? item : Object.assign(old.splice(i, 1)[0], item);
  });
}

// These drew every mark anew when the data changed, which closed its tooltip: a grid's pies, a radar's points, the dots on a line.
const { getSeries } = PieGridComponent.prototype;
PieGridComponent.prototype.getSeries = function() {
  const series = getSeries.call(this);
  // Numbers that count up are written by ngx-charts.
  return kept(this.series, this.animations || !this.writers ? series : series.map((x, i) => ({
    ...x, percent: this.writers.share(this.data[i].data.percent), total: this.writers.value?.(x.total) ?? x.total,
  })));
};
const { update: updatePolarSeries } = PolarSeriesComponent.prototype;
PolarSeriesComponent.prototype.update = function() {
  const before = this.circles;
  updatePolarSeries.call(this);
  this.circles = kept(before, this.circles.map(x => ({ ...x, name: x.label }) as any));
};
const chartsAlongAxis: any[] = [AreaChartComponent, AreaChartNormalizedComponent, AreaChartStackedComponent, LineChartComponent];
for (const chart of chartsAlongAxis) {
  const { cloneData } = chart.prototype;
  chart.prototype.cloneData = function(data: any[]) {
    return this.seriesDrawn = kept(this.seriesDrawn, cloneData.call(this, data));
  };
}

// A number that counts up was written again only when the number changed, not for another text before it, such as the label
// of a grid's pies.
(CountUpDirective.prototype as any).ngDoCheck = function() {
  if (this.prefixWritten !== undefined && this.prefixWritten !== this.countPrefix) {
    this.start();
  }
  this.prefixWritten = this.countPrefix;
};

// An area had its gradient only after it was drawn, and nothing drew it again: one added to an open chart stayed black.
const { loadAnimation } = AreaComponent.prototype;
AreaComponent.prototype.loadAnimation = function() {
  // All that update does but the area's shape, which starts flat.
  this.updatePathEl = () => { };
  this.update();
  delete this.updatePathEl;
  loadAnimation.call(this);
};

// A bar's corners were written in two ways, round and square, so a bar that went from above zero to below it moved through
// shapes that aren't any, with an error for each. Now every corner is written in both ways, one of them without a size.
const everyCorner = (path: string) => {
  const parts = path.match(/[Mhvaz][^Mhvaz]*/g);
  const corner = (square: string) => parts[0][0] === 'a' ? square + parts.shift() : parts.shift() + parts.shift() + 'a0,0 0 0 1 0,0';
  return parts.shift() + parts.shift() + corner('h0v0') + parts.shift() + corner('v0h0') + parts.shift() + corner('h0v0') + parts.shift() + corner('v0h0') + 'z';
};
const { getPath, getStartingPath } = BarComponent.prototype;
BarComponent.prototype.getPath = function() {
  return everyCorner(getPath.call(this));
};
BarComponent.prototype.getStartingPath = function() {
  return everyCorner(getStartingPath.call(this));
};

// The browser gives the same label another width at another place, 13 or 13.00001 pixels, and the chart, rounded down, was then a
// pixel smaller.
const { getSize } = BarLabelComponent.prototype;
BarLabelComponent.prototype.getSize = function() {
  const { width, height, negative } = getSize.call(this);
  return { width: Math.round(width * 100) / 100, height: Math.round(height * 100) / 100, negative };
};

// Bars leave room for their labels, as much as the largest label the chart ever had. Now it is as much as those it has.
const barLabels = new Set<any>();
const { ngAfterViewInit } = BarLabelComponent.prototype;
BarLabelComponent.prototype.ngAfterViewInit = function() {
  barLabels.add(this);
  ngAfterViewInit.call(this);
};
(BarLabelComponent.prototype as any).ngOnDestroy = function() {
  barLabels.delete(this);
};
for (const [chart, room, side] of [
  [BarVerticalComponent, 'dataLabelMaxHeight', 'height'], [BarVertical2DComponent, 'dataLabelMaxHeight', 'height'],
  [BarVerticalStackedComponent, 'dataLabelMaxHeight', 'height'], [BarHorizontalComponent, 'dataLabelMaxWidth', 'width'],
  [BarHorizontal2DComponent, 'dataLabelMaxWidth', 'width'], [BarHorizontalStackedComponent, 'dataLabelMaxWidth', 'width'],
] as [any, string, 'height' | 'width'][]) {
  const { ngOnChanges } = chart.prototype;
  chart.prototype.ngOnChanges = function(changes: any) {
    ngOnChanges.call(this, changes);
    if (this.showDataLabel && (changes.results || changes.dataLabelFormatting)) {
      // Once the new labels are drawn.
      setTimeout(() => {
        const sizes = [...barLabels].filter(x => this.chartElement.nativeElement.contains(x.element)).map(x => x.getSize());
        const most = (negative: boolean) => Math.max(0, ...sizes.filter(x => x.negative === negative).map(x => x[side]));
        this[room] = { negative: most(true), positive: most(false) };
        this.update();
      });
    }
  };
}

// A card's number got its size from the one it had, rounded down each time, so it became smaller than on a new card. So did
// one or two cards left of several: numbers are made as long as most were when there were three or more.
const { update: updateCards } = CardSeriesComponent.prototype;
CardSeriesComponent.prototype.update = function() {
  this.medianSize = undefined;
  updateCards.call(this);
};

// A card without a name had the colour of an empty place.
const { getCards } = CardSeriesComponent.prototype;
CardSeriesComponent.prototype.getCards = function() {
  return getCards.call(this).map(card => {
    if (card.label || card.data.value === null) {
      return card;
    }
    const ofItsOwn = this.colors.getColor('');
    const color = this.cardColor || ofItsOwn;
    return { ...card, color, bandColor: this.bandColor || ofItsOwn, textColor: this.textColor || invertColor(color) };
  });
};

// A card's number was also measured by what the card said at that moment: the number before it, when two came shortly after
// each other, or one it was still counting up from.
const numberOf = (card: any, value: number) => (card.valueFormatting ?? (x => x.value.toLocaleString()))({ label: card.label, data: card.data, value });
const { scaleText } = CardComponent.prototype;
CardComponent.prototype.scaleText = function() {
  const { style, firstChild } = this.textEl.nativeElement;
  const said = firstChild.data;
  firstChild.data = this.paddedValue(numberOf(this, this.data.value));
  this.textFontSize = 12;
  style.fontSize = '12pt';
  scaleText.call(this);
  firstChild.data = said;
  style.fontSize = `${this.textFontSize}pt`;
};

// A card that was still counting up to its number ended on it, whatever number had come after it.
CardComponent.prototype.startCount = function() {
  if (this.initialized || !this.animations) {
    return;
  }
  this.initialized = true;
  const last = this.data.value;
  count(0, last, decimalChecker(last), 1, ({ value, finished }) => this.zone.run(() => {
    if (this.data.value === last) {
      this.value = finished ? numberOf(this, last) : this.paddedValue(numberOf(this, value));
      this.cd.markForCheck();
    }
  }));
};

// Names under an axis that were slanted for a while stayed too close to it once they were level again.
const { update: updateXAxisTicks } = XAxisTicksComponent.prototype;
XAxisTicksComponent.prototype.update = function() {
  this.verticalSpacing = 20;
  updateXAxisTicks.call(this);
};

// An axis tells its chart how much room its texts take only when that differs from what it started with, and that was not the
// room a new chart leaves: numbers 15 pixels wide got no room, and a title beside or under an axis without texts was in the
// wrong place. Both start with no room for texts now, which under a chart is 30 pixels to the title.
(YAxisComponent.prototype as any).ngOnInit = function() {
  this.labelOffset = 0;
};
(XAxisComponent.prototype as any).ngOnInit = function() {
  this.labelOffset = 30;
};

// The part of the timeline that a person picked stayed the same place on it, and the chart stayed at the same dates or
// numbers, whatever the data became. Now both keep what was picked while the data has it, and let go of it together.
const has = (names: any[], picked: any[]) => +picked[0] >= Math.min(...names) && +picked[1] <= Math.max(...names);
const { addBrush, updateBrush } = Timeline.prototype;
const brushOf = (timeline: any) => timeline.element.querySelector('.brush').__brush;
Timeline.prototype.addBrush = function() {
  addBrush.call(this);
  this.brush.on('brush end', () => {
    this.picked = brushOf(this).selection?.map(([x]) => this.xScale.invert(x));
    this.onDomainChange.emit(this.picked);
  });
};
Timeline.prototype.updateBrush = function() {
  if (this.picked) {
    const brush = brushOf(this);
    this.picked = has(this.xDomain, this.picked) ? this.picked : undefined;
    brush.selection = this.picked?.map((x, i) => [this.xScale(x), brush.selection[i][1]]) ?? null;
  }
  updateBrush.call(this);
};
for (const chart of chartsAlongAxis) {
  const { update, updateDomain } = chart.prototype;
  chart.prototype.update = function() {
    const names = [].concat(...(this.results ?? []).map(x => x.series.map(point => +point.name)));
    if (this.filteredDomain && !(this.timeline && has(names, this.filteredDomain))) {
      this.filteredDomain = undefined;
    }
    update.call(this);
  };
  chart.prototype.updateDomain = function(picked: any[] | undefined) {
    updateDomain.call(this, picked ?? this.getXDomain());
    this.filteredDomain = picked;
  };
}

// Lines and areas have one tooltip for the point nearest to the pointer, looked up only when the pointer moves.
(TooltipArea.prototype as any).ngDoCheck = function() {
  if (this.results === this.resultsShown) {
    return;
  }
  this.resultsShown = this.results;
  if (!this.anchorOpacity) {
    return;
  }
  const name = String(this.anchorValues[0]?.name);
  const point = this.xSet.find(x => String(x) === name);
  if (point === undefined) {
    this.hideTooltip();
    return;
  }
  this.anchorValues = this.getValues(point);
  this.anchorPos = this.lastAnchorPos = Math.min(Math.max(0, this.xScale(point)), this.dims.width);
};
