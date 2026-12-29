/**
 * Which Path engine: turns a recipe into a plan (the paths of each round,
 * where each one ends, which one reaches the prize, and when each part
 * happens). Pure maths, no drawing, so the preview, the export and the tests
 * all see the same video. Same recipe + same seed = same video.
 *
 * How the paths are made: each path starts under its character and passes a
 * few levels on the way down; at each level some neighbouring paths swap
 * places, so they cross, and on harder rounds some jump further. Where a path
 * is after the last level is the end it reaches (every end is used once). The points are joined by a smooth
 * curve, loops are added, and a try is thrown away when two paths would run
 * along each other (hard to follow by eye). The best of many tries is kept.
 */
import { rng } from '@/cupShuffle/plan';
import { splitThings, type PathRecipe, type Reveal, type Round } from './recipe';

/** The video is designed at 1080 × 1920 (9:16) and scaled for export. */
export const W = 1080;
export const H = 1920;

/** Heights of the parts of a round. */
export const LAYOUT = { startY: 540, letterY: 622, top: 650, bottom: 1318, endY: 1390, left: 105, right: 975 };

/** How long each part lasts, in seconds. */
export const TIME = { intro: 2.4, card: 1.1, drawIn: 1.3, trace: 2.6, traceOne: 1.5, cheer: 2.2, out: 0.45, outro: 3.2 };

export interface Pt {
  x: number;
  y: number;
}

export interface Cue {
  at: number;
  sound: string;
  volume: number;
}

/** One path as a list of points close together, with the distance walked at each point. */
export interface Path {
  pts: Pt[];
  dist: number[];
  length: number;
}

/** One thing shown at a start or an end: an emoji or word, or one of your pictures. */
export interface Thing {
  text: string;
  /** Which of your pictures: 'start-0' … 'start-5', 'prize', 'trap' (or '' for the text). */
  pic: string;
}

export interface Trace {
  /** When the trace of this path starts and reaches its end (Infinity = never traced). */
  from: number;
  to: number;
}

export interface RoundPlan {
  index: number;
  round: Round;
  n: number;
  /** x of each start and each end. */
  xs: number[];
  /** Size of the characters, prize and traps. */
  size: number;
  /** Line width of the paths. */
  width: number;
  /** path i goes from start i to end ends[i]. */
  paths: Path[];
  ends: number[];
  /** Which end has the prize, and which start reaches it. */
  prizeEnd: number;
  winner: number;
  starters: Thing[];
  /** What sits at each end (the prize at prizeEnd). */
  endThings: Thing[];
  traces: Trace[];
  /** How many paths cross each other (more = harder). */
  crossings: number;
  /** Times: round card, paths start to draw, timer starts, answer starts, every trace done, round ends. */
  start: number;
  pathsIn: number;
  find: number;
  reveal: number;
  traced: number;
  end: number;
}

export interface Plan {
  recipe: PathRecipe;
  rounds: RoundPlan[];
  outro: number;
  duration: number;
  cues: Cue[];
}

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const ease = (u: number) => {
  const x = clamp01(u);
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
};

/** "A", "B" … for the starts. */
export const letter = (i: number) => String.fromCharCode(65 + i);

/** x of each start (and end), evenly across the screen. */
export function slots(n: number): number[] {
  const gap = Math.min(300, (LAYOUT.right - LAYOUT.left - 40) / Math.max(1, n - 1));
  return Array.from({ length: n }, (_, i) => W / 2 + (i - (n - 1) / 2) * gap);
}

// ------------------------------------------------------------------ small helpers

type Rand = () => number;

/** A smooth curve through the points (centripetal Catmull-Rom), as points about `step` apart. */
export function smooth(points: Pt[], step = 5): Pt[] {
  if (points.length < 2) return points.slice();
  const p = [{ x: points[0].x, y: points[0].y - 60 }, ...points, { x: points[points.length - 1].x, y: points[points.length - 1].y + 60 }];
  const out: Pt[] = [points[0]];
  for (let i = 1; i < p.length - 2; i++) {
    const [p0, p1, p2, p3] = [p[i - 1], p[i], p[i + 1], p[i + 2]];
    const d = (a: Pt, b: Pt) => Math.max(1e-4, Math.hypot(b.x - a.x, b.y - a.y) ** 0.5);
    const t0 = 0;
    const t1 = t0 + d(p0, p1);
    const t2 = t1 + d(p1, p2);
    const t3 = t2 + d(p2, p3);
    const steps = Math.max(2, Math.ceil(Math.hypot(p2.x - p1.x, p2.y - p1.y) / step));
    for (let s = 1; s <= steps; s++) {
      const t = t1 + ((t2 - t1) * s) / steps;
      const lerp = (a: Pt, b: Pt, ta: number, tb: number) => {
        const k = (t - ta) / (tb - ta);
        return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
      };
      const a1 = lerp(p0, p1, t0, t1);
      const a2 = lerp(p1, p2, t1, t2);
      const a3 = lerp(p2, p3, t2, t3);
      const b1 = lerp(a1, a2, t0, t2);
      const b2 = lerp(a2, a3, t1, t3);
      out.push(lerp(b1, b2, t1, t2));
    }
  }
  return out;
}

/** Rounds off small kinks (where a loop joins the path): each point moves toward the average of its neighbours. The ends stay. */
export function soften(pts: Pt[], reach: number): Pt[] {
  return pts.map((p, i) => {
    if (i < reach || i >= pts.length - reach) return p;
    let x = 0;
    let y = 0;
    for (let k = -reach; k <= reach; k++) {
      x += pts[i + k].x;
      y += pts[i + k].y;
    }
    return { x: x / (reach * 2 + 1), y: y / (reach * 2 + 1) };
  });
}

export function measure(pts: Pt[]): Path {
  const dist = [0];
  for (let i = 1; i < pts.length; i++) dist.push(dist[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  return { pts, dist, length: dist[dist.length - 1] };
}

/** The point at distance d along a path, and the direction it is going. */
export function pointAt(path: Path, d: number): Pt & { angle: number } {
  const { pts, dist } = path;
  if (pts.length === 1) return { ...pts[0], angle: Math.PI / 2 };
  const x = Math.max(0, Math.min(path.length, d));
  let lo = 0;
  let hi = dist.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (dist[mid] <= x) lo = mid;
    else hi = mid;
  }
  const seg = dist[hi] - dist[lo] || 1;
  const k = (x - dist[lo]) / seg;
  const a = pts[lo];
  const b = pts[hi];
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, angle: Math.atan2(b.y - a.y, b.x - a.x) };
}

/** Adds a loop at about `at` (0..1 along the path), curling toward `side` (+1 right, -1 left of the way it goes). */
function addLoop(pts: Pt[], at: number, radius: number, side: number): Pt[] {
  const path = measure(pts);
  const d = path.length * at;
  const i = path.dist.findIndex((x) => x >= d);
  if (i < 2 || i > pts.length - 3) return pts;
  const p = pts[i];
  const q = pts[i + 1];
  const len = Math.hypot(q.x - p.x, q.y - p.y) || 1;
  const dir = { x: (q.x - p.x) / len, y: (q.y - p.y) / len };
  const nrm = { x: -dir.y * side, y: dir.x * side };
  const c = { x: p.x + nrm.x * radius, y: p.y + nrm.y * radius };
  const drift = radius * 0.9;
  const loop: Pt[] = [];
  const steps = Math.ceil((Math.PI * 2 * radius) / 5);
  for (let s = 1; s <= steps; s++) {
    const th = (s / steps) * Math.PI * 2;
    const f = (drift * s) / steps;
    loop.push({ x: c.x - nrm.x * radius * Math.cos(th) + dir.x * (radius * Math.sin(th) + f), y: c.y - nrm.y * radius * Math.cos(th) + dir.y * (radius * Math.sin(th) + f) });
  }
  // Skip the bit of the old path the loop's drift already covers.
  let j = i + 1;
  while (j < pts.length - 1 && path.dist[j] - path.dist[i] < drift) j++;
  return [...pts.slice(0, i + 1), ...loop, ...pts.slice(j)];
}

// ------------------------------------------------------------------ checking a try

/** Points of all paths in a coarse grid, to find close points quickly. */
class Grid {
  private cells = new Map<number, { path: number; x: number; y: number }[]>();
  constructor(private size: number) {}
  private key(cx: number, cy: number) {
    return cx * 4096 + cy;
  }
  add(path: number, p: Pt) {
    const k = this.key(Math.floor(p.x / this.size), Math.floor(p.y / this.size));
    const list = this.cells.get(k);
    if (list) list.push({ path, x: p.x, y: p.y });
    else this.cells.set(k, [{ path, x: p.x, y: p.y }]);
  }
  /** Which other paths have a point within r of p. */
  near(p: Pt, r: number, out: Set<number>, skip: number) {
    const cx = Math.floor(p.x / this.size);
    const cy = Math.floor(p.y / this.size);
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++) {
        const list = this.cells.get(this.key(cx + dx, cy + dy));
        if (!list) continue;
        for (const q of list) if (q.path !== skip && (q.x - p.x) ** 2 + (q.y - p.y) ** 2 < r * r) out.add(q.path);
      }
  }
}

/** Two paths closer than this (centre to centre) look like they touch. */
export const closeDist = (width: number) => width * 1.25 + 5;

/**
 * How bad a try is: the longest stretch (in px) where a path runs close beside
 * another one (they should only cross, quickly and at a clear angle), plus a
 * penalty for points outside the play area.
 */
export function overlapScore(paths: Path[], width: number): number {
  const r = closeDist(width);
  const grid = new Grid(Math.max(8, r));
  const every = 3;
  paths.forEach((p, i) => p.pts.forEach((q, k) => k % every === 0 && grid.add(i, q)));
  let worst = 0;
  const near = new Set<number>();
  paths.forEach((p, i) => {
    const run = new Map<number, number>();
    for (let k = 0; k < p.pts.length; k += every) {
      near.clear();
      grid.near(p.pts[k], r, near, i);
      const step = k ? p.dist[k] - p.dist[Math.max(0, k - every)] : 0;
      for (const j of [...run.keys()]) if (!near.has(j)) run.delete(j);
      for (const j of near) {
        const v = (run.get(j) ?? 0) + step;
        run.set(j, v);
        if (v > worst) worst = v;
      }
    }
  });
  let outside = 0;
  for (const p of paths) for (const q of p.pts) if (q.x < LAYOUT.left - 30 || q.x > LAYOUT.right + 30 || q.y < LAYOUT.top - 70 || q.y > LAYOUT.bottom + 70) outside += 1;
  return worst + outside * 50;
}

/** Counts where two different paths cross (segment against segment). */
export function countCrossings(paths: Path[]): number {
  const segs: { i: number; a: Pt; b: Pt }[] = [];
  paths.forEach((p, i) => {
    for (let k = 6; k < p.pts.length; k += 6) segs.push({ i, a: p.pts[k - 6], b: p.pts[k] });
  });
  const cross = (a: Pt, b: Pt, c: Pt, d: Pt) => {
    const o = (p: Pt, q: Pt, r: Pt) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
    return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
  };
  let n = 0;
  for (let s = 0; s < segs.length; s++)
    for (let u = s + 1; u < segs.length; u++) {
      const A = segs[s];
      const B = segs[u];
      if (A.i === B.i) continue;
      if (Math.max(A.a.y, A.b.y) < Math.min(B.a.y, B.b.y) || Math.max(B.a.y, B.b.y) < Math.min(A.a.y, A.b.y)) continue;
      if (cross(A.a, A.b, B.a, B.b)) n++;
    }
  return n;
}

// ------------------------------------------------------------------ making the paths

export interface Maze {
  xs: number[];
  ends: number[];
  prizeEnd: number;
  winner: number;
  paths: Path[];
  width: number;
}

/** Line width for a round: thinner when there are many paths. */
export const widthOf = (round: Round) => Math.round((round.starts >= 6 ? 14 : round.starts >= 5 ? 16 : 18) * round.thickness * 10) / 10;

/** One try: the paths, and the end each one reaches (where the braid leaves it). */
function oneTry(round: Round, rand: Rand, xs: number[]): { paths: Path[]; ends: number[] } {
  const n = round.starts;
  // More tangle = more levels (up to 6, so the lines don't go flat), then more swaps and jumps.
  const levels = Math.min(round.twist, 5) + 1;
  const extra = Math.max(0, round.twist - 5);
  const swap = Math.min(0.85, 0.45 + round.twist * 0.035);
  const span = LAYOUT.bottom - LAYOUT.top;
  const step = span / (levels + 1);
  const placeX = (place: number) => xs[place];
  // Where each path is (as an order across the screen) at each level.
  let order = Array.from({ length: n }, (_, i) => i);
  const way: Pt[][] = Array.from({ length: n }, (_, i) => [{ x: xs[i], y: LAYOUT.top }]);
  const jitter = n > 1 ? (xs[1] - xs[0]) * 0.32 : 60;
  for (let L = 1; L <= levels; L++) {
    const next = order.slice();
    // Neighbours swap (they cross); on harder rounds some jump two or three places.
    for (let k = rand() < 0.5 ? 0 : 1; k < n - 1; k += 2) if (rand() < swap) [next[k], next[k + 1]] = [next[k + 1], next[k]];
    if (round.twist >= 4 && n >= 3 && rand() < 0.1 + round.twist * 0.04 + extra * 0.1) {
      const a = Math.floor(rand() * n);
      const b = Math.max(0, Math.min(n - 1, a + (rand() < 0.5 ? -2 : 2)));
      [next[a], next[b]] = [next[b], next[a]];
    }
    order = next;
    const last = L === levels;
    const y = LAYOUT.top + step * L;
    order.forEach((path, place) => {
      // The last level sits above its end, so the paths come down straight into it.
      const x = placeX(place) + (last ? 0 : (rand() - 0.5) * 2 * jitter);
      way[path].push({ x: Math.max(LAYOUT.left, Math.min(LAYOUT.right, x)), y: last ? y : y + (rand() - 0.5) * step * 0.4 });
    });
  }
  const ends: number[] = [];
  order.forEach((path, place) => (ends[path] = place));
  const paths = way.map((pts, i) => {
    pts.push({ x: xs[ends[i]], y: LAYOUT.bottom });
    let line = smooth(pts, 4);
    // Loops: spread along the path, curling toward the middle of the screen.
    for (let k = 0; k < round.loops; k++) {
      const at = (k + 1) / (round.loops + 1) + (rand() - 0.5) * (0.5 / (round.loops + 1));
      const probe = pointAt(measure(line), measure(line).length * at);
      const goingDown = Math.sin(probe.angle) >= 0 ? 1 : -1;
      const side = (probe.x < W / 2 ? -1 : 1) * goingDown * (rand() < 0.8 ? 1 : -1);
      line = addLoop(line, at, Math.max(30, widthOf(round) * 1.9) + rand() * 14, side);
    }
    return measure(round.loops ? soften(line, 3) : line);
  });
  return { paths, ends };
}

/** Makes the paths of one round (the same every time for the same round and seed). */
export function makeMaze(round: Round, seed: number): Maze {
  const rand = rng(seed);
  const n = round.starts;
  const xs = slots(n);
  const width = widthOf(round);
  let best: { paths: Path[]; ends: number[] } | null = null;
  let bestScore = Infinity;
  // A clean crossing at 35° or more stays under this.
  const good = closeDist(width) * 3.5;
  for (let k = 0; k < 60 && (bestScore > good || !best); k++) {
    const t = oneTry(round, rand, xs);
    // Someone has to change places, so the prize is never straight below its winner.
    if (t.ends.every((e, i) => e === i)) continue;
    const s = overlapScore(t.paths, width);
    if (s < bestScore) {
      best = t;
      bestScore = s;
    }
  }
  if (!best) {
    // Very unlucky (2 paths that never swapped): cross them once.
    const ends = Array.from({ length: n }, (_, i) => (i + 1) % n);
    const paths = ends.map((e, i) => measure(smooth([{ x: xs[i], y: LAYOUT.top }, { x: xs[e], y: LAYOUT.bottom }], 4)));
    best = { paths, ends };
  }
  const { paths, ends } = best;
  const moved = ends.map((e, i) => (e !== i ? e : -1)).filter((e) => e >= 0);
  const prizeEnd = moved[Math.floor(rand() * moved.length)];
  const winner = ends.indexOf(prizeEnd);
  return { xs, ends, prizeEnd, winner, paths, width };
}

/** Mazes take a moment to make, so the last few are kept (the page remakes the plan on every change). */
const mazes = new Map<string, Maze>();
function cachedMaze(round: Round, seed: number): Maze {
  const key = `${seed}|${round.starts}|${round.twist}|${round.loops}|${round.thickness}`;
  let m = mazes.get(key);
  if (!m) {
    m = makeMaze(round, seed);
    if (mazes.size > 60) mazes.clear();
    mazes.set(key, m);
  }
  return m;
}

// ------------------------------------------------------------------ things at the ends

/** The characters, and what sits at each end. */
export function thingsOf(round: Round, ends: number, prizeEnd: number, pictures: { starts: number; prize: boolean; trap: boolean }) {
  const list = splitThings(round.starters);
  const names = list.length ? list : ['?'];
  const starters: Thing[] = Array.from({ length: round.starts }, (_, i) => ({
    text: names[i % names.length],
    pic: round.myPictures && pictures.starts > 0 ? `start-${i % pictures.starts}` : '',
  }));
  const trapList = splitThings(round.traps);
  const traps = trapList.length ? trapList : ['❌'];
  const prize = splitThings(round.prize)[0] ?? '🏆';
  let k = 0;
  const endThings: Thing[] = Array.from({ length: ends }, (_, e) =>
    e === prizeEnd ? { text: prize, pic: round.myPictures && pictures.prize ? 'prize' : '' } : { text: traps[k++ % traps.length], pic: round.myPictures && pictures.trap ? 'trap' : '' },
  );
  return { starters, endThings };
}

/** When each path is traced, for each way of showing the answer. */
export function tracesOf(reveal: Reveal, n: number, winner: number, at: number): { traces: Trace[]; done: number } {
  const never = { from: Infinity, to: Infinity };
  if (reveal === 'answer') return { traces: Array.from({ length: n }, (_, i) => (i === winner ? { from: at, to: at + TIME.trace } : never)), done: at + TIME.trace };
  if (reveal === 'together') return { traces: Array.from({ length: n }, () => ({ from: at, to: at + TIME.trace })), done: at + TIME.trace };
  const traces: Trace[] = [];
  let t = at;
  for (let i = 0; i < n; i++) {
    if (i === winner) continue;
    traces[i] = { from: t, to: t + TIME.traceOne };
    t += TIME.traceOne + 0.15;
  }
  traces[winner] = { from: t, to: t + TIME.trace };
  return { traces, done: t + TIME.trace };
}

// ------------------------------------------------------------------ the whole video

export interface PictureCounts {
  starts: number;
  prize: boolean;
  trap: boolean;
}

export function makePlan(recipe: PathRecipe, pictures: PictureCounts = { starts: 0, prize: false, trap: false }): Plan {
  const cues: Cue[] = [];
  const rounds: RoundPlan[] = [];
  let t = TIME.intro;
  recipe.rounds.forEach((round, index) => {
    const maze = cachedMaze(round, recipe.seed * 7919 + index * 104729 + 11);
    const n = round.starts;
    const gap = maze.xs.length > 1 ? maze.xs[1] - maze.xs[0] : 300;
    const size = Math.min(132, gap * 0.8) * recipe.itemSize;
    const { starters, endThings } = thingsOf(round, n, maze.prizeEnd, pictures);
    const start = t;
    const pathsIn = start + TIME.card - 0.35;
    const find = pathsIn + TIME.drawIn;
    const reveal = find + round.seconds;
    const { traces, done } = tracesOf(recipe.reveal, n, maze.winner, reveal + 0.2);
    const end = done + TIME.cheer + TIME.out;
    rounds.push({
      index,
      round,
      n,
      xs: maze.xs,
      size,
      width: maze.width,
      paths: maze.paths,
      ends: maze.ends,
      prizeEnd: maze.prizeEnd,
      winner: maze.winner,
      starters,
      endThings,
      traces,
      crossings: countCrossings(maze.paths),
      start,
      pathsIn,
      find,
      reveal,
      traced: done,
      end,
    });
    cues.push({ at: start + 0.05, sound: 'sfx:pop', volume: 0.6 });
    cues.push({ at: pathsIn, sound: 'sfx:whoosh', volume: 0.5 });
    const ticks = Math.ceil(round.seconds);
    for (let k = 0; k < ticks; k++) {
      const at = reveal - ticks + k;
      if (at >= find - 0.01) cues.push({ at, sound: 'sfx:tick', volume: ticks - k <= 3 ? 0.75 : 0.5 });
    }
    cues.push({ at: reveal, sound: 'sfx:bell', volume: 0.55 });
    const starts = [...new Set(traces.filter((tr) => Number.isFinite(tr.from)).map((tr) => tr.from))];
    for (const at of starts) cues.push({ at, sound: 'sfx:slide-up', volume: 0.45 });
    traces.forEach((tr, i) => {
      if (!Number.isFinite(tr.to) || i === maze.winner) return;
      // Traced together, the wrong ones all land at once: one sound is enough.
      if (recipe.reveal === 'together' && i !== traces.findIndex((x, j) => j !== maze.winner && Number.isFinite(x.to))) return;
      cues.push({ at: tr.to, sound: 'sfx:wrong', volume: 0.45 });
    });
    cues.push({ at: traces[maze.winner].to, sound: 'sfx:tada', volume: 0.75 });
    cues.push({ at: traces[maze.winner].to + 0.15, sound: 'sfx:sparkle', volume: 0.55 });
    t = end;
  });
  cues.unshift({ at: 0.15, sound: 'sfx:pop', volume: 0.6 });
  cues.push({ at: t + 0.1, sound: 'sfx:pop', volume: 0.5 });
  return { recipe, rounds, outro: t, duration: t + TIME.outro, cues };
}

/** The round on screen at time t (null in the intro and the ending). */
export function roundAt(plan: Plan, t: number): RoundPlan | null {
  return plan.rounds.find((r) => t >= r.start && t < r.end) ?? null;
}

/** Which part of a round is on screen. */
export type Phase = 'card' | 'draw' | 'find' | 'trace' | 'cheer';
export function phaseOf(rp: RoundPlan, t: number): Phase {
  if (t < rp.pathsIn) return 'card';
  if (t < rp.find) return 'draw';
  if (t < rp.reveal) return 'find';
  if (t < rp.traced) return 'trace';
  return 'cheer';
}
