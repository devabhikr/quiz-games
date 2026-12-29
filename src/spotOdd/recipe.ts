/**
 * Spot the Odd One: one recipe = one Reel.
 *
 * A Reel is a few rounds. Each round fills a grid with the same thing
 * (an emoji, a letter, a shape drawn in code, or your own picture) and makes
 * one of them a little different: another thing, turned, flipped, upside
 * down, another colour, smaller or paler. Viewers hunt for it while the timer
 * runs, then the odd one is circled.
 *
 * A new variant is a new recipe (plain JSON), never new code. Pictures are not
 * kept in the recipe: a round only says "use my picture", and the page fills
 * it with the file you picked.
 */
import { BACKGROUND_IDS } from '@/cupShuffle/recipe';

export { BACKGROUND_IDS };

/** What fills the grid. `emoji` is any emoji, letter, number or short word. */
export const ITEM_KINDS = ['emoji', 'shape', 'picture'] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];

/** Shapes drawn in code (they look the same on every phone and computer). */
export const SHAPES = ['circle', 'square', 'triangle', 'star', 'heart', 'diamond', 'hexagon', 'arrow', 'drop', 'moon'] as const;
export type ShapeName = (typeof SHAPES)[number];

/** How the odd one is different. */
export const CHANGES = ['other', 'rotate', 'flip', 'upsideDown', 'color', 'size', 'fade'] as const;
export type Change = (typeof CHANGES)[number];

export const CHANGE_INFO: Record<Change, { label: string; about: string }> = {
  other: { label: 'Another thing', about: 'The odd one is a different emoji, letter, shape or picture (pick look-alikes for a hard round).' },
  rotate: { label: 'Turned', about: 'The odd one is turned a little. Less = harder.' },
  flip: { label: 'Flipped', about: 'The odd one faces the other way. Use something that is not the same both ways (🦒, b, an arrow).' },
  upsideDown: { label: 'Upside down', about: 'The odd one is upside down.' },
  color: { label: 'Other colour', about: 'The odd one is tinted with another colour. Less = harder.' },
  size: { label: 'Smaller', about: 'The odd one is a bit smaller. Less = harder.' },
  fade: { label: 'Paler', about: 'The odd one is a bit see-through. Less = harder.' },
};

/** One thing in the grid. */
export interface Look {
  kind: ItemKind;
  /** For `emoji`: the emoji, letter, number or word. */
  text: string;
  /** For `shape`. */
  shape: ShapeName;
  /** Colour of a shape or a letter (emojis keep their own colours). */
  color: string;
}

export interface Round {
  /** Things in a row (2 to 12) and rows (2 to 16). */
  cols: number;
  rows: number;
  /** What fills the grid. */
  item: Look;
  /** How the odd one is different. */
  change: Change;
  /** For `other`: the odd one. For `color`: `odd.color` is the tint. */
  odd: Look;
  /** How easy the difference is to see: 0.05 (very hard) to 1 (easy). Not used by other, flip and upside down. */
  amount: number;
  /** Seconds to find it. */
  seconds: number;
  /** Words on the round card under "ROUND 2" ('' = none), e.g. "EASY". */
  label: string;
}

export interface OddRecipe {
  version: 1;
  /** Name in your list of recipes (not shown in the video). */
  name: string;
  /** Small label above the title ('' = none). */
  badge: string;
  title: string;
  /** Line under the title. *word* uses the accent colour, ^word^ the second accent. */
  subtitle: string;
  /** Your handle, shown small at the top ('' = none). */
  handle: string;
  /** 1 to 12 rounds. */
  rounds: Round[];
  /** Size of the things in their boxes (0.6 to 1.3). */
  itemSize: number;
  /** Things bob gently (all the same way, so it gives nothing away). */
  wiggle: boolean;
  /** Letters down the side and numbers on top, so viewers can comment "C4". */
  labels: boolean;
  /** Shrink-and-pop in "HURRY!" in the last 3 seconds. */
  hurry: boolean;
  background: {
    top: string;
    bottom: string;
    glow: string;
    /** Use your background picture or GIF. */
    picture: boolean;
    /** '' = plain gradient, or a background from the studio's style library. */
    style: string;
    /** How much your picture is darkened (0 to 0.8). */
    dim: number;
    /** Light boxes behind the things (makes emojis easy to see on any background). */
    tiles: boolean;
    tileColor: string;
  };
  colors: { text: string; accent: string; accent2: string; badge: string; ring: string };
  texts: {
    /** Shown in the middle at the start. {n} = number of rounds. */
    intro: string;
    round: string;
    find: string;
    hurry: string;
    found: string;
    outro: string;
  };
  sound: { effects: boolean; /** './sounds/music/…' or '' */ music: string; volume: number };
  /** Same seed = odd ones in the same places. New seed = new places. */
  seed: number;
}

const emoji = (text: string, color = '#ffffff'): Look => ({ kind: 'emoji', text, shape: 'circle', color });
const shape = (s: ShapeName, color: string): Look => ({ kind: 'shape', text: '', shape: s, color });

function round(cols: number, rows: number, item: Look, change: Change, amount: number, seconds: number, label: string, odd?: Partial<Look>): Round {
  return { cols, rows, item, change, odd: { ...item, ...odd }, amount, seconds, label };
}

const BASE: OddRecipe = {
  version: 1,
  name: 'My spot the odd one',
  badge: 'ONLY 1% CAN',
  title: 'SPOT THE ODD ONE',
  subtitle: 'Find the *different* one before time runs out',
  handle: '',
  rounds: [round(5, 6, emoji('🍌'), 'other', 1, 6, 'EASY', { text: '🍋' })],
  itemSize: 1,
  wiggle: true,
  labels: true,
  hurry: true,
  background: { top: '#1d2a5c', bottom: '#0b0f24', glow: '#3450b8', picture: false, style: '', dim: 0.35, tiles: true, tileColor: '#ffffff' },
  colors: { text: '#ffffff', accent: '#ffd23f', accent2: '#35e0ff', badge: '#ff3b5c', ring: '#3dff7a' },
  texts: {
    intro: '{n} ROUNDS. Can you find them all?',
    round: 'ROUND',
    find: 'FIND THE ODD ONE',
    hurry: 'HURRY!',
    found: 'HERE IT IS!',
    outro: 'How many did you find? Comment your score!',
  },
  sound: { effects: true, music: '', volume: 0.8 },
  seed: 1,
};

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

/** Ready recipes. Pick one, change the words, colours or pictures, export. */
export const PRESETS: { id: string; label: string; recipe: OddRecipe }[] = [
  {
    id: 'easy',
    label: 'Easy · 5 rounds',
    recipe: {
      ...clone(BASE),
      name: 'Easy · 5 rounds',
      badge: 'FOR KIDS',
      title: 'SPOT THE ODD ONE',
      subtitle: 'Find the *different* one!',
      rounds: [
        round(4, 5, emoji('🍌'), 'other', 1, 5, 'EASY', { text: '🍎' }),
        round(4, 6, emoji('🐶'), 'other', 1, 5, 'EASY', { text: '🐱' }),
        round(5, 6, shape('star', '#ffc531'), 'color', 0.9, 5, 'EASY', { color: '#ff5a36' }),
        round(5, 7, emoji('🦒'), 'flip', 1, 6, 'EASY'),
        round(5, 7, emoji('🍕'), 'rotate', 0.8, 6, 'EASY'),
      ],
      seed: 5,
    },
  },
  {
    id: 'medium',
    label: 'Medium · 5 rounds',
    recipe: {
      ...clone(BASE),
      name: 'Medium · 5 rounds',
      badge: 'LEVEL 2',
      title: 'ODD ONE OUT',
      subtitle: 'Getting *harder*. Keep looking!',
      background: { ...clone(BASE.background), top: '#2a1747', bottom: '#0d0618', glow: '#6b34b8' },
      colors: { ...clone(BASE.colors), accent: '#c79bff' },
      rounds: [
        round(6, 8, emoji('😀'), 'other', 1, 7, 'MEDIUM', { text: '😃' }),
        round(6, 8, emoji('🐟'), 'flip', 1, 7, 'MEDIUM'),
        round(7, 9, shape('arrow', '#35c3ff'), 'rotate', 0.35, 7, 'MEDIUM'),
        round(7, 9, emoji('🍩'), 'size', 0.45, 8, 'MEDIUM'),
        round(7, 10, shape('heart', '#ff4d6d'), 'color', 0.4, 8, 'MEDIUM', { color: '#ff9a3d' }),
      ],
      seed: 17,
    },
  },
  {
    id: 'hard',
    label: 'Hard · 5 rounds',
    recipe: {
      ...clone(BASE),
      name: 'Hard · 5 rounds',
      badge: 'GENIUS LEVEL',
      title: 'IMPOSSIBLE ODD ONE',
      subtitle: 'Only *1%* find all five',
      background: { ...clone(BASE.background), top: '#0f2d2a', bottom: '#03100e', glow: '#1b7a66' },
      colors: { ...clone(BASE.colors), accent: '#3dffb5', badge: '#ff3b5c' },
      rounds: [
        round(8, 11, emoji('😀'), 'other', 1, 10, 'HARD', { text: '😄' }),
        round(9, 12, emoji('O', '#1d2b53'), 'other', 1, 10, 'HARD', { text: 'Q' }),
        round(8, 11, emoji('🍌'), 'rotate', 0.18, 10, 'HARD'),
        round(9, 12, emoji('🌙'), 'flip', 1, 10, 'HARD'),
        round(9, 13, shape('drop', '#3da8ff'), 'color', 0.2, 12, 'HARD', { color: '#7a5cff' }),
      ],
      seed: 31,
    },
  },
  {
    id: 'letters',
    label: 'Letters & numbers',
    recipe: {
      ...clone(BASE),
      name: 'Letters & numbers',
      badge: 'EYE TEST',
      title: 'FIND THE ODD LETTER',
      subtitle: 'Letters and numbers that *look alike*',
      background: { ...clone(BASE.background), top: '#f4f1e8', bottom: '#d9d2bf', glow: '#ffffff', tiles: false },
      colors: { text: '#1d2b53', accent: '#e8343f', accent2: '#2a7fff', badge: '#1d2b53', ring: '#e8343f' },
      rounds: [
        round(6, 8, emoji('O', '#1d2b53'), 'other', 1, 6, 'WARM UP', { text: 'Q' }),
        round(6, 8, emoji('6', '#1d2b53'), 'upsideDown', 1, 7, '6 OR 9?'),
        round(7, 9, emoji('b', '#1d2b53'), 'flip', 1, 7, 'b OR d?'),
        round(7, 10, emoji('E', '#1d2b53'), 'other', 1, 8, 'TRICKY', { text: 'F' }),
        round(8, 11, emoji('8', '#1d2b53'), 'other', 1, 9, 'GENIUS', { text: 'B' }),
      ],
      seed: 8,
    },
  },
  {
    id: 'shapes',
    label: 'Shapes · colours',
    recipe: {
      ...clone(BASE),
      name: 'Shapes · colours',
      badge: 'COLOUR TEST',
      title: 'WHICH ONE IS DIFFERENT?',
      subtitle: 'Your *eyes* vs the colours',
      background: { ...clone(BASE.background), tiles: false },
      rounds: [
        round(5, 6, shape('circle', '#ffc531'), 'color', 0.7, 5, 'EASY', { color: '#ff7a00' }),
        round(6, 8, shape('square', '#35e0ff'), 'color', 0.45, 6, 'MEDIUM', { color: '#2f6bff' }),
        round(6, 8, shape('triangle', '#7dff6b'), 'rotate', 0.3, 7, 'MEDIUM'),
        round(7, 9, shape('hexagon', '#ff6bd6'), 'size', 0.25, 8, 'HARD'),
        round(8, 10, shape('star', '#ffd23f'), 'color', 0.18, 9, 'HARD', { color: '#ffffff' }),
      ],
      seed: 12,
    },
  },
];

export const presetRecipe = (id: string): OddRecipe => clone((PRESETS.find((p) => p.id === id) ?? PRESETS[0]).recipe);

/** A new round for the "Add round" button: a bit harder than the last one. */
export function nextRound(r: OddRecipe): Round {
  const last = r.rounds[r.rounds.length - 1] ?? BASE.rounds[0];
  return { ...clone(last), cols: Math.min(12, last.cols + 1), rows: Math.min(16, last.rows + 1), amount: Math.max(0.1, +(last.amount * 0.75).toFixed(2)), seconds: Math.min(30, last.seconds + 1) };
}

const num = (v: unknown, lo: number, hi: number, d: number) => {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : d;
  return Math.min(hi, Math.max(lo, n));
};
const str = (v: unknown, d: string, max = 200) => (typeof v === 'string' ? v.slice(0, max) : d);
const color = (v: unknown, d: string) => (typeof v === 'string' && /^#[0-9a-f]{3,8}$/i.test(v.trim()) ? v.trim() : d);
const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);
const oneOf = <T extends string>(v: unknown, list: readonly T[], d: T): T => (list.includes(v as T) ? (v as T) : d);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

function look(v: unknown, d: Look): Look {
  const o = obj(v);
  return { kind: oneOf(o.kind, ITEM_KINDS, d.kind), text: str(o.text, d.text, 12), shape: oneOf(o.shape, SHAPES, d.shape), color: color(o.color, d.color) };
}

function normalizeRound(v: unknown): Round {
  const o = obj(v);
  const d = BASE.rounds[0];
  const item = look(o.item, d.item);
  return {
    cols: Math.round(num(o.cols, 2, 12, d.cols)),
    rows: Math.round(num(o.rows, 2, 16, d.rows)),
    item,
    change: oneOf(o.change, CHANGES, d.change),
    odd: look(o.odd, item),
    amount: num(o.amount, 0.05, 1, 0.5),
    seconds: num(o.seconds, 2, 30, d.seconds),
    label: str(o.label, ''),
  };
}

/** Any JSON (pasted, saved or old) as a full, safe recipe: missing or wrong values take the defaults. */
export function normalizeRecipe(input: unknown): OddRecipe {
  const r = obj(input);
  const d = BASE;
  const bg = obj(r.background);
  const col = obj(r.colors);
  const tx = obj(r.texts);
  const snd = obj(r.sound);
  const rounds = (Array.isArray(r.rounds) ? r.rounds : d.rounds).slice(0, 12).map(normalizeRound);
  return {
    version: 1,
    name: str(r.name, d.name),
    badge: str(r.badge, d.badge),
    title: str(r.title, d.title),
    subtitle: str(r.subtitle, d.subtitle),
    handle: str(r.handle, d.handle),
    rounds: rounds.length ? rounds : clone(d.rounds),
    itemSize: num(r.itemSize, 0.6, 1.3, 1),
    wiggle: bool(r.wiggle, true),
    labels: bool(r.labels, true),
    hurry: bool(r.hurry, true),
    background: {
      top: color(bg.top, d.background.top),
      bottom: color(bg.bottom, d.background.bottom),
      glow: color(bg.glow, d.background.glow),
      picture: bool(bg.picture, false),
      style: oneOf(bg.style, BACKGROUND_IDS, ''),
      dim: num(bg.dim, 0, 0.8, 0.35),
      tiles: bool(bg.tiles, true),
      tileColor: color(bg.tileColor, d.background.tileColor),
    },
    colors: {
      text: color(col.text, d.colors.text),
      accent: color(col.accent, d.colors.accent),
      accent2: color(col.accent2, d.colors.accent2),
      badge: color(col.badge, d.colors.badge),
      ring: color(col.ring, d.colors.ring),
    },
    texts: {
      intro: str(tx.intro, d.texts.intro),
      round: str(tx.round, d.texts.round),
      find: str(tx.find, d.texts.find),
      hurry: str(tx.hurry, d.texts.hurry),
      found: str(tx.found, d.texts.found),
      outro: str(tx.outro, d.texts.outro),
    },
    sound: { effects: bool(snd.effects, true), music: str(snd.music, ''), volume: num(snd.volume, 0, 1, 0.8) },
    seed: Math.round(num(r.seed, 1, 2 ** 31 - 1, 1)),
  };
}
