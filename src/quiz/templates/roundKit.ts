/**
 * What the game rounds share (True or False, A vs B, Spot the odd one, Emoji
 * word, Guess the animal, Name from a letter, Country without vowels): how a
 * round is built into scenes and voice lines, pasting a list of cards, and a
 * few drawing pieces (title, timer bar, photo card, label, confetti, the
 * hosts, the explanation). Each game draws its own screen in its own file, so
 * each looks different; only these small pieces are the same.
 */
import { newGameCard, rowCells, truthWord, type GameBlock, type GameCard, type QuizLang, type Round } from '../model';
import { bubble, drawHosts, hostShown } from '../draw/hosts';
import {
  bump, chunkyBox, clamp01, coverImage, isDark, easeOutBack, easeOutCubic, fitText, font, H, INK, isTall, mix, prog, rand, rr, textBlock, W, withScale, type Ctx,
} from '../draw/kit';
import type { Img } from '../mascot';
import { star } from '../mascot';
import { questionTimes, type QuestionTimes } from './gk4';
import { activeLook, element, fillOf, inkOf, ownEntrance, activeSceneTime, ownConfettiOff } from '../look/active';
import { cardStyle, drawTitleCard } from '../look/cards';
import { timerState, timerStyle } from '../look/timers';

/**
 * For a part drawn with a progress k (0..1): how long ago it "came in", so its
 * style's entrance runs over the same time. Once it is fully in, the clock
 * keeps running with the scene, so text animations (typewriter, wave) go on.
 */
export const sinceOf = (k: number) => (k <= 0 ? -1 : k < 1 ? k * 0.55 : Math.max(0.55, activeSceneTime()));
import type { Builder, Frame, GameSpec, Scene, Template } from './types';
import { cardHosts, explainCard, TALL, tallBox } from './tall';
export { TALL, tallBox, wt } from './tall';

// ------------------------------------------------------------- building a round

/** A question scene of a game round. */
export interface GameQuestion<E = unknown> {
  card: GameCard;
  /** Question number in the whole video, and how many there are. */
  n: number;
  total: number;
  round: Round;
  times: QuestionTimes;
  /** What Dinko shouts (null = he stays quiet). */
  guess: string | null;
  /** What Zubo says at the reveal. */
  answer: string;
  explanation: string;
  /** The game's own data (worked out once, not every frame). */
  extra: E;
}

/** The level card that starts a round. */
export interface GameRoundData {
  round: Round;
  level: number;
  title: string;
}

/** What makes one game different when it is built. */
export interface GameRules<E> {
  /** The game's name ("True or False"), in the video's language. */
  title(lang: QuizLang): string;
  /** What Zubo reads out for the question. */
  question(c: GameCard, lang: QuizLang): string;
  /** What Zubo says at the reveal. */
  answer(c: GameCard, lang: QuizLang, round: Round): string;
  /** What Dinko shouts when the Dinko switch is on ('' = nothing). */
  guess(c: GameCard, lang: QuizLang, n: number): string;
  /** How many things slide in one by one after the card (sets their times). */
  parts(c: GameCard): number;
  /** The game's own data for drawing. */
  extra(c: GameCard, n: number, round: Round): E;
  /** Extra sounds at the parts' times. */
  sounds?(x: Builder, start: number, t: QuestionTimes, c: GameCard): void;
}

const ROUND_NAMES: Record<QuizLang, Record<Round, string>> = {
  en: { easy: 'Easy', medium: 'Medium', hard: 'Hard' },
  hi: { easy: 'आसान', medium: 'मीडियम', hard: 'मुश्किल' },
};
export const roundName = (lang: QuizLang, r: Round) => ROUND_NAMES[lang][r];

export function buildGame<E>(b: GameBlock, x: Builder, spec: GameSpec, rules: GameRules<E>, splash: string) {
  const cards = b.cards.filter((c) => !spec.problem(c));
  if (!cards.length) return;
  const lang = x.p.voice.lang;
  const title = rules.title(lang);
  const group = `${b.template}-${b.id}`;
  {
    const start = x.t;
    const say = lang === 'hi' ? `${title}! ${roundName(lang, b.difficulty)} राउंड!` : `${title}! ${roundName(lang, b.difficulty)} round!`;
    const len = x.say('zubo', say, start + 0.7);
    x.sfx('sfx:whoosh', start, 0.7);
    x.sfx('sfx:tada', start + 0.55, 0.7);
    x.scene('round', Math.max(2.8, 0.7 + len + 0.9), { round: b.difficulty, level: x.level, title } satisfies GameRoundData, { splash });
  }
  cards.forEach((card, i) => {
    const n = x.questionsBefore + i + 1;
    const start = x.t;
    const think = Math.max(2, Math.min(30, card.time ?? b.time));
    const pause = Math.max(0, Math.min(5, b.pause));
    const question = rules.question(card, lang);
    const guess = b.dinkoGuess ? rules.guess(card, lang, n) : '';
    const answer = rules.answer(card, lang, b.difficulty);
    const explanation = b.explain ? card.explanation.trim() : '';
    const lenOf = (who: 'zubo' | 'dinko', text: string) => (text ? x.measure(who, text) : null);
    const said = { question: lenOf('zubo', question) ?? 0, guess: lenOf('dinko', guess), answer: lenOf('zubo', answer) ?? 0, explain: lenOf('zubo', explanation) };
    const times = questionTimes(Math.max(1, rules.parts(card)), said, think, pause);
    x.say('zubo', question, start + times.voice);
    if (times.guess !== null) x.say('dinko', guess, start + times.guess);
    x.say('zubo', answer, start + times.answerVoice);
    if (times.explain !== null) x.say('zubo', explanation, start + times.explain);
    x.sfx('sfx:whoosh', start, 0.55);
    if (rules.sounds) rules.sounds(x, start, times, card);
    else times.options.forEach((o) => x.sfx('sfx:bubble', start + o, 0.35));
    for (let k = 0; k < think; k++) x.sfx('sfx:tick', start + times.think + k, k >= think - 3 ? 0.75 : 0.45);
    x.sfx('sfx:yes', start + times.reveal, 0.85);
    x.sfx('sfx:sparkle', start + times.reveal + 0.1, 0.5);
    if (guess) x.sfx('sfx:wrong', start + times.reveal + 0.45, 0.25);
    const data: GameQuestion<E> = { card, n, total: x.count, round: b.difficulty, times, guess: guess || null, answer, explanation, extra: rules.extra(card, n, b.difficulty) };
    x.scene('question', times.end, data, { group, splash });
  });
}

/** The parts of a game template that are the same for every game. */
export function gameTemplate<E>(o: {
  id: GameBlock['template'];
  name: string;
  about: string;
  colour: string;
  spec: GameSpec;
  rules: GameRules<E>;
  drawQuestion(f: Frame, d: GameQuestion<E>): void;
  drawRound(f: Frame, d: GameRoundData): void;
}): Template<GameBlock> {
  const ready = (b: GameBlock) => b.cards.filter((c) => !o.spec.problem(c)).length;
  return {
    id: o.id,
    name: o.name,
    about: o.about,
    kind: 'round',
    colour: o.colour,
    game: o.spec,
    create: () => ({ id: Math.random().toString(36).slice(2, 10), template: o.id, voice: true, music: true, difficulty: 'easy', cards: o.spec.sample('easy'), time: o.spec.time.easy, pause: 0.6, explain: false, dinkoGuess: true }),
    build: (b, x) => buildGame(b, x, o.spec, o.rules, o.colour),
    draw(f) {
      if (f.s.kind === 'round') o.drawRound(f, f.s.data as GameRoundData);
      else o.drawQuestion(f, f.s.data as GameQuestion<E>);
    },
    sceneLabel: (s: Scene) => (s.kind === 'round' ? `${o.name} · ${(s.data as GameRoundData).round}` : `Q${(s.data as GameQuestion).n}`),
    summary: (b) => {
      const n = ready(b);
      return `${b.difficulty} · ${n} question${n === 1 ? '' : 's'}`;
    },
    count: ready,
  };
}

// ------------------------------------------------------------- pasting a list

const ROUND_CELL = /^(easy|medium|hard|e|m|h|आसान|मध्यम|मीडियम|कठिन|मुश्किल|round|level|राउंड)$/i;
const HEADING = /^(question|questions|statement|prompt|emoji|emojis|letter|country|animal|word|सवाल|कथन)$/i;

/** Splits a plain text line into cells: " - ", " | ", " = " or ";" between them. */
const plainCells = (line: string) => line.split(/\s+[-–—|=]\s+|\s*;\s*|\s*\|\s*/).map((c) => c.trim());

/**
 * Turns a pasted list into game cards, one card per line. Rows from Google
 * Sheets or Excel (tabs) work, and so do plain lines with " - " between the
 * parts ("The sun is hot - True"). A first column with easy/medium/hard and a
 * heading row are skipped. `items` takes the rest of the row (or a list with
 * commas). Lines starting with "Explanation:" add one to the card above.
 */
export function parseGameList(text: string, spec: GameSpec): { cards: GameCard[]; problems: string[] } {
  const cards: GameCard[] = [];
  const problems: string[] = [];
  const rows = text.replace(/\r/g, '').split('\n');
  rows.forEach((raw, i) => {
    const line = raw.trim();
    if (!line) return;
    const ex = line.match(/^(?:explanation|explain|why|fact)\s*[:=-]\s*(.+)$/i);
    if (ex && cards.length) {
      cards[cards.length - 1].explanation = ex[1].trim();
      return;
    }
    let cells = raw.includes('\t') ? rowCells(raw) : plainCells(line.replace(/^\s*(?:q(?:uestion)?\s*\d*\s*[:.)-]|\d+\s*[.):-])\s*/i, ''));
    if (cells.length > 1 && ROUND_CELL.test(cells[0])) cells = cells.slice(1);
    if (HEADING.test(cells[0] ?? '')) return;
    if (!cells[0]) return;
    const c = spec.blank();
    let k = 0;
    let marked = false;
    for (const col of spec.columns) {
      if (col === 'items') {
        let rest = cells.slice(k).filter(Boolean);
        k = cells.length;
        if (rest.length === 1 && rest[0].includes(',')) rest = rest[0].split(',').map((x) => x.trim()).filter(Boolean);
        const items = rest.map((t) => {
          const star = /\s*[*✓✔✅]\s*$|^\s*[*✓✔✅]\s*/u;
          if (star.test(t)) {
            c.pick = rest.indexOf(t);
            marked = true;
          }
          return { text: t.replace(star, '').trim(), picture: null };
        });
        if (items.length) c.items = items;
        continue;
      }
      const v = (cells[k++] ?? '').trim();
      if (!v) continue;
      if (col === 'prompt') c.prompt = v;
      else if (col === 'answer') c.answer = v;
      else if (col === 'explanation') c.explanation = v;
      else if (col === 'truth') {
        const t = truthWord(v);
        if (t === null) problems.push(`Line ${i + 1}: "${v}" is not True or False, so True is marked.`);
        else {
          c.truth = t;
          marked = true;
        }
      } else if (col === 'pick') {
        const key = v.toLowerCase().replace(/[.)]$/, '');
        const n = ['a', 'b', 'c', 'd'].indexOf(key);
        if (n >= 0) c.pick = n;
        else if (/^[1-4]$/.test(key)) c.pick = Number(key) - 1;
        else {
          const at = c.items.findIndex((it) => it.text.toLowerCase() === key);
          if (at >= 0) c.pick = at;
        }
        marked = true;
      }
    }
    if (spec.columns.includes('truth') && !marked && !problems.some((p) => p.startsWith(`Line ${i + 1}:`))) problems.push(`Line ${i + 1}: no True or False, so True is marked. Tap the right one.`);
    cards.push(spec.tidy ? spec.tidy(c) : c);
  });
  return { cards, problems };
}

/** A blank card with `n` empty items. */
export const blankWith = (n: number, over: Partial<GameCard> = {}) => () => newGameCard({ items: Array.from({ length: n }, () => ({ text: '', picture: null })), ...over });

// ------------------------------------------------------------- drawing pieces

/** A big white title with a dark outline across the top (the question). */
export function topTitle(c: Ctx, text: string, y: number, k: number, opts: { maxW?: number; size?: number; lines?: number; fill?: string } = {}) {
  if (k <= 0 || !text.trim()) return;
  const mw = Math.min(opts.maxW ?? 1480, W - 100);
  const own = ownEntrance('question', k);
  element(c, 'question', W / 2 - mw / 2, y - (opts.size ?? 70) * 1.2, mw, (opts.size ?? 70) * 2.4, () => {
    const ft = fitText(c, text.toUpperCase(), mw, opts.lines ?? 2, opts.size ?? 70, 34, 900);
    c.globalAlpha *= clamp01(own * 2);
    c.translate(0, (1 - easeOutBack(own)) * -60);
    const lh = ft.size * 1.08;
    const top = y - ((ft.lines.length - 1) * lh) / 2;
    c.lineJoin = 'round';
    // One text block, so a text animation runs over all the lines.
    const ink = inkOf('question', opts.fill ?? '#ffffff');
    // Dark text gets a white outline, so it reads on any background.
    const edge = isDark(ink) ? '#ffffff' : INK;
    if (activeLook().el?.question?.text) textBlock(c, ft.lines, ft.size, W / 2, y, ink, edge, 900);
    else ft.lines.forEach((l, i) => textBlock(c, [l], ft.size, W / 2, top + i * lh, ink, edge, 900));
  }, sinceOf(k));
}

/** The question number in a star (top left). */
export function numberStar(c: Ctx, n: number, k: number, x = 92, y = 82, fill = '#4cc9f0') {
  element(c, 'badge', x - 66, y - 66, 132, 132, () =>
    withScale(c, x, y, easeOutBack(ownEntrance('badge', k)), () => {
      star(c, x, y, 62, fillOf('badge', fill), '#ffffff', 9);
      textBlock(c, [String(n)], 44, x, y + 6, inkOf('badge', '#ffffff'), INK, 900);
    }), sinceOf(k));
}

/** A coin with the question number (top left). */
export function numberCoin(c: Ctx, n: number, k: number, x = 86, y = 80, fill = '#ffd23f') {
  element(c, 'badge', x - 54, y - 54, 108, 108, () => withScale(c, x, y, easeOutBack(ownEntrance('badge', k)), () => {
    c.beginPath();
    c.arc(x, y, 50, 0, Math.PI * 2);
    c.fillStyle = INK;
    c.fill();
    c.beginPath();
    c.arc(x, y, 42, 0, Math.PI * 2);
    c.fillStyle = fillOf('badge', fill);
    c.fill();
    textBlock(c, [String(n)], 46, x, y + 4, inkOf('badge', INK), undefined, 900);
  }), sinceOf(k));
}

/**
 * The timer as a long capsule at the bottom that empties from the right, with
 * a little runner (a star) riding its end, and the seconds left in a circle.
 */
export function capsuleTimer(f: Frame, tm: QuestionTimes, o: { x: number; y: number; w: number; h?: number; fill?: string; track?: string; number?: boolean; tall?: { x: number; y: number; w: number } }) {
  const { c, lt } = f;
  // On a Short the timer goes under the answers (or where the game says).
  if (isTall()) o = { ...o, ...(o.tall ?? TALL.timer) };
  const h = o.h ?? 44;
  const think = tm.timerEnd - tm.think;
  const left = clamp01(1 - (lt - tm.think) / think);
  const inK = prog(lt, tm.card + 0.1, 0.4);
  const k = easeOutBack(ownEntrance('timer', inK)) * (1 - prog(lt, tm.reveal + 0.2, 0.35));
  if (k <= 0) return;
  const secs = Math.ceil(left * think - 1e-6);
  const hurry = lt >= tm.think && lt < tm.reveal && secs <= 3;
  const lib = timerStyle(activeLook().timer);
  const nx = o.number !== false ? 100 : 0;
  element(c, 'timer', o.x - nx, o.y - 10, o.w + nx + 10, h + 20, () => withScale(c, o.x + o.w / 2, o.y + h / 2, k, () => {
    if (lib) {
      c.save();
      if (hurry) c.translate(Math.sin(lt * 50) * 4, 0);
      lib.draw(c, o.x, o.y, o.w, h, timerState(tm, lt, fillOf('timer', o.fill ?? '#2ecc71')));
      c.restore();
      return;
    }
    c.save();
    if (hurry) c.translate(Math.sin(lt * 50) * 4, 0);
    rr(c, o.x - 8, o.y - 8, o.w + 16, h + 16, (h + 16) / 2);
    c.fillStyle = '#ffffff';
    c.fill();
    rr(c, o.x, o.y, o.w, h, h / 2);
    c.fillStyle = o.track ?? 'rgba(29,43,83,0.85)';
    c.fill();
    const base = fillOf('timer', o.fill ?? '#2ecc71');
    const col = left > 0.5 ? base : left > 0.25 ? mix(base, '#f1c40f', 0.85) : '#ff4e6a';
    const fw = Math.max(h, o.w * left);
    if (left > 0) {
      c.save();
      rr(c, o.x, o.y, fw, h, h / 2);
      c.clip();
      c.fillStyle = col;
      c.fillRect(o.x, o.y, fw, h);
      // Moving stripes.
      c.fillStyle = 'rgba(255,255,255,0.22)';
      const off = (lt * 60) % 40;
      for (let sx = o.x - 40 + off; sx < o.x + fw + 40; sx += 40) {
        c.beginPath();
        c.moveTo(sx, o.y + h);
        c.lineTo(sx + 18, o.y + h);
        c.lineTo(sx + 18 + h * 0.6, o.y);
        c.lineTo(sx + h * 0.6, o.y);
        c.closePath();
        c.fill();
      }
      c.restore();
      // The runner on the end of the bar.
      const rx = o.x + fw;
      const hop = Math.abs(Math.sin(lt * 9)) * 8;
      star(c, rx, o.y + h / 2 - hop, h * 0.62, '#ffd23f', INK, 6);
    }
    if (o.number !== false) {
      const cx = o.x - 56;
      const cy = o.y + h / 2;
      const pulse = hurry ? 1 + bump((lt - tm.think) % 1) * 0.2 : 1;
      withScale(c, cx, cy, pulse, () => {
        c.beginPath();
        c.arc(cx, cy, 44, 0, Math.PI * 2);
        c.fillStyle = '#ffffff';
        c.fill();
        c.lineWidth = 7;
        c.strokeStyle = INK;
        c.stroke();
        textBlock(c, [String(lt < tm.think ? Math.round(think) : Math.max(0, secs))], 46, cx, cy + 3, INK, undefined, 900);
      });
    }
    c.restore();
  }), sinceOf(inK));
}

/** A picture in a thick white frame, popping in (k 0..1) with a little turn. */
export function photoCard(c: Ctx, img: Img | undefined, x: number, y: number, w: number, h: number, k: number, opts: { rot?: number; border?: string; radius?: number; frame?: number; fill?: string } = {}) {
  if (k <= 0) return;
  const cx = x + w / 2;
  const cy = y + h / 2;
  const own = ownEntrance('picture', k);
  const s = easeOutBack(own);
  const fr0 = opts.frame ?? 14;
  element(c, 'picture', x - fr0, y - fr0, w + fr0 * 2, h + fr0 * 2, () => {
  c.translate(cx, cy);
  c.rotate((opts.rot ?? 0) + (1 - easeOutCubic(own)) * -0.15);
  c.scale(s, s);
  c.translate(-cx, -cy);
  const fr = opts.frame ?? 14;
  const r = opts.radius ?? 28;
  chunkyBox(c, x - fr, y - fr, w + fr * 2, h + fr * 2, r + fr / 2, fillOf('picture', opts.border ?? '#ffffff'), 'rgba(0,0,0,0.25)', 10);
  c.save();
  rr(c, x, y, w, h, r);
  c.fillStyle = opts.fill ?? '#ffffff';
  c.fill();
  c.clip();
  if (img) coverImage(c, img, x, y, w, h);
  c.restore();
  }, sinceOf(k));
}

/** A rounded label (a name under a picture). */
export function labelPill(c: Ctx, text: string, cx: number, cy: number, k: number, opts: { fill?: string; ink?: string; maxW?: number; size?: number; edge?: string; right?: number } = {}) {
  if (k <= 0 || !text.trim()) return;
  const size = opts.size ?? 44;
  const ft = fitText(c, text.toUpperCase(), (opts.maxW ?? 460) - 50, 1, size, 22, 900);
  c.font = font(ft.size, 900);
  const tw = Math.min((opts.maxW ?? 460) - 50, ft.lines[0] ? c.measureText(ft.lines[0]).width * 1.05 : 0);
  const w = tw + 70;
  const h = ft.size * 1.55;
  element(c, 'option', cx - w / 2, cy - h / 2, w, h, () =>
    withScale(c, cx, cy, easeOutBack(ownEntrance('option', k)), () => {
      chunkyBox(c, cx - w / 2, cy - h / 2, w, h, h / 2, fillOf('option', opts.fill ?? '#ffffff'), opts.edge ?? 'rgba(0,0,0,0.25)', 6);
      textBlock(c, ft.lines, ft.size, cx, cy + 2, inkOf('option', opts.ink ?? INK), undefined, 900);
    }), sinceOf(k), opts.right);
}

/** Confetti bursting from (x, y), `t` seconds after the reveal. */
export function confetti(c: Ctx, x0: number, y0: number, t: number, seed: number, count = 46) {
  if (t <= 0 || t >= 2 || ownConfettiOff()) return;
  const r = rand(seed);
  const cols = ['#ffd23f', '#ff6b8b', '#4cc9f0', '#22c55e', '#9b5de5', '#ffffff'];
  for (let i = 0; i < count; i++) {
    const ang = r() * Math.PI * 2;
    const sp = 380 + r() * 620;
    const x = x0 + Math.cos(ang) * sp * t;
    const y = y0 + Math.sin(ang) * sp * t * 0.7 + 900 * t * t;
    c.save();
    c.globalAlpha = 1 - clamp01((t - 1.1) / 0.9);
    c.translate(x, y);
    c.rotate(t * (6 + r() * 10));
    c.fillStyle = cols[i % cols.length];
    c.fillRect(-9, -5, 18, 10);
    c.restore();
  }
}

/** Where the hosts stand in a game: Zubo bottom left, Dinko popping up bottom right. */
export interface HostSpots {
  zubo?: { x: number; y: number; size: number };
  dinko?: { x: number; y: number; size: number };
  /** Where Dinko's bubble goes (left, bottom edge, width) and its tail's tip. */
  bubble?: { x: number; bottom: number; w: number; tx: number; ty: number };
}
const TALL_SPOTS: HostSpots = { zubo: TALL.zubo, dinko: TALL.dinko, bubble: TALL.bubble };

/** The hosts: Zubo jumps with a thumbs-up at the reveal; Dinko shakes "oops" when he guessed wrong. */
export function gameHosts(f: Frame, d: GameQuestion, spots: HostSpots = {}) {
  const { c, lt } = f;
  const tm = d.times;
  const reveal = lt - tm.reveal;
  // A Short has its hosts at the bottom.
  if (isTall()) spots = TALL_SPOTS;
  const z = spots.zubo ?? { x: -30, y: 700, size: 360 };
  const dn = spots.dinko ?? { x: 1650, y: 790, size: 280 };
  const jump = reveal > 0 ? bump(prog(reveal, 0, 0.6)) * 0.22 : 0;
  const dinkoIn = easeOutBack(prog(lt, tm.card + 0.3, 0.5));
  const oops = reveal > 0 && d.guess ? Math.sin(reveal * 18) * Math.exp(-reveal * 3) * 18 : 0;
  drawHosts(f, {
    zubo: { ...z, thumbs: reveal > 0.05, jump },
    dinko: { ...dn, flip: true, x: dn.x + oops, y: dn.y + (1 - dinkoIn) * 320, jump: d.guess ? 0 : jump, thumbs: !d.guess && reveal > 0.05 },
  });
  if (d.guess && tm.guess !== null && hostShown(f, 'dinko')) {
    const b = spots.bubble ?? { x: 1050, bottom: 1060, w: 580, tx: 1730, ty: 900 };
    const k = lt < tm.think + 0.4 ? easeOutBack(prog(lt, tm.guess - 0.1, 0.3)) : 1 - prog(lt, tm.think + 0.4, 0.25);
    bubble(c, d.guess, b.x, b.bottom, b.w, b.tx, b.ty, k, { size: 44, bottom: true, fill: '#e9fbe0' });
  }
}

/** The explanation sliding up after the answer. */
export function explanationBox(f: Frame, d: GameQuestion, opts: { y?: number; fill?: string } = {}) {
  const { c, lt, p } = f;
  if (d.times.explain === null || !d.explanation) return;
  const k = easeOutCubic(prog(lt, d.times.explain - 0.2, 0.45));
  if (k <= 0) return;
  explainCard(c, p.voice.lang, d.explanation, k, isTall() ? TALL.explain : opts.y ?? 1050, opts.fill);
}

// ------------------------------------------------------------- backgrounds

/** Turning sun rays from (cx, cy) in two colours. */
export function sunburst(c: Ctx, cx: number, cy: number, inner: string, outer: string, t: number, rays = 18, speed = 0.12) {
  const g = c.createRadialGradient(cx, cy, 40, cx, cy, W * 0.75);
  g.addColorStop(0, inner);
  g.addColorStop(1, outer);
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  c.save();
  c.translate(cx, cy);
  c.rotate(t * speed);
  c.fillStyle = 'rgba(255,255,255,0.09)';
  for (let i = 0; i < rays; i++) {
    c.rotate((Math.PI * 2) / rays);
    if (i % 2) continue;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(2400, -260);
    c.lineTo(2400, 260);
    c.closePath();
    c.fill();
  }
  c.restore();
}

/** Soft floating dots over the background. */
export function floatingDots(c: Ctx, t: number, seed: number, alpha = 0.12, n = 18) {
  const r = rand(seed);
  c.fillStyle = `rgba(255,255,255,${alpha})`;
  for (let i = 0; i < n; i++) {
    const x = r() * W;
    const size = 14 + r() * 40;
    const sp = 10 + r() * 25;
    const y = H + size - ((r() * (H + size * 2) + t * sp) % (H + size * 2));
    c.beginPath();
    c.arc(x + Math.sin(t * 0.7 + i) * 16, y, size, 0, Math.PI * 2);
    c.fill();
  }
}

/** The level card that starts a round: the game's name, the round in big letters and stars. */
export function levelCard(f: Frame, d: GameRoundData, colours: [string, string], opts: { pattern?: (c: Ctx, t: number) => void; titleFill?: string } = {}) {
  const { c, lt, p } = f;
  const lang = p.voice.lang;
  const shared = cardStyle(activeLook().card);
  if (shared) {
    drawTitleCard(c, shared.id, { lt, colours, level: lang === 'hi' ? `लेवल ${d.level}` : `LEVEL ${d.level}`, title: roundName(lang, d.round), filled: d.round === 'easy' ? 1 : d.round === 'medium' ? 2 : 3, game: d.title });
    cardHosts(f, lt, { zubo: { x: 20, y: 560, size: 440 }, dinko: { x: 1580, y: 720, size: 320 } });
    return;
  }
  sunburst(c, W / 2, H / 2, colours[0], colours[1], lt, 20, 0.3);
  opts.pattern?.(c, lt);
  // On a Short the same card, a little smaller, above the hosts.
  if (isTall()) {
    tallBox(c, 470, 720, 0.7, () => levelWords(f, d, opts));
    cardHosts(f, lt, { zubo: { x: 40, y: 480, size: 480 }, dinko: { x: 1560, y: 700, size: 340 } });
    return;
  }
  levelWords(f, d, opts);
  drawHosts(f, {
    zubo: { x: 40, y: 480, size: 480, thumbs: lt > 1 && lt < 1.8, jump: bump(prog(lt, 0.5, 0.6)) * 0.18 },
    dinko: { x: 1560, y: 700, size: 340, flip: true, jump: bump(prog(lt, 0.7, 0.6)) * 0.2 },
  });
}

/** The words and stars of a level card (made for the wide page). */
function levelWords(f: Frame, d: GameRoundData, opts: { titleFill?: string }) {
  const { c, lt, p } = f;
  const lang = p.voice.lang;
  const gk = easeOutBack(prog(lt, 0.2, 0.45));
  element(c, 'question', W / 2 - 700, 120, 1400, 140, () => withScale(c, W / 2, 190, gk, () => {
    const ft = fitText(c, d.title.toUpperCase(), 1300, 1, 96, 40, 900);
    textBlock(c, ft.lines, ft.size, W / 2, 190, inkOf('question', opts.titleFill ?? '#ffffff'), INK, 900);
  }));
  const zk = prog(lt, 0.5, 0.5);
  if (zk > 0) {
    const z = 1 + (1 - easeOutBack(zk)) * 1.6;
    c.save();
    c.globalAlpha = clamp01(zk * 2.5);
    element(c, 'title', W / 2 - 700, 360, 1400, 220, () => withScale(c, W / 2, 470, z, () => textBlock(c, [roundName(lang, d.round).toUpperCase()], 230, W / 2, 470, inkOf('title', '#ffd23f'), INK, 900)));
    c.restore();
  }
  const lk = easeOutBack(prog(lt, 0.8, 0.4));
  withScale(c, W / 2, 640, lk, () => textBlock(c, [lang === 'hi' ? `लेवल ${d.level}` : `LEVEL ${d.level}`], 84, W / 2, 640, '#ffffff', INK, 900));
  const filled = d.round === 'easy' ? 1 : d.round === 'medium' ? 2 : 3;
  for (let i = 0; i < 3; i++) {
    const k = easeOutBack(prog(lt, 1 + i * 0.18, 0.35));
    withScale(c, W / 2 - 150 + i * 150, 800, k, () => star(c, W / 2 - 150 + i * 150, 800 + (i === 1 ? -20 : 0), 62, i < filled ? '#ffd23f' : 'rgba(255,255,255,0.35)', INK, 9));
  }
}
