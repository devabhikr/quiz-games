/**
 * Spot the Odd One engine: turns a recipe into a plan (when each round starts,
 * where the odd one is, where every box sits). Pure maths, no drawing, so the
 * preview, the export and the tests all see the same video.
 * Same recipe + same seed = same video.
 */
import { rng } from '@/cupShuffle/plan';
import type { OddRecipe, Round } from './recipe';

/** The video is designed at 1080 × 1920 (9:16) and scaled for export. */
export const W = 1080;
export const H = 1920;
/** Where the grid lives (kept clear of the title, the timer and the Reels buttons). */
export const AREA = { x: 50, y: 480, w: 980, h: 960 };
/** Room for the row letters and column numbers. */
export const LABEL_ROOM = 44;

/** How long each part lasts, in seconds. */
export const TIME = { intro: 2.4, card: 1.1, gridIn: 0.6, reveal: 2.2, gridOut: 0.45, outro: 3.2 };

export interface Pt {
  x: number;
  y: number;
}

export interface Cue {
  at: number;
  sound: string;
  volume: number;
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
  /** Box that holds the odd one. */
  odd: number;
  /** Where it is, for comments: "C4" (row letter, column number). */
  where: string;
  /** Turn for `rotate` (degrees, + or −), so the same round always turns the same way. */
  turn: number;
  /** Times: round card shows, grid starts to pop in, timer starts, answer shows, round ends. */
  start: number;
  gridIn: number;
  find: number;
  reveal: number;
  end: number;
}

export interface Plan {
  recipe: OddRecipe;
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

export function layout(cols: number, rows: number, labels: boolean): { cells: Pt[]; cell: number } {
  const room = labels ? LABEL_ROOM : 0;
  const aw = AREA.w - room;
  const ah = AREA.h - room;
  const cell = Math.min(aw / cols, ah / rows, 240);
  const cx = AREA.x + room + aw / 2;
  const cy = AREA.y + room + ah / 2;
  const cells: Pt[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) cells.push({ x: cx + (c - (cols - 1) / 2) * cell, y: cy + (r - (rows - 1) / 2) * cell });
  return { cells, cell };
}

export function makePlan(recipe: OddRecipe): Plan {
  const cues: Cue[] = [];
  const rounds: RoundPlan[] = [];
  let t = TIME.intro;
  let prev = -1;
  recipe.rounds.forEach((round, index) => {
    const rand = rng(recipe.seed * 7919 + index * 104729 + 1);
    const { cols, rows } = round;
    const { cells, cell } = layout(cols, rows, recipe.labels);
    const n = cols * rows;
    // A new place each round (never the same box as the round before).
    let odd = Math.floor(rand() * n) % n;
    if (odd === prev && n > 1) odd = (odd + 1 + Math.floor(rand() * (n - 1))) % n;
    prev = odd;
    const turn = rand() < 0.5 ? -1 : 1;
    const start = t;
    const gridIn = start + TIME.card - 0.35;
    const find = gridIn + TIME.gridIn;
    const reveal = find + round.seconds;
    const end = reveal + TIME.reveal + TIME.gridOut;
    rounds.push({ index, round, cols, rows, cells, cell, odd, where: `${rowName(Math.floor(odd / cols))}${(odd % cols) + 1}`, turn, start, gridIn, find, reveal, end });
    cues.push({ at: start + 0.05, sound: 'sfx:pop', volume: 0.6 });
    cues.push({ at: gridIn, sound: 'sfx:whoosh', volume: 0.45 });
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
