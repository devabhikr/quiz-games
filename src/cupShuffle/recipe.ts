/**
 * Cup Shuffle: one recipe = one video.
 *
 * A recipe is a small list of settings (plain JSON). The engine reads it and
 * makes the whole video: cups come in, the hidden thing shows, the cups
 * shuffle, viewers guess, the answer shows. A new variant is a new recipe,
 * never new code.
 *
 * Pictures are not kept inside the recipe: a recipe only names a picture
 * slot (`cup`, `target1`, `target2`, `background`), and the page fills the
 * slot with the file you picked.
 */
import { BACKGROUNDS } from '@/quiz/look/backgrounds';

/** Backgrounds shared with the quiz studio's style library ('' = the plain gradient). */
export const BACKGROUND_IDS: readonly string[] = ['', ...BACKGROUNDS.map((b) => b.id)];

/** Cups drawn in code (or `picture` for your own PNG, GIF, JPG, WebP or SVG). */
export const CUP_SHAPES = ['cup', 'box', 'hat', 'dome', 'chest', 'picture'] as const;
export type CupShape = (typeof CUP_SHAPES)[number];

/** Hidden things drawn in code (or `picture`). */
export const ITEM_SHAPES = ['ball', 'coin', 'star', 'gem', 'heart', 'picture'] as const;
export type ItemShape = (typeof ITEM_SHAPES)[number];

/** Every shuffle move in the library. Mix them in any order. */
export const MOVES = ['swap', 'multiSwap', 'rowSlide', 'columnSlide', 'diagonalCross', 'mirror', 'circle', 'spiral', 'wave', 'chaos', 'blackout', 'fakeLift'] as const;
export type MoveName = (typeof MOVES)[number];

/** What each move is called on the page, and what it does. */
export const MOVE_INFO: Record<MoveName, { label: string; about: string }> = {
  swap: { label: 'Swap two', about: 'Two cups trade places on curved paths.' },
  multiSwap: { label: 'Many swaps', about: 'Several pairs of neighbours swap at the same time.' },
  rowSlide: { label: 'Row slide', about: 'One row slides along; the end cup jumps round to the start.' },
  columnSlide: { label: 'Column slide', about: 'One column slides up or down.' },
  diagonalCross: { label: 'Diagonals cross', about: 'The two diagonals swap sides and cross in the middle.' },
  mirror: { label: 'Mirror', about: 'Every cup flips to the other side.' },
  circle: { label: 'Circle spin', about: 'The cups form rings, spin, then land back in the grid.' },
  spiral: { label: 'Spiral', about: 'Every cup steps along a spiral path.' },
  wave: { label: 'Wave', about: 'Rows slide in opposite directions with a bounce.' },
  chaos: { label: 'Chaos', about: 'Every cup runs to a new place at once.' },
  blackout: { label: 'Blackout', about: 'The lights go out and the cups move in the dark.' },
  fakeLift: { label: 'Fake lift', about: 'An empty cup lifts to trick the viewer.' },
};

export interface Target {
  shape: ItemShape;
  /** Colour of the thing and its glow. */
  color: string;
}

export interface CupRecipe {
  version: 1;
  /** Name in your list of recipes (not shown in the video). */
  name: string;
  /** Small label above the title ('' = none), e.g. "LEVEL 7". */
  badge: string;
  title: string;
  /** Line under the title. *word* uses the accent colour, ^word^ the second accent. */
  subtitle: string;
  /** Your handle, shown small at the top ('' = none). */
  handle: string;
  /** 2 to 30 cups. */
  cups: number;
  /** Cups in a row (0 = picked for you). */
  columns: number;
  cup: { shape: CupShape; color: string; /** 0.6 to 1.4 */ size: number };
  /** One or two hidden things. */
  targets: Target[];
  background: {
    /** The two background colours (top and bottom, or a studio style's two colours). */
    top: string;
    bottom: string;
    glow: string;
    /** Use your background picture or GIF. */
    picture: boolean;
    /** '' = plain gradient, or a background from the studio's style library (bubbles, space, ocean…). */
    style: string;
    /** How much your picture is darkened so the cups stand out (0 to 0.8). */
    dim: number;
  };
  colors: { text: string; accent: string; accent2: string; badge: string };
  /** 0.5 (slow) to 3 (very fast). */
  speed: number;
  /** `list` plays `moves` in order; `random` picks `moveCount` moves from `moves` (all moves when empty). */
  mix: 'list' | 'random';
  moves: MoveName[];
  moveCount: number;
  twists: {
    /** Blackouts mixed in. */
    blackouts: number;
    /** Empty cups lifted to trick the viewer. */
    fakeLifts: number;
    /** The last third of the moves gets faster and faster, with a "SPEED UP!" word. */
    speedUpEnd: boolean;
    /** Every move a little faster than the one before. */
    rampUp: boolean;
    /** With rampUp: how many times faster the last move is than the first (1.2 to 4). */
    rampTo: number;
    /** Numbers on the cups while viewers guess (so they can comment a number). */
    numbers: boolean;
    /** "3, 2, 1" before the shuffle. */
    countdown: boolean;
  };
  /** Seconds to guess before the answer. */
  guessSeconds: number;
  texts: { focus: string; guess: string; answer: string; outro: string; turbo: string };
  sound: { effects: boolean; /** './sounds/music/…' or '' */ music: string; volume: number };
  /** Same seed = same video. New seed = new random shuffle. */
  seed: number;
}

const BASE: CupRecipe = {
  version: 1,
  name: 'My cup shuffle',
  badge: 'LEVEL 1',
  title: 'EYES ON THE GOLD',
  subtitle: 'Keep your eyes on the *GOLD* ball',
  handle: '',
  cups: 3,
  columns: 0,
  cup: { shape: 'cup', color: '#2f7fa3', size: 1 },
  targets: [{ shape: 'ball', color: '#ffc531' }],
  background: { top: '#16202c', bottom: '#07090d', glow: '#1d4a66', picture: false, style: '', dim: 0.35 },
  colors: { text: '#ffffff', accent: '#ffc531', accent2: '#35e0ff', badge: '#e8343f' },
  speed: 1,
  mix: 'list',
  moves: ['swap', 'swap', 'swap'],
  moveCount: 8,
  twists: { blackouts: 0, fakeLifts: 0, speedUpEnd: false, numbers: true, countdown: true, rampUp: false, rampTo: 2 },
  guessSeconds: 4,
  texts: { focus: 'STAY FOCUSED', guess: 'WHERE IS IT?', answer: 'HERE IT IS!', outro: 'Did you find it? Follow for the next level', turbo: 'SPEED UP!' },
  sound: { effects: true, music: '', volume: 0.8 },
  seed: 1,
};

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

/** Ready recipes. Pick one, change the title, colours or pictures, export. */
export const PRESETS: { id: string; label: string; recipe: CupRecipe }[] = [
  {
    id: 'easy',
    label: 'Easy · 3 cups',
    recipe: {
      ...clone(BASE),
      name: 'Easy · 3 cups',
      badge: 'LEVEL 1',
      title: 'EASY ROUND',
      subtitle: '3 cups. Keep your eyes on the *GOLD*',
      cups: 3,
      cup: { shape: 'cup', color: '#d9534f', size: 1.15 },
      moves: ['swap', 'swap', 'rowSlide', 'swap', 'mirror', 'swap', 'swap', 'rowSlide'],
      speed: 0.9,
      guessSeconds: 4,
      seed: 3,
    },
  },
  {
    id: 'medium',
    label: 'Medium · 9 cups',
    recipe: {
      ...clone(BASE),
      name: 'Medium · 9 cups',
      badge: 'LEVEL 5',
      title: 'CRISS CROSS',
      subtitle: 'Rows, columns and *diagonals*',
      cups: 9,
      cup: { shape: 'cup', color: '#6b4bd6', size: 1 },
      targets: [{ shape: 'ball', color: '#7dff6b' }],
      background: { top: '#1a1533', bottom: '#07060f', glow: '#3a2a7a', picture: false, style: '', dim: 0.35 },
      colors: { text: '#ffffff', accent: '#9d8cff', accent2: '#35e0ff', badge: '#e8343f' },
      moves: ['swap', 'rowSlide', 'columnSlide', 'diagonalCross', 'multiSwap', 'spiral', 'fakeLift', 'columnSlide', 'diagonalCross', 'swap', 'wave', 'rowSlide'],
      speed: 1.1,
      twists: { blackouts: 0, fakeLifts: 0, speedUpEnd: false, numbers: true, countdown: true, rampUp: false, rampTo: 2 },
      seed: 9,
    },
  },
  {
    id: 'hard',
    label: 'Hard · 25 cups',
    recipe: {
      ...clone(BASE),
      name: 'Hard · 25 cups',
      badge: 'ONLY 1% WIN',
      title: 'IMPOSSIBLE LEVEL',
      subtitle: 'Keep your eyes on *GOLD*',
      cups: 25,
      cup: { shape: 'cup', color: '#2a7a99', size: 0.95 },
      targets: [{ shape: 'ball', color: '#ffc531' }],
      background: { top: '#142231', bottom: '#05080c', glow: '#1b4f6b', picture: false, style: '', dim: 0.35 },
      mix: 'random',
      moves: [],
      moveCount: 16,
      speed: 1.25,
      twists: { blackouts: 1, fakeLifts: 1, speedUpEnd: true, numbers: true, countdown: true, rampUp: false, rampTo: 2 },
      guessSeconds: 5,
      seed: 25,
    },
  },
  {
    id: 'two',
    label: 'Two targets · 12 cups',
    recipe: {
      ...clone(BASE),
      name: 'Two targets · 12 cups',
      badge: 'DOUBLE TROUBLE',
      title: 'TWO TARGETS',
      subtitle: 'Watch *GOLD* + ^CYAN^ together',
      cups: 12,
      cup: { shape: 'cup', color: '#3a3f4a', size: 1 },
      targets: [
        { shape: 'ball', color: '#ffc531' },
        { shape: 'ball', color: '#35e0ff' },
      ],
      mix: 'random',
      moves: ['swap', 'multiSwap', 'rowSlide', 'columnSlide', 'circle', 'wave', 'chaos'],
      moveCount: 10,
      twists: { blackouts: 0, fakeLifts: 0, speedUpEnd: false, numbers: true, countdown: true, rampUp: false, rampTo: 2 },
      seed: 12,
    },
  },
  {
    id: 'blackout',
    label: 'Lights out · 12 cups',
    recipe: {
      ...clone(BASE),
      name: 'Lights out · 12 cups',
      badge: '3 BLACKOUTS',
      title: 'LIGHTS OUT',
      subtitle: 'Three *blackouts*, one ball',
      cups: 12,
      columns: 3,
      cup: { shape: 'cup', color: '#1d1f24', size: 1 },
      targets: [{ shape: 'ball', color: '#35e0ff' }],
      colors: { text: '#ffffff', accent: '#35e0ff', accent2: '#ffc531', badge: '#e8343f' },
      mix: 'random',
      moves: ['swap', 'multiSwap', 'rowSlide', 'columnSlide', 'mirror', 'chaos'],
      moveCount: 9,
      twists: { blackouts: 3, fakeLifts: 0, speedUpEnd: false, numbers: true, countdown: true, rampUp: false, rampTo: 2 },
      seed: 31,
    },
  },
];

export const presetRecipe = (id: string): CupRecipe => clone((PRESETS.find((p) => p.id === id) ?? PRESETS[0]).recipe);

const num = (v: unknown, lo: number, hi: number, d: number) => {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : d;
  return Math.min(hi, Math.max(lo, n));
};
const str = (v: unknown, d: string) => (typeof v === 'string' ? v : d);
const color = (v: unknown, d: string) => (typeof v === 'string' && /^#[0-9a-f]{3,8}$/i.test(v.trim()) ? v.trim() : d);
const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);
const oneOf = <T extends string>(v: unknown, list: readonly T[], d: T): T => (list.includes(v as T) ? (v as T) : d);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** Any JSON (pasted, saved or old) as a full, safe recipe: missing or wrong values take the defaults. */
export function normalizeRecipe(input: unknown): CupRecipe {
  const r = obj(input);
  const d = BASE;
  const cup = obj(r.cup);
  const bg = obj(r.background);
  const col = obj(r.colors);
  const tw = obj(r.twists);
  const tx = obj(r.texts);
  const snd = obj(r.sound);
  const rawTargets = Array.isArray(r.targets) ? r.targets : d.targets;
  const targets = rawTargets.slice(0, 2).map((t, i) => {
    const o = obj(t);
    return { shape: oneOf(o.shape, ITEM_SHAPES, 'ball'), color: color(o.color, i ? '#35e0ff' : '#ffc531') };
  });
  const cups = Math.round(num(r.cups, 2, 30, d.cups));
  return {
    version: 1,
    name: str(r.name, d.name),
    badge: str(r.badge, d.badge),
    title: str(r.title, d.title),
    subtitle: str(r.subtitle, d.subtitle),
    handle: str(r.handle, d.handle),
    cups,
    columns: Math.round(num(r.columns, 0, 8, 0)),
    cup: { shape: oneOf(cup.shape, CUP_SHAPES, 'cup'), color: color(cup.color, d.cup.color), size: num(cup.size, 0.6, 1.4, 1) },
    targets: targets.length ? targets : clone(d.targets),
    background: { top: color(bg.top, d.background.top), bottom: color(bg.bottom, d.background.bottom), glow: color(bg.glow, d.background.glow), picture: bool(bg.picture, false), style: oneOf(bg.style, BACKGROUND_IDS, ''), dim: num(bg.dim, 0, 0.8, 0.35) },
    colors: { text: color(col.text, d.colors.text), accent: color(col.accent, d.colors.accent), accent2: color(col.accent2, d.colors.accent2), badge: color(col.badge, d.colors.badge) },
    speed: num(r.speed, 0.5, 3, 1),
    mix: oneOf(r.mix, ['list', 'random'] as const, 'list'),
    moves: (Array.isArray(r.moves) ? r.moves : d.moves).filter((m): m is MoveName => MOVES.includes(m as MoveName)).slice(0, 80),
    moveCount: Math.round(num(r.moveCount, 1, 60, d.moveCount)),
    twists: {
      blackouts: Math.round(num(tw.blackouts, 0, 6, 0)),
      fakeLifts: Math.round(num(tw.fakeLifts, 0, 6, 0)),
      speedUpEnd: bool(tw.speedUpEnd, false),
      rampUp: bool(tw.rampUp, false),
      rampTo: num(tw.rampTo, 1.2, 4, 2),
      numbers: bool(tw.numbers, true),
      countdown: bool(tw.countdown, true),
    },
    guessSeconds: num(r.guessSeconds, 1, 15, d.guessSeconds),
    texts: {
      focus: str(tx.focus, d.texts.focus),
      guess: str(tx.guess, d.texts.guess),
      answer: str(tx.answer, d.texts.answer),
      outro: str(tx.outro, d.texts.outro),
      turbo: str(tx.turbo, d.texts.turbo),
    },
    sound: { effects: bool(snd.effects, true), music: str(snd.music, ''), volume: num(snd.volume, 0, 1, 0.8) },
    seed: Math.round(num(r.seed, 1, 2 ** 31 - 1, 1)),
  };
}
