/**
 * Which Path: one recipe = one Reel.
 *
 * A Reel is a few rounds. Each round shows a few characters at the top
 * (emojis, letters or your own pictures), tangled lines, pipes or ropes, and
 * at the bottom one prize and some traps. The timer runs while viewers pick,
 * then every path is traced and only one reaches the prize.
 *
 * The paths are made by code from the round's settings and the seed, so a
 * new variant is a new recipe (plain JSON), never new code. Pictures are not
 * kept in the recipe: a round only says "use my pictures", and the page fills
 * it with the files you picked.
 */
import { BACKGROUND_IDS } from '@/cupShuffle/recipe';

export { BACKGROUND_IDS };

/** How the paths look. */
export const STYLES = ['line', 'pipe', 'rope', 'neon'] as const;
export type PathStyle = (typeof STYLES)[number];

export const STYLE_INFO: Record<PathStyle, { label: string; about: string }> = {
  line: { label: 'Lines', about: 'Marker lines with a dark edge, so you can see which one goes over.' },
  pipe: { label: 'Pipes', about: 'Round shiny pipes with a cap at each end.' },
  rope: { label: 'Ropes', about: 'Twisted ropes.' },
  neon: { label: 'Neon', about: 'Glowing neon tubes (best on a dark background).' },
};

/** How the answer is shown when the timer ends. */
export const REVEALS = ['together', 'oneByOne', 'answer'] as const;
export type Reveal = (typeof REVEALS)[number];

export const REVEAL_INFO: Record<Reveal, string> = {
  together: 'Every path is traced at the same time',
  oneByOne: 'Wrong paths first, one by one, the right one last',
  answer: 'Only the right path is traced',
};

/** A colour for each start (used for the trace, and for the lines when "each path its own colour" is on). */
export const PATH_COLORS = ['#ff4d4d', '#35c3ff', '#ffd23f', '#3ddc6b', '#c77dff', '#ff8a3d'] as const;

/** Ready sets of characters, prizes and traps (type your own too). */
export const STARTER_SETS: { id: string; name: string; text: string }[] = [
  { id: 'animals', name: 'Animals', text: '🐵🐶🐱🐰🐸🐼' },
  { id: 'monkeys', name: 'Monkeys', text: '🐵🙈🙉🙊🐒🦍' },
  { id: 'farm', name: 'Farm', text: '🐮🐷🐔🐴🐑🐐' },
  { id: 'sea', name: 'Sea', text: '🐙🐠🦀🐢🐬🦈' },
  { id: 'vehicles', name: 'Vehicles', text: '🚗🚌🚒🚜🚓🛵' },
  { id: 'faces', name: 'Faces', text: '😀😎🤓🥳🤠😴' },
  { id: 'letters', name: 'Letters', text: 'ABCDEF' },
  { id: 'numbers', name: 'Numbers', text: '123456' },
];
export const PRIZES = ['🍌', '🏆', '🎁', '🍦', '🦴', '🧀', '💎', '🍕', '⭐', '🏠'];
export const TRAP_SETS: { id: string; name: string; text: string }[] = [
  { id: 'danger', name: 'Bombs and bugs', text: '💣🕷️🦂🌵🔥' },
  { id: 'silly', name: 'Silly', text: '💩🧦🥦🪨🧅' },
  { id: 'monsters', name: 'Monsters', text: '👻👹🧟🦖🐊' },
  { id: 'empty', name: 'Empty boxes', text: '❌❌❌❌❌' },
];

export interface Round {
  /** How many characters at the top (2 to 6). Each has its own path and its own end. */
  starts: number;
  /** How tangled the paths are (1 to 10): how many times each path wanders across. */
  twist: number;
  /** Loops in each path (0 to 3). */
  loops: number;
  style: PathStyle;
  /** Line thickness (0.5 to 1.6). */
  thickness: number;
  /** Each path in its own colour (easier) instead of all the same colour. */
  colorful: boolean;
  /** Colour of this round's paths ('' = the video's line colour). */
  color: string;
  /** The characters at the top: emojis or letters written together (🐵🐶🐱), or words with spaces. */
  starters: string;
  /** The prize at the end of the right path. */
  prize: string;
  /** What the other paths lead to. */
  traps: string;
  /** Use your pictures (My pictures) for the characters, the prize and the traps where you added them. */
  myPictures: boolean;
  /** Seconds to answer. */
  seconds: number;
  /** Words on the round card under "ROUND 2" ('' = none), e.g. "EASY". */
  label: string;
}

export interface PathRecipe {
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
  reveal: Reveal;
  /** Colour of the lines (when not each in its own colour). */
  lineColor: string;
  /** Size of the characters, prize and traps (0.6 to 1.3). */
  itemSize: number;
  /** Characters bob gently while viewers think. */
  wiggle: boolean;
  /** A letter under each character, so viewers can comment "B". */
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
  };
  colors: { text: string; accent: string; accent2: string; badge: string; ring: string };
  texts: {
    /** Shown in the middle at the start. {n} = number of rounds. */
    intro: string;
    round: string;
    /** The question while the timer runs. {prize} = the prize. */
    ask: string;
    hurry: string;
    answer: string;
    outro: string;
  };
  sound: { effects: boolean; /** './sounds/music/…' or '' */ music: string; volume: number };
  /** Same seed = same paths. New seed = new paths and a new winner. */
  seed: number;
}

/** Your pictures: up to 6 characters, one prize, one trap. */
export const MAX_STARTS = 6;

function round(starts: number, twist: number, loops: number, style: PathStyle, seconds: number, label: string, starters: string, prize: string, traps: string, extra: Partial<Round> = {}): Round {
  return { starts, twist, loops, style, thickness: 1, colorful: false, color: '', starters, prize, traps, myPictures: false, seconds, label, ...extra };
}
const set = (id: string) => STARTER_SETS.find((s) => s.id === id)!.text;
const traps = (id: string) => TRAP_SETS.find((s) => s.id === id)!.text;

const BASE: PathRecipe = {
  version: 1,
  name: 'My which path',
  badge: 'BRAIN GAME',
  title: 'WHICH PATH?',
  subtitle: 'Follow the lines with your *eyes* only',
  handle: '',
  rounds: [round(3, 2, 0, 'line', 8, 'EASY', set('monkeys'), '🍌', traps('danger'))],
  reveal: 'together',
  lineColor: '#ffffff',
  itemSize: 1,
  wiggle: true,
  labels: true,
  hurry: true,
  background: { top: '#1f4d3a', bottom: '#0a1a13', glow: '#2fa36b', picture: false, style: '', dim: 0.35 },
  colors: { text: '#ffffff', accent: '#ffd23f', accent2: '#35e0ff', badge: '#ff3b5c', ring: '#3dff7a' },
  texts: {
    intro: '{n} ROUNDS. Can you find the right path?',
    round: 'ROUND',
    ask: 'WHO GETS THE {prize}?',
    hurry: 'HURRY!',
    answer: 'ANSWER',
    outro: 'How many did you get right? Comment your score!',
  },
  sound: { effects: true, music: '', volume: 0.8 },
  seed: 1,
};

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

/** Ready recipes. Pick one, change the words, colours or pictures, export. */
export const PRESETS: { id: string; label: string; recipe: PathRecipe }[] = [
  {
    id: 'easy',
    label: 'Easy · 5 rounds',
    recipe: {
      ...clone(BASE),
      name: 'Easy · 5 rounds',
      badge: 'FOR KIDS',
      subtitle: 'Who gets the *prize*?',
      rounds: [
        round(3, 2, 0, 'line', 8, 'EASY', set('monkeys'), '🍌', traps('silly')),
        round(3, 2, 0, 'line', 8, 'EASY', set('animals'), '🦴', traps('silly')),
        round(3, 3, 0, 'line', 8, 'EASY', set('sea'), '🏠', traps('monsters')),
        round(4, 2, 0, 'line', 9, 'EASY', set('farm'), '🍎', traps('silly')),
        round(4, 3, 0, 'line', 9, 'EASY', set('vehicles'), '🏆', traps('danger')),
      ],
      seed: 3,
    },
  },
  {
    id: 'medium',
    label: 'Medium · 5 rounds',
    recipe: {
      ...clone(BASE),
      name: 'Medium · 5 rounds',
      badge: 'LEVEL 2',
      subtitle: 'The lines *cross* and *loop*',
      background: { ...clone(BASE.background), top: '#2a1747', bottom: '#0d0618', glow: '#6b34b8' },
      colors: { ...clone(BASE.colors), accent: '#c79bff' },
      rounds: [
        round(4, 4, 0, 'line', 10, 'MEDIUM', set('monkeys'), '🍌', traps('danger')),
        round(4, 4, 1, 'line', 10, 'MEDIUM', set('animals'), '🍦', traps('danger')),
        round(4, 5, 1, 'line', 11, 'MEDIUM', set('faces'), '🎁', traps('monsters')),
        round(5, 4, 1, 'line', 11, 'MEDIUM', set('sea'), '💎', traps('monsters')),
        round(5, 5, 1, 'line', 12, 'MEDIUM', set('farm'), '🏆', traps('silly')),
      ],
      seed: 12,
    },
  },
  {
    id: 'hard',
    label: 'Hard · 5 rounds',
    recipe: {
      ...clone(BASE),
      name: 'Hard · 5 rounds',
      badge: 'GENIUS LEVEL',
      title: 'IMPOSSIBLE PATHS',
      subtitle: 'Only *1%* get all five',
      background: { ...clone(BASE.background), top: '#3b1424', bottom: '#12040a', glow: '#b8345f' },
      colors: { ...clone(BASE.colors), accent: '#ffb3c8' },
      rounds: [
        round(5, 6, 1, 'line', 12, 'HARD', set('monkeys'), '🍌', traps('danger'), { thickness: 0.8 }),
        round(5, 7, 2, 'line', 12, 'HARD', set('animals'), '🏆', traps('monsters'), { thickness: 0.8 }),
        round(6, 6, 1, 'line', 13, 'HARD', set('faces'), '💎', traps('danger'), { thickness: 0.75 }),
        round(6, 7, 2, 'line', 14, 'HARD', set('sea'), '🎁', traps('monsters'), { thickness: 0.7 }),
        round(6, 8, 2, 'line', 15, 'HARD', set('vehicles'), '🏠', traps('danger'), { thickness: 0.7 }),
      ],
      seed: 27,
    },
  },
  {
    id: 'pipes',
    label: 'Pipes',
    recipe: {
      ...clone(BASE),
      name: 'Pipes',
      badge: 'PIPE PUZZLE',
      title: 'WHICH PIPE?',
      subtitle: 'Which pipe takes it to the *prize*?',
      lineColor: '#b9c4d0',
      background: { ...clone(BASE.background), top: '#18324f', bottom: '#07111d', glow: '#2f7fb8' },
      rounds: [
        round(3, 2, 0, 'pipe', 9, 'EASY', set('sea'), '🏝️', traps('monsters')),
        round(4, 3, 0, 'pipe', 10, 'MEDIUM', '🐭🐹🐰🦔', '🧀', traps('danger')),
        round(4, 4, 1, 'pipe', 11, 'MEDIUM', '💧💧💧💧', '🌻', '🔥🌵🪨🧱', { colorful: true, label: 'COLOURS' }),
        round(5, 4, 1, 'pipe', 12, 'HARD', set('monkeys'), '🍌', traps('silly')),
      ],
      seed: 8,
    },
  },
  {
    id: 'ropes',
    label: 'Ropes',
    recipe: {
      ...clone(BASE),
      name: 'Ropes',
      badge: 'PULL ONE ROPE',
      title: 'WHICH ROPE?',
      subtitle: 'Pull the right rope to win the *prize*',
      lineColor: '#d9a66b',
      background: { ...clone(BASE.background), top: '#4a2f1a', bottom: '#160c05', glow: '#c27a35' },
      colors: { ...clone(BASE.colors), accent: '#ffcf6b' },
      rounds: [
        round(3, 2, 0, 'rope', 9, 'EASY', set('faces'), '🎁', traps('silly')),
        round(4, 3, 1, 'rope', 10, 'MEDIUM', set('animals'), '🦴', traps('monsters')),
        round(4, 4, 1, 'rope', 11, 'MEDIUM', set('monkeys'), '🍌', traps('danger')),
        round(5, 5, 2, 'rope', 12, 'HARD', set('farm'), '🏆', traps('silly')),
      ],
      seed: 5,
    },
  },
  {
    id: 'neon',
    label: 'Six racers · neon',
    recipe: {
      ...clone(BASE),
      name: 'Six racers · neon',
      badge: 'SIX RACERS',
      title: 'WHO WINS?',
      subtitle: 'Six paths, *one* winner',
      lineColor: '#35e0ff',
      reveal: 'oneByOne',
      background: { ...clone(BASE.background), top: '#0b0b24', bottom: '#020208', glow: '#3b2a8f' },
      colors: { ...clone(BASE.colors), accent: '#ff5ce1', accent2: '#35e0ff' },
      rounds: [
        round(6, 4, 0, 'neon', 12, 'WARM UP', set('vehicles'), '🏆', traps('empty'), { colorful: true }),
        round(6, 5, 1, 'neon', 13, 'MEDIUM', set('faces'), '⭐', traps('empty')),
        round(6, 7, 2, 'neon', 15, 'HARD', set('sea'), '💎', traps('empty'), { thickness: 0.8 }),
      ],
      seed: 31,
    },
  },
];

export const presetRecipe = (id: string): PathRecipe => clone((PRESETS.find((p) => p.id === id) ?? PRESETS[0]).recipe);

/** A new round for the "Add round" button: a bit harder than the last one. */
export function nextRound(r: PathRecipe): Round {
  const last = r.rounds[r.rounds.length - 1] ?? BASE.rounds[0];
  const more = last.twist >= 4 + last.starts && last.starts < 6;
  return {
    ...clone(last),
    starts: more ? last.starts + 1 : last.starts,
    twist: more ? Math.max(2, last.twist - 2) : Math.min(10, last.twist + 1),
    loops: last.twist >= 5 ? Math.min(3, last.loops + (last.loops < 2 ? 1 : 0)) : last.loops,
    seconds: Math.min(30, last.seconds + 1),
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
  return {
    starts: Math.round(num(o.starts, 2, MAX_STARTS, d.starts)),
    twist: Math.round(num(o.twist, 1, 10, d.twist)),
    loops: Math.round(num(o.loops, 0, 3, d.loops)),
    style: oneOf(o.style, STYLES, d.style),
    thickness: num(o.thickness, 0.5, 1.6, 1),
    colorful: bool(o.colorful, false),
    color: o.color === '' ? '' : color(o.color, ''),
    starters: str(o.starters, d.starters, 200),
    prize: str(o.prize, d.prize, 40),
    traps: str(o.traps, d.traps, 200),
    myPictures: bool(o.myPictures, false),
    seconds: num(o.seconds, 2, 30, d.seconds),
    label: str(o.label, ''),
  };
}

/** Any JSON (pasted, saved or old) as a full, safe recipe: missing or wrong values take the defaults. */
export function normalizeRecipe(input: unknown): PathRecipe {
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
    reveal: oneOf(r.reveal, REVEALS, d.reveal),
    lineColor: color(r.lineColor, d.lineColor),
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
      answer: str(tx.answer, d.texts.answer),
      outro: str(tx.outro, d.texts.outro),
    },
    sound: { effects: bool(snd.effects, true), music: str(snd.music, ''), volume: num(snd.volume, 0, 1, 0.8) },
    seed: Math.round(num(r.seed, 1, 2 ** 31 - 1, 1)),
  };
}
