import * as dagre from 'dagre';

export interface Point { x: number; y: number; }
export interface Box { x: number; y: number; width: number; height: number; }
export type Direction = 'LR' | 'RL' | 'TB' | 'BT';
export type Lines = 'curved' | 'straight' | 'right-angled';

/** What a layout depends on: ids and sizes, no colours. The same input has the same layout. */
export interface LayoutInput {
  nodes: { key: string; width: number; height: number }[];
  /** width: of the label; 0 without one. */
  links: { key: string; source: string; target: string; width: number }[];
  /** width: of the name. */
  groups: { key: string; children: string[]; width: number }[];
  rankPadding: number;
  nodePadding: number;
}

export interface Layout {
  direction: Direction;
  nodes: Map<string, Box>;
  links: Map<string, { points: Point[]; label: Point }>;
  /** Everything drawn: nodes, lines, their labels and the groups. */
  bounds: Box;
  /** Along the direction: the middle of each rank of nodes or line labels, and where it starts and ends. */
  ranks: { middle: number; from: number; to: number }[];
}

export const linkLabelHeight = 18;
export const groupPadding = 16;
export const groupNameHeight = 28;
// A line is straight this long before it reaches its node: its arrow lies on that, and its corner is behind the arrow.
const landing = 16;

const middleOf = (box: Box): Point => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });

export function around(boxes: Box[]): Box {
  const x = Math.min(...boxes.map(b => b.x));
  const y = Math.min(...boxes.map(b => b.y));
  return { x, y, width: Math.max(...boxes.map(b => b.x + b.width)) - x, height: Math.max(...boxes.map(b => b.y + b.height)) - y };
}

/** The node that keeps room for the name of its group: the widest, as it needs the least more. */
const nameKeeper = <T extends { width: number }>(nodes: T[]): T => nodes.reduce((widest, node) => node.width > widest.width ? node : widest);

/**
 * A group is the box around its nodes and the room for its name, with the name in a row above them, so it follows a node
 * that is dragged and covers nothing the layout put beside it.
 */
export function groupBox(nodes: Box[], nameWidth: number): Box {
  const keeper = nameKeeper(nodes);
  const more = Math.max(0, nameWidth - keeper.width);
  const { x, y, width, height } = around([...nodes, { ...keeper, x: keeper.x - more / 2, width: keeper.width + more }]);
  const above = nameWidth ? groupNameHeight : groupPadding;
  return { x: x - groupPadding, y: y - above, width: width + groupPadding * 2, height: height + above + groupPadding };
}

export function layOut(input: LayoutInput, direction: Direction): Layout {
  const vertical = isVertical(direction);
  const graph = new dagre.graphlib.Graph({ compound: true, multigraph: true });
  const grouped = input.groups.length > 0;
  // Groups beside or under each other keep room for their edges and the lower one's name.
  graph.setGraph({
    rankdir: direction,
    ranksep: !grouped ? input.rankPadding : vertical ? input.rankPadding + groupNameHeight : Math.max(input.rankPadding, groupPadding + 4),
    nodesep: input.nodePadding + (grouped ? vertical ? groupPadding : groupNameHeight : 0),
    edgesep: 16,
  });
  // A group may have the id of a node.
  const [nodeId, groupId] = [(key: string) => `node ${key}`, (key: string) => `group ${key}`];
  const sizes = new Map(input.nodes.map(node => [node.key, node]));
  const layoutWidth = new Map(input.nodes.map(node => [node.key, node.width]));
  for (const { children, width } of input.groups) {
    const keeper = nameKeeper(children.map(child => sizes.get(child)));
    layoutWidth.set(keeper.key, Math.max(keeper.width, width));
  }
  for (const { key, height } of input.nodes) {
    graph.setNode(nodeId(key), { width: layoutWidth.get(key), height });
  }
  for (const { key, children } of input.groups) {
    graph.setNode(groupId(key), {});
    children.forEach(child => graph.setParent(nodeId(child), groupId(key)));
  }
  for (const { key, source, target, width } of input.links) {
    // Beside its label a line has room to turn and then to go straight to its arrow. A loop does neither.
    const more = source === target ? 0 : landing * 2;
    const [across, down] = vertical ? [0, more] : [more, 0];
    graph.setEdge(nodeId(source), nodeId(target), width ? { width: width + across, height: linkLabelHeight + down, labelpos: 'c' } : {}, key);
  }
  dagre.layout(graph);

  const nodes = new Map(input.nodes.map(({ key, width, height }) => {
    const { x, y } = graph.node(nodeId(key));
    return [key, { x: x - width / 2, y: y - height / 2, width, height }];
  }));
  const links = new Map(input.links.map(({ key, source, target }) => {
    const { points, x, y } = graph.edge(nodeId(source), nodeId(target), key);
    const label = x === undefined ? middlePoint(points) : { x, y };
    if (source !== target) {
      return [key, { points, label }];
    }
    // A loop is laid out at the room its node keeps for a name, and belongs at the node.
    const [width, room] = [sizes.get(source).width, layoutWidth.get(source)];
    const centre = graph.node(nodeId(source)).x;
    const atNode = (p: Point): Point => ({ x: vertical ? p.x - (room - width) / 2 : centre + (p.x - centre) * width / room, y: p.y });
    return [key, { points: points.map(atNode), label: atNode(label) }];
  }));
  const labels = input.links.filter(link => link.width).map(link => labelBox(links.get(link.key).label, link.width));

  const ranks = new Map<number, { middle: number; from: number; to: number }>();
  for (const box of [...nodes.values(), ...labels]) {
    const [middle, half] = vertical ? [middleOf(box).y, box.height / 2] : [middleOf(box).x, box.width / 2];
    const rank = ranks.get(Math.round(middle)) ?? { middle, from: middle, to: middle };
    ranks.set(Math.round(middle), { middle, from: Math.min(rank.from, middle - half), to: Math.max(rank.to, middle + half) });
  }
  return {
    direction, nodes, links,
    bounds: around([
      ...nodes.values(), ...labels,
      ...input.groups.map(group => groupBox(group.children.map(child => nodes.get(child)), group.width)),
      ...[].concat(...[...links.values()].map(link => link.points)).map((point: Point) => ({ ...point, width: 0, height: 0 })),
    ]),
    ranks: [...ranks.values()].sort((a, b) => a.middle - b.middle),
  };
}

export const labelBox = (label: Point, width: number): Box => ({ x: label.x - width / 2, y: label.y - linkLabelHeight / 2, width, height: linkLabelHeight });

const middlePoint = (points: Point[]): Point => {
  const [a, b] = [points[Math.floor((points.length - 1) / 2)], points[Math.ceil((points.length - 1) / 2)]];
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
};

/** Where the line from a point in a box to one outside it leaves the box. */
function borderPoint(box: Box, from: Point, to: Point): Point {
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  const part = Math.min(
    dx ? (box.x + (dx > 0 ? box.width : 0) - from.x) / dx : Infinity,
    dy ? (box.y + (dy > 0 ? box.height : 0) - from.y) / dy : Infinity,
  );
  return part === Infinity ? from : { x: from.x + dx * part, y: from.y + dy * part };
}

/** Where right-angled lines turn: at x, from one y to the other. */
export type Turn = { x: number; from: number; to: number };

/** How far the person dragged the ends of a line. */
export interface Moves { from: Point; to: Point; }

/** Where a point of a line goes when its ends are dragged: along with them, less and less towards the other end. */
function carried(point: Point, source: Box, target: Box, { from, to }: Moves, vertical: boolean): Point {
  const along = vertical ? 'y' : 'x';
  const [start, end] = [middleOf(source)[along], middleOf(target)[along]];
  const part = start === end ? 1 / 2 : Math.max(0, Math.min(1, (point[along] - start) / (end - start)));
  return { x: point.x + from.x + (to.x - from.x) * part, y: point.y + from.y + (to.y - from.y) * part };
}

/** What a line passes, as if it ran along x: it goes straight from `enter` to `leave`, and turns between two of these. */
interface Stop { y: number; enter: number; leave: number; }

/** Swaps x and y for a line that runs up or down, so that it can be drawn as one that runs along x. */
const turnedBy = (vertical: boolean) => ({ x, y }: Point): Point => vertical ? { x: y, y: x } : { x, y };

// How far a line may go across for each pixel along where it turns: more is a hook.
const steepest = 2.5;

export interface DrawnLine { points: Point[]; path: string; label: Point; }

/** Where a line was laid out: source and target are the places of its ends, labelWidth is 0 without a label. */
export interface LaidOutLine { source: Box; target: Box; points: Point[]; label: Point; labelWidth: number; }

/** Where a point of a right-angled line goes: only as far as both ends went. Its long parts lie between nodes that may have stayed. */
function carriedByBoth(point: Point, { from, to }: Moves): Point {
  const both = (a: number, b: number) => a * b > 0 ? Math.sign(a) * Math.min(Math.abs(a), Math.abs(b)) : 0;
  return { x: point.x + both(from.x, to.x), y: point.y + both(from.y, to.y) };
}

/** What a line goes straight past, from its source to its target. Between two ranks it needs no point of its own. */
function stopsOf({ source, target, points, label, labelWidth }: LaidOutLine, moves: Moves | null, { direction, ranks }: Layout, lines: Lines): Stop[] {
  const vertical = isVertical(direction);
  const turned = turnedBy(vertical);
  const way = wayOf(source, target, vertical);
  // It goes straight from where a rank starts to where that ends, and turns in the free space between two, so it crosses
  // no node and no label. A node that was dragged has left its rank.
  const stop = (y: number, start: number, end: number): Stop => ({ y, enter: way > 0 ? start : end, leave: way > 0 ? end : start });
  const at = (box: Box, by: Point | undefined) => {
    const { x, y, width, height } = turnedBox(movedBox(box, by), vertical);
    const rank = by && (by.x || by.y) ? undefined : rankAt(ranks, turned(middleOf(box)).x);
    return stop(y + height / 2, rank?.from ?? x, rank?.to ?? x + width);
  };
  const past = (point: Point) => {
    const { from, to } = rankAt(ranks, turned(point).x);
    const { y } = turned(point);
    const carry = (x: number) => !moves ? { x, y }
      : turned(lines === 'right-angled' ? carriedByBoth(turned({ x, y }), moves) : carried(turned({ x, y }), source, target, moves, vertical));
    const middle = carry(turned(point).x);
    const half = labelWidth && far(point, label) < 1 ? (vertical ? linkLabelHeight : labelWidth) / 2 : 0;
    return stop(middle.y, Math.min(carry(from).x, middle.x - half), Math.max(carry(to).x, middle.x + half));
  };
  return [at(source, moves?.from), ...points.slice(1, -1).filter(point => rankAt(ranks, turned(point).x)).map(past), at(target, moves?.to)];
}

/** Whether a line can go the way it was laid out without getting hooks, now that its ends were dragged. */
export function keepsWay(line: LaidOutLine, moves: Moves, layout: Layout, lines: Lines): boolean {
  if (line.source === line.target) {
    return true;
  }
  const way = wayOf(line.source, line.target, isVertical(layout.direction));
  const [laidOut, dragged] = [stopsOf(line, null, layout, lines), stopsOf(line, moves, layout, lines)];
  const room = (stops: Stop[], i: number) => way * (stops[i].enter - stops[i - 1].leave);
  const steepness = (stops: Stop[], i: number) => Math.abs(stops[i].y - stops[i - 1].y) / Math.max(1, room(stops, i));
  return dragged.every((_, i) => !i || room(dragged, i) >= Math.min(landing * 1.5, room(laidOut, i))
    && (lines === 'right-angled' || steepness(dragged, i) <= Math.max(dragged.length > 2 ? 1 : steepest, steepness(laidOut, i) * 1.5)));
}

/**
 * A line from the border of its source to that of its target the way it was laid out: the points it goes through, its path
 * and where its label is. moves: null while both ends are where they were laid out.
 * turns: those of the lines before it, which a right-angled line keeps clear of.
 */
export function drawLine(line: LaidOutLine, moves: Moves | null, layout: Layout, lines: Lines, turns: Turn[]): DrawnLine {
  const { source, target } = line;
  const vertical = isVertical(layout.direction);
  const carry = (point: Point) => !moves ? point
    : lines === 'right-angled' ? carriedByBoth(point, moves) : carried(point, source, target, moves, vertical);
  if (source === target) {
    const points = line.points.map(carry);
    return { points, path: roundedPath(points), label: carry(line.label) };
  }
  const [first, last] = [movedBox(source, moves?.from), movedBox(target, moves?.to)];
  return { ...through(stopsOf(line, moves, layout, lines), first, last, wayOf(source, target, vertical), vertical, lines, turns), label: carry(line.label) };
}

const isVertical = (direction: Direction) => direction === 'TB' || direction === 'BT';

/** 1 for a line in the direction of x, or of y when it runs up or down, and -1 for one against it. */
const wayOf = (source: Box, target: Box, vertical: boolean) => turnedBy(vertical)(middleOf(source)).x <= turnedBy(vertical)(middleOf(target)).x ? 1 : -1;

const movedBox = (box: Box, by: Point | undefined): Box => by ? { ...box, x: box.x + by.x, y: box.y + by.y } : box;

const turnedBox = ({ x, y, width, height }: Box, vertical: boolean): Box => vertical ? { x: y, y: x, width: height, height: width } : { x, y, width, height };

/** A line through its stops. It leaves and enters in the middle of the sides that face each other. */
function through(stops: Stop[], first: Box, last: Box, way: number, vertical: boolean, lines: Lines, turns: Turn[]): { points: Point[]; path: string } {
  const [from, to] = [first, last].map(box => turnedBox(box, vertical));
  const [start, end] = [{ x: middleOf(from).x + way * from.width / 2, y: middleOf(from).y }, { x: middleOf(to).x - way * to.width / 2, y: middleOf(to).y }];
  const points = [start];
  if (lines === 'right-angled') {
    for (let i = 1; i < stops.length; i++) {
      const [a, b] = [stops[i - 1], stops[i]];
      if (Math.abs(a.y - b.y) > 0.5) {
        const middle = (a.leave + b.enter) / 2;
        const room = Math.abs(b.enter - a.leave) / 2 - 10;
        const x = [0, -8, 8, -16, 16].filter(aside => Math.abs(aside) <= room).map(aside => middle + aside).find(x => !turns.some(turn => covers(turn, x, a.y, b.y))) ?? middle;
        turns.push({ x, from: a.y, to: b.y });
        points.push({ x, y: a.y }, { x, y: b.y });
      }
    }
  } else {
    // A right-angled line needs no landing: it turns in the middle of the free space, where turns are kept apart.
    const [before, into] = stops.slice(-2);
    const straight = way * (end.x - into.enter);
    const enter = into.enter - way * Math.min(Math.max(0, landing - straight), way * (into.enter - before.leave) * 0.4);
    stops.forEach(({ y, enter: itsStart, leave }, i) => {
      points.push(...i ? [{ x: i === stops.length - 1 ? enter : itsStart, y }] : [], ...i < stops.length - 1 ? [{ x: leave, y }] : []);
    });
  }
  points.push(end);
  const drawn = points.map(turnedBy(vertical));
  return { points: drawn, path: lines === 'curved' ? smoothPath(drawn, vertical) : roundedPath(drawn) };
}

/**
 * A line to a node that was dragged out of the graph's direction: between the sides that face each other where it can turn
 * there, or else straight from one to the other.
 * labelWidth: the widest label of the lines between these two nodes. i, count: which of them this is, and how many there are.
 */
export function directLine(first: Box, last: Box, labelWidth: number, i: number, count: number, lines: Lines): DrawnLine {
  // Its place among them, 0 in the middle.
  const aside = i - (count - 1) / 2;
  const ways = lines === 'straight' ? [] : [false, true].map(vertical => {
    const [from, to] = [first, last].map(box => turnedBox(box, vertical));
    const [a, b] = [middleOf(from), middleOf(to)];
    const way = a.x <= b.x ? 1 : -1;
    const [start, end] = [a.x + way * from.width / 2, b.x - way * to.width / 2 - way * landing];
    const apart = !labelWidth ? 12 : vertical ? labelWidth + 8 : linkLabelHeight + 4;
    const middle = { x: (start + end) / 2, y: (a.y + b.y) / 2 + aside * apart };
    const half = labelWidth ? (vertical ? linkLabelHeight : labelWidth) / 2 : 0;
    const stops = [
      { y: a.y, enter: a.x, leave: start },
      ...labelWidth || count > 1 ? [{ y: middle.y, enter: middle.x - way * half, leave: middle.x + way * half }] : [],
      { y: b.y, enter: end, leave: b.x },
    ];
    // For each turn: one, or one on each side of the label.
    const room = way * (stops[1].enter - start);
    // As steep as the outermost of them, so that they all go the same way.
    const steepness = (Math.abs(a.y - b.y) / (stops.length - 1) + (count - 1) / 2 * apart) / room;
    return { vertical, way, stops, label: turnedBy(vertical)(middle), room, steepness };
  }).filter(({ room, steepness }) => room >= landing && (lines === 'right-angled' || steepness <= steepest));
  if (ways.length) {
    const { stops, way, vertical, label } = ways.reduce((best, other) => other.steepness < best.steepness ? other : best);
    return { ...through(stops, first, last, way, vertical, lines, []), label };
  }
  const [a, b] = [middleOf(first), middleOf(last)];
  if (Math.abs(a.x - b.x) < (first.width + last.width) / 2 && Math.abs(a.y - b.y) < (first.height + last.height) / 2) {
    // One lies on the other: there is nothing between them.
    return { points: [], path: '', label: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
  }
  // The same for a line and for one the other way: beside each other, with their labels one after the other.
  const back = a.x > b.x || a.x === b.x && a.y > b.y ? -1 : 1;
  const along = { x: back * (b.x - a.x) / far(a, b), y: back * (b.y - a.y) / far(a, b) };
  const most = Math.min(first.width, first.height, last.width, last.height) / 2 - 4;
  const by = Math.max(-most, Math.min(most, aside * 12));
  const [from, to] = [a, b].map(({ x, y }) => ({ x: x - along.y * by, y: y + along.x * by }));
  const points = [borderPoint(first, from, to), borderPoint(last, to, from)];
  const { x, y } = middlePoint(points);
  if (!labelWidth || !aside) {
    return { points, path: roundedPath(points), label: { x, y } };
  }
  // How far a label goes that way to be clear of the one before it. Where the line is too short for all of them, they go across it.
  const step = (towards: Point) => Math.min((labelWidth + 4) / Math.abs(towards.x), (linkLabelHeight + 4) / Math.abs(towards.y));
  const across = { x: -along.y, y: along.x };
  const [towards, further] = step(along) * count <= far(points[0], points[1]) ? [along, aside * step(along)] : [across, aside * step(across) - by];
  return { points, path: roundedPath(points), label: { x: x + towards.x * further, y: y + towards.y * further } };
}

/** Whether two turns lie on each other. Lines that leave the same place, or go to the same one, may do so. */
const covers = (turn: Turn, x: number, from: number, to: number) => Math.abs(turn.x - x) < 1
  && Math.abs(turn.from - from) > 1 && Math.abs(turn.to - to) > 1
  && Math.min(turn.from, turn.to) < Math.max(from, to) + 8 && Math.min(from, to) < Math.max(turn.from, turn.to) + 8;

const rankAt = (ranks: Layout['ranks'], x: number) => ranks.find(rank => Math.abs(rank.middle - x) < 1);

const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const round = (value: number) => Math.round(value * 10) / 10;
const text = (...points: Point[]) => points.map(p => `${round(p.x)},${round(p.y)}`).join(' ');

const apart = (points: Point[]) => points.filter((point, i) => !i || far(point, points[i - 1]) > 0.5);

/** A curve through every point, which it passes in the graph's direction: so it leaves and enters a node straight. */
function smoothPath(points: Point[], vertical: boolean): string {
  return apart(points).map((at, i, points) => {
    if (!i) {
      return `M${text(at)}`;
    }
    const before = points[i - 1];
    const [x, y] = [(before.x + at.x) / 2, (before.y + at.y) / 2];
    return `C${text(...(vertical ? [{ x: before.x, y }, { x: at.x, y }] : [{ x, y: before.y }, { x, y: at.y }]), at)}`;
  }).join('');
}

/** Straight parts with rounded corners. */
function roundedPath(points: Point[]): string {
  const path = apart(points);
  const towards = (from: Point, to: Point, distance: number): Point => {
    const part = distance / far(from, to);
    return { x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part };
  };
  return path.map((at, i) => {
    if (!i || i === path.length - 1) {
      return `${i ? 'L' : 'M'}${text(at)}`;
    }
    const radius = Math.min(8, far(path[i - 1], at) / 2, far(at, path[i + 1]) / 2);
    return `L${text(towards(at, path[i - 1], radius))}Q${text(at, towards(at, path[i + 1], radius))}`;
  }).join('');
}
