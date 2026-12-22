import {
  AreaChartComponent, AreaChartNormalizedComponent, AreaChartStackedComponent, BarHorizontal2DComponent, BarHorizontalNormalizedComponent,
  BarHorizontalStackedComponent, BarVertical2DComponent, BarVerticalNormalizedComponent, BarVerticalStackedComponent, GaugeAxisComponent,
  HeatMapComponent, LineChartComponent, PolarChartComponent,
} from '@swimlane/ngx-charts';

// What ngx-charts itself gets wrong, corrected in its own methods. Importing this file is enough.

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
