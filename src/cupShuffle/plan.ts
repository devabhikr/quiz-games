/**
 * Cup Shuffle engine: turns a recipe into a plan (where every cup is at any
 * moment). Pure maths, no drawing, so the preview, the export and the tests
 * all see the same video. Same recipe + same seed = same video.
 */
import { MOVES, type CupRecipe, type MoveName } from './recipe';

/** The video is designed at 1080 × 1920 (9:16) and scaled for export. */
export const W = 1080;
export const H = 1920;
/** Where the cups live on the page (kept clear of the title and the Reels buttons). */
export const AREA = { x: 80, y: 470, w: 920, h: 940 };

export interface Pt {
  x: number;
  y: number;
}

export interface Grid {
  rows: number;
  cols: number;
  /** Base point (where the cup stands) of each slot, left to right, top to bottom. */
  slots: Pt[];
  /** Row and column of each slot. */
  rc: [number, number][];
  /** Slot indices in each row, and in each column. */
  rowList: number[][];
  colList: number[][];
  cell: number;
  cupW: number;
  cupH: number;
  center: Pt;
}

/** How many cups go in a row when the recipe leaves it to us. */
export function autoColumns(n: number): number {
  if (n <= 5) return n;
  const root = Math.ceil(Math.sqrt(n));
  for (let c = root; c <= 6; c++) if (n % c === 0) return c;
  return root;
}

export function makeGrid(r: Pick<CupRecipe, 'cups' | 'columns' | 'cup'>): Grid {
  const n = r.cups;
  const cols = Math.max(1, Math.min(n, r.columns > 0 ? r.columns : autoColumns(n)));
  const rows = Math.ceil(n / cols);
  const cell = Math.min(AREA.w / cols, AREA.h / rows, 330);
  const cupW = cell * 0.66 * r.cup.size;
  const cupH = cupW * 1.0;
  const center = { x: AREA.x + AREA.w / 2, y: AREA.y + AREA.h / 2 };
  const slots: Pt[] = [];
  const rc: [number, number][] = [];
  const rowList: number[][] = [];
  const colList: number[][] = Array.from({ length: cols }, () => []);
  for (let row = 0; row < rows; row++) {
    const inRow = Math.min(cols, n - row * cols);
    const list: number[] = [];
    for (let c = 0; c < inRow; c++) {
      const i = slots.length;
      // A short last row sits in the middle.
      const x = center.x + (c - (inRow - 1) / 2) * cell;
      const y = center.y + (row - (rows - 1) / 2) * cell + cupH / 2;
      slots.push({ x, y });
      rc.push([row, c + Math.floor((cols - inRow) / 2)]);
      list.push(i);
    }
    rowList.push(list);
  }
  rc.forEach(([, c], i) => colList[c]?.push(i));
  return { rows, cols, slots, rc, rowList, colList: colList.filter((l) => l.length), cell, cupW, cupH, center };
}

// ------------------------------------------------------------------ helpers

/** Small repeatable random numbers (0..1). */
export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}
type Rand = () => number;
const pick = <T>(list: T[], rand: Rand): T => list[Math.floor(rand() * list.length) % list.length];
function shuffled<T>(list: T[], rand: Rand): T[] {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const ease = (u: number) => {
  const x = clamp01(u);
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
};
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

/** Where a cup is drawn and how. */
export interface Pose {
  x: number;
  y: number;
  /** 0 = on the table, 1 = lifted high (the hidden thing shows). */
  lift: number;
  scale: number;
  /** Drawing order: higher is in front. */
  z: number;
}

/** A curved path from a to b; `bend` pushes the middle sideways (px, + = one side, − = the other). */
function arc(a: Pt, b: Pt, bend: number, e: number, front = Math.sign(bend)): Pose {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const s = Math.sin(Math.PI * e);
  const x = lerp(a.x, b.x, e) + (-dy / len) * bend * s;
  const y = lerp(a.y, b.y, e) + (dx / len) * bend * s;
  const f = front * s;
  return { x, y, lift: 0, scale: 1 + 0.07 * f, z: y + 40 * f };
}
const still = (p: Pt): Pose => ({ x: p.x, y: p.y, lift: 0, scale: 1, z: p.y });

// ------------------------------------------------------------------ moves

export interface Step {
  name: MoveName;
  start: number;
  dur: number;
  /** Slot of each cup before and after. */
  from: number[];
  to: number[];
  /** The cup's pose at u (0..1 through the step). */
  pose: (cup: number, u: number) => Pose;
  /** How dark the screen is (blackouts). */
  dark?: (u: number) => number;
}

interface MoveCtx {
  grid: Grid;
  at: number[];
  who: number[];
  targets: number[];
  rand: Rand;
}
type Built = { to: number[]; pose: (cup: number, u: number) => Pose; dark?: (u: number) => number };

/** How long each move takes at speed 1 (seconds). */
export const MOVE_TIME: Record<MoveName, number> = {
  swap: 0.75,
  multiSwap: 0.85,
  rowSlide: 0.85,
  columnSlide: 0.85,
  diagonalCross: 0.9,
  mirror: 0.95,
  circle: 2.4,
  spiral: 1.15,
  wave: 1.35,
  chaos: 1.3,
  blackout: 1.4,
  fakeLift: 1.0,
};

/** Moves where cup `a` goes to slot `to[a]` along an arc with its own bend (and optional delay). */
function travel(ctx: MoveCtx, to: number[], bendOf: (cup: number) => number, delayOf?: (cup: number) => number, hop = 0, frontOf?: (cup: number) => number): Built {
  const { grid, at } = ctx;
  return {
    to,
    pose: (cup, u) => {
      const a = grid.slots[at[cup]];
      const b = grid.slots[to[cup]];
      if (at[cup] === to[cup] && !hop) return still(a);
      const d = delayOf ? delayOf(cup) : 0;
      const e = ease((u - d) / (1 - d || 1));
      const p = at[cup] === to[cup] ? still(a) : arc(a, b, bendOf(cup), e, frontOf ? frontOf(cup) : undefined);
      if (hop) p.y -= Math.sin(Math.PI * e) * hop;
      return p;
    },
  };
}

function permute(ctx: MoveCtx, pairs: [number, number][]): number[] {
  // pairs: [slotFrom, slotTo]
  const to = ctx.at.slice();
  for (const [sa, sb] of pairs) to[ctx.who[sa]] = sb;
  return to;
}

function swapMove(ctx: MoveCtx): Built {
  const { grid, at, targets, rand } = ctx;
  const n = at.length;
  const a = rand() < 0.6 ? pick(targets, rand) : Math.floor(rand() * n);
  let b = Math.floor(rand() * (n - 1));
  if (b >= a) b++;
  const to = at.slice();
  to[a] = at[b];
  to[b] = at[a];
  const bend = grid.cell * 0.45;
  return travel(ctx, to, () => bend, undefined, 0, (c) => (c === a ? 1 : -1));
}

function multiSwapMove(ctx: MoveCtx): Built {
  const { grid, rand } = ctx;
  const pairs: [number, number][] = [];
  grid.rowList.forEach((row) => row.forEach((s, j) => j + 1 < row.length && pairs.push([s, row[j + 1]])));
  grid.colList.forEach((col) => col.forEach((s, j) => j + 1 < col.length && pairs.push([s, col[j + 1]])));
  const used = new Set<number>();
  const want = Math.max(1, Math.floor(ctx.at.length / 3));
  const moves: [number, number][] = [];
  for (const [x, y] of shuffled(pairs, rand)) {
    if (moves.length >= want * 2) break;
    if (used.has(x) || used.has(y)) continue;
    used.add(x);
    used.add(y);
    moves.push([x, y], [y, x]);
  }
  const to = permute(ctx, moves);
  const bend = grid.cell * 0.42;
  return travel(ctx, to, () => bend, undefined, 0, (c) => (to[c] > ctx.at[c] ? 1 : -1));
}

/** Which way (+1 or −1) a jump from slot a to slot b should bend so it swings toward the middle (stays on screen). */
function inward(grid: Grid, a: number, b: number, fallback: number): number {
  const p = grid.slots[a];
  const q = grid.slots[b];
  const len = Math.hypot(q.x - p.x, q.y - p.y) || 1;
  const nx = -(q.y - p.y) / len;
  const ny = (q.x - p.x) / len;
  const dot = nx * (grid.center.x - (p.x + q.x) / 2) + ny * (grid.center.y + grid.cupH / 2 - (p.y + q.y) / 2);
  return Math.abs(dot) < grid.cell * 0.25 ? fallback : Math.sign(dot);
}

/** Each list (a row, a column, a ring) steps `by` places round; the cup that wraps jumps with a big arc. */
function cycle(ctx: MoveCtx, lists: number[][], by: (i: number) => number, wrapBend: number, delayOf?: (cup: number) => number, hop = 0): Built {
  const pairs: [number, number][] = [];
  const wraps = new Map<number, number>();
  lists.forEach((list, i) => {
    const k = list.length;
    const d = by(i);
    list.forEach((s, j) => {
      const t = list[(((j + d) % k) + k) % k];
      pairs.push([s, t]);
      const wrapped = j + d !== (((j + d) % k) + k) % k;
      if (wrapped && k > 2) wraps.set(ctx.who[s], inward(ctx.grid, s, t, i % 2 ? -1 : 1) * wrapBend);
      else if (k === 2) wraps.set(ctx.who[s], inward(ctx.grid, s, t, 1) * wrapBend * 0.5);
    });
  });
  const to = permute(ctx, pairs);
  return travel(ctx, to, (c) => wraps.get(c) ?? ctx.grid.cell * 0.08, delayOf, hop);
}

function rowSlideMove(ctx: MoveCtx): Built {
  const { grid, rand, at, targets } = ctx;
  const rows = grid.rowList.filter((r) => r.length > 1);
  const withTarget = rows.filter((r) => targets.some((t) => r.includes(at[t])));
  const row = rand() < 0.6 && withTarget.length ? pick(withTarget, rand) : pick(rows, rand);
  const dir = rand() < 0.5 ? 1 : -1;
  return cycle(ctx, [row], () => dir, grid.cell * 0.85);
}

function columnSlideMove(ctx: MoveCtx): Built {
  const { grid, rand, at, targets } = ctx;
  const cols = grid.colList.filter((c) => c.length > 1);
  const withTarget = cols.filter((c) => targets.some((t) => c.includes(at[t])));
  const col = rand() < 0.6 && withTarget.length ? pick(withTarget, rand) : pick(cols, rand);
  const dir = rand() < 0.5 ? 1 : -1;
  return cycle(ctx, [col], () => dir, grid.cell * 0.75);
}

function slotAt(grid: Grid, row: number, col: number) {
  return grid.rc.findIndex(([r, c]) => r === row && c === col);
}

function diagonalMove(ctx: MoveCtx): Built {
  const { grid } = ctx;
  const pairs: [number, number][] = [];
  const k = Math.min(grid.rows, grid.cols);
  for (let i = 0; i < k; i++) {
    const a = slotAt(grid, i, i);
    const b = slotAt(grid, i, grid.cols - 1 - i);
    if (a < 0 || b < 0 || a === b) continue;
    pairs.push([a, b], [b, a]);
  }
  if (!pairs.length) return swapMove(ctx);
  const to = permute(ctx, pairs);
  // The two cups of a pair pass above and below the cups in the middle, one row after another.
  const row = (c: number) => grid.rc[ctx.at[c]][0];
  return travel(
    ctx,
    to,
    () => grid.cell * 0.45,
    (c) => (grid.rows > 1 ? (0.3 * row(c)) / (grid.rows - 1) : 0),
    0,
    (c) => (to[c] > ctx.at[c] ? 1 : -1),
  );
}

function mirrorMove(ctx: MoveCtx): Built {
  const { grid } = ctx;
  const pairs: [number, number][] = [];
  const spread = new Map<number, number>();
  grid.rowList.forEach((row) =>
    row.forEach((s, j) => {
      pairs.push([s, row[row.length - 1 - j]]);
      // 0 for the middle, 1 for the cups at the ends.
      spread.set(s, row.length > 1 ? Math.abs(row.length - 1 - 2 * j) / (row.length - 1) : 0);
    }),
  );
  const to = permute(ctx, pairs);
  const far = (c: number) => spread.get(ctx.at[c]) ?? 0;
  // Outer cups go first and swing wider, so the pairs don't all meet in the middle at once.
  return travel(
    ctx,
    to,
    (c) => grid.cell * (0.15 + 0.35 * far(c)),
    (c) => 0.3 * (1 - far(c)) + (grid.rc[ctx.at[c]][0] % 2) * 0.08,
    0,
    (c) => (to[c] > ctx.at[c] ? 1 : -1),
  );
}

/** Puts the slots on 1 to 3 rings (outside to inside), each ring in angle order. */
export function rings(grid: Grid): { list: number[]; radius: number }[] {
  const n = grid.slots.length;
  const counts = n <= 8 ? [n] : n <= 16 ? [Math.ceil(n * 0.62), n - Math.ceil(n * 0.62)] : [Math.ceil(n * 0.48), Math.ceil(n * 0.34), n - Math.ceil(n * 0.48) - Math.ceil(n * 0.34)];
  const c = grid.center;
  const R = Math.min(AREA.w, AREA.h) * 0.42;
  const radii = counts.length === 1 ? [R] : counts.length === 2 ? [R, R * 0.48] : [R, R * 0.64, R * 0.3];
  const byDist = grid.slots.map((p, i) => ({ i, d: Math.hypot(p.x - c.x, p.y - c.y), a: Math.atan2(p.y - c.y, p.x - c.x) })).sort((a, b) => b.d - a.d || a.a - b.a);
  const out: { list: number[]; radius: number }[] = [];
  let k = 0;
  counts.forEach((cnt, ri) => {
    const part = byDist.slice(k, k + cnt).sort((a, b) => a.a - b.a);
    k += cnt;
    if (part.length) out.push({ list: part.map((x) => x.i), radius: cnt === 1 ? 0 : radii[ri] });
  });
  return out;
}

function circleMove(ctx: MoveCtx): Built {
  const { grid, at, who, rand } = ctx;
  const ringList = rings(grid);
  const c = { x: grid.center.x, y: grid.center.y + grid.cupH / 2 };
  const info = new Map<number, { k: number; len: number; radius: number; dir: number; m: number; base: number }>();
  const pairs: [number, number][] = [];
  ringList.forEach((ring, ri) => {
    const len = ring.list.length;
    const dir = ri % 2 ? -1 : 1;
    const m = len > 1 ? 1 + Math.floor(rand() * (len - 1)) : 0;
    const base = -Math.PI / 2 + ri * 0.4;
    ring.list.forEach((s, k) => {
      info.set(who[s], { k, len, radius: ring.radius, dir, m, base });
      pairs.push([s, ring.list[(((k + dir * m) % len) + len) % len]]);
    });
  });
  const to = permute(ctx, pairs);
  const ringPt = (radius: number, angle: number): Pt => ({ x: c.x + Math.cos(angle) * radius, y: c.y + Math.sin(angle) * radius * 0.92 });
  return {
    to,
    pose: (cup, u) => {
      const f = info.get(cup)!;
      const step = (Math.PI * 2) / f.len;
      const a0 = f.base + f.k * step;
      const travelA = f.dir * f.m * step;
      let p: Pt;
      if (u < 0.25) {
        const e = ease(u / 0.25);
        const s = grid.slots[at[cup]];
        const r = ringPt(f.radius, a0);
        p = { x: lerp(s.x, r.x, e), y: lerp(s.y, r.y, e) };
      } else if (u < 0.75) {
        p = ringPt(f.radius, a0 + travelA * ease((u - 0.25) / 0.5));
      } else {
        const e = ease((u - 0.75) / 0.25);
        const r = ringPt(f.radius, a0 + travelA);
        const s = grid.slots[to[cup]];
        p = { x: lerp(r.x, s.x, e), y: lerp(r.y, s.y, e) };
      }
      return { x: p.x, y: p.y, lift: 0, scale: 1, z: p.y };
    },
  };
}

/** Slots in spiral order (outside in), skipping holes in a short last row. */
export function spiralOrder(grid: Grid): number[] {
  const out: number[] = [];
  let top = 0;
  let left = 0;
  let bottom = grid.rows - 1;
  let right = grid.cols - 1;
  const add = (r: number, c: number) => {
    const s = slotAt(grid, r, c);
    if (s >= 0) out.push(s);
  };
  while (top <= bottom && left <= right) {
    for (let c = left; c <= right; c++) add(top, c);
    for (let r = top + 1; r <= bottom; r++) add(r, right);
    if (top < bottom) for (let c = right - 1; c >= left; c--) add(bottom, c);
    if (left < right) for (let r = bottom - 1; r > top; r--) add(r, left);
    top++;
    left++;
    bottom--;
    right--;
  }
  return out;
}

function spiralMove(ctx: MoveCtx): Built {
  const dir = ctx.rand() < 0.5 ? 1 : -1;
  return cycle(ctx, [spiralOrder(ctx.grid)], () => dir, ctx.grid.cell * 0.9, undefined, ctx.grid.cell * 0.12);
}

function waveMove(ctx: MoveCtx): Built {
  const { grid } = ctx;
  const rows = grid.rowList;
  const flip = ctx.rand() < 0.5 ? 1 : -1;
  const delay = (cup: number) => {
    const col = grid.rc[ctx.at[cup]][1];
    return grid.cols > 1 ? (0.35 * col) / (grid.cols - 1) : 0;
  };
  return cycle(ctx, rows, (i) => (i % 2 ? -flip : flip), grid.cell * 0.7, delay, grid.cell * 0.25);
}

/** A new place for every cup (the hidden things always move). */
function derangement(n: number, rand: Rand, mustMove: number[]): number[] {
  for (let tries = 0; tries < 50; tries++) {
    const p = shuffled(
      Array.from({ length: n }, (_, i) => i),
      rand,
    );
    if (mustMove.every((i) => p[i] !== i) && p.filter((x, i) => x === i).length <= Math.floor(n / 4)) return p;
  }
  return Array.from({ length: n }, (_, i) => (i + 1) % n);
}

function chaosMove(ctx: MoveCtx): Built {
  const { at, rand } = ctx;
  const perm = derangement(at.length, rand, ctx.targets.map((t) => at[t]));
  const to = permute(
    ctx,
    perm.map((t, s) => [s, t] as [number, number]),
  );
  const bends = at.map(() => (rand() * 2 - 1) * ctx.grid.cell * 0.5);
  return travel(ctx, to, (c) => bends[c]);
}

function blackoutMove(ctx: MoveCtx): Built {
  const { at, rand } = ctx;
  const perm = derangement(at.length, rand, ctx.targets.map((t) => at[t]));
  const to = permute(
    ctx,
    perm.map((t, s) => [s, t] as [number, number]),
  );
  return {
    to,
    pose: (cup, u) => still(ctx.grid.slots[u < 0.5 ? at[cup] : to[cup]]),
    dark: (u) => (u < 0.3 ? ease(u / 0.3) : u < 0.7 ? 1 : 1 - ease((u - 0.7) / 0.3)),
  };
}

function fakeLiftMove(ctx: MoveCtx): Built {
  const { at, rand, targets } = ctx;
  const empty = at.map((_, i) => i).filter((i) => !targets.includes(i));
  const cup = empty.length ? pick(empty, rand) : -1;
  return {
    to: at.slice(),
    pose: (c, u) => {
      const p = still(ctx.grid.slots[at[c]]);
      if (c === cup) p.lift = Math.sin(Math.PI * ease(u)) * 0.85;
      return p;
    },
  };
}

const BUILD: Record<MoveName, (ctx: MoveCtx) => Built> = {
  swap: swapMove,
  multiSwap: multiSwapMove,
  rowSlide: rowSlideMove,
  columnSlide: columnSlideMove,
  diagonalCross: diagonalMove,
  mirror: mirrorMove,
  circle: circleMove,
  spiral: spiralMove,
  wave: waveMove,
  chaos: chaosMove,
  blackout: blackoutMove,
  fakeLift: fakeLiftMove,
};

/** Whether a move makes sense on this grid (else a swap is used instead). */
export function moveFits(name: MoveName, grid: Grid): boolean {
  const n = grid.slots.length;
  switch (name) {
    case 'rowSlide':
      return grid.rowList.some((r) => r.length > 1);
    case 'columnSlide':
      return grid.colList.some((c) => c.length > 1);
    case 'diagonalCross':
      return grid.rows > 1 && grid.cols > 1;
    case 'circle':
      return n >= 3;
    case 'wave':
      return grid.rowList.some((r) => r.length > 1);
    case 'chaos':
    case 'blackout':
      return n >= 2;
    case 'fakeLift':
      return n >= 2;
    default:
      return n >= 2;
  }
}

// ------------------------------------------------------------------ the whole video

export interface Cue {
  at: number;
  sound: string;
  volume: number;
}

export interface Plan {
  recipe: CupRecipe;
  grid: Grid;
  /** Cup holding each hidden thing (cup i starts in slot i). */
  targets: number[];
  steps: Step[];
  /** Slot of each cup at the start and at the end. */
  first: number[];
  last: number[];
  /** Phase times (seconds). */
  t: { reveal: number; ready: number; shuffle: number; shuffleEnd: number; guess: number; answer: number; outro: number; end: number };
  /** Short words that flash on the screen (like "SPEED UP!"). */
  banners: { at: number; text: string }[];
  cues: Cue[];
  duration: number;
}

/** The list of moves the video will play (from the recipe's list or a random mix, plus the twists). */
export function moveList(r: CupRecipe, grid: Grid, rand: Rand): MoveName[] {
  let list: MoveName[];
  if (r.mix === 'random') {
    const pool = (r.moves.length ? r.moves : MOVES.filter((m) => m !== 'blackout' && m !== 'fakeLift')).filter((m) => moveFits(m, grid));
    const use = pool.length ? pool : (['swap'] as MoveName[]);
    list = [];
    for (let i = 0; i < r.moveCount; i++) {
      let m = pick(use, rand);
      // No move three times in a row, and the slow circle not too often.
      for (let k = 0; k < 6 && ((list.length >= 2 && list[list.length - 1] === m && list[list.length - 2] === m) || (m === 'circle' && list.slice(-3).includes('circle'))); k++) m = pick(use, rand);
      list.push(m);
    }
  } else list = r.moves.length ? r.moves.slice() : ['swap', 'swap', 'swap', 'swap'];
  const insert = (name: MoveName, count: number, offset: number) => {
    for (let k = count - 1; k >= 0; k--) {
      const at = Math.min(list.length, Math.max(1, Math.round(((k + offset) * list.length) / (count + 0.5))));
      list.splice(at, 0, name);
    }
  };
  insert('blackout', r.twists.blackouts, 1);
  insert('fakeLift', r.twists.fakeLifts, 0.6);
  return list.map((m) => (moveFits(m, grid) ? m : 'swap'));
}

const INTRO = 1.1;
const REVEAL = 1.7;
const COUNT = 1.5;
const GAP = 0.07;
const ANSWER = 2.3;
const OUTRO = 2.0;

/** Fastest a move may play (speed × speed-ups), so even a stacked speed-up stays followable. */
export const MAX_RATE = 5;

/** Gradual speed-up: move i of n plays this many times faster (1 for the first move, rampTo for the last). */
export function moveRate(r: CupRecipe, i: number, n: number): number {
  if (!r.twists.rampUp || n < 2) return 1;
  return 1 + ((r.twists.rampTo - 1) * i) / (n - 1);
}

export function makePlan(recipe: CupRecipe): Plan {
  const grid = makeGrid(recipe);
  const n = grid.slots.length;
  const rand = rng(recipe.seed * 7919 + n);
  const targets = shuffled(
    Array.from({ length: n }, (_, i) => i),
    rand,
  ).slice(0, Math.min(recipe.targets.length, n - 1));
  const at = Array.from({ length: n }, (_, i) => i);
  const first = at.slice();
  const t0 = { reveal: INTRO, ready: INTRO + REVEAL };
  const shuffleStart = t0.ready + (recipe.twists.countdown ? COUNT : 0.3);
  const names = moveList(recipe, grid, rand);
  const fastFrom = recipe.twists.speedUpEnd ? Math.floor((names.length * 2) / 3) : names.length;
  const steps: Step[] = [];
  const banners: { at: number; text: string }[] = [];
  const cues: Cue[] = [];
  let time = shuffleStart;
  let cur = at;
  names.forEach((name, i) => {
    const who: number[] = [];
    cur.forEach((s, c) => (who[s] = c));
    const built = BUILD[name]({ grid, at: cur, who, targets, rand });
    const speedUp = i >= fastFrom ? 1 + (1.3 * (i - fastFrom + 1)) / Math.max(1, names.length - fastFrom) : 1;
    if (i === fastFrom && recipe.texts.turbo) banners.push({ at: time, text: recipe.texts.turbo });
    const rate = moveRate(recipe, i, names.length) * speedUp;
    const dur = MOVE_TIME[name] / Math.min(MAX_RATE, recipe.speed * rate);
    steps.push({ name, start: time, dur, from: cur, to: built.to, pose: built.pose, dark: built.dark });
    cues.push({ at: time, sound: name === 'blackout' ? 'sfx:click' : name === 'fakeLift' ? 'sfx:boing' : name === 'circle' ? 'sfx:slide-up' : 'sfx:whoosh', volume: name === 'fakeLift' ? 0.5 : 0.45 });
    cur = built.to;
    time += dur + GAP / Math.min(MAX_RATE, recipe.speed * rate);
  });
  const shuffleEnd = time;
  const guess = shuffleEnd + 0.3;
  const answer = guess + recipe.guessSeconds;
  const outro = answer + ANSWER;
  const end = outro + OUTRO;
  // Sounds for the parts around the shuffle.
  cues.push({ at: 0.15, sound: 'sfx:pop', volume: 0.6 });
  cues.push({ at: t0.reveal + 0.1, sound: 'sfx:sparkle', volume: 0.7 });
  if (recipe.twists.countdown) for (let k = 0; k < 3; k++) cues.push({ at: t0.ready + k * 0.5, sound: 'sfx:tick', volume: 0.7 });
  for (let k = 0; k < Math.ceil(recipe.guessSeconds); k++) cues.push({ at: guess + k, sound: 'sfx:tick', volume: 0.55 });
  cues.push({ at: answer, sound: 'sfx:drumroll', volume: 0.4 });
  cues.push({ at: answer + 0.45, sound: 'sfx:tada', volume: 0.7 });
  cues.sort((a, b) => a.at - b.at);
  return {
    recipe,
    grid,
    targets,
    steps,
    first,
    last: cur,
    t: { reveal: t0.reveal, ready: t0.ready, shuffle: shuffleStart, shuffleEnd, guess, answer, outro, end },
    banners,
    cues,
    duration: end,
  };
}

/** The step playing at time t (or the last one before it). */
function stepAt(plan: Plan, t: number): { step: Step | null; done: number[] } {
  const s = plan.steps;
  let lo = 0;
  let hi = s.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (s[mid].start <= t) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  if (found < 0) return { step: null, done: plan.first };
  const step = s[found];
  if (t < step.start + step.dur) return { step, done: step.from };
  return { step: null, done: step.to };
}

const liftCurve = (t: number, start: number, up: number, hold: number, down: number, high = 1) => {
  if (t < start) return 0;
  if (t < start + up) return high * ease((t - start) / up);
  if (t < start + up + hold) return high;
  if (t < start + up + hold + down) return high * (1 - ease((t - start - up - hold) / down));
  return 0;
};

export interface Frame {
  poses: Pose[];
  /** 0..1 black over the cups. */
  dark: number;
  /** Slot of each cup right now (for numbers). */
  slots: number[];
  phase: 'intro' | 'reveal' | 'ready' | 'shuffle' | 'guess' | 'answer' | 'outro';
}

/** Every cup's pose at time t. */
export function frameAt(plan: Plan, t: number): Frame {
  const { grid, t: T, targets } = plan;
  const { step, done } = stepAt(plan, t);
  const phase: Frame['phase'] = t < T.reveal ? 'intro' : t < T.ready ? 'reveal' : t < T.shuffle ? 'ready' : t < T.guess ? 'shuffle' : t < T.answer ? 'guess' : t < T.outro ? 'answer' : 'outro';
  const poses = done.map((_, cup) => {
    if (step) return step.pose(cup, (t - step.start) / step.dur);
    return still(grid.slots[done[cup]]);
  });
  const n = poses.length;
  // Cups pop in one after another.
  if (t < T.reveal) {
    poses.forEach((p, i) => {
      const k = ease((t - 0.1 - (0.55 * i) / Math.max(1, n)) / 0.35);
      p.scale *= 0.2 + 0.8 * k;
      p.y -= (1 - k) * 60;
    });
  }
  const isTarget = (c: number) => targets.includes(c);
  poses.forEach((p, c) => {
    if (!isTarget(c)) return;
    p.lift = Math.max(p.lift, liftCurve(t, T.reveal, 0.4, 0.85, 0.4));
    p.lift = Math.max(p.lift, liftCurve(t, T.answer + 0.45, 0.45, 99, 0, 1));
  });
  const dark = step?.dark ? step.dark((t - step.start) / step.dur) : 0;
  return { poses, dark, slots: done, phase };
}
