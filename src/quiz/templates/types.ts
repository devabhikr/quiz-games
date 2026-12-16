import type { FxCue } from '../look/effects';
/**
 * What a template is. A template is one kind of block on the timeline (the
 * intro, a game round, the ending). It turns the block's content and settings
 * into scenes and sounds (`build`), and draws its scenes (`draw`). Its look and
 * animations live in its own file, so changing one template never touches the
 * others.
 *
 * To add a game (true or false, A vs B, guess the animal, odd one out, emoji
 * guess…): add its block type in `model.ts`, write `templates/<id>.ts` like
 * `gk4.ts`, and list it in `templates/index.ts`.
 */
import type { Block, GameCard, QuizProject, Round, Speaker, TemplateId } from '../model';
import type { Assets } from '../draw/kit';
import type { TalkSpan } from '../talk';

export type SceneKind = 'intro' | 'round' | 'question' | 'outro' | 'media';

export interface Scene {
  start: number;
  end: number;
  /** Which block on the timeline made it. */
  block: number;
  template: TemplateId;
  kind: SceneKind;
  /** Scenes with the same group change with a quick slide; others with a paint splash. */
  group?: string;
  /** Colour of the paint splash going into this scene. */
  splash?: string;
  /** The template's own data for drawing. */
  data: unknown;
}

/** A line a host says. */
export interface VoiceLine {
  who: Speaker;
  text: string;
  /** The voice it is made with. */
  voice: string;
  /** The block it is said in (position on the timeline). */
  block: number;
}

/** A sound on the timeline. */
export interface SoundClip {
  src: string;
  start: number;
  volume: number;
  /** Voice lines make the music quieter. */
  voice?: boolean;
  /** Plays again and again until `until`. */
  loop?: boolean;
  until?: number;
  /** Voice lines: length (s). */
  length?: number;
  /** Starts playing this far into the file (s). */
  offset?: number;
  /** Fades in and out over these many seconds. */
  fadeIn?: number;
  fadeOut?: number;
  /** Gets quieter while the voice talks (music does this always). */
  bed?: boolean;
  /** Music: also quieter during these stretches (under your own sounds). */
  dips?: [number, number][];
}

export interface QuizTimeline {
  scenes: Scene[];
  duration: number;
  sounds: SoundClip[];
  talk: TalkSpan[];
  /** Every line the hosts say (to make the voices). */
  lines: VoiceLine[];
  /** Where each block starts and ends (same order as the project's blocks). */
  spans: { start: number; end: number }[];
  /** Questions in the whole video. */
  count: number;
  /** Pixel effects to play (from the Style library), each with when it starts. */
  effects?: FxCue[];
}

/** What a template gets while it builds its block. */
export interface Builder {
  p: QuizProject;
  /** Position of the block on the timeline. */
  blockIndex: number;
  /** This round's number among the rounds (1 = first round). */
  level: number;
  /** Questions in the whole video, and how many came before this block. */
  count: number;
  questionsBefore: number;
  /** Now (end of the scenes added so far), in seconds. */
  t: number;
  /** A host says a line at time `at`. Gives how long it takes (the made voice, or a guess). */
  say(who: Speaker, text: string, at: number): number;
  /** How long a line takes, without saying it (the made voice, or a guess). */
  measure(who: Speaker, text: string): number;
  /** A sound effect at time `at`. */
  sfx(src: string, at: number, volume?: number): void;
  /** Any other sound (your own video's sound), as it is. */
  clip(c: SoundClip): void;
  /** Adds a scene `length` long from now, and moves now to its end. */
  scene(kind: SceneKind, length: number, data: unknown, opts?: { group?: string; splash?: string }): Scene;
}

/** One frame being drawn. */
export interface Frame {
  c: CanvasRenderingContext2D;
  p: QuizProject;
  tl: QuizTimeline;
  a: Assets;
  /** Video time, and time inside the scene. */
  t: number;
  lt: number;
  s: Scene;
}

export interface Template<B extends Block = Block> {
  id: TemplateId;
  /** Shown in the "Add block" menu and on the timeline. */
  name: string;
  about: string;
  kind: 'intro' | 'round' | 'outro' | 'media';
  /** Colour of its blocks on the timeline. */
  colour: string;
  create(): B;
  build(b: B, x: Builder): void;
  draw(f: Frame): void;
  /** Short name of a scene for the timeline (Q3, Easy round…). */
  sceneLabel(s: Scene): string;
  /** A short line under the block's name on the timeline. */
  summary(b: B): string;
  /** Rounds: how many of its questions go into the video. */
  count?(b: B): number;
  /** Game rounds made from the shared game card: what their cards hold. */
  game?: GameSpec;
}

/** One part of a game card in the editor. */
export type FieldSpec =
  | { key: 'prompt'; kind: 'text' | 'long' | 'letter' | 'emoji'; label: string; placeholder?: string }
  | { key: 'answer'; kind: 'text'; label: string; placeholder?: string }
  | { key: 'picture' | 'picture2'; kind: 'picture'; label: string; required?: boolean }
  | { key: 'truth'; kind: 'truth'; label: string }
  | { key: 'items'; kind: 'items'; label: string; min: number; max: number; pictures: boolean; pick: boolean; placeholder?: string };

/** A column of a pasted row: the card part it fills ('items' takes the rest of the row). */
export type PasteColumn = 'prompt' | 'answer' | 'truth' | 'pick' | 'items' | 'explanation';

/** What a game's cards hold, how they are checked and pasted. */
export interface GameSpec {
  fields: FieldSpec[];
  /** What a card still needs, or '' when it is ready. */
  problem(c: GameCard): string;
  /** A new empty card. */
  blank(): GameCard;
  /** Sample cards for a new round. */
  sample(r: Round): GameCard[];
  /** Seconds to think for each difficulty. */
  time: Record<Round, number>;
  /** Pasting a list: the columns of each row, a placeholder and a help line. */
  columns: PasteColumn[];
  pastePlaceholder: string;
  pasteHelp: string;
  /** Brings an older or pasted card up to date (e.g. emojis typed in one line into a list). */
  tidy?: (c: GameCard) => GameCard;
}
