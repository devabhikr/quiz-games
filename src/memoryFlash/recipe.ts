/**
 * Memory Flash: one recipe = one Reel.
 *
 * A Reel is a few rounds. Each round shows a grid of different things for a
 * few seconds ("MEMORIZE!"), hides them for a moment (the cards flip over, or
 * the screen goes dark), then shows them again with one change: a thing is
 * missing, a thing changed, two swapped places, a new one appeared, one moved,
 * or every card stays face down and viewers say what was under the glowing
 * one. The timer runs, then the answer is shown.
 *
 * A new variant is a new recipe (plain JSON), never new code. Pictures are not
 * kept in the recipe: a round only says "use my pictures", and the page fills
 * it with the files you picked.
 */
import { BACKGROUND_IDS } from '@/cupShuffle/recipe';

export { BACKGROUND_IDS };

/** What fills the grid. `emoji` is a list of emojis, letters, numbers or short words. */
export const ITEM_KINDS = ['emoji', 'shape', 'picture'] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];

/** Shapes drawn in code (they look the same on every phone and computer). */
export const SHAPES = ['circle', 'square', 'triangle', 'star', 'heart', 'diamond', 'hexagon', 'arrow', 'drop', 'moon'] as const;
export type ShapeName = (typeof SHAPES)[number];

/** Bright colours the shapes are painted in. */
export const SHAPE_COLORS = ['#ff4d4d', '#ffb020', '#ffe14d', '#3ddc6b', '#35c3ff', '#2f6bff', '#a35cff', '#ff6bd6'] as const;

/** What happens while the things are hidden. */
export const CHANGES = ['missing', 'changed', 'swap', 'added', 'moved', 'which'] as const;
export type Change = (typeof CHANGES)[number];

export const CHANGE_INFO: Record<Change, { label: string; about: string }> = {
  missing: { label: 'One goes missing', about: 'One thing disappears. Viewers say which one.' },
  changed: { label: 'One changes', about: 'One thing turns into another thing. Viewers say which one changed.' },
  swap: { label: 'Two swap places', about: 'Two things swap places. Viewers say which two.' },
  added: { label: 'A new one appears', about: 'A new thing appears in an empty box. Leave some boxes empty (Things in the grid).' },
  moved: { label: 'One moves', about: 'One thing moves to an empty box. Leave some boxes empty (Things in the grid).' },
  which: { label: 'What was here?', about: 'All the cards stay face down and one glows. Viewers say what was under it.' },
};

/** How the things are hidden for a moment. */
export const HIDES = ['flip', 'blackout'] as const;
export type Hide = (typeof HIDES)[number];

/** Ready lists of things for a round (type your own too). */
export const THEMES: { id: string; name: string; text: string }[] = [
  { id: 'fruits', name: 'Fruits', text: '🍎🍌🍇🍓🍉🍒🍍🥝🍑🍋🥭🍐🥥🫐🍈🍏🥑' },
  { id: 'animals', name: 'Animals', text: '🐶🐱🐭🐰🦊🐻🐼🐨🐯🦁🐮🐷🐸🐵🐔🐧🐴🦄🐙🦉🐢' },
  { id: 'vehicles', name: 'Vehicles', text: '🚗🚕🚌🚓🚑🚒🚜🚲🛵🚀✈️🚁⛵🚂🚤🛻🚛' },
  { id: 'sweets', name: 'Sweets', text: '🍦🍩🍪🎂🍰🧁🍭🍬🍫🍿🥞🍮🍯🥧🍡🧇' },
  { id: 'faces', name: 'Faces', text: '😀😂😍😎🤓😴😜🤩😇🥳😡😱🤠🥶🤡🥺😋' },
  { id: 'sports', name: 'Sports', text: '⚽🏀🏈⚾🎾🏐🏉🎱🏓🏸🥊⛳🏒🥏🎳🏆' },
  { id: 'nature', name: 'Sky and nature', text: '🌞🌙⭐🌈☁️⚡❄️🔥🌊🌸🌵🍄🌻🍀🌲🌴🍁' },
  { id: 'toys', name: 'Toys', text: '🧸🪁🎈🎁🧩🎲🪀🛹🎮🥁🎨🎺🎯🎸🪅🧶' },
  { id: 'letters', name: 'Letters', text: 'ABCDEFGHKLMNPRSTUWXYZ' },
  { id: 'numbers', name: 'Numbers', text: '0123456789' },
];

/** What fills one round's grid. */
export interface Pool {
  kind: ItemKind;
  /** For `emoji`: the things, written together (🍎🍌🍇) or with spaces between words (cat dog sun). */
  text: string;
  /** Colour of letters and numbers (emojis keep their own colours). */
  color: string;
}

export interface Round {
  /** Boxes in a row (2 to 8) and rows (2 to 10). */
  cols: number;
  rows: number;
  /** How many things are in the grid (0 = fill every box). Fewer leaves empty boxes. */
  count: number;
  pool: Pool;
  change: Change;
  /** Seconds to memorize. */
  look: number;
  /** Seconds to answer. */
  seconds: number;
  /** Words on the round card under "ROUND 2" ('' = none), e.g. "EASY". */
  label: string;
}

export interface MemoryRecipe {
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
  /** How the things are hidden for a moment. */
  hide: Hide;
  /** Size of the things in their boxes (0.6 to 1.3). */
  itemSize: number;
  /** Things bob gently. */
  wiggle: boolean;
  /** Letters down the side and numbers on top, so viewers can comment "B2". */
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
    /** Light boxes behind the things. */
    tiles: boolean;
    tileColor: string;
  };
  colors: { text: string; accent: string; accent2: string; badge: string; ring: string; card: string };
  texts: {
    /** Shown in the middle at the start. {n} = number of rounds. */
    intro: string;
    round: string;
    memorize: string;
    /** The question while the timer runs, one for each kind of change. */
    ask: Record<Change, string>;
    hurry: string;
    answer: string;
    outro: string;
  };
  sound: { effects: boolean; /** './sounds/music/…' or '' */ music: string; volume: number };
  /** Same seed = same things in the same places. New seed = a new grid and a new change. */
  seed: number;
}

/** Up to this many of your own pictures per recipe (all rounds use them). */
export const MAX_PICTURES = 16;

const pool = (text: string, color = '#ffffff'): Pool => ({ kind: 'emoji', text, color });
const shapes = (): Pool => ({ kind: 'shape', text: '', color: '#ffffff' });
const theme = (id: string) => THEMES.find((t) => t.id === id)!.text;

function round(cols: number, rows: number, p: Pool, change: Change, look: number, seconds: number, label: string, count = 0): Round {
  return { cols, rows, count, pool: p, change, look, seconds, label };
}

const BASE: MemoryRecipe = {
  version: 1,
  name: 'My memory flash',
  badge: 'MEMORY TEST',
  title: 'MEMORY FLASH',
  subtitle: 'Look *closely*, then spot the change',
  handle: '',
  rounds: [round(3, 3, pool(theme('fruits')), 'missing', 5, 6, 'EASY')],
  hide: 'flip',
  itemSize: 1,
  wiggle: true,
  labels: true,
  hurry: true,
  background: { top: '#183a5c', bottom: '#08131f', glow: '#2f7fb8', picture: false, style: '', dim: 0.35, tiles: true, tileColor: '#ffffff' },
  colors: { text: '#ffffff', accent: '#ffd23f', accent2: '#35e0ff', badge: '#ff3b5c', ring: '#3dff7a', card: '#7c5cff' },
  texts: {
    intro: '{n} ROUNDS. How good is your memory?',
    round: 'ROUND',
    memorize: 'MEMORIZE!',
    ask: {
      missing: "WHAT'S MISSING?",
      changed: 'WHAT CHANGED?',
      swap: 'WHICH TWO SWAPPED?',
      added: "WHAT'S NEW?",
      moved: 'WHAT MOVED?',
      which: 'WHAT WAS HERE?',
    },
    hurry: 'HURRY!',
    answer: 'ANSWER',
    outro: 'How many did you get? Comment your score!',
  },
  sound: { effects: true, music: '', volume: 0.8 },
  seed: 1,
};

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

/** Ready recipes. Pick one, change the words, colours or pictures, export. */
export const PRESETS: { id: string; label: string; recipe: MemoryRecipe }[] = [
  {
    id: 'easy',
    label: 'Easy · 5 rounds',
    recipe: {
      ...clone(BASE),
      name: 'Easy · 5 rounds',
      badge: 'FOR KIDS',
      subtitle: 'Remember them *all*!',
      rounds: [
        round(3, 3, pool(theme('fruits')), 'missing', 5, 6, 'EASY'),
        round(3, 3, pool(theme('animals')), 'changed', 5, 6, 'EASY'),
        round(3, 3, pool(theme('vehicles')), 'added', 5, 6, 'EASY', 6),
        round(3, 4, pool(theme('sweets')), 'missing', 5, 6, 'EASY'),
        round(3, 4, pool(theme('toys')), 'swap', 6, 7, 'EASY'),
      ],
      seed: 4,
    },
  },
  {
    id: 'medium',
    label: 'Medium · 5 rounds',
    recipe: {
      ...clone(BASE),
      name: 'Medium · 5 rounds',
      badge: 'LEVEL 2',
      subtitle: 'Only *4 seconds* to remember',
      background: { ...clone(BASE.background), top: '#2a1747', bottom: '#0d0618', glow: '#6b34b8' },
      colors: { ...clone(BASE.colors), accent: '#c79bff', card: '#ff7a3d' },
      rounds: [
        round(4, 4, pool(theme('toys')), 'missing', 4, 7, 'MEDIUM'),
        round(4, 4, pool(theme('faces')), 'changed', 4, 7, 'MEDIUM'),
        round(4, 4, pool(theme('sports')), 'moved', 4, 7, 'MEDIUM', 10),
        round(4, 5, pool(theme('animals')), 'swap', 5, 8, 'MEDIUM'),
        round(4, 5, pool(theme('nature')), 'added', 4, 8, 'MEDIUM', 14),
      ],
      seed: 21,
    },
  },
  {
    id: 'hard',
    label: 'Hard · 5 rounds',
    recipe: {
      ...clone(BASE),
      name: 'Hard · 5 rounds',
      badge: 'GENIUS LEVEL',
      title: 'IMPOSSIBLE MEMORY',
      subtitle: 'Only *1%* get all five',
      background: { ...clone(BASE.background), top: '#0f2d2a', bottom: '#03100e', glow: '#1b7a66' },
      colors: { ...clone(BASE.colors), accent: '#3dffb5', card: '#1b7a66' },
      rounds: [
        round(5, 5, pool(theme('faces')), 'missing', 3, 8, 'HARD', 16),
        round(5, 5, pool(theme('animals')), 'changed', 3, 8, 'HARD', 18),
        round(5, 6, pool(theme('sweets')), 'swap', 4, 9, 'HARD', 16),
        round(5, 6, pool(theme('vehicles')), 'moved', 3, 9, 'HARD', 16),
        round(5, 6, pool(theme('fruits')), 'added', 3, 10, 'HARD', 16),
      ],
      seed: 33,
    },
  },
  {
    id: 'cards',
    label: 'What was here? (cards)',
    recipe: {
      ...clone(BASE),
      name: 'What was here? (cards)',
      badge: 'CARD MEMORY',
      title: 'WHAT WAS HERE?',
      subtitle: 'The cards flip. Remember *where* everything is',
      background: { ...clone(BASE.background), top: '#3b1424', bottom: '#12040a', glow: '#b8345f' },
      colors: { ...clone(BASE.colors), accent: '#ffb3c8', card: '#e8343f' },
      rounds: [
        round(3, 2, pool(theme('animals')), 'which', 4, 6, 'WARM UP'),
        round(3, 3, pool(theme('fruits')), 'which', 5, 6, 'EASY'),
        round(4, 3, pool(theme('toys')), 'which', 5, 7, 'MEDIUM'),
        round(4, 4, pool(theme('vehicles')), 'which', 6, 8, 'HARD'),
      ],
      seed: 9,
    },
  },
  {
    id: 'letters',
    label: 'Letters & numbers',
    recipe: {
      ...clone(BASE),
      name: 'Letters & numbers',
      badge: 'BRAIN TEST',
      title: 'LETTER MEMORY',
      subtitle: 'Letters and numbers. *Blink* and you miss it',
      hide: 'blackout',
      background: { ...clone(BASE.background), top: '#f4f1e8', bottom: '#d9d2bf', glow: '#ffffff', tiles: true, tileColor: '#ffffff' },
      colors: { text: '#1d2b53', accent: '#e8343f', accent2: '#2a7fff', badge: '#e8343f', ring: '#e8343f', card: '#2a7fff' },
      rounds: [
        round(3, 3, pool(theme('letters'), '#1d2b53'), 'missing', 4, 6, 'WARM UP'),
        round(3, 3, pool(theme('numbers'), '#1d2b53'), 'changed', 4, 6, 'EASY'),
        round(4, 4, pool(theme('letters'), '#1d2b53'), 'swap', 5, 7, 'MEDIUM'),
        round(4, 4, pool(theme('numbers'), '#1d2b53'), 'moved', 4, 7, 'TRICKY', 10),
        round(4, 5, pool(theme('letters'), '#1d2b53'), 'missing', 4, 8, 'GENIUS'),
      ],
      seed: 6,
    },
  },
  {
    id: 'shapes',
    label: 'Shapes · colours',
    recipe: {
      ...clone(BASE),
      name: 'Shapes · colours',
      badge: 'COLOUR MEMORY',
      title: 'SHAPE MEMORY',
      subtitle: 'Remember the *shapes* and the ^colours^',
      rounds: [
        round(3, 3, shapes(), 'missing', 5, 6, 'EASY'),
        round(3, 3, shapes(), 'changed', 5, 6, 'EASY'),
        round(4, 4, shapes(), 'swap', 5, 7, 'MEDIUM'),
        round(4, 4, shapes(), 'added', 4, 7, 'MEDIUM', 11),
        round(4, 5, shapes(), 'changed', 4, 8, 'HARD'),
      ],
      seed: 14,
    },
  },
];

export const presetRecipe = (id: string): MemoryRecipe => clone((PRESETS.find((p) => p.id === id) ?? PRESETS[0]).recipe);

/** A new round for the "Add round" button: a bit harder than the last one. */
export function nextRound(r: MemoryRecipe): Round {
  const last = r.rounds[r.rounds.length - 1] ?? BASE.rounds[0];
  const grow = last.cols <= last.rows;
  const cols = grow ? Math.min(8, last.cols + 1) : last.cols;
  const rows = grow ? last.rows : Math.min(10, last.rows + 1);
  const count = last.count ? Math.min(cols * rows - 1, last.count + Math.max(1, (cols - last.cols) * last.rows + (rows - last.rows) * last.cols - 2)) : 0;
  return { ...clone(last), cols, rows, count, look: Math.max(1, last.look - 0.5), seconds: Math.min(30, last.seconds + 1) };
}

/** Split a list of things: by spaces if it has any ("cat dog sun"), else one emoji or letter each ("🍎🍌🍇"). */
export function splitThings(text: string): string[] {
  const t = text.trim();
  if (!t) return [];
  let parts: string[];
  if (/\s/.test(t)) parts = t.split(/\s+/);
  else {
    const Seg = (Intl as unknown as { Segmenter?: new (l?: string, o?: { granularity: string }) => { segment(s: string): Iterable<{ segment: string }> } }).Segmenter;
    parts = Seg ? [...new Seg(undefined, { granularity: 'grapheme' }).segment(t)].map((s) => s.segment) : Array.from(t);
  }
  // Each thing once, in the order typed.
  return [...new Set(parts.filter((p) => p && !/^[\uFE0F\u200D]+$/.test(p)))].slice(0, 60);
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

function normalizeRound(v: unknown): Round {
  const o = obj(v);
  const d = BASE.rounds[0];
  const p = obj(o.pool);
  const cols = Math.round(num(o.cols, 2, 8, d.cols));
  const rows = Math.round(num(o.rows, 2, 10, d.rows));
  const count = Math.round(num(o.count, 0, cols * rows, 0));
  return {
    cols,
    rows,
    count: count >= cols * rows ? 0 : count === 1 ? 2 : count,
    pool: { kind: oneOf(p.kind, ITEM_KINDS, d.pool.kind), text: str(p.text, d.pool.text, 400), color: color(p.color, d.pool.color) },
    change: oneOf(o.change, CHANGES, d.change),
    look: num(o.look, 1, 20, d.look),
    seconds: num(o.seconds, 2, 30, d.seconds),
    label: str(o.label, ''),
  };
}

/** Any JSON (pasted, saved or old) as a full, safe recipe: missing or wrong values take the defaults. */
export function normalizeRecipe(input: unknown): MemoryRecipe {
  const r = obj(input);
  const d = BASE;
  const bg = obj(r.background);
  const col = obj(r.colors);
  const tx = obj(r.texts);
  const ask = obj(tx.ask);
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
    hide: oneOf(r.hide, HIDES, 'flip'),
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
      card: color(col.card, d.colors.card),
    },
    texts: {
      intro: str(tx.intro, d.texts.intro),
      round: str(tx.round, d.texts.round),
      memorize: str(tx.memorize, d.texts.memorize),
      ask: Object.fromEntries(CHANGES.map((c) => [c, str(ask[c], d.texts.ask[c])])) as Record<Change, string>,
      hurry: str(tx.hurry, d.texts.hurry),
      answer: str(tx.answer, d.texts.answer),
      outro: str(tx.outro, d.texts.outro),
    },
    sound: { effects: bool(snd.effects, true), music: str(snd.music, ''), volume: num(snd.volume, 0, 1, 0.8) },
    seed: Math.round(num(r.seed, 1, 2 ** 31 - 1, 1)),
  };
}
