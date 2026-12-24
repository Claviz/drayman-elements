import { AfterViewInit, ChangeDetectorRef, Component, ElementRef, HostListener, Input, NgZone, OnChanges, OnDestroy, QueryList, SimpleChanges, ViewChild, ViewChildren } from '@angular/core';
import { MatTooltip } from '@angular/material/tooltip';

import { DraymanNgxGraph } from '../models/ngx-graph-options';
import { around, Box, Direction, directLine, drawLine, groupBox, groupNameHeight, groupPadding, keepsWay, labelBox, Layout, LayoutInput, layOut, Lines, Point, Turn } from './graph-layout';
import { Run, TextMeasure, wrapLabel } from './graph-labels';

// Claviz's colours (DESIGN.md in claviz-forms-web, "Graphs").
const forest = '#193232', canvas = '#E7E3D9', white = '#FFFFFF';

const nodePaddingX = 12, nodePaddingY = 8, smallestNode = 40;
const linkLabelSize = 12, groupNameSize = 13;
// Free space around a graph that fits its place.
const viewMargin = 16;
// A graph that would have to be smaller than this to fit opens at its start instead: its labels could not be read.
const readableZoom = 0.7;
const smallestZoom = 0.1, largestZoom = 4;
// A press that moves less than this is a click.
const clickDistance = 4;
// At most this long, and never much of a small place.
const miniMapSize = 120;

interface View { zoom: number; x: number; y: number; }

interface DrawnNode {
  key: string; id: any; lines: Run[][]; box: Box; fill: string; ink: string; tooltip: string; faded: boolean;
}
interface DrawnLink {
  key: string; from: string; to: string; labelWidth: number; id: any; source: any; target: any; path: string; label: string; at: Point; lit: boolean; faded: boolean;
  /** Whether a dot moves along the line, and how long it takes. */
  flows: boolean; seconds: number;
}
interface DrawnGroup { key: string; name: string; nameWidth: number; box: Box; fill: string; children: string[]; faded: boolean; }

const text = (value: any) => value === undefined || value === null ? '' : String(value);

const list = (value: any): any[] => Array.isArray(value) ? value : [];

/** A size in pixels: also one that is written as text, such as '100px'. Nothing for what is no such size. */
const sizeOf = (value: any): number | undefined => {
  const number = /^\s*[\d.]+(px)?\s*$/.test(value) ? parseFloat(value) : NaN;
  return number >= 0 && number < Infinity ? number : undefined;
};

/** The items by their ids as text. One without an id, or with the id of one before it, can't be told apart and is left out. */
const byId = (items: any) => list(items).reduce((all: Map<string, any>, item) =>
  text(item?.id) === '' || all.has(text(item.id)) ? all : all.set(text(item.id), item), new Map());

const sameView = (a: View, b: View) => a.zoom === b.zoom && a.x === b.x && a.y === b.y;

const luminance = ([red, green, blue]: Uint8ClampedArray) => red * 0.299 + green * 0.587 + blue * 0.114;

const lineLength = (points: Point[]) => points.reduce((length, point, i) => i ? length + Math.hypot(point.x - points[i - 1].x, point.y - points[i - 1].y) : 0, 0);

const rectangles = (boxes: Box[]) => boxes.map(({ x, y, width, height }) => `M${x},${y}h${width}v${height}h${-width}Z`).join('');

/** What the small map shows: the graph with some space around it. */
const miniMapArea = ({ x, y, width, height }: Box): Box => {
  const longest = Math.max(width, height);
  // Not too low or narrow for a pointer.
  const [spaceX, spaceY] = [width, height].map(side => Math.max(longest * 0.06, (longest / 3 - side) / 2));
  return { x: x - spaceX, y: y - spaceY, width: width + spaceX * 2, height: height + spaceY * 2 };
};

function miniMapOf(bounds: Box, boxes: Box[], place: [number, number]) {
  const { x, y, width, height } = miniMapArea(bounds);
  const scale = Math.min(miniMapSize / Math.max(width, height), place[0] / 4 / width, place[1] / 2.5 / height);
  return { area: { x, y, width, height }, width: width * scale, height: height * scale, nodes: rectangles(boxes) };
}

/** How the graph is shown when autoCenter, autoZoom or preserveView asks for it. */
interface Fit { autoZoom?: boolean; preserveView?: boolean; }

// The colours that were read, for every graph on the page.
const pixels = new Map<string, Uint8ClampedArray>();

let instances = 0;

@Component({
  selector: 'drayman-ngx-graph-internal',
  templateUrl: './ngx-graph.component.html',
  styleUrls: ['./ngx-graph.component.scss']
})
export class NgxGraphComponent implements OnChanges, AfterViewInit, OnDestroy {

  @ViewChild('place', { static: true }) private place: ElementRef<HTMLElement>;
  @ViewChild('canvas', { static: true }) private canvas: ElementRef<SVGSVGElement>;
  @ViewChild('scene', { static: true }) private scene: ElementRef<SVGGElement>;
  @ViewChild('probe', { static: true }) private probe: ElementRef<HTMLElement>;
  @ViewChild('shown') private shown: ElementRef<SVGRectElement>;
  @ViewChildren(MatTooltip) private tooltips: QueryList<MatTooltip>;

  @Input() links?: any[];
  @Input() nodes?: any[];
  @Input() clusters?: any[];
  @Input() showMiniMap?: boolean;
  @Input() draggingEnabled?: boolean;
  @Input() autoCenter?: boolean;
  @Input() autoZoom?: boolean;
  @Input() preserveView?: boolean;
  @Input() orientation?: Direction | 'auto';
  @Input() lines?: Lines;
  @Input() rankPadding?: number;
  @Input() nodePadding?: number;
  @Input() labelSize?: number;
  @Input() labelMaxWidth?: number;
  @Input() highlight?: DraymanNgxGraph['highlight'];
  @Input() flow?: boolean | any[];
  @Input() focus?: boolean;
  @Input() onNodeClick?: (data: any) => Promise<void>;
  @Input() onLinkClick?: (data: any) => Promise<void>;

  // Ids in a page belong to the whole page: another graph on it has its own.
  readonly prefix = `drayman-graph-${++instances}`;
  readonly groupNameHeight = groupNameHeight;
  readonly groupPadding = groupPadding;

  drawnNodes: DrawnNode[] = [];
  drawnLinks: DrawnLink[] = [];
  drawnGroups: DrawnGroup[] = [];
  /** Cuts the lines out behind their labels, on any background. */
  labelHoles = '';
  miniMap: ReturnType<typeof miniMapOf> | null = null;

  // Where nodes are: laid out from `input`, then moved by the person. A new input is laid out anew.
  private input: LayoutInput;
  private inputKey = '';
  private layouts = new Map<Direction, Layout>();
  private layout: Layout;
  private moved = new Map<string, Point>();
  private litNodes = new Set<string>();
  private litKey = '';
  // The way that orientation: 'auto' took.
  private autoDirection: Direction | null = null;

  // What the view shows without a highlight. It follows the graph and its place, in the way of `fit` (stays: null), until
  // the person moves it or the script turns `fit` off: then it stays at a view. Turned off before that could be seen, it is
  // still shown that way 'once', until the next change: a panel that opens has many sizes on its way.
  // Where nothing would be seen at that view, because its place got small, it shows the graph instead for as long.
  // Dragging a node keeps the view as it is shown. Only ngOnChanges, letGo, moveTo and press write these.
  private fit: Fit = {};
  private stays: View | 'once' | null = null;
  // What it fits: all of the graph when it was laid out, when the script asked for it or when its place changed. Not the
  // graph as it is now, which would move the view after each node the person drags.
  private fitBox: Box;
  // With `focus`, the highlighted nodes come in front of that: 'lit' follows them, a view is where the person moved it.
  private cover: View | 'lit' | null = null;
  // Where the view is, and where it glides to while there is a frame.
  private view: View = { zoom: 1, x: 0, y: 0 };
  private target: View = this.view;
  private frame = 0;
  private hasShown = false;
  // The graph that was there before it was emptied, for as long as it is empty.
  private emptied: { key: string; direction: Direction; moved: Map<string, Point>; litKey: string; cover: View | 'lit' | null } | null = null;
  private dragged = false;

  private size: [number, number] = [0, 0];
  // Its place has no size now, and `size` is the last one it had. Nothing is shown until it has one again.
  private folded = true;
  private bounds: Box | null = null;
  private dark = false;
  private resized: ResizeObserver;
  private colours = new Map<string, string | undefined>();

  constructor(private host: ElementRef<HTMLElement>, private changes: ChangeDetectorRef, private zone: NgZone) { }

  // ---- What is drawn ----

  get labelFontSize(): number {
    return sizeOf(this.labelSize) || 14;
  }

  get lineHeight(): number {
    return Math.round(this.labelFontSize * 1.35);
  }

  ngOnChanges(changes: SimpleChanges) {
    if (this.stays === 'once' && !this.cover && this.hasShown && !this.folded) {
      this.stays = this.target;
      this.fit = {};
    }
    if (!byId(this.nodes).size) {
      cancelAnimationFrame(this.frame);
      this.frame = 0;
      this.hasShown = false;
      this.emptied ??= { key: this.inputKey, direction: this.layout?.direction, moved: new Map(this.moved), litKey: this.litKey, cover: this.cover };
    }
    const asking = this.autoCenter || this.autoZoom || this.preserveView;
    const switched = [changes.autoCenter, changes.autoZoom, changes.preserveView].some(change => change && !change.previousValue !== !change.currentValue);
    if (switched && !asking) {
      // Before the graph is drawn: from here on orientation: 'auto' doesn't turn it.
      this.stays ??= this.cover || !this.hasShown || this.folded ? 'once' : this.frame ? this.target : this.view;
      this.fit = this.stays === 'once' ? this.fit : {};
    }
    const { layout, litKey, cover, holds } = this;
    this.draw();
    const lit = !!this.focus && this.litNodes.size > 0;
    const newLight = lit !== !!cover || lit && litKey !== this.litKey;
    if (newLight) {
      this.cover = lit ? 'lit' : null;
    }
    if (this.emptied && this.drawnNodes.length) {
      const { key, direction, moved, litKey: wasLit, cover: chosen } = this.emptied;
      this.emptied = null;
      if (key !== this.inputKey) {
        // Another graph is shown anew.
        this.stays = this.stays === 'once' ? 'once' : null;
      } else if (direction === this.layout.direction) {
        // The same one comes back, after loading for example, as the person left it.
        this.moved = moved;
        this.connect();
        this.cover = this.cover && wasLit === this.litKey ? chosen ?? this.cover : this.cover;
      }
    }
    if (switched && asking) {
      this.fit = { autoZoom: this.autoZoom, preserveView: this.preserveView };
      this.stays = null;
      this.fitBox = this.bounds ?? this.fitBox;
    }
    if (layout !== this.layout) {
      this.letGo((this.autoCenter || this.autoZoom) && !this.preserveView);
    }
    if (holds && !this.holds && this.orientation === 'auto') {
      // It may turn now.
      this.draw();
    }
    this.follow(newLight && layout === this.layout);
  }

  /** The view stays where it is, whatever happens to the graph. */
  private get holds(): boolean {
    return !!this.cover && this.cover !== 'lit' || !!this.stays && this.stays !== 'once';
  }

  /** Makes everything the template draws from the options, the layout and what the person dragged. */
  private draw() {
    const style = getComputedStyle(this.host.nativeElement);
    const measure = new TextMeasure(style.fontFamily, style.fontWeight);
    const nodes = byId(this.nodes);
    const labels = new Map([...nodes].map(([key, node]) => {
      const own = sizeOf(node.dimension?.width);
      const room = own ? Math.max(1, own - nodePaddingX * 2) : sizeOf(this.labelMaxWidth) || 200;
      return [key, wrapLabel(node.label, room, this.labelFontSize, measure)];
    }));
    const links = [...this.linksById(nodes)];
    const grouped = new Set<string>();
    const groups = [...byId(list(this.clusters).map((group, i) => text(group?.id) === '' ? { ...group, id: `group ${i}` } : group))].map(([key, group]) => {
      // A node is in one group.
      const children: string[] = list(group.childNodeIds).map(text).filter(id => nodes.has(id) && !grouped.has(id));
      children.forEach(child => grouped.add(child));
      // Sorted: their order means nothing.
      return { key, group, children: [...new Set(children)].sort() };
    }).filter(({ children }) => children.length);

    this.input = {
      nodes: [...nodes].map(([key, node]) => ({
        key,
        // A size of its own is the least it takes: a label never leaves its box.
        width: Math.max(sizeOf(node.dimension?.width) || smallestNode, labels.get(key).width + (sizeOf(node.dimension?.width) ? 8 : nodePaddingX * 2)),
        height: Math.max(sizeOf(node.dimension?.height) || 0, labels.get(key).lines.length * this.lineHeight + (sizeOf(node.dimension?.height) ? 4 : nodePaddingY * 2)),
      })),
      links: links.map(([key, { source, target, label }]) => ({
        key, source: text(source), target: text(target),
        width: text(label) && Math.ceil(measure.width(text(label), linkLabelSize)) + 8 || 0,
      })),
      groups: groups.map(({ key, group, children }) => ({ key, children, width: Math.ceil(measure.width(text(group.label), groupNameSize, { text: '', weight: '500' })) })),
      rankPadding: sizeOf(this.rankPadding) ?? 72,
      nodePadding: sizeOf(this.nodePadding) ?? 20,
    };
    this.arrange();

    this.dark = luminance(this.pixel(style.color)) > 128;
    this.colours.clear();
    const lit = this.lit(links);
    this.litNodes = lit.nodes;
    // Not the keys of its links: the label of one without an id is part of its key.
    this.litKey = JSON.stringify([[...lit.nodes].sort(), list(this.highlight?.links).map(text).sort()]);
    this.drawnNodes = this.input.nodes.map(({ key }) => {
      const { id, data } = nodes.get(key);
      const fill = this.colour(data?.customColor) ?? this.colour(data?.color) ?? (this.dark ? canvas : forest);
      return {
        key, id, fill, box: null, tooltip: text(data?.tooltip),
        ink: this.colour(data?.textColor) ?? this.readableOn(fill),
        lines: labels.get(key).lines.map(line => line.map(run => ({ ...run, fill: this.colour(run.fill) ?? null }))),
        faded: lit.any && !lit.nodes.has(key),
      };
    });
    this.drawnGroups = groups.map(({ key, group, children }, i) => ({
      key, children, name: text(group.label), nameWidth: this.input.groups[i].width, box: null,
      faded: lit.any && !children.some(child => lit.nodes.has(child)),
      fill: this.colour(group.data?.customColor) ?? this.colour(group.data?.color) ?? null,
    }));
    const flows = Array.isArray(this.flow) ? new Set(this.flow.map(text)) : null;
    this.drawnLinks = links.map(([key, { id, source, target, label }], i) => ({
      key, id, source, target, from: text(source), to: text(target), label: text(label), labelWidth: this.input.links[i].width,
      path: '', at: null, seconds: 0,
      lit: lit.links.has(key), faded: lit.any && !lit.links.has(key),
      flows: flows ? flows.has(text(id)) : !!this.flow && (!lit.any || lit.links.has(key)),
    }));
    this.connect();
  }

  /** Lays the graph out when what its layout depends on changed. */
  private arrange() {
    // The same graph in another order, as a query without one gives it, stays as it is.
    const { nodes, links, groups, ...paddings } = this.input;
    const sorted = (items: object[]) => items.map(item => JSON.stringify(item)).sort();
    const key = JSON.stringify([sorted(nodes), sorted(links), sorted(groups), paddings]);
    if (key !== this.inputKey) {
      this.inputKey = key;
      this.layouts.clear();
      this.moved.clear();
    }
    const direction = this.direction();
    if (!this.layouts.has(direction)) {
      this.layouts.set(direction, layOut(this.input, direction));
    }
    const layout = this.layouts.get(direction);
    if (layout !== this.layout) {
      this.hideTooltips();
      this.layout = layout;
      this.moved.clear();
      this.fitBox = layout.bounds;
    }
  }

  private direction(): Direction {
    if (this.orientation !== 'auto') {
      this.autoDirection = null;
      return ['RL', 'TB', 'BT'].includes(this.orientation) ? this.orientation : 'LR';
    }
    if (this.autoDirection && (this.holds || this.moved.size)) {
      // It doesn't turn under the person's hands.
      return this.autoDirection;
    }
    const [across, down] = (['LR', 'TB'] as Direction[]).map(direction => {
      if (!this.layouts.has(direction)) {
        this.layouts.set(direction, layOut(this.input, direction));
      }
      return this.wholeZoom(this.layouts.get(direction).bounds);
    });
    return this.autoDirection = down > across ? 'TB' : 'LR';
  }

  /** The highlighted nodes and links. Links between two of the nodes are highlighted with them, and a link with its ends. */
  private lit(links: [string, any][]): { any: boolean; nodes: Set<string>; links: Set<string> } {
    const keys = new Set(this.input.nodes.map(node => node.key));
    const nodes = new Set(list(this.highlight?.nodes).map(text).filter(id => keys.has(id)));
    const ids = list(this.highlight?.links).length ? new Set(list(this.highlight.links).map(text)) : null;
    const litLinks = links.filter(([, { id, source, target }]) => ids ? ids.has(text(id)) : nodes.has(text(source)) && nodes.has(text(target)));
    if (ids) {
      litLinks.forEach(([, { source, target }]) => nodes.add(text(source)).add(text(target)));
    }
    return { any: nodes.size > 0, nodes, links: new Set(litLinks.map(([key]) => key)) };
  }

  /** Puts everything where its nodes are: after a layout, and at each step of a drag. */
  private connect() {
    const boxes = new Map(this.input.nodes.map(({ key }) => {
      const box = this.layout.nodes.get(key);
      const { x, y } = this.offset(key);
      return [key, { ...box, x: box.x + x, y: box.y + y }];
    }));
    this.drawnNodes.forEach(node => node.box = boxes.get(node.key));
    this.drawnGroups.forEach(group => group.box = groupBox(group.children.map(child => boxes.get(child)), group.nameWidth));
    const lines = this.lines === 'straight' || this.lines === 'right-angled' ? this.lines : 'curved';
    const turns: Turn[] = [];
    const lineOf = (link: DrawnLink) => ({
      ...this.layout.links.get(link.key), source: this.layout.nodes.get(link.from), target: this.layout.nodes.get(link.to), labelWidth: link.labelWidth,
    });
    const movesOf = (link: DrawnLink) => this.moved.has(link.from) || this.moved.has(link.to) ? { from: this.offset(link.from), to: this.offset(link.to) } : null;
    // The lines between the same two nodes, either way: they leave the way they were laid out together, to stay beside each other.
    const together = new Map<string, DrawnLink[]>();
    const pairOf = (link: DrawnLink) => JSON.stringify([link.from, link.to].sort());
    this.drawnLinks.filter(movesOf).forEach(link => together.set(pairOf(link), [...together.get(pairOf(link)) ?? [], link]));
    const leaves = new Set([...together].filter(([, links]) => !links.every(link => keepsWay(lineOf(link), movesOf(link), this.layout, lines))).map(([pair]) => pair));
    this.drawnLinks.forEach(link => {
      const beside = leaves.has(pairOf(link)) ? together.get(pairOf(link)) : null;
      const { points, path, label } = beside
        ? directLine(boxes.get(link.from), boxes.get(link.to), Math.max(...beside.map(other => other.labelWidth)), beside.indexOf(link), beside.length, lines)
        : drawLine(lineOf(link), movesOf(link), this.layout, lines, turns);
      link.path = path;
      link.at = label;
      // A dot moves at the same speed on every line.
      link.seconds = Math.max(1, Math.round(lineLength(points) / 12) / 10);
    });
    const labels = this.drawnLinks.filter(link => link.labelWidth).map(link => labelBox(link.at, link.labelWidth));
    const names = this.drawnGroups.filter(group => group.nameWidth)
      .map(({ box, nameWidth }) => ({ x: box.x + groupPadding - 2, y: box.y + groupNameHeight / 2 - 7, width: nameWidth + 4, height: 14 }));
    this.labelHoles = labels.length || names.length ? `M-1e6,-1e6H1e6V1e6H-1e6Z${rectangles([...labels, ...names])}` : '';
    this.bounds = !boxes.size ? null : this.moved.size ? around([...boxes.values(), ...labels, ...this.drawnGroups.map(group => group.box)]) : this.layout.bounds;
    this.miniMap = this.showMiniMap && this.bounds ? miniMapOf(this.bounds, [...boxes.values()], this.size) : null;
  }

  private offset(key: string): Point {
    return this.moved.get(key) ?? { x: 0, y: 0 };
  }

  /** The links between nodes that are there, by a key of their own: a link needs no id, and two may join the same nodes. */
  private linksById(nodes: Map<string, any>): Map<string, any> {
    const keys = new Map<string, any>();
    list(this.links).forEach((link, i) => {
      if (link && nodes.has(text(link.source)) && nodes.has(text(link.target))) {
        const hasId = text(link.id) !== '';
        const own = hasId ? text(link.id) : JSON.stringify([link.source, link.target, link.label].map(text));
        let key = own;
        for (let n = 2; keys.has(key); n++) {
          key = `${own} ${n}`;
        }
        keys.set(key, { ...link, id: hasId ? link.id : i });
      }
    });
    return keys;
  }

  // ---- Colours ----

  /** A colour as the browser reads it, or nothing for what is no colour. */
  private colour(value: any): string | undefined {
    if (!value) {
      return undefined;
    }
    const key = String(value);
    if (!this.colours.has(key)) {
      const { style } = this.probe.nativeElement;
      style.color = '';
      style.color = key;
      this.colours.set(key, style.color ? getComputedStyle(this.probe.nativeElement).color : undefined);
    }
    return this.colours.get(key);
  }

  private readableOn(fill: string): string {
    const pixel = this.pixel(fill);
    // Mostly what the graph lies on shows through.
    return pixel[3] < 128 ? 'currentColor' : luminance(pixel) > 128 ? forest : white;
  }

  /** Red, green, blue and opacity, whatever way the colour is written. */
  private pixel(colour: string): Uint8ClampedArray {
    if (!pixels.has(colour)) {
      const context = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d');
      context.fillStyle = colour;
      context.fillRect(0, 0, 1, 1);
      pixels.set(colour, context.getImageData(0, 0, 1, 1).data);
    }
    return pixels.get(colour);
  }

  // What the graph lies on turned dark or light: the default colours follow.
  @HostListener('transitionend', ['$event']) textColorChanged(event: TransitionEvent) {
    if (event.target === this.host.nativeElement && event.propertyName === 'color') {
      this.redraw();
    }
  }

  private redraw() {
    this.draw();
    this.follow();
    this.changes.detectChanges();
  }

  // ---- What the view shows ----

  /** The zoom that shows all of it, never larger than it is. */
  private wholeZoom({ width, height }: Box): number {
    const room = this.size.map(side => Math.max(1, side - viewMargin * 2));
    return Math.min(1, room[0] / Math.max(1, width), room[1] / Math.max(1, height));
  }

  /** The view that shows the graph, or the highlighted nodes. */
  private fitted({ autoZoom, preserveView }: Fit, lit: Box[] | null = null): View {
    const { direction, ranks } = this.layout;
    const vertical = direction === 'TB' || direction === 'BT';
    const fromEnd = direction === 'RL' || direction === 'BT';
    const keepsFirst = preserveView && !lit;
    // The graph starts at its first rank, which may not be where the first node of the list is.
    const startRank = fromEnd ? ranks[ranks.length - 1] : ranks[0];
    const inStart = (key: string) => {
      const { x, y, width, height } = this.layout.nodes.get(key);
      return Math.abs((vertical ? y + height / 2 : x + width / 2) - startRank.middle) < 1;
    };
    // In the order they were laid out in: the same nodes may come in another one since.
    const order = [...this.layout.nodes.keys()];
    const along = ({ x, y, width, height }: Box) => (fromEnd ? -1 : 1) * (vertical ? y + height / 2 : x + width / 2);
    const first = lit ? lit.reduce((start, box) => along(box) < along(start) ? box : start)
      : this.layout.nodes.get(keepsFirst ? order[0] : order.find(inStart) ?? order[0]);
    const shown = lit ? around(lit) : keepsFirst ? first : this.fitBox;
    const zoom = keepsFirst ? 1 : autoZoom && !lit ? this.wholeZoom(shown) : Math.max(readableZoom, this.wholeZoom(shown));
    const place = (from: number, length: number, side: number, along: boolean, middleOfFirst: number) => {
      const [start, end] = [viewMargin - from * zoom, side - viewMargin - (from + length) * zoom];
      if (start <= end && !(keepsFirst && along)) {
        return (start + end) / 2;
      }
      // It doesn't fit: the end it starts at, with no empty space beside the graph.
      return along ? fromEnd ? end : start : Math.max(end, Math.min(start, side / 2 - middleOfFirst * zoom));
    };
    return {
      zoom,
      x: place(shown.x, shown.width, this.size[0], !vertical, first.x + first.width / 2),
      y: place(shown.y, shown.height, this.size[1], vertical, first.y + first.height / 2),
    };
  }

  /** Whether any of the graph is where the view is. */
  private inView({ zoom, x, y }: View): boolean {
    const { x: left, y: top, width, height } = this.bounds ?? { x: 0, y: 0, width: 0, height: 0 };
    return x + (left + width) * zoom > 0 && y + (top + height) * zoom > 0 && x + left * zoom < this.size[0] && y + top * zoom < this.size[1];
  }

  /** A view that the person or the script chose is kept as long as something of the graph is in it. */
  private letGo(anew = false) {
    if (!this.bounds) {
      return;
    }
    if (this.stays && this.stays !== 'once' && (anew || !this.folded && !this.inView(this.stays))) {
      this.stays = null;
    }
    if (this.cover && this.cover !== 'lit' && (anew || !this.folded && !this.inView(this.cover))) {
      this.cover = 'lit';
    }
  }

  /** Shows what the state of the view says, once there is a graph and a place to show it in. */
  private follow(glide = false) {
    if (this.folded || !this.drawnNodes.length) {
      return;
    }
    const chosen = this.cover ?? this.stays;
    const target = chosen && chosen !== 'lit' && chosen !== 'once' && this.inView(chosen) ? chosen
      : this.cover ? this.fitted({}, this.drawnNodes.filter(node => this.litNodes.has(node.key)).map(node => node.box))
      : this.fitted(this.fit);
    this.goTo(target, glide);
  }

  private goTo(target: View, glide: boolean) {
    if (this.frame && sameView(target, this.target)) {
      // On its way there.
      return;
    }
    this.target = target;
    glide = glide && this.hasShown;
    this.hasShown = true;
    if (glide && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.glideTo(target);
    } else {
      this.show(target);
    }
  }

  private show(view: View) {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    if (!sameView(view, this.view)) {
      this.hideTooltips();
    }
    this.view = view;
    this.scene.nativeElement.setAttribute('transform', `translate(${view.x} ${view.y}) scale(${view.zoom})`);
    this.markShown();
  }

  /** A tooltip stays where it was opened, and its node doesn't. */
  private hideTooltips() {
    this.tooltips?.forEach(tooltip => tooltip.hide(0));
  }

  /** The part of the graph that the view shows, in the small map. */
  private markShown() {
    if (this.shown && this.miniMap) {
      const { zoom, x, y } = this.view;
      const [width, height] = this.size;
      const { area } = this.miniMap;
      // No more than the map: its sides are seen where the view shows more than that.
      const within = (at: number, from: number, length: number) => Math.max(from, Math.min(from + length, at));
      const [left, right] = [-x / zoom, (width - x) / zoom].map(at => within(at, area.x, area.width));
      const [top, bottom] = [-y / zoom, (height - y) / zoom].map(at => within(at, area.y, area.height));
      Object.entries({ x: left, y: top, width: right - left, height: bottom - top })
        .forEach(([name, value]) => this.shown.nativeElement.setAttribute(name, String(value)));
    }
  }

  private glideTo(target: View) {
    const from = this.view;
    const start = performance.now();
    const step = () => {
      const part = Math.min(1, (performance.now() - start) / 500);
      if (part === 1) {
        return this.show(target);
      }
      const eased = part * part * (3 - 2 * part);
      const between = (a: number, b: number) => a + (b - a) * eased;
      this.show({ zoom: between(from.zoom, target.zoom), x: between(from.x, target.x), y: between(from.y, target.y) });
      this.frame = requestAnimationFrame(step);
    };
    cancelAnimationFrame(this.frame);
    this.zone.runOutsideAngular(() => this.frame = requestAnimationFrame(step));
  }

  private moveTo(view: View) {
    if (!this.bounds) {
      // The graph was emptied under the pointer.
      return;
    }
    if (this.cover) {
      this.cover = view;
    } else {
      this.stays = view;
    }
    this.show(view);
  }

  // ---- What the person does ----

  ngAfterViewInit() {
    this.zone.runOutsideAngular(() => {
      this.resized = new ResizeObserver(() => this.measure());
      this.resized.observe(this.place.nativeElement);
      this.canvas.nativeElement.addEventListener('wheel', this.wheel, { passive: false });
      this.canvas.nativeElement.addEventListener('pointerdown', this.press);
      // Texts were measured in another font until then.
      document.fonts.addEventListener('loadingdone', this.fontsLoaded);
    });
  }

  ngAfterViewChecked() {
    this.markShown();
  }

  ngOnDestroy() {
    this.resized?.disconnect();
    cancelAnimationFrame(this.frame);
    document.fonts.removeEventListener('loadingdone', this.fontsLoaded);
  }

  private fontsLoaded = () => this.zone.run(() => this.redraw());

  private measure() {
    const place = this.place.nativeElement;
    const { paddingLeft, paddingRight, paddingTop, paddingBottom } = getComputedStyle(place);
    const [width, height] = [
      place.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight),
      place.clientHeight - parseFloat(paddingTop) - parseFloat(paddingBottom),
    ];
    // A graph that leaves the page has no padding to read, and so no number here.
    if (!(width > 0 && height > 0)) {
      // In a closed tab or a folded panel, for example.
      this.folded = true;
      return;
    }
    this.folded = false;
    if (this.size[0] !== width || this.size[1] !== height) {
      this.size = [width, height];
      this.fitBox = this.bounds ?? this.fitBox;
    }
    // Hidden, an element has no transition that tells of a new text colour, so everything is drawn again.
    this.zone.run(() => this.redraw());
  }

  private wheel = (event: WheelEvent) => {
    if (!this.bounds) {
      return;
    }
    event.preventDefault();
    const { zoom, x, y } = this.view;
    const pixels = event.deltaY * (event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1);
    // Two fingers that pinch a trackpad arrive as a wheel with ctrl, in much smaller steps.
    const wanted = zoom * Math.exp(-pixels * (event.ctrlKey ? 0.01 : 0.002));
    const newZoom = Math.min(largestZoom, Math.max(Math.min(smallestZoom, zoom, this.wholeZoom(this.bounds)), wanted));
    const box = this.canvas.nativeElement.getBoundingClientRect();
    const [atX, atY] = [event.clientX - box.x, event.clientY - box.y];
    // What is under the pointer stays there.
    this.moveTo({ zoom: newZoom, x: atX - (atX - x) / zoom * newZoom, y: atY - (atY - y) / zoom * newZoom });
  }

  /** A press moves a node or a group when dragging is on, and the view anywhere else. */
  private press = (down: PointerEvent) => {
    if (down.button !== 0 || !down.isPrimary || !this.bounds) {
      return;
    }
    this.dragged = false;
    const target = down.target as Element;
    if (target.closest('.mini-map')) {
      this.pressMiniMap(down);
      return;
    }
    const pressed = this.draggingEnabled ? target.closest('[data-node], [data-group]') : null;
    const node = pressed?.getAttribute('data-node');
    const keys = !pressed ? null : node !== null ? [node] : this.drawnGroups.find(group => group.key === pressed.getAttribute('data-group')).children;
    let last = down;
    this.onMoves(down, move => {
      if (!this.dragged) {
        if (Math.hypot(move.clientX - down.clientX, move.clientY - down.clientY) < clickDistance) {
          return;
        }
        this.dragged = true;
        this.hideTooltips();
        if (keys) {
          // The node is moved, not the view: that stands still, also when the highlighted nodes are where it was going.
          if (this.frame) {
            this.show(this.target);
          }
          if (this.cover) {
            this.cover = this.view;
          } else if (this.stays && this.stays !== 'once') {
            this.stays = this.view;
          }
        }
      }
      const [dx, dy] = [move.clientX - last.clientX, move.clientY - last.clientY];
      last = move;
      const { zoom, x, y } = this.view;
      if (keys) {
        for (const key of keys.filter(key => this.layout.nodes.has(key))) {
          const offset = this.offset(key);
          this.moved.set(key, { x: offset.x + dx / zoom, y: offset.y + dy / zoom });
        }
        this.connect();
        this.changes.detectChanges();
        this.markShown();
      } else {
        this.moveTo({ zoom, x: x + dx, y: y + dy });
      }
    });
  }

  private pressMiniMap(down: PointerEvent) {
    const map = (down.target as Element).closest('.mini-map').querySelector('.mini-map-back');
    const go = (event: PointerEvent) => {
      if (!this.bounds) {
        return;
      }
      const at = map.getBoundingClientRect();
      const { x, y, width, height } = miniMapArea(this.bounds);
      const [graphX, graphY] = [x + (event.clientX - at.x) / at.width * width, y + (event.clientY - at.y) / at.height * height];
      const { zoom } = this.view;
      this.moveTo({ zoom, x: this.size[0] / 2 - graphX * zoom, y: this.size[1] / 2 - graphY * zoom });
    };
    go(down);
    this.onMoves(down, go);
  }

  /** Follows the pointer until it is released, also outside the graph. */
  private onMoves(down: PointerEvent, moved: (event: PointerEvent) => void) {
    const move = (event: PointerEvent) => {
      if (event.pointerId === down.pointerId) {
        // Released where the page isn't told, in the browser's own menu for example.
        event.buttons ? moved(event) : stop();
      }
    };
    const end = (event: PointerEvent) => event.pointerId === down.pointerId && stop();
    const stop = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  }

  clickNode({ id }: DrawnNode) {
    // The browser sends a click after a drag too.
    if (!this.dragged) {
      this.onNodeClick?.({ nodeId: id });
    }
  }

  clickLink({ id, source, target }: DrawnLink) {
    if (!this.dragged) {
      this.onLinkClick?.({ sourceNodeId: source, targetNodeId: target, id });
    }
  }

  readonly byKey = (_: number, { key }: { key: string }) => key;
  readonly byPlace = (index: number) => index;
}
