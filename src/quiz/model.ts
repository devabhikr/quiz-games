/**
 * Quiz video maker: the project.
 *
 * A quiz video is a row of blocks on a timeline: an intro, game rounds and an
 * ending. Each block uses a ready template (its look, animations, sounds and
 * transitions live in code, in `templates/`), so you only fill in its content
 * (question cards, the hosts' lines) and a few settings. Everything else (the
 * scenes, their timing, the sounds) is worked out from the project, so the
 * same project always gives the same video.
 */
import type { Look } from './look/types';

export type Round = 'easy' | 'medium' | 'hard';
export const ROUNDS: Round[] = ['easy', 'medium', 'hard'];
export type QuizLang = 'en' | 'hi';

/** The two hosts: Zubo, the smart penguin, and Dinko, the goofy baby dino. */
export type Speaker = 'zubo' | 'dinko';
export const SPEAKERS: { id: Speaker; name: string }[] = [
  { id: 'zubo', name: 'Zubo' },
  { id: 'dinko', name: 'Dinko' },
];
export const speakerName = (s: Speaker) => (s === 'zubo' ? 'Zubo' : 'Dinko');

/** One line a host says (intro and ending). */
export interface Line {
  id: string;
  who: Speaker;
  text: string;
}

/** One question of a game round. */
export interface Card {
  id: string;
  question: string;
  /** 2 to 4 options (A, B, C, D). Empty ones at the end are left out of the video. */
  options: string[];
  /** Index of the right option. */
  answer: number;
  /** Picture for the question (data URL), or null. */
  picture: string | null;
  /** A small picture on each option (data URLs), or null. */
  optionPictures: (string | null)[];
  /** Said and shown after the answer, when the round's "explanation" is on. */
  explanation: string;
  /** Seconds to think for this question; null = the round's timer. */
  time: number | null;
}

/** The templates. Each is its own file in `templates/`. */
/** The game rounds made from the shared game card (each has its own template file and look). */
export type GameId = 'tf' | 'avb' | 'odd' | 'emoji' | 'animal' | 'letter' | 'country' | 'shadow' | 'count' | 'pattern' | 'mix';
export const GAME_IDS: GameId[] = ['tf', 'avb', 'odd', 'emoji', 'animal', 'letter', 'country', 'shadow', 'count', 'pattern', 'mix'];
export type TemplateId = 'sting' | 'intro' | 'gk4' | GameId | 'outro' | 'media';

interface BlockBase {
  id: string;
  template: TemplateId;
  /** The hosts read this block aloud. */
  voice: boolean;
  /** Background music under this block. */
  music: boolean;
  /** This block's own style (box, font, colours, animations, positions); on top of the video's style. */
  look?: Look;
  /** Your own pictures and videos on top of this block (an ad, a logo, a promo). */
  overlays?: Overlay[];
}

// ------------------------------------------------------------- your own files

/**
 * Your own video, picture and sound files are big, so they are kept in their
 * own store in this browser (see media.ts) and the project only keeps a
 * reference to them: "media:<id>".
 */
export const MEDIA = 'media:';
export const isMediaRef = (src: string | null | undefined): src is string => !!src && src.startsWith(MEDIA);
export type MediaKind = 'video' | 'image' | 'audio';

/** A picture or video in a box on top of a block. Places are on the 1920 × 1080 page. */
export interface Overlay {
  id: string;
  src: string;
  kind: 'video' | 'image';
  /** The file's name (shown in the editor). */
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Seconds after the block starts when it shows. */
  start: number;
  /** Seconds after the block starts when it goes; 0 = until the block ends. */
  end: number;
  /** How it comes in (an entrance from the style library) and goes out. */
  enter: string;
  /** Videos: the video's own length (s), its loudness and mute. */
  length: number;
  volume: number;
  mute: boolean;
}

/** Your own sound (a voice-over, an ad, any mp3/wav/m4a) on the voice row. */
export interface AudioItem {
  id: string;
  src: string;
  name: string;
  /** The file's length (s). */
  length: number;
  /** It starts `at` seconds after the start of block `block` (so it moves with that block). */
  block: string;
  at: number;
  /** Plays from the very start of the video to its end (or until the sound ends). */
  whole: boolean;
  /** Parts cut off the start and the end of the file (s). */
  trimStart: number;
  trimEnd: number;
  volume: number;
  fadeIn: number;
  fadeOut: number;
  /** The music gets quieter under it. */
  duckMusic: boolean;
  /** It gets quieter itself while the hosts talk (for a sound bed under the whole video). */
  underVoices: boolean;
}
/** The short channel intro (about 5 seconds) that opens every video. */
export type StingStyle = 'pop' | 'splash' | 'stars';
export const STING_STYLES: { id: StingStyle; name: string }[] = [
  { id: 'pop', name: 'Pop-up logo' },
  { id: 'splash', name: 'Paint splash' },
  { id: 'stars', name: 'Shooting stars' },
];
export interface StingBlock extends BlockBase {
  template: 'sting';
  style: StingStyle;
  /** The channel's name, shown big. */
  channel: string;
}
export interface IntroBlock extends BlockBase {
  template: 'intro';
  /** Today's game, shown big and said as {game}. */
  game: string;
  lines: Line[];
  /** The hand clicks a Subscribe button. */
  subscribe: boolean;
}
export interface Gk4Block extends BlockBase {
  template: 'gk4';
  difficulty: Round;
  cards: Card[];
  /** Seconds to think (the timer). */
  time: number;
  /** Seconds of suspense after the timer, before the answer shows. */
  pause: number;
  /** Say and show each card's explanation after the answer. */
  explain: boolean;
  /** Dinko makes a (wrong) guess before the timer. */
  dinkoGuess: boolean;
}
export interface OutroBlock extends BlockBase {
  template: 'outro';
  /** The big text on screen. */
  title: string;
  lines: Line[];
}
/** A picture with a name (an option, a clue, an answer). */
export interface GameItem {
  text: string;
  picture: string | null;
}
/**
 * One question of a game round. Every game uses the same card and its own
 * template says which parts it uses and what they are called (a True or False
 * card uses `prompt` for the statement and `truth`; A vs B uses `prompt` for
 * the question, two `items` and `pick`; and so on).
 */
export interface GameCard {
  id: string;
  /** The question, statement, emojis or letter. */
  prompt: string;
  /** A name to guess (the animal, the word, the country, the different one). */
  answer: string;
  picture: string | null;
  /** A second picture (Spot the odd one: the different one). */
  picture2: string | null;
  /** Options, clues or answers with pictures. */
  items: GameItem[];
  /** Index of the right item (A vs B). */
  pick: number;
  /** True or False: is the statement true? */
  truth: boolean;
  /** Said and shown after the answer, when the round's "explanation" is on. */
  explanation: string;
  /** Seconds to think for this question; null = the round's timer. */
  time: number | null;
}
export interface GameBlock extends BlockBase {
  template: GameId;
  difficulty: Round;
  cards: GameCard[];
  /** Seconds to think (the timer). */
  time: number;
  /** Seconds of suspense after the timer, before the answer shows. */
  pause: number;
  /** Say and show each card's explanation after the answer. */
  explain: boolean;
  /** Dinko makes a (wrong) guess before the timer. */
  dinkoGuess: boolean;
}
/** Your own video or picture, full screen, anywhere on the timeline (an ad, a promo, a whole video). */
export interface MediaBlock extends BlockBase {
  template: 'media';
  /** "media:<id>", or '' before a file is picked. */
  src: string;
  kind: 'video' | 'image';
  name: string;
  /** Fit shows all of it (bars of `bg` around it); fill covers the screen (edges cut off). */
  fit: 'fit' | 'fill';
  bg: string;
  /** A picture's length on screen (s). */
  seconds: number;
  /** A video's own length (s), kept when the file is added. */
  length: number;
  /** Seconds cut off the start and the end of the video. */
  trimStart: number;
  trimEnd: number;
  volume: number;
  mute: boolean;
  /** Zubo and Dinko stand in the corners over it. */
  hosts: boolean;
}
export type Block = StingBlock | IntroBlock | Gk4Block | GameBlock | OutroBlock | MediaBlock;
/** A game round (any game). */
export type RoundBlock = Gk4Block | GameBlock;
export const isGame = (b: Block): b is GameBlock => (GAME_IDS as string[]).includes(b.template);
export const isRound = (b: Block): b is RoundBlock => b.template === 'gk4' || isGame(b);

/** A made voice line: the sound and how loud it is over time (for the mouths). */
export interface VoiceClip {
  /** WAV as a data URL. */
  src: string;
  /** Seconds. */
  length: number;
  /** Loudness 0..1, one value every 1/ENV_RATE s. */
  env: number[];
}
export const ENV_RATE = 30;

/** A host is made of parts. Each part is a picture of the same size (all on one page), so they stack. */
export type MascotPart = 'body' | 'eyes' | 'eyesClosed' | 'mouthClosed' | 'mouthHalf' | 'mouthOpen' | 'arm' | 'armThumb';
export const MASCOT_PARTS: { id: MascotPart; name: string; hint: string }[] = [
  { id: 'body', name: 'Body', hint: 'Everything that never moves: body, head, legs, other arm.' },
  { id: 'eyes', name: 'Eyes open', hint: 'Open eyes.' },
  { id: 'eyesClosed', name: 'Eyes closed', hint: 'Closed eyes (for blinks).' },
  { id: 'mouthClosed', name: 'Mouth closed', hint: 'Shown when the voice is quiet.' },
  { id: 'mouthHalf', name: 'Mouth half open', hint: 'Shown when the voice is soft.' },
  { id: 'mouthOpen', name: 'Mouth open', hint: 'Shown when the voice is loud.' },
  { id: 'arm', name: 'Waving arm', hint: 'Turns at the shoulder: waves while talking.' },
  { id: 'armThumb', name: 'Thumbs-up arm', hint: 'Shown when the right answer shows.' },
];

export interface HostArt {
  /** Your own part pictures (PNG data URLs). A missing part uses the built-in one. */
  parts: Partial<Record<MascotPart, string>>;
  /** Shoulder point the arm turns around, as a part of the picture's width and height (0..1). */
  shoulder: { x: number; y: number };
  /** Where this host shows: the whole video (default), only the intro, only picked blocks, or nowhere. */
  show?: HostShow;
  /** With show 'some': the blocks (ids) this host shows in. */
  blocks?: string[];
}

export type HostShow = 'all' | 'intro' | 'some' | 'none';
export const HOST_SHOWS: { id: HostShow; name: string }[] = [
  { id: 'all', name: 'Whole video' },
  { id: 'intro', name: 'Intro only' },
  { id: 'some', name: 'Picked blocks' },
  { id: 'none', name: 'Hidden' },
];

/** The intros: the channel intro and the hosts' hello. */
export const isIntroBlock = (b: Block | undefined) => !!b && (b.template === 'intro' || b.template === 'sting');

/** Whether a host is drawn in the block at `index` (its voice is heard either way). */
export function hostShows(p: QuizProject, who: Speaker, index: number): boolean {
  if (!p.hosts.on) return false;
  const art = p.hosts[who];
  const mode = art.show ?? 'all';
  if (mode === 'all') return true;
  if (mode === 'none') return false;
  const b = p.blocks[index];
  if (mode === 'intro') return isIntroBlock(b);
  return !!b && (art.blocks ?? []).includes(b.id);
}

/** Shows or hides a host in one block, switching it to "Picked blocks" (keeping where it showed before). */
export function setHostInBlock(p: QuizProject, who: Speaker, blockId: string, on: boolean): QuizProject {
  const art = p.hosts[who];
  const before = p.blocks.filter((_, i) => hostShows({ ...p, hosts: { ...p.hosts, on: true } }, who, i)).map((b) => b.id);
  const set = new Set(before);
  if (on) set.add(blockId);
  else set.delete(blockId);
  const blocks = p.blocks.map((b) => b.id).filter((id) => set.has(id));
  return { ...p, hosts: { ...p.hosts, [who]: { ...art, show: 'some', blocks } } };
}
/** A copied block shows the same hosts as the block it was copied from. */
export function hostsWithCopy(h: QuizProject['hosts'], fromId: string, toId: string): QuizProject['hosts'] {
  const one = (a: HostArt): HostArt => (a.blocks?.includes(fromId) ? { ...a, blocks: [...a.blocks, toId] } : a);
  return { ...h, zubo: one(h.zubo), dinko: one(h.dinko) };
}
export const DEFAULT_SHOULDER: Record<Speaker, { x: number; y: number }> = {
  zubo: { x: 0.72, y: 0.55 },
  dinko: { x: 0.66, y: 0.6 },
};

export interface QuizProject {
  id: string;
  /** The file name of the video, and {game} when the intro leaves it empty. */
  title: string;
  blocks: Block[];
  /** Background picture (data URL), or null for the colour background. */
  background: string | null;
  /** Two colours of the background. */
  colours: [string, string];
  /** Music track for the blocks that have music on ('' = none). */
  music: string;
  voice: {
    lang: QuizLang;
    /** The voice of each host. */
    zubo: string;
    dinko: string;
    /** Made lines, by `voiceKey(voice, text)`. Lines no longer used are dropped when voices are made again. */
    lines: Record<string, VoiceClip>;
  };
  hosts: { on: boolean; zubo: HostArt; dinko: HostArt };
  /** The style of the whole video (each block can change it further). Empty = each game's own look. */
  look: Look;
  /** Your own sounds on the voice row. */
  audio: AudioItem[];
  /** A long (wide, 16:9) video, or a Short (tall, 9:16, a minute at most) with its own tall layouts. */
  format?: VideoFormat;
  /** Pictures a JSON import asked for, by file name (to fill later from a folder). */
  wanted?: WantedPicture[];
  updated: number;
}

/** Where a picture goes: the card's main picture, item/option n (0 = A), or the video background. */
export type PictureSlot = 'picture' | 'background' | `item:${number}`;

/** A picture the video expects, by its file name. */
export interface WantedPicture {
  /** The file name by the rule (like 2-q3-a.png). */
  name: string;
  /** Another name the JSON gave it (matched too). */
  also?: string;
  /** An https link (or a data: picture) to fetch it from. */
  url?: string;
  /** Block and card it fills ('' for the background). */
  block: string;
  card: string;
  slot: PictureSlot;
  /** What should be in it, like "Round 2 · Q3 · option B: Cheetah". */
  what: string;
  /** What the JSON's "pictureNotes" says it should show. */
  note?: string;
  /** The section it is listed under, like "Round 2: Guess the Animal (Easy)". */
  section: string;
}

export type VideoFormat = 'long' | 'short';
export const isShort = (p: Pick<QuizProject, 'format'>) => p.format === 'short';
/** The page a video is drawn on: 1920 × 1080 for a long video, 1080 × 1920 for a Short. */
export const pageOf = (p: Pick<QuizProject, 'format'>) => (isShort(p) ? { w: 1080, h: 1920 } : { w: 1920, h: 1080 });

export const MUSIC = [
  { src: '', name: 'No music' },
  { src: './sounds/music/sunny-marimba.mp3', name: 'Sunny marimba' },
  { src: './sounds/music/cartoon-march.mp3', name: 'Cartoon march' },
  { src: './sounds/music/playful-pizzicato.mp3', name: 'Playful pizzicato' },
  { src: './sounds/music/calm-harp.mp3', name: 'Calm harp' },
  { src: './sounds/music/sleepy-music-box.mp3', name: 'Music box' },
];

/** Each host's voice when nothing is picked (Zubo: calm and clear; Dinko: playful). */
export const HOST_VOICES: Record<QuizLang, Record<Speaker, string>> = {
  en: { zubo: 'kokoro-af_heart', dinko: 'kokoro-am_puck' },
  hi: { zubo: 'kokoro-hf_alpha', dinko: 'kokoro-hm_omega' },
};

// ------------------------------------------------------------- making things

export const uid = () => Math.random().toString(36).slice(2, 10);

export function newCard(over: Partial<Card> = {}): Card {
  return { id: uid(), question: '', options: ['', '', '', ''], answer: 0, picture: null, optionPictures: [null, null, null, null], explanation: '', time: null, ...over };
}

const line = (who: Speaker, text: string): Line => ({ id: uid(), who, text });

export const INTRO_LINES: [Speaker, string][] = [
  ['zubo', "Hi friends! I'm Zubo!"],
  ['dinko', "And I'm Dinko! Rawr!"],
  ['zubo', "Today's game is {game}! Can you answer all {count} questions?"],
  ['dinko', 'I bet I can get them all!'],
  ['zubo', "Let's find out. Let's play!"],
];
export const OUTRO_LINES: [Speaker, string][] = [
  ['zubo', 'Great job, friends! How many did you get right?'],
  ['dinko', 'I got... um... a lot of them wrong!'],
  ['zubo', "That's okay, Dinko. We learn something every time we play!"],
  ['dinko', 'See you next time! Bye-bye!'],
];

const STING_KEY = 'quiz-games-channel-intro';
/** The channel intro a new video starts with (the last one picked is remembered). */
export function newSting(): StingBlock {
  let saved: Partial<StingBlock> = {};
  try {
    saved = JSON.parse(globalThis.localStorage?.getItem(STING_KEY) ?? '{}') ?? {};
  } catch {
    saved = {};
  }
  const style = STING_STYLES.some((x) => x.id === saved.style) ? (saved.style as StingStyle) : 'pop';
  return { id: uid(), template: 'sting', voice: false, music: false, style, channel: typeof saved.channel === 'string' ? saved.channel : 'Zubo & Dinko' };
}
/** Remembers the channel intro for the next new video. */
export function rememberSting(b: Pick<StingBlock, 'style' | 'channel'>) {
  try {
    globalThis.localStorage?.setItem(STING_KEY, JSON.stringify({ style: b.style, channel: b.channel }));
  } catch {
    /* private mode */
  }
}

export function newIntro(): IntroBlock {
  return { id: uid(), template: 'intro', voice: true, music: true, game: '', subscribe: true, lines: INTRO_LINES.map(([w, t]) => line(w, t)) };
}
export function newOutro(): OutroBlock {
  return { id: uid(), template: 'outro', voice: true, music: true, title: 'How many did you get right?', lines: OUTRO_LINES.map(([w, t]) => line(w, t)) };
}
export function newGk4(difficulty: Round = 'easy', cards: Card[] = [newCard(), newCard(), newCard()]): Gk4Block {
  const time = difficulty === 'easy' ? 5 : difficulty === 'medium' ? 6 : 8;
  return { id: uid(), template: 'gk4', voice: true, music: true, difficulty, cards, time, pause: 0.6, explain: false, dinkoGuess: true };
}

/** A new "Your video / picture" block (pick the file in its panel). */
export function newMedia(): MediaBlock {
  return { id: uid(), template: 'media', voice: false, music: false, src: '', kind: 'video', name: '', fit: 'fit', bg: '#000000', seconds: 5, length: 0, trimStart: 0, trimEnd: 0, volume: 1, mute: false, hosts: false };
}

/** How long a "Your video / picture" block lasts (s). */
export function mediaLength(b: MediaBlock): number {
  if (b.kind === 'image' || !b.src || !(b.length > 0)) return Math.max(0.5, b.seconds || 5);
  return Math.max(0.5, b.length - b.trimStart - b.trimEnd);
}

/** A new overlay in the top right corner, for the whole block. */
export function newOverlay(src: string, kind: Overlay['kind'], name: string, length = 0, ratio = 16 / 9, pageW = 1920): Overlay {
  const w = pageW < 1920 ? 460 : 560;
  const h = Math.round(w / (ratio > 0 ? ratio : 16 / 9));
  return { id: uid(), src, kind, name, x: pageW - w - (pageW < 1920 ? 40 : 60), y: pageW < 1920 ? 140 : 60, w, h, start: 0, end: 0, enter: 'pop', length, volume: 1, mute: false };
}

/** A new sound of your own, starting `at` seconds into block `block`. */
export function newAudio(src: string, name: string, length: number, block: string, at = 0): AudioItem {
  return { id: uid(), src, name, length, block, at, whole: false, trimStart: 0, trimEnd: 0, volume: 1, fadeIn: 0, fadeOut: 0, duckMusic: true, underVoices: false };
}

/** How long a sound of your own plays (s), before the end of the video cuts it. */
export const audioLength = (a: AudioItem) => Math.max(0, a.length - a.trimStart - a.trimEnd);

/** Every file of your own the project uses ("media:<id>"). */
export function mediaRefs(p: Pick<QuizProject, 'blocks' | 'audio'>): string[] {
  const out = new Set<string>();
  for (const b of p.blocks) {
    if (b.template === 'media' && isMediaRef(b.src)) out.add(b.src);
    for (const o of b.overlays ?? []) if (isMediaRef(o.src)) out.add(o.src);
  }
  for (const a of p.audio ?? []) if (isMediaRef(a.src)) out.add(a.src);
  return [...out];
}

export function newGameCard(over: Partial<GameCard> = {}): GameCard {
  return { id: uid(), prompt: '', answer: '', picture: null, picture2: null, items: [], pick: 0, truth: true, explanation: '', time: null, ...over };
}
export function newGame(template: GameId, difficulty: Round = 'easy', cards: GameCard[] = [], time = 5): GameBlock {
  return { id: uid(), template, voice: true, music: true, difficulty, cards, time, pause: 0.6, explain: false, dinkoGuess: true };
}

const C = (question: string, options: string[], answer: number, explanation = '') => newCard({ question, options, answer, explanation });
export const SAMPLE_CARDS: Record<Round, () => Card[]> = {
  easy: () => [
    C('Which animal is called the King of the Jungle?', ['Lion', 'Tiger', 'Bear', 'Elephant'], 0, 'The lion is called the King of the Jungle, even though lions live on grassy plains!'),
    C('How many legs does a spider have?', ['6', '4', '8', '10'], 2, 'Spiders have 8 legs. Insects have 6.'),
    C('What colour is a ripe banana?', ['Red', 'Yellow', 'Blue', 'Green'], 1, 'Bananas start green and turn yellow when they are ripe.'),
  ],
  medium: () => [
    C('What is the capital of France?', ['Rome', 'Madrid', 'Berlin', 'Paris'], 3, 'Paris is the capital of France. It has the Eiffel Tower!'),
    C('Which is the biggest planet?', ['Earth', 'Jupiter', 'Mars', 'Venus'], 1, 'Jupiter is so big that all the other planets could fit inside it.'),
    C('How many days are in a leap year?', ['365', '364', '366', '360'], 2, 'A leap year has one extra day, February 29.'),
  ],
  hard: () => [
    C('Which is the largest ocean?', ['Atlantic', 'Indian', 'Pacific', 'Arctic'], 2, 'The Pacific Ocean is the biggest and deepest ocean on Earth.'),
    C('Who painted the Mona Lisa?', ['Leonardo da Vinci', 'Pablo Picasso', 'Vincent van Gogh', 'Michelangelo'], 0),
    C('What is the chemical symbol for gold?', ['Ag', 'Au', 'Gd', 'Go'], 1, 'Au comes from aurum, the Latin word for gold.'),
  ],
};

export function newProject(id: string): QuizProject {
  return {
    id,
    title: 'General Knowledge Quiz',
    blocks: [newIntro(), newGk4('easy', SAMPLE_CARDS.easy()), newGk4('medium', SAMPLE_CARDS.medium()), newGk4('hard', SAMPLE_CARDS.hard()), newOutro()],
    background: null,
    colours: ['#5b3cc4', '#ff7eb3'],
    music: './sounds/music/sunny-marimba.mp3',
    voice: { lang: 'en', ...HOST_VOICES.en, lines: {} },
    hosts: { on: true, zubo: { parts: {}, shoulder: DEFAULT_SHOULDER.zubo }, dinko: { parts: {}, shoulder: DEFAULT_SHOULDER.dinko } },
    look: {},
    audio: [],
    updated: Date.now(),
  };
}

/** A new project with an intro, one empty easy round and the ending. */
export function blankProject(id: string): QuizProject {
  return { ...newProject(id), title: 'New quiz', blocks: [newIntro(), newGk4('easy'), newOutro()] };
}

// ------------------------------------------------------------- older saves

/** An older save (made with the question sheet), as far as it matters here. */
interface OldProject {
  sheet?: string;
  pictures?: Record<string, string>;
  thinkTime?: number;
  voice?: { lang?: QuizLang; voice?: string; on?: boolean; lines?: Record<string, VoiceClip> };
  mascot?: { on?: boolean };
}

/** Turns a sheet-based save into blocks: intro, one round for each difficulty used, ending. */
function blocksFromSheet(old: OldProject): Block[] {
  const { questions } = parseSheet(old.sheet ?? '');
  const rounds = ROUNDS.map((r) => {
    const qs = questions.filter((q) => q.round === r);
    if (!qs.length) return null;
    const b = newGk4(
      r,
      qs.map((q) => {
        const pic = (q.picture ? old.pictures?.[pictureKey(q.picture)] : old.pictures?.[pictureKey(q.options[q.answer])]) ?? null;
        const options = [...q.options, '', '', ''].slice(0, 4);
        return newCard({ question: q.question, options, answer: q.answer, picture: pic });
      }),
    );
    if (old.thinkTime) b.time = old.thinkTime;
    if (old.voice?.on === false) b.voice = false;
    return b;
  }).filter((b): b is Gk4Block => !!b);
  return [newIntro(), ...(rounds.length ? rounds : [newGk4('easy')]), newOutro()];
}

/** Fills in anything an older saved project does not have. */
export function fixProject(p: Partial<QuizProject> & OldProject & { id: string }): QuizProject {
  const d = newProject(p.id);
  const lang: QuizLang = p.voice?.lang === 'hi' ? 'hi' : 'en';
  const blocks = Array.isArray(p.blocks) ? p.blocks.map(fixBlock) : blocksFromSheet(p);
  const v = p.voice as Partial<QuizProject['voice']> | undefined;
  return {
    id: p.id,
    title: p.title ?? d.title,
    blocks,
    background: p.background ?? null,
    colours: p.colours ?? d.colours,
    music: p.music ?? '',
    voice: { lang, zubo: v?.zubo ?? HOST_VOICES[lang].zubo, dinko: v?.dinko ?? HOST_VOICES[lang].dinko, lines: v?.lines ?? {} },
    hosts: {
      on: p.hosts?.on ?? p.mascot?.on ?? true,
      zubo: fixHost(p.hosts?.zubo, 'zubo'),
      dinko: fixHost(p.hosts?.dinko, 'dinko'),
    },
    look: p.look && typeof p.look === 'object' ? p.look : {},
    audio: (Array.isArray(p.audio) ? p.audio : []).filter((a) => a && typeof a.src === 'string').map((a) => ({ ...newAudio(a.src, '', 0, ''), ...a })),
    ...(p.format === 'short' ? { format: 'short' as const } : {}),
    ...(Array.isArray(p.wanted) ? { wanted: p.wanted.filter((w) => w && typeof w.name === 'string' && typeof w.slot === 'string') } : {}),
    updated: p.updated ?? Date.now(),
  };
}

function fixHost(h: Partial<HostArt> | undefined, who: Speaker): HostArt {
  const show = HOST_SHOWS.some((m) => m.id === h?.show) ? h?.show : undefined;
  const blocks = Array.isArray(h?.blocks) ? h.blocks.filter((x) => typeof x === 'string') : undefined;
  return { parts: h?.parts ?? {}, shoulder: h?.shoulder ?? DEFAULT_SHOULDER[who], ...(show && show !== 'all' ? { show } : {}), ...(blocks ? { blocks } : {}) };
}

function fixBlock(b: Block): Block {
  const out = fixBlockBody(b);
  if (!Array.isArray(b.overlays)) {
    delete out.overlays;
    return out;
  }
  out.overlays = b.overlays.filter((o) => o && typeof o.src === 'string').map((o) => ({ ...newOverlay(o.src, o.kind === 'video' ? 'video' : 'image', ''), ...o }));
  return out;
}

function fixBlockBody(b: Block): Block {
  if (b.template === 'media') return { ...newMedia(), ...b };
  if (b.template === 'gk4') {
    const d = newGk4(b.difficulty);
    return { ...d, ...b, cards: (b.cards ?? []).map((c) => ({ ...newCard(), ...c, options: [...(c.options ?? []), '', '', '', ''].slice(0, 4), optionPictures: [...(c.optionPictures ?? []), null, null, null, null].slice(0, 4) })) };
  }
  if (isGame(b)) {
    const d = newGame(b.template, b.difficulty);
    return { ...d, ...b, cards: (Array.isArray(b.cards) ? b.cards : []).map((c) => ({ ...newGameCard(), ...c, truth: typeof c.truth === 'boolean' ? c.truth : true, items: (Array.isArray(c.items) ? c.items : []).map((i) => ({ text: i?.text ?? '', picture: i?.picture ?? null })) })) };
  }
  if (b.template === 'sting') return { ...newSting(), ...b };
  if (b.template === 'intro') return { ...newIntro(), ...b, lines: b.lines ?? [] };
  return { ...newOutro(), ...b, lines: b.lines ?? [] };
}

// ------------------------------------------------------------- cards

/** The options that go into the video (empty ones at the end left out). */
export function cardOptions(c: Card): string[] {
  const o = c.options.map((x) => x.trim());
  while (o.length && !o[o.length - 1]) o.pop();
  return o;
}

/** What is wrong with a card, or '' when it is ready. Cards with a problem are left out of the video. */
export function cardProblem(c: Card): string {
  if (!c.question.trim()) return 'Type the question.';
  const o = cardOptions(c);
  if (o.length < 2) return 'Fill in at least 2 options.';
  if (o.some((x) => !x)) return 'An option in the middle is empty.';
  if (c.answer >= o.length) return 'Tap the right answer.';
  return '';
}

/** The cards that go into the video. */
export const readyCards = (b: Gk4Block) => b.cards.filter((c) => !cardProblem(c));

/** Every picture a block uses. */
export function blockPictures(b: Block): string[] {
  const out: (string | null)[] = [];
  if (b.template === 'gk4') for (const c of b.cards) out.push(c.picture, ...c.optionPictures);
  if (isGame(b)) for (const c of b.cards) out.push(c.picture, c.picture2, ...c.items.map((i) => i.picture));
  return out.filter((x): x is string => !!x);
}

/** Reads a True/False word (True, T, yes, सच, गलत…); null when it is not one. */
export function truthWord(word: string): boolean | null {
  const w = word.trim().replace(/^\(|[.!)]+$/g, '').trim().toLowerCase();
  if (/^(true|t|yes|y|right|correct|सच|सही|हाँ|हां)$/u.test(w)) return true;
  if (/^(false|f|no|n|wrong|incorrect|झूठ|गलत|ग़लत|नहीं)$/u.test(w)) return false;
  return null;
}

// ------------------------------------------------------------- pasting a list

/** Text that marks the right option: a star or a tick, before or after, or "(correct)". */
const RIGHT_MARK = /^\s*[*✓✔✅]\s*|\s*(?:[*✓✔✅]|\((?:correct|right|answer|सही)\))\s*$/iu;
const QUESTION_NO = /^\s*(?:q(?:uestion)?\s*\d*\s*[:.)-]|\d+\s*[.):-])\s*/i;
const OPTION_LABEL = /^\s*(?:\(?[a-dA-D][).:-]|[-•·]|\(?[1-4][).:])\s+/;
const ANSWER_LINE = /^\s*(?:answer|ans|correct|सही जवाब|उत्तर)\s*[:=-]\s*(.+)$/iu;
const EXPLAIN_LINE = /^\s*(?:explanation|explain|why|because|fact)\s*[:=-]\s*(.+)$/i;

function answerIndex(key: string, options: string[]): number {
  const k = key.trim().toLowerCase().replace(/^\(|[.)]$/g, '');
  const letter = ['a', 'b', 'c', 'd'].indexOf(k);
  if (letter >= 0) return letter;
  if (/^[1-4]$/.test(k)) return Number(k) - 1;
  return options.findIndex((o) => o.toLowerCase() === k);
}

/**
 * Turns a pasted list into cards. Two ways work:
 *
 * 1. Rows from Google Sheets or Excel (tabs): question, A, B, C, D, answer
 *    (letter, number or the text), then an optional explanation. A first
 *    column with easy/medium/hard and a heading row are skipped.
 * 2. Plain text, one question per group of lines with an empty line between:
 *    the question, then the options (A) Lion, B. Tiger, - Bear…), with a * or
 *    ✓ on the right one, or a line "Answer: B". "Explanation: …" adds one.
 *
 * Questions with no right answer marked get A, and are listed in `problems`.
 */
export function parseQuestionList(text: string): { cards: Card[]; problems: string[] } {
  const clean = text.replace(/\r/g, '').trim();
  const cards: Card[] = [];
  const problems: string[] = [];
  if (!clean) return { cards, problems };
  if (clean.includes('\t')) {
    clean.split('\n').forEach((raw, i) => {
      if (!raw.trim()) return;
      let cells = rowCells(raw);
      if (ROUND_WORDS[cells[0]?.toLowerCase().replace(/\s+/g, '') ?? ''] || /^(round|level|राउंड)$/i.test(cells[0] ?? '')) cells = cells.slice(1);
      if (/^question|^सवाल/i.test(cells[0] ?? '')) return;
      const [question = '', a = '', b = '', c = '', d = '', ans = '', explanation = ''] = cells;
      if (!question) return;
      const options = [a, b, c, d];
      let answer = answerIndex(ans, options);
      if (answer < 0) {
        answer = 0;
        problems.push(`Row ${i + 1} ("${question.slice(0, 40)}"): no right answer, so A is marked. Tap the right one.`);
      }
      cards.push(newCard({ question, options, answer, explanation }));
    });
    return { cards, problems };
  }
  const groups = clean.split(/\n\s*\n/).map((g) => g.split('\n').map((l) => l.trim()).filter(Boolean));
  for (const g of groups) {
    if (!g.length) continue;
    const question = g[0].replace(QUESTION_NO, '').trim();
    const options: string[] = [];
    let answer = -1;
    let answerText = '';
    let explanation = '';
    for (const l of g.slice(1)) {
      const am = l.match(ANSWER_LINE);
      if (am) {
        answerText = am[1];
        continue;
      }
      const em = l.match(EXPLAIN_LINE);
      if (em) {
        explanation = em[1].trim();
        continue;
      }
      if (options.length >= 4) continue;
      let o = l.replace(OPTION_LABEL, '');
      if (RIGHT_MARK.test(o)) {
        answer = options.length;
        o = o.replace(RIGHT_MARK, '').replace(RIGHT_MARK, '');
      }
      options.push(o.trim());
    }
    if (answer < 0 && answerText) answer = answerIndex(answerText, options);
    if (!question || options.length < 2) {
      problems.push(`"${question.slice(0, 40) || g[0].slice(0, 40)}": needs at least 2 options under the question, so it was skipped.`);
      continue;
    }
    if (answer < 0) {
      answer = 0;
      problems.push(`"${question.slice(0, 40)}": no right answer marked, so A is marked. Tap the right one.`);
    }
    cards.push(newCard({ question, options: [...options, '', '', ''].slice(0, 4), answer, explanation }));
  }
  return { cards, problems };
}

/** Does pasted text look like more than one question (so it should become cards)? */
export function looksLikeList(text: string): boolean {
  const t = text.replace(/\r/g, '').trim();
  if (t.includes('\t') && t.split('\n').filter((l) => l.trim()).length >= 1 && t.split('\t').length >= 4) return true;
  return t.split(/\n\s*\n/).filter((g) => g.trim().split('\n').length >= 3).length >= 1 && t.split('\n').length >= 3;
}

// ------------------------------------------------------------- the old question sheet

/** A question from the old sheet (used to open older saves). */
export interface QuizQuestion {
  round: Round;
  question: string;
  options: string[];
  answer: number;
  picture: string;
  row: number;
}

/** The name a picture is matched by: "Mona Lisa.JPG", "mona-lisa" and "monalisa" are all "monalisa". */
export function pictureKey(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/\.(png|jpe?g|webp|gif|bmp|avif|svg)$/, '')
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

const ROUND_WORDS: Record<string, Round> = {
  easy: 'easy', e: 'easy', '1': 'easy', level1: 'easy', 'आसान': 'easy',
  medium: 'medium', m: 'medium', '2': 'medium', level2: 'medium', 'मध्यम': 'medium', 'मीडियम': 'medium',
  hard: 'hard', h: 'hard', '3': 'hard', level3: 'hard', 'कठिन': 'hard', 'मुश्किल': 'hard',
};

/** Splits one CSV row (commas, "quoted, text" and "" for a quote). */
function csvCells(row: string): string[] {
  const out: string[] = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < row.length; i++) {
    const c = row[i];
    if (q) {
      if (c === '"' && row[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"' && !cur.trim()) q = true;
    else if (c === ',') {
      out.push(cur);
      cur = '';
    } else cur += c;
  }
  out.push(cur);
  return out;
}

/** The cells of a row: tabs (pasted from Google Sheets or Excel), else commas. */
export function rowCells(row: string): string[] {
  return (row.includes('\t') ? row.split('\t') : csvCells(row)).map((c) => c.trim());
}

const LETTERS = ['a', 'b', 'c', 'd'];

/** Reads the old pasted sheet. Columns: round, question, A, B, C, D, answer, picture. */
export function parseSheet(text: string): { questions: QuizQuestion[]; problems: { row: number; message: string }[] } {
  const questions: QuizQuestion[] = [];
  const problems: { row: number; message: string }[] = [];
  const rows = text.replace(/\r/g, '').split('\n');
  rows.forEach((raw, i) => {
    const row = i + 1;
    if (!raw.trim()) return;
    const cells = rowCells(raw);
    if (i === 0 && /^(round|level|राउंड)$/i.test(cells[0] ?? '')) return;
    const [r = '', question = '', a = '', b = '', c = '', d = '', ans = '', picture = ''] = cells;
    const round = ROUND_WORDS[r.toLowerCase().replace(/\s+/g, '')];
    if (!round) return void problems.push({ row, message: `Row ${row}: the round should be easy, medium or hard (it says "${r}").` });
    if (!question) return void problems.push({ row, message: `Row ${row}: the question is empty.` });
    const options = [a, b, c, d];
    while (options.length && !options[options.length - 1]) options.pop();
    if (options.length < 2) return void problems.push({ row, message: `Row ${row}: give at least 2 options (A and B).` });
    if (options.some((o) => !o)) return void problems.push({ row, message: `Row ${row}: an option in the middle is empty.` });
    const key = ans.trim().toLowerCase().replace(/[.)]$/, '');
    let answer = LETTERS.indexOf(key);
    if (answer < 0 && /^[1-4]$/.test(key)) answer = Number(key) - 1;
    if (answer < 0) answer = options.findIndex((o) => o.toLowerCase() === key);
    if (answer < 0 || answer >= options.length) return void problems.push({ row, message: `Row ${row}: the answer should be ${LETTERS.slice(0, options.length).join(', ').toUpperCase()} (it says "${ans}").` });
    questions.push({ round, question, options, answer, picture, row });
  });
  return { questions, problems };
}

// ------------------------------------------------------------- words

export const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

const WORDS = {
  en: {
    round: { easy: 'Easy', medium: 'Medium', hard: 'Hard' } as Record<Round, string>,
    roundTitle: (r: Round) => `${WORDS.en.round[r]} round`,
    level: (n: number) => `Level ${n}`,
    question: (n: number, of: number) => `Question ${n}/${of}`,
    canYou: (n: number) => `Can you answer all ${n} questions?`,
    todaysGame: "Today's game",
    sayRound: (r: Round) => `${WORDS.en.round[r]} round!`,
    sayAnswer: (letter: string, text: string) => `The answer is ${letter}, ${text}!`,
    sayGuess: (letter: string, text: string) => `Ooh, ooh! Is it ${letter}, ${text}?`,
  },
  hi: {
    round: { easy: 'आसान', medium: 'मीडियम', hard: 'मुश्किल' } as Record<Round, string>,
    roundTitle: (r: Round) => `${WORDS.hi.round[r]} राउंड`,
    level: (n: number) => `लेवल ${n}`,
    question: (n: number, of: number) => `सवाल ${n}/${of}`,
    canYou: (n: number) => `क्या आप सभी ${n} सवालों के जवाब दे सकते हैं?`,
    todaysGame: 'आज का खेल',
    sayRound: (r: Round) => `${WORDS.hi.round[r]} राउंड!`,
    sayAnswer: (letter: string, text: string) => `सही जवाब है ${letter}, ${text}!`,
    sayGuess: (letter: string, text: string) => `अरे अरे! क्या ${letter}, ${text} है?`,
  },
};
export const wordsFor = (lang: QuizLang) => WORDS[lang];

/** Fills {game} and {count} in a host's line. */
export const fillLine = (text: string, game: string, count: number) => text.replace(/\{game\}/gi, game).replace(/\{count\}/gi, String(count));

/** What a made voice is made from (same voices as ProDraw Studio). */
export const voiceKey = (voice: string, text: string) => `${voice}|${text.trim()}`;
