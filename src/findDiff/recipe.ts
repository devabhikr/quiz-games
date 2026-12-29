/**
 * Find the Difference: one recipe = one Reel.
 *
 * A Reel is a few rounds. Each round shows two pictures (one above the other,
 * or side by side). The second picture has a few changes: something missing,
 * a new colour, bigger or smaller, moved, turned, swapped for something else,
 * or one thing extra. The timer runs while viewers look, then a circle
 * appears on each change, one by one, with a count ("2/3").
 *
 * The pictures are made by code from the round's settings and the seed (a
 * scene of emojis, coloured shapes or your own PNG/GIF pictures), or you add
 * one picture of your own and the code makes the changed copy. A new variant
 * is a new recipe (plain JSON), never new code. Pictures are not kept in the
 * recipe: a round only says "use my pictures", and the page fills it with the
 * files you picked.
 */
import { BACKGROUND_IDS } from '@/cupShuffle/recipe';

export { BACKGROUND_IDS };

/** What a round's picture is made of. */
export const SCENES = ['emoji', 'shapes', 'picture'] as const;
export type SceneKind = (typeof SCENES)[number];

export const SCENE_INFO: Record<SceneKind, { label: string; about: string }> = {
  emoji: { label: 'Emoji scene', about: 'A little world of emojis (or your own PNG/GIF pictures) on a themed background.' },
  shapes: { label: 'Coloured shapes', about: 'Circles, squares, stars and hearts in bright colours. Good for little kids.' },
  picture: { label: 'My picture', about: 'One picture of your own. The code makes the changed copy (colour, missing, flipped, bigger, extra sticker).' },
};

/** The kinds of change. */
export const KINDS = ['missing', 'color', 'size', 'moved', 'flip', 'swap', 'extra'] as const;
export type ChangeKind = (typeof KINDS)[number];

export const KIND_INFO: Record<ChangeKind, { label: string; short: string }> = {
  missing: { label: 'Something missing', short: 'missing' },
  color: { label: 'A new colour', short: 'colour' },
  size: { label: 'Bigger or smaller', short: 'size' },
  moved: { label: 'Moved', short: 'moved' },
  flip: { label: 'Turned or flipped', short: 'flipped' },
  swap: { label: 'Swapped for something else', short: 'swapped' },
  extra: { label: 'One thing extra', short: 'extra' },
};

/** Changes the code can make on your own picture. */
export const PICTURE_KINDS: readonly ChangeKind[] = ['missing', 'color', 'size', 'flip', 'extra'];

/** Where the two pictures sit. */
export const LAYOUTS = ['stack', 'side'] as const;
export type Layout = (typeof LAYOUTS)[number];
export const LAYOUT_INFO: Record<Layout, string> = {
  stack: 'One above the other (best for Reels)',
  side: 'Side by side (tall pictures)',
};

/** Ready worlds for the emoji scene. */
export const THEMES = ['jungle', 'farm', 'sea', 'space', 'park', 'food', 'toys'] as const;
export type Theme = (typeof THEMES)[number];

export const THEME_INFO: Record<Theme, { name: string; things: string; extras: string }> = {
  jungle: { name: 'Jungle', things: '🐵🍌🌴🦜🐘🦁🐍🦒🌿🐒🥥🦋', extras: '🍍🐸🌺🐞' },
  farm: { name: 'Farm', things: '🐮🐷🐔🐴🐑🌻🌳🚜🐣🐐🥕🐶', extras: '🐰🍎🐝🌼' },
  sea: { name: 'Sea', things: '🐙🐠🦀🐢🐬🐳🐚🦑🐡🪸🦈🐟', extras: '⭐🦞🫧🐋' },
  space: { name: 'Space', things: '🚀🪐🌙⭐👽🛸☄️🌍🛰️🌟👨‍🚀🔭', extras: '🌞💫🌎🪨' },
  park: { name: 'Park', things: '🌳🌷🌼🐦🦋🚲⚽🎈🐶🪁🐿️🌻', extras: '🍦🐞🌺🧺' },
  food: { name: 'Food', things: '🍎🍌🍇🍓🍕🍩🧁🍪🥕🍉🍔🧀', extras: '🍒🥨🍋🍭' },
  toys: { name: 'Toys', things: '🧸🚗🎲🪀🎈🪁⚽🧩🎁🤖🦖🚂', extras: '🪅🎨🛼🏀' },
};

/** Colours and shapes for the shapes scene. */
export const SHAPES = ['circle', 'square', 'triangle', 'star', 'heart', 'diamond'] as const;
export type Shape = (typeof SHAPES)[number];
export const SHAPE_COLORS = ['#ff4d4d', '#35a7ff', '#ffd23f', '#3ddc6b', '#c77dff', '#ff8a3d', '#ff66b3'] as const;

export interface Round {
  scene: SceneKind;
  /** World for the emoji scene. */
  theme: Theme;
  /** Your own emojis or letters for the scene ('' = the theme's). */
  things: string;
  /** How many things in the scene (4 to 24). */
  items: number;
  /** How many changes (1 to 7). */
  changes: number;
  /** Which kinds of change can be picked (none ticked = all). */
  kinds: ChangeKind[];
  /** How hard the changes are to see (1 = very clear, 10 = tiny). */
  subtle: number;
  /** Use your item pictures (My pictures) in place of emojis. */
  myPictures: boolean;
  /** Which of your scene pictures (0 to 5) a "My picture" round uses. */
  picture: number;
  /** Seconds to look. */
  seconds: number;
  /** Words on the round card under "ROUND 2" ('' = none), e.g. "EASY". */
  label: string;
}

export interface DiffRecipe {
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
  layout: Layout;
  /** Colour of the frame around each picture. */
  frame: string;
  /** Circles on both pictures (off = only on the changed one). */
  circleBoth: boolean;
  /** After the circles, the changed picture flicks back and forth so you see each change. */
  blink: boolean;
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
  };
  colors: { text: string; accent: string; accent2: string; badge: string; ring: string };
  texts: {
    /** Shown in the middle at the start. {n} = number of rounds. */
    intro: string;
    round: string;
    /** The question while the timer runs. {n} = number of changes. */
    ask: string;
    hurry: string;
    /** While the circles appear. {k} = found so far, {n} = all. */
    found: string;
    /** When every change is circled. {n} = number of changes. */
    answer: string;
    outro: string;
  };
  sound: { effects: boolean; /** './sounds/music/…' or '' */ music: string; volume: number };
  /** Same seed = same scenes and changes. New seed = new ones. */
  seed: number;
}

/** Your pictures: up to 8 things for scenes and 6 whole pictures. */
export const MAX_ITEMS = 8;
export const MAX_SCENES = 6;

function round(scene: SceneKind, theme: Theme, items: number, changes: number, subtle: number, seconds: number, label: string, extra: Partial<Round> = {}): Round {
  return { scene, theme, things: '', items, changes, kinds: [], subtle, myPictures: false, picture: 0, seconds, label, ...extra };
}

const BASE: DiffRecipe = {
  version: 1,
  name: 'My find the difference',
  badge: 'BRAIN GAME',
  title: 'FIND THE DIFFERENCE',
  subtitle: 'Spot *3 changes* before time runs out',
  handle: '',
  rounds: [round('emoji', 'jungle', 9, 3, 2, 12, 'EASY')],
  layout: 'stack',
  frame: '#ffffff',
  circleBoth: true,
  blink: true,
  hurry: true,
  background: { top: '#1f4d3a', bottom: '#0a1a13', glow: '#2fa36b', picture: false, style: '', dim: 0.35 },
  colors: { text: '#ffffff', accent: '#ffd23f', accent2: '#35e0ff', badge: '#ff3b5c', ring: '#ff2e63' },
  texts: {
    intro: '{n} ROUNDS. Can you spot every change?',
    round: 'ROUND',
    ask: 'FIND {n} DIFFERENCES',
    hurry: 'HURRY!',
    found: 'FOUND {k}/{n}',
    answer: 'ALL {n} FOUND!',
    outro: 'How many did you spot? Comment your score!',
  },
  sound: { effects: true, music: '', volume: 0.8 },
  seed: 1,
};

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

/** Ready recipes. Pick one, change the words, colours or pictures, export. */
export const PRESETS: { id: string; label: string; recipe: DiffRecipe }[] = [
  {
    id: 'easy',
    label: 'Easy · 3 changes',
    recipe: {
      ...clone(BASE),
      name: 'Easy · 3 changes',
      badge: 'FOR KIDS',
      rounds: [
        round('emoji', 'jungle', 8, 3, 1, 12, 'EASY', { kinds: ['missing', 'color', 'extra', 'size'] }),
        round('emoji', 'farm', 9, 3, 2, 12, 'EASY', { kinds: ['missing', 'color', 'extra', 'swap'] }),
        round('shapes', 'toys', 9, 3, 2, 12, 'EASY', { kinds: ['missing', 'color', 'size', 'extra'] }),
        round('emoji', 'sea', 10, 3, 2, 12, 'EASY'),
      ],
      seed: 4,
    },
  },
  {
    id: 'medium',
    label: 'Medium · 3 changes',
    recipe: {
      ...clone(BASE),
      name: 'Medium · 3 changes',
      badge: 'LEVEL 2',
      subtitle: 'Look *closely*, the changes are small',
      background: { ...clone(BASE.background), top: '#2a1747', bottom: '#0d0618', glow: '#6b34b8' },
      colors: { ...clone(BASE.colors), accent: '#c79bff' },
      rounds: [
        round('emoji', 'park', 13, 3, 5, 14, 'MEDIUM'),
        round('emoji', 'food', 14, 3, 5, 14, 'MEDIUM'),
        round('emoji', 'space', 14, 3, 6, 15, 'MEDIUM'),
        round('emoji', 'toys', 15, 3, 6, 15, 'MEDIUM'),
      ],
      seed: 17,
    },
  },
  {
    id: 'hard',
    label: 'Hard · 5 changes',
    recipe: {
      ...clone(BASE),
      name: 'Hard · 5 changes',
      badge: 'GENIUS LEVEL',
      title: 'ONLY 1% FIND ALL',
      subtitle: '*5 tiny changes* in every round',
      background: { ...clone(BASE.background), top: '#3b1424', bottom: '#12040a', glow: '#b8345f' },
      colors: { ...clone(BASE.colors), accent: '#ffb3c8', ring: '#3dff7a' },
      rounds: [
        round('emoji', 'jungle', 18, 5, 8, 20, 'HARD'),
        round('emoji', 'sea', 20, 5, 8, 20, 'HARD'),
        round('emoji', 'food', 22, 5, 9, 22, 'HARD'),
      ],
      seed: 29,
    },
  },
  {
    id: 'five',
    label: 'Five changes · fun',
    recipe: {
      ...clone(BASE),
      name: 'Five changes · fun',
      badge: 'CAN YOU DO IT?',
      title: 'SPOT 5 CHANGES',
      subtitle: 'Comment how many you *found*',
      background: { ...clone(BASE.background), top: '#18324f', bottom: '#07111d', glow: '#2f7fb8' },
      rounds: [
        round('emoji', 'farm', 12, 5, 3, 18, '5 CHANGES'),
        round('emoji', 'park', 13, 5, 4, 18, '5 CHANGES'),
        round('emoji', 'toys', 14, 5, 4, 18, '5 CHANGES'),
      ],
      seed: 9,
    },
  },
  {
    id: 'shapes',
    label: 'Shapes · little kids',
    recipe: {
      ...clone(BASE),
      name: 'Shapes · little kids',
      badge: 'FOR LITTLE KIDS',
      title: 'WHAT CHANGED?',
      subtitle: 'Find *3* differences',
      background: { ...clone(BASE.background), top: '#ff9a3d', bottom: '#c2185b', glow: '#ffd23f' },
      colors: { ...clone(BASE.colors), accent: '#fff36b', ring: '#2e6bff' },
      rounds: [
        round('shapes', 'toys', 7, 3, 1, 10, 'EASY', { kinds: ['missing', 'color', 'extra'] }),
        round('shapes', 'toys', 9, 3, 2, 11, 'EASY', { kinds: ['missing', 'color', 'size', 'swap'] }),
        round('shapes', 'toys', 11, 3, 3, 12, 'MEDIUM'),
      ],
      seed: 6,
    },
  },
  {
    id: 'picture',
    label: 'My picture',
    recipe: {
      ...clone(BASE),
      name: 'My picture',
      badge: 'SPOT IT',
      title: 'SPOT THE CHANGES',
      subtitle: 'What changed in *this* picture?',
      rounds: [
        round('picture', 'jungle', 10, 3, 3, 15, '', { picture: 0 }),
        round('picture', 'jungle', 10, 4, 4, 18, '', { picture: 1 }),
      ],
      seed: 3,
    },
  },
  {
    id: 'side',
    label: 'Side by side · space',
    recipe: {
      ...clone(BASE),
      name: 'Side by side · space',
      badge: 'SPACE MISSION',
      title: 'SPOT THE CHANGES',
      subtitle: 'Left or right, *what changed*?',
      layout: 'side',
      background: { ...clone(BASE.background), top: '#0b0b24', bottom: '#020208', glow: '#3b2a8f' },
      colors: { ...clone(BASE.colors), accent: '#ff5ce1', accent2: '#35e0ff', ring: '#35e0ff' },
      rounds: [
        round('emoji', 'space', 9, 3, 3, 14, 'EASY'),
        round('emoji', 'sea', 11, 3, 5, 15, 'MEDIUM'),
        round('emoji', 'jungle', 12, 4, 6, 16, 'HARD'),
      ],
      seed: 21,
    },
  },
];

export const presetRecipe = (id: string): DiffRecipe => clone((PRESETS.find((p) => p.id === id) ?? PRESETS[0]).recipe);

/** A new round for the "Add round" button: a bit harder than the last one. */
export function nextRound(r: DiffRecipe): Round {
  const last = r.rounds[r.rounds.length - 1] ?? BASE.rounds[0];
  return {
    ...clone(last),
    items: Math.min(24, last.items + 2),
    subtle: Math.min(10, last.subtle + 1),
    changes: last.subtle >= 6 && last.changes < 7 ? last.changes + 1 : last.changes,
    seconds: Math.min(40, last.seconds + 1),
  };
}

/** Split a list of things: by spaces if it has any ("cat dog sun"), else one emoji or letter each ("🐵🐶🐱"). Repeats are kept. */
export function splitThings(text: string): string[] {
  const t = text.trim();
  if (!t) return [];
  let parts: string[];
  if (/\s/.test(t)) parts = t.split(/\s+/);
  else {
    const Seg = (Intl as unknown as { Segmenter?: new (l?: string, o?: { granularity: string }) => { segment(s: string): Iterable<{ segment: string }> } }).Segmenter;
    parts = Seg ? [...new Seg(undefined, { granularity: 'grapheme' }).segment(t)].map((s) => s.segment) : Array.from(t);
  }
  return parts.filter((p) => p && !/^[\uFE0F\u200D]+$/.test(p)).slice(0, 40);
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
  const kinds = Array.isArray(o.kinds) ? [...new Set(o.kinds as unknown[])].filter((k): k is ChangeKind => KINDS.includes(k as ChangeKind)) : [];
  return {
    scene: oneOf(o.scene, SCENES, d.scene),
    theme: oneOf(o.theme, THEMES, d.theme),
    things: str(o.things, '', 200),
    items: Math.round(num(o.items, 4, 24, d.items)),
    changes: Math.round(num(o.changes, 1, 7, d.changes)),
    kinds,
    subtle: Math.round(num(o.subtle, 1, 10, d.subtle)),
    myPictures: bool(o.myPictures, false),
    picture: Math.round(num(o.picture, 0, MAX_SCENES - 1, 0)),
    seconds: num(o.seconds, 3, 40, d.seconds),
    label: str(o.label, ''),
  };
}

/** Any JSON (pasted, saved or old) as a full, safe recipe: missing or wrong values take the defaults. */
export function normalizeRecipe(input: unknown): DiffRecipe {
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
    layout: oneOf(r.layout, LAYOUTS, d.layout),
    frame: color(r.frame, d.frame),
    circleBoth: bool(r.circleBoth, true),
    blink: bool(r.blink, true),
    hurry: bool(r.hurry, true),
    background: {
      top: color(bg.top, d.background.top),
      bottom: color(bg.bottom, d.background.bottom),
      glow: color(bg.glow, d.background.glow),
      picture: bool(bg.picture, false),
      style: oneOf(bg.style, BACKGROUND_IDS, ''),
      dim: num(bg.dim, 0, 0.8, 0.35),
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
      ask: str(tx.ask, d.texts.ask),
      hurry: str(tx.hurry, d.texts.hurry),
      found: str(tx.found, d.texts.found),
      answer: str(tx.answer, d.texts.answer),
      outro: str(tx.outro, d.texts.outro),
    },
    sound: { effects: bool(snd.effects, true), music: str(snd.music, ''), volume: num(snd.volume, 0, 1, 0.8) },
    seed: Math.round(num(r.seed, 1, 2 ** 31 - 1, 1)),
  };
}
