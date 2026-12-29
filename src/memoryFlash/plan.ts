/**
 * Memory Flash engine: turns a recipe into a plan (when each part of a round
 * happens, which thing sits in which box before and after, and what the
 * answer is). Pure maths, no drawing, so the preview, the export and the
 * tests all see the same video. Same recipe + same seed = same video.
 */
import { rng } from '@/cupShuffle/plan';
import { SHAPE_COLORS, SHAPES, splitThings, type Change, type ItemKind, type MemoryRecipe, type Round, type ShapeName } from './recipe';

/** The video is designed at 1080 × 1920 (9:16) and scaled for export. */
export const W = 1080;
export const H = 1920;
/** Where the grid lives (kept clear of the title, the timer and the Reels buttons). */
export const AREA = { x: 50, y: 480, w: 980, h: 960 };
/** Room for the row letters and column numbers. */
export const LABEL_ROOM = 44;

/** How long each part lasts, in seconds. */
export const TIME = { intro: 2.4, card: 1.1, gridIn: 0.6, hide: 1.1, flip: 0.3, reveal: 2.6, gridOut: 0.45, outro: 3.2 };

export interface Pt {
  x: number;
  y: number;
}

export interface Cue {
  at: number;
  sound: string;
  volume: number;
}

/** One thing in a grid. For `picture`, `pic` is which of your pictures (0, 1, 2…). */
export interface Thing {
  kind: ItemKind;
  text: string;
  shape: ShapeName;
  color: string;
  pic: number;
}

export interface Answer {
  /** The boxes to circle (two for a swap). */
  cells: number[];
  /** For `moved`: where it was. */
  from: number;
  /** The thing to show in the answer line (what went missing, what was under the card…). */
  thing: number;
  /** For `changed` and `swap`: the second thing. */
  other: number;
  /** Where, for comments: "B2" or "A1 + C3". */
  where: string;
}

export interface RoundPlan {
  index: number;
  round: Round;
  cols: number;
  rows: number;
  /** Centre of every box, left to right, top to bottom. */
  cells: Pt[];
  /** Size of one box. */
  cell: number;
  /** The things this round can use. */
  things: Thing[];
  /** Which thing is in each box before and after the change (null = empty box). */
  before: (number | null)[];
  after: (number | null)[];
  answer: Answer;
  /** `which` rounds always flip the cards (they stay face down). */
  hide: 'flip' | 'blackout';
  /** Times: round card, grid pops in, memorize starts, hiding starts, shown again (timer starts), answer, round ends. */
  start: number;
  gridIn: number;
  memo: number;
  hideAt: number;
  find: number;
  reveal: number;
  end: number;
}

export interface Plan {
  recipe: MemoryRecipe;
  rounds: RoundPlan[];
  /** When the ending starts. */
  outro: number;
  duration: number;
  cues: Cue[];
}

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const ease = (u: number) => {
  const x = clamp01(u);
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
};

/** "A", "B" … for row numbers. */
export const rowName = (i: number) => String.fromCharCode(65 + i);
export const cellName = (i: number, cols: number) => `${rowName(Math.floor(i / cols))}${(i % cols) + 1}`;

export function layout(cols: number, rows: number, labels: boolean): { cells: Pt[]; cell: number } {
  const room = labels ? LABEL_ROOM : 0;
  const aw = AREA.w - room;
  const ah = AREA.h - room;
  const cell = Math.min(aw / cols, ah / rows, 280);
  const cx = AREA.x + room + aw / 2;
  const cy = AREA.y + room + ah / 2;
  const cells: Pt[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) cells.push({ x: cx + (c - (cols - 1) / 2) * cell, y: cy + (r - (rows - 1) / 2) * cell });
  return { cells, cell };
}

/** The things a round can use: its emojis or words, a mix of shapes and colours, or your pictures. */
export function thingsOf(round: Round, pictures: number): Thing[] {
  const base = { kind: round.pool.kind, text: '', shape: 'circle' as ShapeName, color: round.pool.color, pic: -1 };
  if (round.pool.kind === 'emoji') {
    const list = splitThings(round.pool.text);
    return (list.length ? list : ['?']).map((text) => ({ ...base, text }));
  }
  if (round.pool.kind === 'shape') {
    // Every shape in a different colour first, then the same shapes in other colours.
    const out: Thing[] = [];
    for (let k = 0; k < 4; k++) SHAPES.forEach((shape, i) => out.push({ ...base, shape, color: SHAPE_COLORS[(i * 3 + k * 5) % SHAPE_COLORS.length] }));
    return out;
  }
  // Your pictures. With none added yet, numbered stand-ins so the round still plays.
  return Array.from({ length: Math.max(1, pictures || 12) }, (_, pic) => ({ ...base, pic }));
}

function shuffled(n: number, rand: () => number): number[] {
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** How many things a round shows (the changes that need an empty box always leave one). */
export function countOf(round: Round): number {
  const n = round.cols * round.rows;
  let c = round.count || n;
  if ((round.change === 'added' || round.change === 'moved') && c >= n) c = n - 1;
  return Math.max(2, Math.min(n, c));
}

/** Fills a round's grid and makes its change. */
export function fillRound(round: Round, things: Thing[], seed: number): { before: (number | null)[]; after: (number | null)[]; answer: Answer } {
  const rand = rng(seed);
  const n = round.cols * round.rows;
  const count = countOf(round);
  const order = shuffled(things.length, rand);
  // Repeat the list if there are fewer things than boxes (each thing used as rarely as possible).
  const pick = (i: number) => order[i % order.length];
  const boxes = shuffled(n, rand);
  const filled = boxes.slice(0, count).sort((a, b) => a - b);
  const emptyBoxes = boxes.slice(count);
  const before: (number | null)[] = Array.from({ length: n }, () => null);
  filled.forEach((b, i) => (before[b] = pick(i)));
  const after = [...before];
  const extra = pick(count);
  const target = filled[Math.floor(rand() * filled.length)];
  const answer: Answer = { cells: [target], from: -1, thing: before[target]!, other: -1, where: cellName(target, round.cols) };
  const c: Change = round.change;
  if (c === 'missing') after[target] = null;
  else if (c === 'changed') {
    // Never "changes" into the same thing.
    let now = extra;
    if (now === before[target]) now = order.find((t) => t !== before[target]) ?? now;
    after[target] = now;
    answer.other = now;
  } else if (c === 'swap') {
    const others = filled.filter((b) => b !== target && before[b] !== before[target]);
    const pool = others.length ? others : filled.filter((b) => b !== target);
    const second = pool[Math.floor(rand() * pool.length)];
    [after[target], after[second]] = [before[second], before[target]];
    const [a, b] = [target, second].sort((x, y) => x - y);
    answer.cells = [a, b];
    answer.thing = before[a]!;
    answer.other = before[b]!;
    answer.where = `${cellName(a, round.cols)} + ${cellName(b, round.cols)}`;
  } else if (c === 'added' || c === 'moved') {
    const e = emptyBoxes[Math.floor(rand() * emptyBoxes.length)];
    if (c === 'added') {
      after[e] = extra;
      answer.thing = extra;
    } else {
      after[e] = before[target];
      after[target] = null;
      answer.from = target;
    }
    answer.cells = [e];
    answer.where = cellName(e, round.cols);
  }
  return { before, after, answer };
}

export function makePlan(recipe: MemoryRecipe, pictures = 0): Plan {
  const cues: Cue[] = [];
  const rounds: RoundPlan[] = [];
  let t = TIME.intro;
  recipe.rounds.forEach((round, index) => {
    const { cols, rows } = round;
    const { cells, cell } = layout(cols, rows, recipe.labels);
    const things = thingsOf(round, pictures);
    const { before, after, answer } = fillRound(round, things, recipe.seed * 7919 + index * 104729 + 3);
    const hide = round.change === 'which' ? 'flip' : recipe.hide;
    const start = t;
    const gridIn = start + TIME.card - 0.35;
    const memo = gridIn + TIME.gridIn;
    const hideAt = memo + round.look;
    const find = hideAt + TIME.hide;
    const reveal = find + round.seconds;
    const end = reveal + TIME.reveal + TIME.gridOut;
    rounds.push({ index, round, cols, rows, cells, cell, things, before, after, answer, hide, start, gridIn, memo, hideAt, find, reveal, end });
    cues.push({ at: start + 0.05, sound: 'sfx:pop', volume: 0.6 });
    cues.push({ at: gridIn, sound: 'sfx:whoosh', volume: 0.45 });
    for (let k = 1; k < Math.ceil(round.look); k++) cues.push({ at: memo + k, sound: 'sfx:click', volume: 0.35 });
    cues.push({ at: hideAt, sound: hide === 'flip' ? 'sfx:slide-up' : 'sfx:click', volume: 0.5 });
    if (round.change !== 'which') cues.push({ at: find - 0.25, sound: 'sfx:bubble', volume: 0.55 });
    const ticks = Math.ceil(round.seconds);
    for (let k = 0; k < ticks; k++) {
      const at = reveal - ticks + k;
      if (at >= find - 0.01) cues.push({ at, sound: 'sfx:tick', volume: ticks - k <= 3 ? 0.75 : 0.5 });
    }
    cues.push({ at: reveal, sound: 'sfx:tada', volume: 0.7 });
    cues.push({ at: reveal + 0.15, sound: 'sfx:sparkle', volume: 0.55 });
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
export type Phase = 'card' | 'memorize' | 'hidden' | 'find' | 'answer';
export function phaseOf(rp: RoundPlan, t: number): Phase {
  if (t < rp.memo) return 'card';
  if (t < rp.hideAt) return 'memorize';
  if (t < rp.find) return 'hidden';
  if (t < rp.reveal) return 'find';
  return 'answer';
}
