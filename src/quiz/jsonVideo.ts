/**
 * A whole video as one JSON file.
 *
 * You (or any AI, with the master prompt in docs/master-prompt.md) write the
 * questions, answers, host lines and picture names in one JSON file. Import
 * builds the full timeline from it; after that every block is edited by hand
 * as usual. Export writes the open video back out in the same format.
 *
 * Pictures: the app names every picture slot by one simple rule, so names
 * never clash across rounds and questions:
 *   bg.png        the video's background
 *   2-q3.png      round 2, question 3: the main picture
 *   2-q3-a.png    round 2, question 3: option A, clue 1 or the first thing
 *   2-q3-b.png    ... option B, clue 2, the second thing, and so on
 * Rounds are counted on the timeline (the channel intro, hello and ending
 * are not rounds). .jpg and .webp work too: only the name counts.
 */
import {
  HOST_VOICES,
  isRound,
  MUSIC,
  newCard,
  newGame,
  newGk4,
  newGameCard,
  newIntro,
  newOutro,
  newProject,
  newSting,
  cardProblem,
  STING_STYLES,
  uid,
  type Block,
  type Card,
  type GameCard,
  type GameId,
  type GameItem,
  type HostShow,
  type Line,
  type PictureSlot,
  type WantedPicture,
  type QuizLang,
  type QuizProject,
  type Round,
  type Speaker,
  type StingStyle,
  type TemplateId,
} from './model';
import { LOOK_PRESETS } from './look/presets';
import { templateOf } from './templates';
import type { FieldSpec } from './templates/types';

/** Every game a JSON block can use (12). */
export const JSON_GAMES: TemplateId[] = ['gk4', 'tf', 'animal', 'emoji', 'avb', 'odd', 'letter', 'country', 'shadow', 'count', 'pattern', 'mix'];

export type { PictureSlot, WantedPicture } from './model';

export interface JsonImport {
  /** The built video (null when the file could not be read at all). */
  project: QuizProject | null;
  /** Things that stopped the import. */
  errors: string[];
  /** Things to check (the video is still built). */
  warnings: string[];
  /** Every picture the video expects. */
  wanted: WantedPicture[];
  /** What the JSON's "notes" says (from the AI, to read before using the video). */
  notes?: string;
}

// ------------------------------------------------------------ picture names

const PIC_EXT = /\.(png|jpe?g|webp|gif|bmp|avif|svg)$/i;
const LETTERS = 'abcdefghijklmnopqrstuvwxyz';

/** The key a file name is matched by: "Photos/2-Q3-A.JPG" and "2 q3 a.png" are both "2-q3-a". */
export function nameKey(name: string): string {
  const base = name.trim().split(/[\\/]/).pop() ?? '';
  return base
    .toLowerCase()
    .replace(PIC_EXT, '')
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

/** The rule's file name for a picture slot. */
export function ruleName(round: number, question: number, slot: PictureSlot): string {
  if (slot === 'background') return 'bg.png';
  const base = `${round}-q${question}`;
  if (slot === 'picture') return `${base}.png`;
  const n = Number(slot.slice(5));
  return `${base}-${LETTERS[n] ?? n + 1}.png`;
}

/** True for names shaped like the rule (2-q3.png, 2-q3-a.png, bg.png). */
const ruleShaped = (name: string) => /^(bg|\d+-q\d+(-[a-z])?)$/.test(nameKey(name));

const isLink = (s: string) => /^https:\/\/\S+$/i.test(s.trim());
const isData = (s: string) => /^data:image\//i.test(s.trim());

/** Looks like a picture file name (has a picture extension). */
const isFileName = (s: string) => PIC_EXT.test(s.trim()) && !/\s{2,}/.test(s) && s.trim().length < 120;

// ------------------------------------------------------------ reading values

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '');
const first = (o: Obj, ...keys: string[]): unknown => {
  for (const k of keys) if (o[k] !== undefined && o[k] !== null) return o[k];
  return undefined;
};
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : v === undefined || v === null || v === '' ? [] : [v]);
const simple = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

/** A picture value: a file name, an https link, a data: picture, or true ("I want a picture here"). */
interface PicValue {
  want: boolean;
  name?: string;
  url?: string;
}
function picValue(v: unknown): PicValue {
  if (v === true) return { want: true };
  const s = str(v);
  if (!s || v === false) return { want: false };
  if (isLink(s) || isData(s)) return { want: true, url: s };
  return { want: true, name: s };
}

/** An item: "🐻", "Cheetah", "cheetah.png", {text, picture}. */
function itemValue(v: unknown): { text: string; pic: PicValue } {
  if (isObj(v)) return { text: str(first(v, 'text', 'name', 'emoji', 'word', 'label')), pic: picValue(first(v, 'picture', 'image', 'pic', 'file')) };
  const s = str(v);
  if (isLink(s) || isData(s) || isFileName(s)) return { text: '', pic: picValue(s) };
  return { text: s, pic: { want: false } };
}

function levelOf(v: unknown): Round | null {
  const s = simple(str(v));
  if (!s) return null;
  if (['easy', 'e', '1', 'level1', 'आसान'].includes(s)) return 'easy';
  if (['medium', 'm', '2', 'level2', 'normal', 'मध्यम'].includes(s)) return 'medium';
  if (['hard', 'h', '3', 'level3', 'difficult', 'कठिन'].includes(s)) return 'hard';
  return null;
}

const GAME_WORDS: Record<string, TemplateId> = {
  gk4: 'gk4', gk: 'gk4', quiz: 'gk4', generalknowledge: 'gk4', abcd: 'gk4', fouroptions: 'gk4', '4options': 'gk4',
  tf: 'tf', truefalse: 'tf', trueorfalse: 'tf',
  animal: 'animal', guesstheanimal: 'animal',
  emoji: 'emoji', emojiword: 'emoji', guessthewordfromemojis: 'emoji', guesstheword: 'emoji',
  avb: 'avb', aorb: 'avb', avsb: 'avb', aorbpicturequiz: 'avb',
  odd: 'odd', oddoneout: 'odd', spottheoddoneout: 'odd',
  letter: 'letter', nameitfromaletter: 'letter',
  country: 'country', guessthecountry: 'country',
  shadow: 'shadow', guesstheshadow: 'shadow',
  count: 'count', countthem: 'count',
  pattern: 'pattern', whatcomesnext: 'pattern',
  mix: 'mix', mixthecolours: 'mix', mixthecolors: 'mix', colourmix: 'mix', colormix: 'mix',
};
const gameOf = (v: unknown): TemplateId | null => GAME_WORDS[simple(str(v))] ?? null;

function speakerOf(v: unknown): Speaker | null {
  const s = simple(str(v));
  return s === 'zubo' ? 'zubo' : s === 'dinko' ? 'dinko' : null;
}

function linesOf(v: unknown, where: string, warn: (m: string) => void): Line[] {
  const out: Line[] = [];
  list(v).forEach((x, i) => {
    if (typeof x === 'string') {
      // "Zubo: Hello!" also works.
      const m = /^\s*(zubo|dinko)\s*:\s*(.+)$/i.exec(x);
      if (m) out.push({ id: uid(), who: m[1].toLowerCase() as Speaker, text: m[2].trim() });
      else if (x.trim()) out.push({ id: uid(), who: out.length % 2 ? 'dinko' : 'zubo', text: x.trim() });
      return;
    }
    if (!isObj(x)) return;
    const text = str(first(x, 'text', 'line', 'say'));
    const who = speakerOf(first(x, 'who', 'host', 'speaker'));
    if (!text) return warn(`${where}, line ${i + 1}: the line has no text.`);
    if (!who) warn(`${where}, line ${i + 1}: "who" should be "zubo" or "dinko". I gave it to Zubo.`);
    out.push({ id: uid(), who: who ?? 'zubo', text });
  });
  return out;
}

// ------------------------------------------------------------ parsing the text

/** Reads JSON text, even with ``` fences or a sentence around it. Errors say the line. */
export function readJsonText(text: string): { value: unknown; error: string } {
  let t = text.replace(/^﻿/, '').trim();
  const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(t);
  if (fence) t = fence[1].trim();
  const a = t.indexOf('{');
  const b = t.lastIndexOf('}');
  if (a < 0 || b < a) return { value: null, error: 'This is not JSON: it should start with { and end with }.' };
  t = t.slice(a, b + 1);
  // Curly quotes from phones and chat apps break JSON.
  t = t.replace(/[“”]/g, '"');
  try {
    return { value: JSON.parse(t), error: '' };
  } catch (e) {
    const msg = (e as Error).message;
    const pos = /position (\d+)/i.exec(msg);
    let where = '';
    if (pos) {
      const before = t.slice(0, Number(pos[1]));
      where = ` (line ${before.split('\n').length})`;
    }
    const lc = /line (\d+) column (\d+)/i.exec(msg);
    if (!where && lc) where = ` (line ${lc[1]})`;
    return { value: null, error: `The JSON has a mistake${where}: ${msg}. A missing comma or quote is the usual cause.` };
  }
}

// ------------------------------------------------------------ building a video

interface Want {
  pic: PicValue;
  slot: PictureSlot;
  what: string;
}

/** Turns one question into a card; `wants` gets the pictures it needs. */
function gameCard(game: GameId, q: Obj, wants: Want[], at: string, warn: (m: string) => void): GameCard {
  const c = newGameCard();
  const want = (v: unknown, slot: PictureSlot, what: string) => {
    const pic = picValue(v);
    if (pic.want) wants.push({ pic, slot, what });
  };
  const items = (v: unknown, label: (i: number, text: string) => string): GameItem[] =>
    list(v).map((x, i) => {
      const it = itemValue(x);
      if (it.pic.want) wants.push({ pic: it.pic, slot: `item:${i}`, what: label(i, it.text) });
      return { text: it.text, picture: null };
    });
  const pickOf = (answer: unknown, its: GameItem[], raw: unknown[]): number => {
    if (typeof answer === 'number') return answer - 1;
    const a = str(answer);
    if (/^[a-z]$/i.test(a) && its.length <= 26) return LETTERS.indexOf(a.toLowerCase());
    const i = its.findIndex((x) => x.text && simple(x.text) === simple(a));
    if (i >= 0) return i;
    // The answer may be a picture's file name.
    return raw.findIndex((x) => simple(str(isObj(x) ? first(x, 'picture', 'image') : x)) === simple(a));
  };
  const optionsRaw = list(first(q, 'options', 'choices', 'answers_to_pick'));

  c.explanation = str(first(q, 'explanation', 'explain', 'fact'));
  const t = Number(first(q, 'time', 'seconds'));
  if (t > 0) c.time = Math.min(60, t);

  switch (game) {
    case 'tf': {
      c.prompt = str(first(q, 'statement', 'question', 'prompt'));
      const a = first(q, 'answer', 'true', 'truth');
      const s = simple(str(a));
      if (a === true || ['true', 't', 'yes', 'सच', 'सही'].includes(s)) c.truth = true;
      else if (a === false || ['false', 'f', 'no', 'गलत', 'झूठ'].includes(s)) c.truth = false;
      else warn(`${at}: "answer" should be true or false.`);
      want(first(q, 'picture', 'image'), 'picture', 'picture (optional)');
      break;
    }
    case 'animal':
      c.answer = str(first(q, 'answer', 'animal'));
      want(first(q, 'picture', 'image'), 'picture', `the animal: ${c.answer}`);
      c.items = items(first(q, 'clues', 'clue'), (i) => `clue ${i + 1}`);
      break;
    case 'emoji':
      c.items = items(first(q, 'clues', 'emojis', 'clue'), (i, text) => `clue ${i + 1}${text ? `: ${text}` : ''}`);
      c.answer = str(first(q, 'answer', 'word'));
      want(first(q, 'picture', 'image'), 'picture', `reveal: ${c.answer}`);
      break;
    case 'avb': {
      c.prompt = str(first(q, 'question', 'prompt'));
      c.items = items(optionsRaw, (i, text) => `option ${LETTERS[i].toUpperCase()}${text ? `: ${text}` : ''}`);
      c.pick = pickOf(first(q, 'answer'), c.items, optionsRaw);
      break;
    }
    case 'odd': {
      c.prompt = str(first(q, 'question', 'prompt'));
      const raw = [first(q, 'same', 'repeat', 'repeats'), first(q, 'different', 'odd', 'oddone')];
      if (raw[0] === undefined && optionsRaw.length >= 2) raw.splice(0, 2, optionsRaw[0], optionsRaw[1]);
      c.items = items(raw, (i, text) => `${i === 0 ? 'the one that repeats' : 'the different one'}${text ? `: ${text}` : ''}`);
      break;
    }
    case 'letter':
      c.prompt = str(first(q, 'letter')).slice(0, 1).toUpperCase();
      c.answer = str(first(q, 'question', 'prompt'));
      c.items = items(first(q, 'answers', 'answer'), (i, text) => `answer ${i + 1}${text ? `: ${text}` : ''}`);
      break;
    case 'country':
      c.answer = str(first(q, 'answer', 'country'));
      want(first(q, 'picture', 'image', 'photo'), 'picture', `photo of ${c.answer}`);
      break;
    case 'shadow': {
      c.prompt = str(first(q, 'thing', 'emoji', 'prompt'));
      c.items = items(optionsRaw, (i, text) => `option ${i + 1}: ${text}`);
      c.pick = pickOf(first(q, 'answer'), c.items, optionsRaw);
      const right = c.items[c.pick]?.text ?? '';
      want(first(q, 'picture', 'image'), 'picture', `the thing (a cut-out PNG): ${right || c.prompt}`);
      break;
    }
    case 'count':
      c.prompt = str(first(q, 'thing', 'emoji', 'prompt'));
      c.answer = str(first(q, 'answer', 'count', 'how_many'));
      want(first(q, 'picture', 'image'), 'picture', `the thing to count${c.prompt ? ` (${c.prompt})` : ''}`);
      break;
    case 'pattern': {
      const raw = [...list(first(q, 'pattern', 'sequence', 'items'))];
      const ans = first(q, 'answer', 'next');
      if (ans !== undefined) raw.push(ans);
      c.items = items(raw, (i, text) => `${i === raw.length - 1 ? 'the answer' : `step ${i + 1}`}${text ? `: ${text}` : ''}`);
      break;
    }
    case 'mix':
      c.items = items(first(q, 'colours', 'colors', 'mix'), () => '').map((x) => ({ ...x, picture: null }));
      c.answer = str(first(q, 'answer', 'makes', 'result'));
      break;
  }
  if ((game === 'avb' || game === 'shadow') && (c.pick < 0 || c.pick >= c.items.length)) {
    warn(`${at}: the answer is not one of the options. I picked the first one; tap the right one in the editor.`);
    c.pick = 0;
  }
  return c;
}

/** Turns one 4-option question into a card. */
function gk4Card(q: Obj, wants: Want[], at: string, warn: (m: string) => void): Card {
  const c = newCard();
  c.question = str(first(q, 'question', 'prompt'));
  const raw = list(first(q, 'options', 'choices'));
  if (raw.length > 4) warn(`${at}: only 4 options fit. I kept the first 4.`);
  raw.slice(0, 4).forEach((x, i) => {
    const it = itemValue(x);
    c.options[i] = it.text;
    if (it.pic.want) wants.push({ pic: it.pic, slot: `item:${i}`, what: `option ${LETTERS[i].toUpperCase()}${it.text ? `: ${it.text}` : ''}` });
  });
  for (const [i, x] of list(first(q, 'optionPictures', 'option_pictures')).slice(0, 4).entries()) {
    const pic = picValue(x);
    if (pic.want && !wants.some((w) => w.slot === `item:${i}`)) wants.push({ pic, slot: `item:${i}`, what: `option ${LETTERS[i].toUpperCase()}: ${c.options[i]}` });
  }
  const a = first(q, 'answer', 'correct');
  const opts = c.options.slice(0, raw.length);
  let n = -1;
  if (typeof a === 'number') n = a - 1;
  else if (/^[a-d]$/i.test(str(a))) n = LETTERS.indexOf(str(a).toLowerCase());
  else n = opts.findIndex((o) => o && simple(o) === simple(str(a)));
  if (n < 0 || n >= Math.max(2, opts.length)) {
    warn(`${at}: the answer "${str(a)}" is not one of the options. I picked A; tap the right one in the editor.`);
    n = 0;
  }
  c.answer = n;
  const pic = picValue(first(q, 'picture', 'image'));
  if (pic.want) wants.push({ pic, slot: 'picture', what: 'question picture' });
  c.explanation = str(first(q, 'explanation', 'explain', 'fact'));
  const t = Number(first(q, 'time', 'seconds'));
  if (t > 0) c.time = Math.min(60, t);
  return c;
}

/** The card with every wanted picture slot filled (to check it as if the pictures were there). */
function withStandIns<T extends Card | GameCard>(c: T, wants: Want[]): T {
  const x = structuredClone(c) as T;
  for (const w of wants) setSlot(x, w.slot, 'x');
  return x;
}

/** Puts a picture into a card's slot. */
export function setSlot(c: Card | GameCard, slot: PictureSlot, src: string | null) {
  if (slot === 'background') return;
  if (slot === 'picture') {
    c.picture = src;
    return;
  }
  const i = Number(slot.slice(5));
  if ('optionPictures' in c) c.optionPictures[i] = src;
  else if (c.items[i]) c.items[i] = { ...c.items[i], picture: src };
}
export function getSlot(c: Card | GameCard, slot: PictureSlot): string | null {
  if (slot === 'background') return null;
  if (slot === 'picture') return c.picture;
  const i = Number(slot.slice(5));
  return 'optionPictures' in c ? (c.optionPictures[i] ?? null) : (c.items[i]?.picture ?? null);
}

const levelName = (r: Round) => r[0].toUpperCase() + r.slice(1);

/**
 * Builds a whole video from JSON (text or an object). Pictures are left empty:
 * `wanted` lists them by file name (fill them with `fillPictures`).
 * `keep` is the open video, whose host pictures are kept.
 */
export function fromJson(input: string | unknown, id = uid(), keep?: QuizProject): JsonImport {
  const errors: string[] = [];
  const warnings: string[] = [];
  const warn = (m: string) => warnings.push(m);
  let v = input;
  if (typeof input === 'string') {
    const r = readJsonText(input);
    if (r.error) return { project: null, errors: [r.error], warnings, wanted: [] };
    v = r.value;
  }
  if (!isObj(v)) return { project: null, errors: ['The JSON should be one { … } object with "blocks" in it.'], warnings, wanted: [] };

  const short = /^(short|shorts|vertical|tall)$/i.test(str(first(v, 'mode', 'format')));
  const lang: QuizLang = /^(hi|hindi)$/i.test(str(first(v, 'language', 'lang'))) ? 'hi' : 'en';
  const p = newProject(id);
  p.title = str(v.title) || 'My quiz';
  p.voice = { lang, ...HOST_VOICES[lang], lines: {} };
  if (short) p.format = 'short';
  if (keep) p.hosts = { ...p.hosts, zubo: { ...keep.hosts.zubo, show: undefined, blocks: undefined }, dinko: { ...keep.hosts.dinko, show: undefined, blocks: undefined } };
  delete p.hosts.zubo.show;
  delete p.hosts.zubo.blocks;
  delete p.hosts.dinko.show;
  delete p.hosts.dinko.blocks;

  // Style (a preset by id or name).
  const style = str(first(v, 'style', 'preset', 'look'));
  if (style) {
    const pre = LOOK_PRESETS.find((x) => simple(x.id) === simple(style) || simple(x.name) === simple(style));
    if (pre) p.look = structuredClone(pre.look);
    else warn(`Style "${style}" is not a preset. Presets: ${LOOK_PRESETS.map((x) => x.id).join(', ')}. I used the game's own look.`);
  }
  // Music.
  const music = first(v, 'music');
  if (music === false || /^(none|no|off|nomusic)$/i.test(simple(str(music)))) p.music = '';
  else if (str(music)) {
    const m = MUSIC.find((x) => x.src && (simple(x.name).includes(simple(str(music))) || simple(str(music)).includes(simple(x.name)) || x.src.includes(simple(str(music)))));
    if (m) p.music = m.src;
    else warn(`Music "${str(music)}" is not in the list (${MUSIC.filter((x) => x.src).map((x) => x.name.toLowerCase()).join(', ')}, none). I kept Sunny marimba.`);
  }

  const blocks: Block[] = [];
  const wants: { block: string; card: string; round: number; q: number; section: string; w: Want }[] = [];

  // Channel intro (long videos have it unless it is false).
  const ci = first(v, 'channelIntro', 'channel_intro', 'sting');
  if (ci !== false && (!short || isObj(ci) || ci === true)) {
    const s = newSting();
    if (isObj(ci)) {
      if (str(ci.channel)) s.channel = str(ci.channel);
      const st = simple(str(ci.style));
      if (st) {
        if (STING_STYLES.some((x) => x.id === st)) s.style = st as StingStyle;
        else warn(`Channel intro style "${str(ci.style)}" should be one of ${STING_STYLES.map((x) => x.id).join(', ')}.`);
      }
    }
    blocks.push(s);
  }
  // Hello (intro): on in long videos unless false; off in Shorts unless given.
  const intro = first(v, 'intro', 'hello');
  if (intro !== false && (!short || isObj(intro) || Array.isArray(intro))) {
    const b = newIntro();
    const io = isObj(intro) ? intro : Array.isArray(intro) ? { lines: intro } : {};
    b.game = str(first(io, 'game', 'name')) || p.title;
    if (io.lines !== undefined) b.lines = linesOf(io.lines, 'Intro', warn);
    if (typeof io.subscribe === 'boolean') b.subscribe = io.subscribe;
    blocks.push(b);
  }

  // The rounds.
  const raw = list(first(v, 'blocks', 'rounds', 'games'));
  if (!raw.length) errors.push('There are no "blocks": add at least one game block with questions.');
  let round = 0;
  const roundHosts: { id: string; hosts: Speaker[] | null }[] = [];
  raw.forEach((rb, bi) => {
    const where = `Block ${bi + 1}`;
    if (!isObj(rb)) return errors.push(`${where} is not a { … } object.`);
    const game = gameOf(first(rb, 'game', 'type', 'template'));
    if (!game) return errors.push(`${where}: "game" should be one of ${JSON_GAMES.join(', ')} (it says "${str(first(rb, 'game', 'type'))}").`);
    const level = levelOf(first(rb, 'level', 'difficulty', 'round')) ?? 'easy';
    if (!levelOf(first(rb, 'level', 'difficulty'))) warn(`${where}: "level" should be easy, medium or hard. I used easy.`);
    round++;
    const t = templateOf(game);
    const section = `Round ${round}: ${t.name} (${levelName(level)})`;
    const qs = list(first(rb, 'questions', 'cards'));
    if (!qs.length) warn(`${section}: it has no questions.`);
    let b: Block;
    if (game === 'gk4') {
      const cards: Card[] = [];
      qs.forEach((q, qi) => {
        const at = `${section}, question ${qi + 1}`;
        if (!isObj(q)) return warn(`${at} is not a { … } object; I left it out.`);
        const ws: Want[] = [];
        const c = gk4Card(q, ws, at, warn);
        const prob = cardProblem(withStandIns(c, ws));
        if (prob) warn(`${at}: ${prob}`);
        cards.push(c);
        ws.forEach((w) => wants.push({ block: '', card: c.id, round, q: cards.length, section, w }));
      });
      b = newGk4(level, cards);
    } else {
      const spec = t.game!;
      const cards: GameCard[] = [];
      const itemsField = spec.fields.find((f): f is Extract<FieldSpec, { kind: 'items' }> => f.kind === 'items');
      qs.forEach((q, qi) => {
        const at = `${section}, question ${qi + 1}`;
        if (!isObj(q)) return warn(`${at} is not a { … } object; I left it out.`);
        const ws: Want[] = [];
        let c = gameCard(game as GameId, q, ws, at, warn);
        if (itemsField && c.items.length > itemsField.max) {
          warn(`${at}: only ${itemsField.max} fit here. I kept the first ${itemsField.max}.`);
          c.items = c.items.slice(0, itemsField.max);
          for (let i = ws.length - 1; i >= 0; i--) if (ws[i].slot.startsWith('item:') && Number(ws[i].slot.slice(5)) >= itemsField.max) ws.splice(i, 1);
        }
        if (spec.tidy) c = spec.tidy(c);
        const prob = spec.problem(withStandIns(c, ws));
        if (prob) warn(`${at}: ${prob}`);
        cards.push(c);
        ws.forEach((w) => wants.push({ block: '', card: c.id, round, q: cards.length, section, w }));
      });
      b = { ...newGame(game as GameId, level, cards, spec.time[level]) };
    }
    const rbObj = b as Block & { time: number; explain: boolean; dinkoGuess: boolean; cards: { explanation: string }[] };
    const time = Number(first(rb, 'time', 'seconds'));
    if (time > 0) rbObj.time = Math.min(60, time);
    const ex = first(rb, 'explain', 'explanations');
    rbObj.explain = typeof ex === 'boolean' ? ex : rbObj.cards.some((c) => !!c.explanation);
    const dg = first(rb, 'dinkoGuess', 'dinko_guess');
    if (typeof dg === 'boolean') rbObj.dinkoGuess = dg;
    for (const w of wants) if (!w.block && w.round === round) w.block = b.id;
    const h = first(rb, 'hosts');
    roundHosts.push({ id: b.id, hosts: h === undefined ? null : list(h).map(speakerOf).filter((x): x is Speaker => !!x) });
    blocks.push(b);
  });

  // Ending.
  const end = first(v, 'ending', 'outro', 'goodbye');
  if (end !== false) {
    const b = newOutro();
    if (short) b.lines = b.lines.slice(0, 1);
    const eo = isObj(end) ? end : Array.isArray(end) ? { lines: end } : {};
    if (str(eo.title)) b.title = str(eo.title);
    if (eo.lines !== undefined) b.lines = linesOf(eo.lines, 'Ending', warn);
    blocks.push(b);
  }
  p.blocks = blocks;

  // Hosts: where Zubo and Dinko show.
  const hosts = first(v, 'hosts');
  if (hosts === false) p.hosts.on = false;
  const byBlock = roundHosts.some((r) => r.hosts);
  for (const who of ['zubo', 'dinko'] as Speaker[]) {
    const raw = isObj(hosts) ? simple(str(hosts[who])) : '';
    const named: Record<string, HostShow> = { all: 'all', whole: 'all', yes: 'all', true: 'all', intro: 'intro', introonly: 'intro', none: 'none', no: 'none', hidden: 'none', false: 'none', off: 'none', some: 'some', picked: 'some' };
    let show = named[raw];
    if (raw && !show) warn(`Hosts: "${who}" should be all, intro, some or none.`);
    if (!show && byBlock) show = 'some';
    if (!show || show === 'all') continue;
    const art = p.hosts[who];
    art.show = show;
    if (show === 'some') {
      const ids = new Set(roundHosts.filter((r) => !r.hosts || r.hosts.includes(who)).map((r) => r.id));
      art.blocks = blocks.filter((b) => !isRound(b) || ids.has(b.id)).map((b) => b.id);
    }
  }

  // Pictures: name them by the rule.
  const wanted: WantedPicture[] = [];
  const bg = picValue(first(v, 'background', 'bg'));
  if (bg.want) wanted.push(toWanted(bg, 'bg.png', '', '', 'background', 'Background of the whole video', 'Whole video', warn));
  for (const x of wants) wanted.push(toWanted(x.w.pic, ruleName(x.round, x.q, x.w.slot), x.block, x.card, x.w.slot, `Round ${x.round} · Q${x.q} · ${x.w.what}`, x.section, warn));
  // "pictureNotes": ["2-q3.png: a zebra on white", ...] or { "2-q3.png": "..." }.
  const notes = first(v, 'pictureNotes', 'picture_notes', 'pictures');
  const noteOf = new Map<string, string>();
  if (isObj(notes)) for (const [k, x] of Object.entries(notes)) noteOf.set(nameKey(k), str(x));
  else
    for (const x of list(notes)) {
      const m = /^\s*([^:]+?)\s*[:\-–]\s+(.+)$/.exec(str(x));
      if (m) noteOf.set(nameKey(m[1]), m[2].trim());
    }
  for (const w of wanted) {
    const n = noteOf.get(nameKey(w.name)) ?? (w.also ? noteOf.get(nameKey(w.also)) : undefined);
    if (n) w.note = n.slice(0, 160);
  }
  // The same file named twice.
  const seen = new Map<string, WantedPicture[]>();
  for (const w of wanted) if (w.also) seen.set(nameKey(w.also), [...(seen.get(nameKey(w.also)) ?? []), w]);
  for (const [, ws] of seen) if (ws.length > 1) warn(`"${ws[0].also}" is named ${ws.length} times (${ws.map((w) => w.name).join(', ')}). The same picture goes into each. If they should differ, give them the names ${ws.map((w) => w.name).join(', ')}.`);

  if (short) {
    const n = p.blocks.filter(isRound).reduce((s, b) => s + b.cards.length, 0);
    if (n > 4) warn(`This Short has ${n} questions. A Short stays under a minute, so 2 or 3 questions work best.`);
  }
  const rawNotes = first(v, 'notes', 'note');
  const aiNotes = list(rawNotes).map(str).filter(Boolean).join(' ').slice(0, 2000);
  if (errors.length) return { project: null, errors, warnings, wanted: [], ...(aiNotes ? { notes: aiNotes } : {}) };
  p.wanted = wanted;
  p.updated = Date.now();
  // Pictures inside the file (data:) go straight in.
  const inline = new Map(wanted.filter((w) => w.url && isData(w.url)).map((w) => [w.url!, w.url!]));
  const made = inline.size ? fillPictures(p, new Map(), inline).project : p;
  return { project: made, errors, warnings, wanted, ...(aiNotes ? { notes: aiNotes } : {}) };
}

function toWanted(pic: PicValue, name: string, block: string, card: string, slot: PictureSlot, what: string, section: string, warn: (m: string) => void): WantedPicture {
  const w: WantedPicture = { name, block, card, slot, what, section };
  if (pic.url) w.url = pic.url;
  if (pic.name && nameKey(pic.name) !== nameKey(name)) {
    if (ruleShaped(pic.name)) warn(`"${pic.name}" is in the wrong place by the naming rule: this picture is ${name}. I used ${name}.`);
    else w.also = pic.name;
  }
  return w;
}

// ------------------------------------------------------------ pictures

/** Finds a wanted picture's card in the video. */
function slotCard(p: QuizProject, w: WantedPicture): Card | GameCard | null {
  const b = p.blocks.find((x) => x.id === w.block);
  if (!b || !isRound(b)) return null;
  return (b.cards as (Card | GameCard)[]).find((c) => c.id === w.card) ?? null;
}

/** Is a wanted picture in the video already? (null: its card was deleted). */
export function wantedFilled(p: QuizProject, w: WantedPicture): boolean | null {
  if (w.slot === 'background') return !!p.background;
  const c = slotCard(p, w);
  return c ? !!getSlot(c, w.slot) : null;
}

/** The wanted pictures whose cards are still in the video, with found or missing. */
export function pictureList(p: QuizProject): { w: WantedPicture; found: boolean }[] {
  const out: { w: WantedPicture; found: boolean }[] = [];
  for (const w of p.wanted ?? []) {
    const f = wantedFilled(p, w);
    if (f !== null) out.push({ w, found: f });
  }
  return out;
}

/** The names of the pictures still missing. */
export const missingPictures = (p: QuizProject) => pictureList(p).filter((x) => !x.found).map((x) => x.w);

/** Fills wanted pictures from files (key: `nameKey` of the file name → picture). Returns the video and the names filled. */
export function fillPictures(p: QuizProject, files: Map<string, string>, links?: Map<string, string>): { project: QuizProject; filled: string[] } {
  const filled: string[] = [];
  const q = structuredClone(p);
  for (const w of q.wanted ?? []) {
    const src = files.get(nameKey(w.name)) ?? (w.also ? files.get(nameKey(w.also)) : undefined) ?? (w.url ? links?.get(w.url) : undefined);
    if (!src) continue;
    if (w.slot === 'background') {
      q.background = src;
      filled.push(w.name);
      continue;
    }
    const c = slotCard(q, w);
    if (!c) continue;
    setSlot(c, w.slot, src);
    filled.push(w.name);
  }
  return { project: filled.length ? { ...q, updated: Date.now() } : p, filled };
}

/** The picture list as text to copy, grouped by section. */
export function pictureListText(p: QuizProject, only: 'all' | 'missing' = 'all'): string {
  const groups = new Map<string, string[]>();
  for (const { w, found } of pictureList(p)) {
    if (only === 'missing' && found) continue;
    const g = groups.get(w.section) ?? [];
    g.push(`${w.name}  ${w.what.replace(/^Round \d+ · /, '')}${w.note ? ` (${w.note})` : ''}${only === 'all' ? (found ? '  (found)' : '  (missing)') : ''}${w.also ? `  (or ${w.also})` : ''}`);
    groups.set(w.section, g);
  }
  return [...groups].map(([s, lines]) => `${s}\n${lines.join('\n')}`).join('\n\n');
}

// ------------------------------------------------------------ export

/** Writes the open video as JSON (the same format Import reads). */
export function toJson(p: QuizProject, opts: { pictures?: boolean } = {}): { text: string; left: string[] } {
  const left: string[] = [];
  const names = new Map<string, string>();
  for (const w of p.wanted ?? []) names.set(`${w.card}|${w.slot}`, w.name);
  const pic = (card: string, slot: PictureSlot, src: string | null, round: number, q: number): string | undefined => {
    // A picture still missing keeps its name, so it is wanted again after import.
    if (!src) return names.get(`${card}|${slot}`);
    if (opts.pictures && /^data:/.test(src)) return src;
    return names.get(`${card}|${slot}`) ?? ruleName(round, q, slot);
  };
  const out: Obj = { version: 1, title: p.title, mode: p.format === 'short' ? 'shorts' : 'long', language: p.voice.lang };
  const preset = LOOK_PRESETS.find((x) => JSON.stringify(x.look) === JSON.stringify(p.look ?? {}));
  if (preset) out.style = preset.id;
  else left.push('your own style changes (pick a preset after import)');
  const m = MUSIC.find((x) => x.src === p.music);
  out.music = !p.music ? 'none' : m ? m.name.toLowerCase() : 'sunny marimba';
  if (!p.hosts.on) out.hosts = false;
  else {
    const h: Obj = {};
    for (const who of ['zubo', 'dinko'] as Speaker[]) h[who] = p.hosts[who].show ?? 'all';
    out.hosts = h;
  }
  const bgName = p.wanted?.find((w) => w.slot === 'background')?.name;
  if (!p.background && bgName) out.background = bgName;
  if (p.background) out.background = opts.pictures && /^data:/.test(p.background) ? p.background : (p.wanted?.find((w) => w.slot === 'background')?.name ?? 'bg.png');
  const sting = p.blocks.find((b) => b.template === 'sting');
  out.channelIntro = sting && sting.template === 'sting' ? { channel: sting.channel, style: sting.style } : false;
  const intro = p.blocks.find((b) => b.template === 'intro');
  out.intro = intro && intro.template === 'intro' ? { game: intro.game, subscribe: intro.subscribe, lines: intro.lines.map((l) => ({ who: l.who, text: l.text })) } : false;
  const blocks: Obj[] = [];
  let round = 0;
  for (const b of p.blocks) {
    if (b.template === 'media') left.push('your own video / picture blocks');
    if (b.overlays?.length) left.push('overlays on blocks');
    if (!isRound(b)) continue;
    round++;
    const game = b.template;
    const o: Obj = { game, level: b.difficulty, time: b.time, explain: b.explain, dinkoGuess: b.dinkoGuess };
    const some = (['zubo', 'dinko'] as Speaker[]).filter((w) => p.hosts[w].show === 'some');
    if (some.length) o.hosts = (['zubo', 'dinko'] as Speaker[]).filter((w) => p.hosts[w].show !== 'some' || (p.hosts[w].blocks ?? []).includes(b.id));
    const questions: Obj[] = [];
    b.cards.forEach((c: Card | GameCard, i: number) => {
      const qn = i + 1;
      const q: Obj = {};
      const item = (it: GameItem, k: number) => {
        const pp = pic(c.id, `item:${k}`, it.picture, round, qn);
        return pp ? (it.text ? { text: it.text, picture: pp } : pp) : it.text;
      };
      if (game === 'gk4') {
        const g = c as Card;
        q.question = g.question;
        q.options = g.options.filter((x, k) => x || g.optionPictures[k]).map((x, k) => {
          const pp = pic(g.id, `item:${k}`, g.optionPictures[k], round, qn);
          return pp ? { text: x, picture: pp } : x;
        });
        q.answer = LETTERS[g.answer].toUpperCase();
      } else {
        const g = c as GameCard;
        const items = g.items.map(item);
        switch (game) {
          case 'tf': q.statement = g.prompt; q.answer = g.truth; break;
          case 'animal': q.answer = g.answer; q.clues = items; break;
          case 'emoji': q.clues = items; q.answer = g.answer; break;
          case 'avb': q.question = g.prompt; q.options = items; q.answer = LETTERS[g.pick]?.toUpperCase() ?? 'A'; break;
          case 'odd': if (g.prompt) q.question = g.prompt; q.same = items[0] ?? ''; q.different = items[1] ?? ''; break;
          case 'letter': q.letter = g.prompt; if (g.answer) q.question = g.answer; q.answers = items; break;
          case 'country': q.answer = g.answer; break;
          case 'shadow': if (g.prompt) q.thing = g.prompt; q.options = items; q.answer = g.items[g.pick]?.text ?? ''; break;
          case 'count': if (g.prompt) q.thing = g.prompt; q.answer = Number(g.answer) || g.answer; break;
          case 'pattern': q.pattern = items.slice(0, -1); q.answer = items[items.length - 1] ?? ''; break;
          case 'mix': q.colours = g.items.map((x) => x.text); q.answer = g.answer; break;
        }
      }
      const main = pic(c.id, 'picture', c.picture, round, qn);
      if (main) q.picture = main;
      if (c.explanation) q.explanation = c.explanation;
      if (c.time) q.time = c.time;
      questions.push(q);
    });
    o.questions = questions;
    blocks.push(o);
  }
  out.blocks = blocks;
  const outro = p.blocks.find((b) => b.template === 'outro');
  out.ending = outro && outro.template === 'outro' ? { title: outro.title, lines: outro.lines.map((l) => ({ who: l.who, text: l.text })) } : false;
  if (p.audio?.length) left.push('your own sounds');
  return { text: JSON.stringify(out, null, 2), left: [...new Set(left)] };
}
