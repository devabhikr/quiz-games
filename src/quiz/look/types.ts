/**
 * The look of a block: which box, background, timer, fonts, animations and
 * sounds it uses, picked from the library (`look/library.ts`). Every field is
 * optional: what is left out stays as the game template draws it, so a block
 * with no look (and every older save) looks exactly as before.
 *
 * The game template owns the timing (when the question box comes in, when the
 * answer shows); an element's style only says how it looks and in which way
 * it comes in, so anything you pick still comes in on cue.
 */
import type { FxSlot, FxTune } from './effects';

/** The parts of a scene you can tap on the preview and change. */
export type Role = 'background' | 'question' | 'option' | 'timer' | 'badge' | 'picture' | 'title';

export const ROLES: { id: Role; name: string; hint: string }[] = [
  { id: 'background', name: 'Background', hint: 'Behind everything.' },
  { id: 'question', name: 'Question', hint: 'The question box and its text.' },
  { id: 'option', name: 'Answers', hint: 'The answer boxes (A, B, C, D).' },
  { id: 'timer', name: 'Timer', hint: 'The countdown.' },
  { id: 'badge', name: 'Labels', hint: 'Question number and level labels.' },
  { id: 'picture', name: 'Picture', hint: 'The frame around the question picture.' },
  { id: 'title', name: 'Round title', hint: 'The big text on the round card.' },
];
export const roleName = (r: Role) => ROLES.find((x) => x.id === r)?.name ?? r;

/** How one part looks. Empty fields keep the game template's own choice. */
export interface ElementStyle {
  /** Box style (library id). */
  box?: string;
  /** Main colour of the box. */
  fill?: string;
  /** Answer boxes: one colour per answer (A, B, C, D). */
  palette?: string[];
  /** Text colour. */
  ink?: string;
  /** Font (library id). */
  font?: string;
  /** How it comes in (library id). */
  enter?: string;
  /** Text animation (library id). */
  text?: string;
  /** How it keeps moving once it is in: float, sway, breathe… (library id; missing = still). */
  move?: string;
  /** What the right answer does at the reveal: wiggle, jump, spin… (library id; missing = the game's own). */
  cheer?: string;
  /** Moved from where the template puts it, in pixels of the 1920 × 1080 page. */
  dx?: number;
  dy?: number;
  /** Size (1 = as the template draws it). */
  scale?: number;
}

/** Which sound plays at each moment. The values are sound ids; '' = no sound. */
export type SoundSlot = 'whoosh' | 'appear' | 'pop' | 'tick' | 'right' | 'sparkle' | 'wrong' | 'round';
export const SOUND_SLOTS: { id: SoundSlot; name: string; src: string }[] = [
  { id: 'whoosh', name: 'Scene comes in', src: 'sfx:whoosh' },
  { id: 'appear', name: 'Answer box comes in', src: 'sfx:bubble' },
  { id: 'pop', name: 'Picture pops in', src: 'sfx:pop' },
  { id: 'tick', name: 'Timer tick', src: 'sfx:tick' },
  { id: 'right', name: 'Right answer', src: 'sfx:yes' },
  { id: 'sparkle', name: 'Sparkle after the answer', src: 'sfx:sparkle' },
  { id: 'wrong', name: 'Dinko was wrong', src: 'sfx:wrong' },
  { id: 'round', name: 'Round card', src: 'sfx:tada' },
];

export interface Look {
  /** Background (library id; missing or 'auto' = the game's own) and its two colours. */
  bg?: { kind: string; colours?: [string, string] };
  /** Font for all the text of the block (each part can pick its own). */
  font?: string;
  /** Box style for every box of the block (each part can pick its own). */
  box?: string;
  /** Timer style (library id; missing or 'auto' = the game's own). */
  timer?: string;
  /** 4-option GK: where things sit on the screen (scene template id). */
  layout?: string;
  /** The round card that starts a round (library id; missing or 'auto' = the game's own). */
  card?: string;
  sounds?: Partial<Record<SoundSlot, string>>;
  /** Pixel effect at each moment (library id; '' or missing = none). */
  effects?: Partial<Record<FxSlot, string>>;
  /** The Pixel effects switch (missing = the video's choice; off for the video). */
  fxOn?: boolean;
  /** Changes to each moment's effect (size, speed, start, place, colour). */
  fxTune?: Partial<Record<FxSlot, FxTune>>;
  el?: Partial<Record<Role, ElementStyle>>;
  /** The change into a scene (library id): into a new block, and between the questions of a round. Missing = paint splash and slide. */
  change?: { block?: string; question?: string };
}

function mergeTunes(a: Look['fxTune'], b: Look['fxTune']): Look['fxTune'] {
  if (!a || !b) return b ?? a;
  const out: NonNullable<Look['fxTune']> = { ...a };
  for (const [k, v] of Object.entries(b)) out[k as FxSlot] = { ...a[k as FxSlot], ...v };
  return out;
}

/** The block's own look over the whole video's look (each part merged field by field). */
export function mergeLooks(base: Look | undefined, over: Look | undefined): Look {
  if (!over) return base ?? {};
  if (!base) return over;
  const el: Partial<Record<Role, ElementStyle>> = { ...base.el };
  for (const [k, v] of Object.entries(over.el ?? {})) el[k as Role] = { ...base.el?.[k as Role], ...v };
  return {
    ...base,
    ...over,
    bg: over.bg ?? base.bg,
    sounds: { ...base.sounds, ...over.sounds },
    effects: { ...base.effects, ...over.effects },
    fxOn: over.fxOn ?? base.fxOn,
    fxTune: mergeTunes(base.fxTune, over.fxTune),
    change: base.change || over.change ? { ...base.change, ...over.change } : undefined,
    el,
  };
}

/** Drops empty values, so a reset part goes back to the template's own look. */
export function cleanStyle(s: ElementStyle): ElementStyle | undefined {
  const out: ElementStyle = {};
  for (const [k, v] of Object.entries(s)) {
    if (v === undefined || v === '' || (k === 'scale' && v === 1) || ((k === 'dx' || k === 'dy') && v === 0)) continue;
    (out as Record<string, unknown>)[k] = v;
  }
  return Object.keys(out).length ? out : undefined;
}
