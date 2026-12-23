import type { ArchitectureData, ArchitectureEdge, Side, StepEdge } from './types';

/**
 * Where everything on the architecture map goes.
 *
 * The data file says which cell a node sits in and which nodes an edge joins;
 * this turns that into coordinates. Edges are routed rather than drawn straight
 * so that none of them passes behind a node, and they avoid sharing a track
 * with each other. It is pure and runs once, on the server, so the browser
 * receives finished paths.
 */

const GRID = 6;
export const NODE_WIDTH = 144;
export const NODE_HEIGHT = 48;
const COLUMN_PITCH = 192;
const ROW_PITCH = 84;
/** The left strip that holds the layer names. */
export const GUTTER = 96;
/** An edge leaves a node this far before it may turn: room for an arrowhead. */
const STUB = 2;
const CORNER_RADIUS = 6;

export interface Point {
  x: number;
  y: number;
}

export interface Rect extends Point {
  width: number;
  height: number;
}

export interface EdgeLayout {
  id: string;
  points: Point[];
  path: string;
  length: number;
}

export interface LabelLayout extends Rect {
  edgeId: string;
  text: string;
}

export interface ArchitectureLayout {
  width: number;
  height: number;
  lanes: (Rect & { id: string; label: string })[];
  nodes: Record<string, Rect>;
  groups: (Rect & { id: string; label: string; labelBox: Rect })[];
  edges: Record<string, EdgeLayout>;
  /** Label pills per flow, per step: only a step's own edges carry one. */
  labels: Record<string, LabelLayout[][]>;
}

export const edgeIdOf = (reference: StepEdge): string =>
  typeof reference === 'string' ? reference : reference.id;

export function intersects(a: Rect, b: Rect, margin = 0): boolean {
  return (
    a.x < b.x + b.width + margin &&
    b.x < a.x + a.width + margin &&
    a.y < b.y + b.height + margin &&
    b.y < a.y + a.height + margin
  );
}

const NORMALS: Record<Side, Point> = {
  top: { x: 0, y: -1 },
  right: { x: 1, y: 0 },
  bottom: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
};

interface Port {
  key: string;
  at: Point;
  exit: Point;
  axis: 0 | 1;
  cost: number;
}

class Router {
  private readonly columns: number;
  private readonly rows: number;
  private readonly blocked: Uint8Array;
  /** How many routes run through a cell, per axis: 0 horizontal, 1 vertical. */
  private readonly used: [Uint8Array, Uint8Array];
  private readonly ports = new Map<string, number>();

  constructor(
    width: number,
    height: number,
    private readonly nodes: Record<string, Rect>,
    avoid: Rect[],
  ) {
    this.columns = Math.floor(width / GRID) + 1;
    this.rows = Math.floor(height / GRID) + 1;
    const size = this.columns * this.rows;
    this.blocked = new Uint8Array(size);
    this.used = [new Uint8Array(size), new Uint8Array(size)];
    for (const node of Object.values(nodes)) this.block(node, 1);
    for (const rect of avoid) this.block(rect, 0);
    for (let y = 0; y < this.rows; y += 1) {
      for (let x = 0; x * GRID < GUTTER; x += 1) this.blocked[this.cell(x, y)] = 1;
      this.blocked[this.cell(this.columns - 1, y)] = 1;
    }
    // A line drawn on the very edge of the picture would lose half its width.
    for (let x = 0; x < this.columns; x += 1) {
      this.blocked[this.cell(x, 0)] = 1;
      this.blocked[this.cell(x, this.rows - 1)] = 1;
    }
  }

  private cell(x: number, y: number) {
    return y * this.columns + x;
  }

  private block(rect: Rect, margin: number) {
    const right = Math.ceil((rect.x + rect.width) / GRID) + margin;
    const bottom = Math.ceil((rect.y + rect.height) / GRID) + margin;
    for (let y = Math.floor(rect.y / GRID) - margin; y <= bottom; y += 1) {
      for (let x = Math.floor(rect.x / GRID) - margin; x <= right; x += 1) {
        if (x >= 0 && y >= 0 && x < this.columns && y < this.rows) {
          this.blocked[this.cell(x, y)] = 1;
        }
      }
    }
  }

  private portsOf(nodeId: string, side?: Side, at?: number): Port[] {
    const node = this.nodes[nodeId];
    const sides = side ? [side] : (Object.keys(NORMALS) as Side[]);
    return sides.flatMap((name) => {
      const normal = NORMALS[name];
      const horizontal = normal.x !== 0;
      const span = (horizontal ? node.height : node.width) / GRID;
      const wanted = at === undefined ? undefined : Math.round(at * span);
      const result: Port[] = [];
      for (let offset = 2; offset <= span - 2; offset += 1) {
        if (wanted !== undefined && offset !== wanted) continue;
        const key = `${nodeId}:${name}:`;
        const taken = [-1, 0, 1].some((step) => this.ports.get(key + (offset + step)));
        if (taken) continue;
        const point = {
          x: node.x / GRID + (normal.x > 0 ? NODE_WIDTH / GRID : horizontal ? 0 : offset),
          y: node.y / GRID + (normal.y > 0 ? NODE_HEIGHT / GRID : horizontal ? offset : 0),
        };
        const exit = { x: point.x + normal.x * STUB, y: point.y + normal.y * STUB };
        if (exit.x < 0 || exit.y < 0 || exit.x >= this.columns || exit.y >= this.rows) continue;
        if (this.blocked[this.cell(exit.x, exit.y)]) continue;
        result.push({
          key: key + offset,
          at: point,
          exit,
          axis: horizontal ? 0 : 1,
          cost: Math.abs(offset - span / 2) * 0.3,
        });
      }
      return result;
    });
  }

  private stepCost(cell: number, axis: 0 | 1) {
    const along = this.used[axis];
    const across = this.used[axis ? 0 : 1];
    const beside = axis ? 1 : this.columns;
    return (
      1 +
      (along[cell] ? 60 : 0) +
      (along[cell + beside] || along[cell - beside] ? 4 : 0) +
      (across[cell] ? 6 : 0)
    );
  }

  route(edge: ArchitectureEdge): { points: Point[]; ports: [string, string] } {
    const sources = this.portsOf(edge.from, edge.from_side, edge.from_at);
    const targets = this.portsOf(edge.to, edge.to_side, edge.to_at);
    const goals = new Map<number, Port>();
    for (const port of targets) {
      const state = this.cell(port.exit.x, port.exit.y);
      const known = goals.get(state);
      if (!known || known.cost > port.cost) goals.set(state, port);
    }

    const size = this.columns * this.rows;
    const costs = new Float64Array(size * 2).fill(Infinity);
    const previous = new Int32Array(size * 2).fill(-1);
    const origin = new Map<number, Port>();
    const queue = new PriorityQueue();
    for (const port of sources) {
      const state = this.cell(port.exit.x, port.exit.y) * 2 + port.axis;
      const cost = port.cost + this.stepCost(state >> 1, port.axis);
      if (cost < costs[state]) {
        costs[state] = cost;
        origin.set(state, port);
        queue.push(state, cost);
      }
    }

    let best: { state: number; port: Port; cost: number } | null = null;
    for (let item = queue.pop(); item; item = queue.pop()) {
      const [state, cost] = item;
      if (cost > costs[state]) continue;
      if (best && cost >= best.cost) break;
      const cell = state >> 1;
      const axis = (state & 1) as 0 | 1;
      const goal = goals.get(cell);
      if (goal) {
        const total = cost + goal.cost + (goal.axis === axis ? 0 : 8);
        if (!best || total < best.cost) best = { state, port: goal, cost: total };
      }
      for (const nextAxis of [0, 1] as const) {
        const stride = nextAxis ? this.columns : 1;
        for (const next of [cell - stride, cell + stride]) {
          if (next < 0 || next >= size || this.blocked[next]) continue;
          if (!nextAxis && Math.floor(next / this.columns) !== Math.floor(cell / this.columns)) {
            continue;
          }
          const turn = nextAxis === axis ? 0 : 8 + (this.used[nextAxis][cell] ? 30 : 0);
          const total = cost + turn + this.stepCost(next, nextAxis);
          const target = next * 2 + nextAxis;
          if (total < costs[target]) {
            costs[target] = total;
            previous[target] = state;
            origin.delete(target);
            queue.push(target, total);
          }
        }
      }
    }
    if (!best) throw new Error(`No room on the map for edge "${edge.id}".`);

    const cells: Point[] = [];
    let state = best.state;
    for (;;) {
      const cell = state >> 1;
      cells.push({ x: cell % this.columns, y: Math.floor(cell / this.columns) });
      if (previous[state] < 0) break;
      state = previous[state];
    }
    const start = origin.get(state)!;
    return {
      points: [start.at, ...cells.reverse(), best.port.at],
      ports: [start.key, best.port.key],
    };
  }

  /** Records a route so later ones keep clear of it; −1 takes it back. */
  occupy(route: { points: Point[]; ports: [string, string] }, change: 1 | -1) {
    for (const key of route.ports) {
      this.ports.set(key, (this.ports.get(key) ?? 0) + change);
    }
    for (let index = 1; index < route.points.length; index += 1) {
      const a = route.points[index - 1];
      const b = route.points[index];
      const axis = a.x === b.x ? 1 : 0;
      const steps = Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
      for (let step = 0; step <= steps; step += 1) {
        const x = a.x + Math.sign(b.x - a.x) * step;
        const y = a.y + Math.sign(b.y - a.y) * step;
        this.used[axis][this.cell(x, y)] += change;
      }
    }
  }
}

class PriorityQueue {
  private readonly heap: [number, number][] = [];

  push(state: number, cost: number) {
    const { heap } = this;
    let index = heap.push([state, cost]) - 1;
    while (index > 0) {
      const parent = (index - 1) >> 1;
      if (heap[parent][1] <= heap[index][1]) break;
      [heap[parent], heap[index]] = [heap[index], heap[parent]];
      index = parent;
    }
  }

  pop(): [number, number] | undefined {
    const { heap } = this;
    const top = heap[0];
    const last = heap.pop();
    if (!last || heap.length === 0) return top;
    heap[0] = last;
    let index = 0;
    for (;;) {
      const left = index * 2 + 1;
      const right = left + 1;
      let least = index;
      if (left < heap.length && heap[left][1] < heap[least][1]) least = left;
      if (right < heap.length && heap[right][1] < heap[least][1]) least = right;
      if (least === index) return top;
      [heap[least], heap[index]] = [heap[index], heap[least]];
      index = least;
    }
  }
}

/** Keeps only the ends and the corners. */
function corners(points: Point[]): Point[] {
  return points.filter((point, index) => {
    const before = points[index - 1];
    const after = points[index + 1];
    if (!before || !after) return true;
    return !(
      (before.x === point.x && point.x === after.x) ||
      (before.y === point.y && point.y === after.y)
    );
  });
}

function roundedPath(points: Point[]): string {
  let path = `M${points[0].x} ${points[0].y}`;
  for (let index = 1; index < points.length - 1; index += 1) {
    const before = points[index - 1];
    const corner = points[index];
    const after = points[index + 1];
    const toward = (other: Point) => {
      const distance = Math.abs(other.x - corner.x) + Math.abs(other.y - corner.y);
      const radius = Math.min(CORNER_RADIUS, distance / 2);
      return {
        x: corner.x + Math.sign(other.x - corner.x) * radius,
        y: corner.y + Math.sign(other.y - corner.y) * radius,
      };
    };
    const enter = toward(before);
    const leave = toward(after);
    path += `L${enter.x} ${enter.y}Q${corner.x} ${corner.y} ${leave.x} ${leave.y}`;
  }
  const end = points[points.length - 1];
  return `${path}L${end.x} ${end.y}`;
}

function pointsAlong(points: Point[]): Point[] {
  const result: Point[] = [];
  for (let index = 1; index < points.length; index += 1) {
    const a = points[index - 1];
    const b = points[index];
    const steps = (Math.abs(a.x - b.x) + Math.abs(a.y - b.y)) / GRID;
    for (let step = index === 1 ? 0 : 1; step <= steps; step += 1) {
      result.push({
        x: a.x + Math.sign(b.x - a.x) * step * GRID,
        y: a.y + Math.sign(b.y - a.y) * step * GRID,
      });
    }
  }
  return result;
}

const LABEL_HEIGHT = 18;
const labelWidth = (text: string) => Math.ceil(text.length * 5.9 + 16);

/** The corner badge that carries a step number or a check mark. */
export const badgeOf = (node: Rect): Rect => ({
  x: node.x - 9,
  y: node.y - 9,
  width: 20,
  height: 20,
});

function placeLabels(
  stepEdges: StepEdge[],
  data: ArchitectureData,
  layout: Omit<ArchitectureLayout, 'labels'>,
): LabelLayout[] {
  const nodes = Object.values(layout.nodes);
  const obstacles = [
    ...nodes,
    ...nodes.map(badgeOf),
    ...layout.groups.map((group) => group.labelBox),
  ];
  const placed: LabelLayout[] = [];
  const ids = [...new Set(stepEdges.map(edgeIdOf))];
  const routes = ids.map((id) => ({ id, points: pointsAlong(layout.edges[id].points) }));

  // The edge with the fewest places to put a label chooses first.
  routes.sort((a, b) => a.points.length - b.points.length);
  for (const { id, points } of routes) {
    const edge = data.edges.find((candidate) => candidate.id === id)!;
    const width = labelWidth(edge.label);
    const wanted = (edge.label_at ?? 0.5) * (points.length - 1);
    const others = routes.filter((route) => route.id !== id);
    let best: { box: Rect; cost: number } | null = null;
    points.forEach((point, index) => {
      for (const shiftX of [0, -30, 30, -60, 60, -width / 2 + 9, width / 2 - 9]) {
        // The last pair reaches the gap above or below a pair of neighbours,
        // whose straight edge is shorter than its own label.
        for (const shiftY of [0, -12, 12, -42, 42]) {
          const box = {
            x: point.x - width / 2 + shiftX,
            y: point.y - LABEL_HEIGHT / 2 + shiftY,
            width,
            height: LABEL_HEIGHT,
          };
          if (box.x < GUTTER || box.y < 1) continue;
          if (box.x + width > layout.width - 2) continue;
          if (box.y + LABEL_HEIGHT > layout.height - 1) continue;
          if (obstacles.some((obstacle) => intersects(box, obstacle, 1))) continue;
          if (placed.some((label) => intersects(box, label, 3))) continue;
          const covered = others.reduce(
            (sum, route) =>
              sum +
              route.points.filter((other) =>
                intersects(box, { ...other, width: 0, height: 0 }),
              ).length,
            0,
          );
          const cost =
            Math.abs(index - wanted) +
            Math.abs(shiftX) / 6 +
            Math.abs(shiftY) * 1.5 +
            covered * 5;
          if (!best || cost < best.cost) best = { box, cost };
        }
      }
    });
    const chosen = best as { box: Rect } | null;
    if (!chosen) throw new Error(`No free place for the label of edge "${id}".`);
    placed.push({ ...chosen.box, edgeId: id, text: edge.label });
  }
  return placed;
}

export function layOutArchitecture(data: ArchitectureData): ArchitectureLayout {
  const columns = Math.max(...data.nodes.map((node) => node.col)) + 1;
  const width = GUTTER + columns * COLUMN_PITCH;

  const nodes: Record<string, Rect> = {};
  const lanes: ArchitectureLayout['lanes'] = [];
  let top = 0;
  for (const layer of data.layers) {
    const members = data.nodes.filter((node) => node.layer === layer.id);
    const rows = Math.max(0, ...members.map((node) => node.row ?? 0)) + 1;
    lanes.push({
      ...layer,
      x: 0,
      y: top + 2,
      width,
      height: rows * ROW_PITCH - 4,
    });
    for (const node of members) {
      nodes[node.id] = {
        x: GUTTER + node.col * COLUMN_PITCH + (COLUMN_PITCH - NODE_WIDTH) / 2,
        y: top + (node.row ?? 0) * ROW_PITCH + (ROW_PITCH - NODE_HEIGHT) / 2,
        width: NODE_WIDTH,
        height: NODE_HEIGHT,
      };
    }
    top += rows * ROW_PITCH;
  }

  const groups = data.groups.map((group) => {
    const members = group.nodes.map((id) => nodes[id]);
    const x = Math.min(...members.map((node) => node.x)) - 11;
    const y = Math.min(...members.map((node) => node.y)) - 11;
    const right = Math.max(...members.map((node) => node.x + node.width)) + 11;
    const bottom = Math.max(...members.map((node) => node.y + node.height)) + 11;
    return {
      id: group.id,
      label: group.label,
      x,
      y,
      width: right - x,
      height: bottom - y,
      // In the first gap between two members, where nothing but edges passes.
      labelBox: {
        x: members[0].x + NODE_WIDTH - 2,
        y: bottom - 6,
        width: Math.ceil(group.label.length * 5.8 + 8),
        height: 12,
      },
    };
  });

  const router = new Router(
    width,
    top,
    nodes,
    groups.map((group) => group.labelBox),
  );
  const distance = ({ from, to }: ArchitectureEdge) =>
    Math.abs(nodes[from].x - nodes[to].x) + Math.abs(nodes[from].y - nodes[to].y);
  const order = [...data.edges].sort(
    (a, b) => distance(a) - distance(b) || a.id.localeCompare(b.id),
  );
  const routes = new Map<string, ReturnType<Router['route']>>();
  // The first pass lays short edges before long ones. The later passes let each
  // edge choose again knowing where all the others went.
  for (let pass = 0; pass < 3; pass += 1) {
    for (const edge of order) {
      const known = routes.get(edge.id);
      if (known) router.occupy(known, -1);
      const route = router.route(edge);
      router.occupy(route, 1);
      routes.set(edge.id, route);
    }
  }

  const edges: Record<string, EdgeLayout> = {};
  for (const [id, route] of routes) {
    const points = corners(
      route.points.map((point) => ({ x: point.x * GRID, y: point.y * GRID })),
    );
    edges[id] = {
      id,
      points,
      path: roundedPath(points),
      length: points.reduce(
        (sum, point, index) =>
          index === 0
            ? 0
            : sum +
              Math.abs(point.x - points[index - 1].x) +
              Math.abs(point.y - points[index - 1].y),
        0,
      ),
    };
  }

  const placed = { width, height: top, lanes, nodes, groups, edges };
  return {
    ...placed,
    labels: Object.fromEntries(
      data.flows.map((flow) => [
        flow.id,
        flow.steps.map((step) => placeLabels(step.edges, data, placed)),
      ]),
    ),
  };
}
