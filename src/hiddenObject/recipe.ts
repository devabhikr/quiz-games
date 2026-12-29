/**
 * Hidden Object: one recipe = one Reel.
 *
 * A Reel is a few rounds. Each round first shows the thing to find (a small
 * banana, a monkey, a letter, your own picture), then a busy picture full of
 * other things with the target hidden somewhere in it. The timer runs ("HURRY!"
 * near the end), then the camera zooms in on the target, circles it and names
 * its place on the grid ("C4") so viewers can comment.
 *
 * A new variant is a new recipe (plain JSON), never new code. Pictures are not
 * kept in the recipe: a round only says "picture 2" or "use my pictures", and
 * the page fills it with the files you picked.
 */
import { BACKGROUND_IDS } from '@/cupShuffle/recipe';

export { BACKGROUND_IDS };

/** What a thing is: an emoji, letter or word; a shape drawn in code; or one of your pictures. */
export const ITEM_KINDS = ['emoji', 'shape', 'picture'] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];

/** Shapes drawn in code (they look the same on every phone and computer). */
export const SHAPES = ['circle', 'square', 'triangle', 'star', 'heart', 'diamond', 'hexagon', 'arrow', 'drop', 'moon'] as const;
export type ShapeName = (typeof SHAPES)[number];

/** Bright colours the shapes are painted in. */
export const SHAPE_COLORS = ['#ff4d4d', '#ffb020', '#ffe14d', '#3ddc6b', '#35c3ff', '#2f6bff', '#a35cff', '#ff6bd6'] as const;

/** Ready lists of things for the busy picture (type your own too). */
export const THEMES: { id: string; name: string; text: string }[] = [
  { id: 'fruits', name: 'Fruits', text: '🍎🍇🍓🍉🍒🍍🥝🍑🥭🍐🥥🫐🍈🍏🥑🍊' },
  { id: 'animals', name: 'Animals', text: '🐶🐱🐭🐰🦊🐻🐼🐨🐯🦁🐮🐷🐸🐔🐧🐴🦄🐙🦉🐢' },
  { id: 'jungle', name: 'Jungle', text: '🌴🌿🍃🌳🦜🐍🦎🐊🐘🦒🦓🐆🦛🍂🌺🐛' },
  { id: 'vehicles', name: 'Vehicles', text: '🚕🚌🚓🚑🚒🚜🚲🛵🚀✈️🚁⛵🚂🚤🛻🚛' },
  { id: 'sweets', name: 'Sweets', text: '🍦🍩🍪🎂🍰🧁🍭🍬🍫🍿🥞🍮🍯🥧🍡🧇' },
  { id: 'sports', name: 'Sports', text: '⚽🏀🏈⚾🎾🏐🏉🎱🏓🏸🥊⛳🏒🥏🎳🏆' },
  { id: 'nature', name: 'Sky and nature', text: '🌞🌙🌈☁️⚡❄️🔥🌊🌸🌵🍄🌻🍀🌲🍁💧' },
  { id: 'toys', name: 'Toys', text: '🧸🪁🎈🎁🧩🎲🪀🛹🎮🥁🎨🎺🎯🎸🪅🧶' },
  { id: 'faces', name: 'Faces', text: '😀😂😍😎🤓😴😜🤩😇🥳😡😱🤠🥶🤡🥺' },
  { id: 'sea', name: 'Under the sea', text: '🐠🐟🐡🦈🐙🦑🦀🦞🐚🪸🐬🐳🦭🫧🐋🌊' },
  { id: 'letters', name: 'Letters', text: 'ABCDEFGHKLMNPRSTUWXYZ' },
  { id: 'numbers', name: 'Numbers', text: '0123456789' },
];

/** Things that look a bit like a target: mixed in when "Camouflage" is on, so it is harder to see. */
export const LOOKALIKES: Record<string, string> = {
  '🍌': '🌙🧀🌽🥨🍋🐤⭐🥐🌭',
  '🐵': '🙈🙉🙊🐒🦍🦧🐻🐶🐹🐨',
  '🐒': '🙈🙉🙊🐵🦍🦧🐻🐶🐹',
  '⭐': '🌟✨💫🌞🔆⚡🌼🧀',
  '🐸': '🐢🦎🍀🥦🥒🌿🐊🐍🍏🥬',
  '🚗': '🚕🚙🏎️🚓🚐🚘🛻',
  '🐱': '🐯🦁😺🐈🦊🐹🐻',
  '🐶': '🐕🐩🦊🐺🐻🐹🐰',
  '🍓': '🍒🍎🌶️🍅🌹🍉',
  '🐠': '🐟🐡🦐🐙🦀🐚',
  '🐧': '🐦🦅🐼🐳🦭🐥',
  '🎈': '🍒🍎🔴🎀🪀',
  '🦄': '🐴🐎🦓🐐🦌',
  '🍕': '🧀🥪🌮🥧🍰',
  Q: 'OCGDU0',
  O: 'QCGDU0',
  '8': 'B3609S',
  '5': 'S2Z6',
  W: 'MVNU',
  E: 'FBP',
  b: 'dpq6',
  '6': '9b8G',
};

/** The thing to find. For `picture`, `pic` is which of your pictures (0, 1, 2…). */
export interface Target {
  kind: ItemKind;
  /** For `emoji`: one emoji, letter, number or short word. */
  text: string;
  shape: ShapeName;
  /** Colour of a shape, or of a letter or number. */
  color: string;
  pic: number;
  /** Its name in the question: "FIND THE {name}!" ('' = no name, the picture says it). */
  name: string;
}

/** What fills the busy picture around the target. */
export interface Crowd {
  kind: ItemKind;
  /** For `emoji`: the things, written together (🍎🍇🍓) or with spaces between words (cat dog sun). */
  text: string;
  /** Colour of letters and numbers (emojis keep their own colours). */
  color: string;
  /** Things that look a bit like the target, mixed in when camouflage is on. */
  lookalikes: string;
}

export interface Round {
  target: Target;
  crowd: Crowd;
  /** How many things are in the busy picture (10 to 400). More = harder. */
  count: number;
  /** How many targets are hidden (1 to 5). */
  find: number;
  /** Size of the target next to the other things (0.4 to 1.4). Smaller = harder. */
  size: number;
  /** Things are turned at random up to this many degrees (0 to 180). */
  spin: number;
  /** Mix in look-alikes and the target's colours, so it blends in. */
  camo: boolean;
  /** Seconds the target is shown before the picture. */
  show: number;
  /** Seconds to find it. */
  seconds: number;
  /** Words on the round card under "ROUND 2" ('' = none), e.g. "EASY". */
  label: string;
}

export interface HiddenRecipe {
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
  /** 1 to 10 rounds. */
  rounds: Round[];
  /** The picture is split into this many columns and rows for the answer ("C4"). */
  grid: { cols: number; rows: number };
  /** Letters down the side and numbers on top, so viewers can comment "C4". */
  labels: boolean;
  /** Faint grid lines on the picture while viewers look (they always show at the answer). */
  gridLines: boolean;
  /** Size of all things (0.6 to 1.4). */
  itemSize: number;
  /** Things sway gently. */
  wiggle: boolean;
  /** Shrink-and-pop in "HURRY!" in the last 3 seconds. */
  hurry: boolean;
  /** How far the camera zooms in on the target at the answer (1.5 to 4). */
  zoom: number;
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
    /** Colour of the picture's own board (behind the things). */
    scene: string;
    /** Use your own busy picture as the board (things go on top of it, or none if "how many" is low). */
    scenePicture: boolean;
  };
  colors: { text: string; accent: string; accent2: string; badge: string; ring: string };
  texts: {
    /** Shown in the middle at the start. {n} = number of rounds. */
    intro: string;
    round: string;
    /** Above the target before the picture shows. {n} = how many. */
    show: string;
    /** The question while the timer runs. {name} = the target's name, {n} = how many. */
    find: string;
    /** The question when more than one is hidden. */
    findMany: string;
    hurry: string;
    answer: string;
    outro: string;
  };
  sound: { effects: boolean; /** './sounds/music/…' or '' */ music: string; volume: number };
  /** Same seed = everything in the same place. New seed = a new picture and new hiding places. */
  seed: number;
}

/** Up to this many of your own pictures per recipe (all rounds use them). */
export const MAX_PICTURES = 16;

const theme = (id: string) => THEMES.find((t) => t.id === id)!.text;
const emojiTarget = (text: string, name: string, color = '#ffffff'): Target => ({ kind: 'emoji', text, shape: 'star', color, pic: 0, name });
const shapeTarget = (shape: ShapeName, color: string, name: string): Target => ({ kind: 'shape', text: '', shape, color, pic: 0, name });
const crowd = (text: string, lookalikes = '', color = '#ffffff'): Crowd => ({ kind: 'emoji', text, color, lookalikes });
const shapeCrowd = (): Crowd => ({ kind: 'shape', text: '', color: '#ffffff', lookalikes: '' });

interface RoundOpts {
  find?: number;
  size?: number;
  spin?: number;
  camo?: boolean;
  show?: number;
}
function round(target: Target, c: Crowd, count: number, seconds: number, label: string, o: RoundOpts = {}): Round {
  return { target, crowd: c, count, find: o.find ?? 1, size: o.size ?? 1, spin: o.spin ?? 0, camo: o.camo ?? false, show: o.show ?? 2, seconds, label };
}

const BASE: HiddenRecipe = {
  version: 1,
  name: 'My hidden object',
  badge: 'EYE TEST',
  title: 'FIND IT!',
  subtitle: 'Can you find it *in time*?',
  handle: '',
  rounds: [round(emojiTarget('🍌', 'BANANA'), crowd(theme('fruits'), LOOKALIKES['🍌']), 40, 12, 'EASY')],
  grid: { cols: 4, rows: 4 },
  labels: true,
  gridLines: false,
  itemSize: 1,
  wiggle: false,
  hurry: true,
  zoom: 2.4,
  background: { top: '#1d4d2f', bottom: '#07170d', glow: '#3f9b5e', picture: false, style: '', dim: 0.35, scene: '#fff6dc', scenePicture: false },
  colors: { text: '#ffffff', accent: '#ffd23f', accent2: '#35e0ff', badge: '#ff3b5c', ring: '#ff2d55' },
  texts: {
    intro: '{n} ROUNDS. Only sharp eyes win!',
    round: 'ROUND',
    show: 'FIND THIS',
    find: 'FIND THE {name}!',
    findMany: 'FIND ALL {n}!',
    hurry: 'HURRY!',
    answer: 'FOUND IT!',
    outro: 'How many did you find? Comment your score!',
  },
  sound: { effects: true, music: '', volume: 0.8 },
  seed: 1,
};

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

/** Ready recipes. Pick one, change the words, colours or pictures, export. */
export const PRESETS: { id: string; label: string; recipe: HiddenRecipe }[] = [
  {
    id: 'easy',
    label: 'Easy · 4 rounds',
    recipe: {
      ...clone(BASE),
      name: 'Easy · 4 rounds',
      badge: 'FOR KIDS',
      title: 'FIND THE BANANA',
      subtitle: 'Can you find it *before time runs out*?',
      rounds: [
        round(emojiTarget('🍌', 'BANANA'), crowd(theme('fruits')), 30, 10, 'EASY', { size: 1 }),
        round(emojiTarget('🐵', 'MONKEY'), crowd(theme('animals')), 36, 10, 'EASY', { size: 1 }),
        round(emojiTarget('⭐', 'STAR'), crowd(theme('nature')), 42, 10, 'EASY', { size: 0.95 }),
        round(emojiTarget('🚗', 'CAR'), crowd(theme('vehicles')), 48, 11, 'EASY', { size: 0.95 }),
      ],
      seed: 3,
    },
  },
  {
    id: 'medium',
    label: 'Medium · 4 rounds',
    recipe: {
      ...clone(BASE),
      name: 'Medium · 4 rounds',
      badge: 'LEVEL 2',
      title: 'FIND THE MONKEY',
      subtitle: 'Only *sharp eyes* find it in 12 seconds',
      background: { ...clone(BASE.background), top: '#2a1747', bottom: '#0d0618', glow: '#6b34b8', scene: '#fdf0ff' },
      colors: { ...clone(BASE.colors), accent: '#c79bff' },
      rounds: [
        round(emojiTarget('🐵', 'MONKEY'), crowd(theme('jungle')), 80, 12, 'MEDIUM', { size: 0.85, spin: 25 }),
        round(emojiTarget('🍌', 'BANANA'), crowd(theme('sweets')), 90, 12, 'MEDIUM', { size: 0.8, spin: 30 }),
        round(emojiTarget('🐠', 'FISH'), crowd(theme('sea')), 100, 13, 'MEDIUM', { size: 0.8, spin: 30 }),
        round(emojiTarget('🎈', 'BALLOON'), crowd(theme('toys')), 110, 14, 'MEDIUM', { size: 0.75, spin: 35 }),
      ],
      seed: 12,
    },
  },
  {
    id: 'hard',
    label: 'Hard · 4 rounds',
    recipe: {
      ...clone(BASE),
      name: 'Hard · 4 rounds',
      badge: 'GENIUS LEVEL',
      title: 'IMPOSSIBLE TO FIND',
      subtitle: 'Only *1%* find all four',
      grid: { cols: 5, rows: 5 },
      background: { ...clone(BASE.background), top: '#3b1424', bottom: '#12040a', glow: '#b8345f', scene: '#fff4e8' },
      colors: { ...clone(BASE.colors), accent: '#ffb3c8' },
      rounds: [
        round(emojiTarget('🍌', 'BANANA'), crowd(theme('fruits'), LOOKALIKES['🍌']), 170, 15, 'HARD', { size: 0.65, spin: 90, camo: true }),
        round(emojiTarget('🐵', 'MONKEY'), crowd(theme('animals'), LOOKALIKES['🐵']), 190, 16, 'HARD', { size: 0.6, spin: 90, camo: true }),
        round(emojiTarget('🐸', 'FROG'), crowd(theme('jungle'), LOOKALIKES['🐸']), 210, 18, 'HARD', { size: 0.6, spin: 120, camo: true }),
        round(emojiTarget('⭐', 'STAR'), crowd(theme('nature'), LOOKALIKES['⭐']), 230, 20, 'GENIUS', { size: 0.55, spin: 180, camo: true }),
      ],
      seed: 27,
    },
  },
  {
    id: 'three',
    label: 'Find all 3',
    recipe: {
      ...clone(BASE),
      name: 'Find all 3',
      badge: 'TRIPLE HUNT',
      title: 'FIND ALL 3',
      subtitle: 'Three are hiding. Find *every one*!',
      background: { ...clone(BASE.background), top: '#123a5c', bottom: '#050f1a', glow: '#2f7fb8', scene: '#eef8ff' },
      colors: { ...clone(BASE.colors), accent: '#7fdcff' },
      rounds: [
        round(emojiTarget('🐵', 'MONKEYS'), crowd(theme('animals')), 70, 14, 'WARM UP', { find: 3, size: 0.9, spin: 20 }),
        round(emojiTarget('🍌', 'BANANAS'), crowd(theme('fruits'), LOOKALIKES['🍌']), 100, 16, 'MEDIUM', { find: 3, size: 0.8, spin: 40 }),
        round(emojiTarget('🐧', 'PENGUINS'), crowd(theme('sea'), LOOKALIKES['🐧']), 130, 18, 'HARD', { find: 3, size: 0.7, spin: 60, camo: true }),
      ],
      seed: 8,
    },
  },
  {
    id: 'camo',
    label: 'Camouflage',
    recipe: {
      ...clone(BASE),
      name: 'Camouflage',
      badge: 'CAMOUFLAGE',
      title: 'HIDDEN IN PLAIN SIGHT',
      subtitle: 'Same *colours*, same ^shapes^. Can you see it?',
      background: { ...clone(BASE.background), top: '#2b3b12', bottom: '#0b1203', glow: '#7a9b2f', scene: '#f3f7e4' },
      colors: { ...clone(BASE.colors), accent: '#d6ff5c' },
      rounds: [
        round(emojiTarget('🐸', 'FROG'), crowd('🍀🥦🥒🌿🍏🥬🌲🌵🍃', LOOKALIKES['🐸']), 90, 13, 'GREEN', { size: 0.8, spin: 40, camo: true }),
        round(shapeTarget('star', '#ffe14d', 'YELLOW STAR'), shapeCrowd(), 110, 13, 'SHAPES', { size: 0.85, spin: 30, camo: true }),
        round(emojiTarget('🐱', 'CAT'), crowd('🦁🐯🦊🐹🐻🐶🐰', LOOKALIKES['🐱']), 120, 14, 'TRICKY', { size: 0.75, spin: 60, camo: true }),
        round(shapeTarget('heart', '#ff4d4d', 'RED HEART'), shapeCrowd(), 140, 15, 'GENIUS', { size: 0.7, spin: 90, camo: true }),
      ],
      seed: 15,
    },
  },
  {
    id: 'letters',
    label: 'Letters & numbers',
    recipe: {
      ...clone(BASE),
      name: 'Letters & numbers',
      badge: 'BRAIN TEST',
      title: 'FIND THE HIDDEN LETTER',
      subtitle: 'Letters and numbers. *Look closely*',
      gridLines: false,
      background: { ...clone(BASE.background), top: '#f4f1e8', bottom: '#d9d2bf', glow: '#ffffff', scene: '#ffffff' },
      colors: { text: '#1d2b53', accent: '#e8343f', accent2: '#2a7fff', badge: '#e8343f', ring: '#e8343f' },
      rounds: [
        round(emojiTarget('Q', 'Q', '#1d2b53'), crowd('OCGD0', '', '#1d2b53'), 80, 12, 'WARM UP', { size: 0.9 }),
        round(emojiTarget('8', '8', '#1d2b53'), crowd('B3609S', '', '#1d2b53'), 110, 13, 'EASY', { size: 0.85 }),
        round(emojiTarget('W', 'W', '#1d2b53'), crowd('MVNU', '', '#1d2b53'), 140, 14, 'MEDIUM', { size: 0.8, spin: 20 }),
        round(emojiTarget('5', '5', '#1d2b53'), crowd('S2Z6', '', '#1d2b53'), 170, 15, 'GENIUS', { size: 0.75, spin: 30 }),
      ],
      seed: 5,
    },
  },
];

export const presetRecipe = (id: string): HiddenRecipe => clone((PRESETS.find((p) => p.id === id) ?? PRESETS[0]).recipe);

/** A new round for the "Add round" button: a bit harder than the last one. */
export function nextRound(r: HiddenRecipe): Round {
  const last = r.rounds[r.rounds.length - 1] ?? BASE.rounds[0];
  return {
    ...clone(last),
    count: Math.min(400, Math.round(last.count * 1.2 + 10)),
    size: Math.max(0.4, Math.round((last.size - 0.05) * 100) / 100),
    spin: Math.min(180, last.spin + 15),
    seconds: Math.min(40, last.seconds + 1),
  };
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

/** The first emoji, letter or word of a typed target. */
export function firstThing(text: string): string {
  return splitThings(text)[0] ?? '';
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
  const tg = obj(o.target);
  const cr = obj(o.crowd);
  return {
    target: {
      kind: oneOf(tg.kind, ITEM_KINDS, d.target.kind),
      text: str(tg.text, d.target.text, 40),
      shape: oneOf(tg.shape, SHAPES, d.target.shape),
      color: color(tg.color, d.target.color),
      pic: Math.round(num(tg.pic, 0, MAX_PICTURES - 1, 0)),
      name: str(tg.name, d.target.name, 40),
    },
    crowd: {
      kind: oneOf(cr.kind, ITEM_KINDS, d.crowd.kind),
      text: str(cr.text, d.crowd.text, 400),
      color: color(cr.color, d.crowd.color),
      lookalikes: str(cr.lookalikes, '', 200),
    },
    count: Math.round(num(o.count, 10, 400, d.count)),
    find: Math.round(num(o.find, 1, 5, 1)),
    size: num(o.size, 0.4, 1.4, 1),
    spin: Math.round(num(o.spin, 0, 180, 0)),
    camo: bool(o.camo, false),
    show: num(o.show, 1, 5, 2),
    seconds: num(o.seconds, 3, 40, d.seconds),
    label: str(o.label, ''),
  };
}

/** Any JSON (pasted, saved or old) as a full, safe recipe: missing or wrong values take the defaults. */
export function normalizeRecipe(input: unknown): HiddenRecipe {
  const r = obj(input);
  const d = BASE;
  const bg = obj(r.background);
  const col = obj(r.colors);
  const tx = obj(r.texts);
  const snd = obj(r.sound);
  const gr = obj(r.grid);
  const rounds = (Array.isArray(r.rounds) ? r.rounds : d.rounds).slice(0, 10).map(normalizeRound);
  return {
    version: 1,
    name: str(r.name, d.name),
    badge: str(r.badge, d.badge),
    title: str(r.title, d.title),
    subtitle: str(r.subtitle, d.subtitle),
    handle: str(r.handle, d.handle),
    rounds: rounds.length ? rounds : clone(d.rounds),
    grid: { cols: Math.round(num(gr.cols, 2, 8, d.grid.cols)), rows: Math.round(num(gr.rows, 2, 8, d.grid.rows)) },
    labels: bool(r.labels, true),
    gridLines: bool(r.gridLines, false),
    itemSize: num(r.itemSize, 0.6, 1.4, 1),
    wiggle: bool(r.wiggle, false),
    hurry: bool(r.hurry, true),
    zoom: num(r.zoom, 1.5, 4, d.zoom),
    background: {
      top: color(bg.top, d.background.top),
      bottom: color(bg.bottom, d.background.bottom),
      glow: color(bg.glow, d.background.glow),
      picture: bool(bg.picture, false),
      style: oneOf(bg.style, BACKGROUND_IDS, ''),
      dim: num(bg.dim, 0, 0.8, 0.35),
      scene: color(bg.scene, d.background.scene),
      scenePicture: bool(bg.scenePicture, false),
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
      show: str(tx.show, d.texts.show),
      find: str(tx.find, d.texts.find),
      findMany: str(tx.findMany, d.texts.findMany),
      hurry: str(tx.hurry, d.texts.hurry),
      answer: str(tx.answer, d.texts.answer),
      outro: str(tx.outro, d.texts.outro),
    },
    sound: { effects: bool(snd.effects, true), music: str(snd.music, ''), volume: num(snd.volume, 0, 1, 0.8) },
    seed: Math.round(num(r.seed, 1, 2 ** 31 - 1, 1)),
  };
}
