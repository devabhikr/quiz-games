/**
 * Template "4-option GK" (game 1): a round card ("Level 1 · Easy round"),
 * then one scene per question card.
 *
 * In a question, the card drops in, the picture pops in, the options slide in
 * one by one while Zubo reads the question, Dinko makes a (wrong) guess, the
 * timer drains, a short pause, then the right answer pops green with a tick,
 * the wrong ones fade with a red cross, confetti flies and Zubo says the
 * answer (and the explanation, when it is on). Questions change with a quick
 * slide; the round card comes in with a paint splash.
 */
import { cardOptions, newGk4, OPTION_LETTERS, readyCards, wordsFor, type Card, type Gk4Block, type Round } from '../model';
import { bubble, drawHosts, hostShown } from '../draw/hosts';
import {
  background, bump, chunkyBox, clamp01, coverImage, cross, easeOutBack, easeOutCubic, fitText, H, INK, isTall, mix, OPTION_COLOURS, prog, rand, RIGHT, ROUND_COLOURS, rr, textBlock, tick, W, withScale,
} from '../draw/kit';
import { cardHosts, explainCard, TALL, tallBox } from './tall';
import { star } from '../mascot';
import { activeLook, element, fillOf, inkOf, ownConfettiOff, ownEntrance, paletteOf } from '../look/active';
import { cardStyle, drawTitleCard } from '../look/cards';
import { timerState, timerStyle } from '../look/timers';
import type { Frame, Template } from './types';

/** When the parts of a question happen, in seconds from the scene's start. */
export interface QuestionTimes {
  /** The question card drops in. */
  card: number;
  /** The picture pops in. */
  picture: number;
  /** Option i slides in at `options[i]`. */
  options: number[];
  /** Zubo starts reading the question. */
  voice: number;
  /** Dinko's guess (when he guesses). */
  guess: number | null;
  /** The timer starts. */
  think: number;
  /** The timer is empty (the pause starts). */
  timerEnd: number;
  /** The answer shows. */
  reveal: number;
  /** Zubo says the answer. */
  answerVoice: number;
  /** Zubo says the explanation (when there is one). */
  explain: number | null;
  end: number;
}

/** Lengths (s) of what is said in a question; null = nothing said. */
export interface SaidLengths {
  question: number;
  guess: number | null;
  answer: number;
  explain: number | null;
}

export function questionTimes(nOptions: number, said: SaidLengths, think: number, pause: number): QuestionTimes {
  const card = 0.2;
  const picture = card + 0.35;
  const options = Array.from({ length: nOptions }, (_, i) => picture + 0.3 + i * 0.16);
  const voice = card + 0.4;
  const shown = options[nOptions - 1] + 0.4;
  let after = voice + said.question;
  const guess = said.guess !== null ? after + 0.25 : null;
  if (guess !== null) after = guess + (said.guess ?? 0);
  const thinkAt = Math.max(shown, after + 0.25);
  const timerEnd = thinkAt + think;
  const reveal = timerEnd + pause;
  const answerVoice = reveal + 0.55;
  const explain = said.explain !== null ? answerVoice + said.answer + 0.35 : null;
  const end = explain !== null ? explain + (said.explain ?? 0) + 1 : reveal + Math.max(2.6, 0.55 + said.answer + 0.75);
  return { card, picture, options, voice, guess, think: thinkAt, timerEnd, reveal, answerVoice, explain, end };
}

/** Which wrong option Dinko guesses (changes from question to question). */
export const dinkoPick = (n: number, answer: number, qNo: number) => (n < 2 ? -1 : (answer + 1 + (qNo % (n - 1))) % n);

interface RoundData {
  round: Round;
  level: number;
}
export interface QuestionData {
  card: Card;
  options: string[];
  n: number;
  total: number;
  round: Round;
  times: QuestionTimes;
  /** Dinko's guess: the option's index and what he says. */
  guess: { index: number; text: string } | null;
  explanation: string;
}

// ------------------------------------------------------------- layout

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Where the options go: a column beside the picture, or a grid when there is no picture. */
export function optionBoxes(n: number, picture: boolean): Box[] {
  if (picture) {
    const h = n > 3 ? 120 : 140;
    const gap = n > 3 ? 26 : 34;
    const top = 360 + (4 * 120 + 3 * 26 - (n * h + (n - 1) * gap)) / 2;
    return Array.from({ length: n }, (_, i) => ({ x: 1000, y: top + i * (h + gap), w: 660, h }));
  }
  const cols = 2;
  const rows = Math.ceil(n / cols);
  const w = 640;
  const h = 170;
  const gx = 40;
  const gy = 50;
  const left = 380 + (1400 - (cols * w + gx)) / 2;
  const top = 380 + (2 * h + gy - (rows * h + (rows - 1) * gy)) / 2;
  return Array.from({ length: n }, (_, i) => {
    const row = Math.floor(i / cols);
    const inRow = Math.min(cols, n - row * cols);
    const offset = inRow < cols ? (w + gx) / 2 : 0;
    return { x: left + offset + (i % cols) * (w + gx), y: top + row * (h + gy), w, h };
  });
}

const PIC: Box = { x: 360, y: 360, w: 580, h: 520 };

/** A scene template of this game: where the question, picture and options sit. */
export interface GkLayout {
  id: string;
  name: string;
  pic: Box;
  options(n: number, picture: boolean): Box[];
}

const column = (x: number, w: number) => (n: number): Box[] => {
  const h = n > 3 ? 120 : 140;
  const gap = n > 3 ? 26 : 34;
  const top = 360 + (4 * 120 + 3 * 26 - (n * h + (n - 1) * gap)) / 2;
  return Array.from({ length: n }, (_, i) => ({ x, y: top + i * (h + gap), w, h }));
};

/** The scene templates of the 4-option game (Easy, Medium and Hard rounds can each use a different one). */
export const GK_LAYOUTS: GkLayout[] = [
  { id: 'classic', name: 'Picture left', pic: PIC, options: (n, picture) => optionBoxes(n, picture) },
  { id: 'mirror', name: 'Picture right', pic: { x: 980, y: 360, w: 580, h: 520 }, options: (n, picture) => (picture ? column(260, 660)(n) : optionBoxes(n, false)) },
  {
    id: 'grid',
    name: 'Small picture, grid',
    pic: { x: 150, y: 380, w: 480, h: 460 },
    options: (n, picture) => {
      if (!picture) return optionBoxes(n, false);
      const w = 520;
      const h = 190;
      return Array.from({ length: n }, (_, i) => ({ x: 700 + (i % 2) * (w + 40), y: 400 + Math.floor(i / 2) * (h + 50), w, h }));
    },
  },
  {
    id: 'row',
    name: 'Answers in a row',
    pic: { x: 680, y: 350, w: 560, h: 410 },
    options: (n, picture) => {
      const gap = 26;
      const left = 330;
      const span = 1260;
      const w = (span - gap * (n - 1)) / n;
      const h = picture ? 150 : 230;
      const y = picture ? 800 : 520;
      return Array.from({ length: n }, (_, i) => ({ x: left + i * (w + gap), y, w, h }));
    },
  },
  {
    id: 'sides',
    name: 'Picture in the middle',
    pic: { x: 700, y: 370, w: 520, h: 470 },
    options: (n, picture) => {
      if (!picture) return optionBoxes(n, false);
      const left = Math.ceil(n / 2);
      const w = 440;
      const h = 140;
      const gap = 40;
      return Array.from({ length: n }, (_, i) => {
        const onLeft = i < left;
        const k = onLeft ? i : i - left;
        const count = onLeft ? left : n - left;
        const top = 400 + (2 * h + gap - (count * h + (count - 1) * gap)) / 2;
        return { x: onLeft ? 220 : 1260, y: top + k * (h + gap), w, h };
      });
    },
  },
  {
    id: 'stairs',
    name: 'Staircase',
    pic: { x: 330, y: 380, w: 520, h: 460 },
    options: (n, picture) => {
      const h = n > 3 ? 120 : 140;
      const gap = 24;
      const top = 360 + (4 * 120 + 3 * 26 - (n * h + (n - 1) * gap)) / 2;
      const x0 = picture ? 900 : 380;
      const w = picture ? 600 : 900;
      return Array.from({ length: n }, (_, i) => ({ x: x0 + i * 60, y: top + i * (h + gap), w, h }));
    },
  },
  {
    id: 'corner',
    name: 'Small picture, wide answers',
    pic: { x: 1340, y: 370, w: 430, h: 380 },
    options: (n, picture) => {
      if (!picture) return column(360, 1200)(n);
      return column(330, 960)(n);
    },
  },
];

export const gkLayout = (id: string | undefined) => GK_LAYOUTS.find((l) => l.id === id) ?? GK_LAYOUTS[0];
const ZUBO = { x: -30, y: 700, size: 360 };
const DINKO = { x: 1650, y: 790, size: 280, flip: true };

/** The tall layout of a Short: the options one under another, or a 2 × 2 grid under the picture. */
export function tallOptions(n: number, picture: boolean): Box[] {
  if (picture) {
    const w = 470;
    const h = 140;
    const gx = 40;
    const gy = 26;
    const left = (1080 - (2 * w + gx)) / 2;
    return Array.from({ length: n }, (_, i) => {
      const row = Math.floor(i / 2);
      const inRow = Math.min(2, n - row * 2);
      const offset = inRow < 2 ? (w + gx) / 2 : 0;
      return { x: left + offset + (i % 2) * (w + gx), y: 1080 + row * (h + gy), w, h };
    });
  }
  const h = n > 3 ? 140 : 160;
  const gap = n > 3 ? 30 : 36;
  const top = 660 + (4 * 140 + 3 * 30 - (n * h + (n - 1) * gap)) / 2;
  return Array.from({ length: n }, (_, i) => ({ x: 70, y: top + i * (h + gap), w: 940, h }));
}

/** Where the parts of a question go, on the wide page or the tall page of a Short. */
function geometry(lay: GkLayout) {
  if (!isTall())
    return {
      badges: [{ x: 50, y: 40 }, { x: 1550, y: 40 }],
      timer: { x: 500, y: 52, w: 920 },
      card: { x: 120, y: 140, w: 1680, h: 180, lines: 2, size: 66 },
      pic: lay.pic,
      options: (n: number, picture: boolean) => lay.options(n, picture),
      zubo: ZUBO,
      dinko: DINKO,
      bubble: { x: 1030, bottom: 1060, w: 600, tx: 1730, ty: 900 },
      explain: 1050,
    };
  return {
    badges: [{ x: 40, y: 60 }, { x: 740, y: 60 }],
    timer: { x: 170, y: 200, w: 840 },
    card: { x: 50, y: 300, w: 980, h: 300, lines: 4, size: 64 },
    pic: { x: 240, y: 640, w: 600, h: 400 },
    options: tallOptions,
    zubo: TALL.zubo,
    dinko: { ...TALL.dinko, flip: true },
    bubble: TALL.bubble,
    explain: TALL.explain,
  };
}

// ------------------------------------------------------------- question

function drawQuestion(f: Frame) {
  const { c, p, a, t, lt } = f;
  const d = f.s.data as QuestionData;
  const { times: tm } = d;
  const w = wordsFor(p.voice.lang);
  background(c, p, a, t);

  // Top: question number and level.
  const lay = gkLayout(activeLook().layout);
  const G = geometry(lay);
  const topIn = easeOutBack(ownEntrance('badge', prog(lt, tm.card, 0.4)));
  const [b1, b2] = G.badges;
  element(c, 'badge', b1.x, b1.y, 320, 80, () => withScale(c, b1.x + 160, b1.y + 35, topIn, () => {
    chunkyBox(c, b1.x, b1.y, 320, 72, 36, fillOf('badge', '#ffffff'), 'rgba(0,0,0,0.25)', 7);
    const label = fitText(c, w.question(d.n, d.total), 290, 1, 40, 24);
    textBlock(c, label.lines, label.size, b1.x + 160, b1.y + 37, inkOf('badge', INK));
  }), lt - tm.card);
  const rc = ROUND_COLOURS[d.round][0];
  element(c, 'badge', b2.x, b2.y, 320, 80, () => withScale(c, b2.x + 160, b2.y + 35, topIn, () => {
    chunkyBox(c, b2.x, b2.y, 320, 72, 36, rc, 'rgba(0,0,0,0.25)', 7);
    const label = fitText(c, w.round[d.round].toUpperCase(), 280, 1, 42, 24);
    textBlock(c, label.lines, label.size, b2.x + 160, b2.y + 37, '#ffffff');
  }), lt - tm.card);

  // Timer bar: full until the timer starts, drains, gone after the reveal.
  const think = tm.timerEnd - tm.think;
  const left = clamp01(1 - (lt - tm.think) / think);
  const tin = easeOutBack(prog(lt, tm.card + 0.1, 0.4));
  const tout = 1 - prog(lt, tm.reveal + 0.2, 0.35);
  const secs = Math.ceil(left * think - 1e-6);
  const hurry = lt >= tm.think && lt < tm.reveal && secs <= 3;
  const shake = hurry ? Math.sin(lt * 50) * 4 : 0;
  const ownTimer = timerStyle(activeLook().timer);
  const T = G.timer;
  const tcx = T.x + T.w / 2;
  const tcy = T.y + 24;
  if (ownTimer) {
    element(c, 'timer', T.x, T.y, T.w, 48, () =>
      withScale(c, tcx, tcy, ownEntrance('timer', tin) * tout, () => {
        c.save();
        c.translate(shake, 0);
        ownTimer.draw(c, T.x, T.y, T.w, 48, timerState(tm, lt, fillOf('timer', '#2ecc71')));
        c.restore();
      }), lt - tm.card - 0.1);
  } else element(c, 'timer', T.x - 60, T.y - 24, T.w + 70, 96, () => withScale(c, tcx, tcy, ownEntrance('timer', tin) * tout, () => {
    c.save();
    c.translate(shake, 0);
    rr(c, T.x, T.y, T.w, 48, 24);
    c.fillStyle = 'rgba(0,0,0,0.25)';
    c.fill();
    const col = left > 0.5 ? mix('#2ecc71', '#f1c40f', (1 - left) * 2) : mix('#f1c40f', '#e74c3c', (0.5 - left) * 2);
    if (left > 0) {
      rr(c, T.x + 6, T.y + 6, Math.max(36, (T.w - 12) * left), 36, 18);
      c.fillStyle = col;
      c.fill();
      rr(c, T.x + 14, T.y + 10, Math.max(20, (T.w - 28) * left), 10, 5);
      c.fillStyle = 'rgba(255,255,255,0.35)';
      c.fill();
    }
    const pulse = hurry ? 1 + bump((lt - tm.think) % 1) * 0.18 : 1;
    withScale(c, T.x, tcy, pulse, () => {
      c.beginPath();
      c.arc(T.x, tcy, 46, 0, Math.PI * 2);
      c.fillStyle = '#ffffff';
      c.fill();
      c.lineWidth = 8;
      c.strokeStyle = lt >= tm.think ? col : '#2ecc71';
      c.stroke();
      textBlock(c, [String(lt < tm.think ? Math.round(think) : Math.max(0, secs))], 44, T.x, tcy + 3, INK);
    });
    c.restore();
  }), lt - tm.card - 0.1);

  // Question card drops in.
  const cardK = easeOutBack(ownEntrance('question', prog(lt, tm.card, 0.5)));
  if (cardK > 0)
    element(c, 'question', G.card.x, G.card.y, G.card.w, G.card.h + 10, () => {
      const Q = G.card;
      c.translate(0, (1 - cardK) * -(Q.y + Q.h + 100));
      chunkyBox(c, Q.x, Q.y, Q.w, Q.h, 40, fillOf('question', '#ffffff'), 'rgba(0,0,0,0.25)', 12);
      const qt = fitText(c, d.card.question, Q.w - 100, Q.lines, Q.size, 34);
      textBlock(c, qt.lines, qt.size, Q.x + Q.w / 2, Q.y + Q.h / 2, inkOf('question', INK));
    }, lt - tm.card);

  // Picture pops in with a little turn.
  const img = d.card.picture ? a.images.get(d.card.picture) : undefined;
  const reveal = lt - tm.reveal;
  const PIC = G.pic;
  if (img) {
    const k = ownEntrance('picture', prog(lt, tm.picture, 0.55));
    const sc = easeOutBack(k) * (1 + bump(prog(reveal, 0, 0.5)) * 0.04);
    const rot = (1 - easeOutCubic(k)) * -0.18 + Math.sin(lt * 1.3) * 0.012;
    const cx = PIC.x + PIC.w / 2;
    const cy = PIC.y + PIC.h / 2;
    if (sc > 0)
      element(c, 'picture', PIC.x - 14, PIC.y - 14, PIC.w + 28, PIC.h + 28, () => {
      c.translate(cx, cy);
      c.rotate(rot);
      c.scale(sc, sc);
      c.translate(-cx, -cy);
      chunkyBox(c, PIC.x - 14, PIC.y - 14, PIC.w + 28, PIC.h + 28, 40, fillOf('picture', '#ffffff'), 'rgba(0,0,0,0.25)', 12);
      c.save();
      rr(c, PIC.x, PIC.y, PIC.w, PIC.h, 28);
      c.clip();
      coverImage(c, img, PIC.x, PIC.y, PIC.w, PIC.h);
      c.restore();
    }, lt - tm.picture);
  }

  // Suspense during the pause: the right answer is still hidden, the options pulse.
  const pausing = lt >= tm.timerEnd && lt < tm.reveal;

  // Options slide in one by one; at the reveal the right one pops green, the rest fade.
  const boxes = G.options(d.options.length, !!img);
  d.options.forEach((text, i) => {
    const b = boxes[i];
    const k = ownEntrance('option', prog(lt, tm.options[i], 0.45));
    if (k <= 0) return;
    const e = easeOutBack(k);
    const right = i === d.card.answer;
    const rk = prog(reveal, 0, 0.35);
    element(c, 'option', b.x, b.y, b.w, b.h, () => {
    c.translate((1 - e) * W * 0.6, 0);
    c.globalAlpha *= clamp01(k * 3) * (right ? 1 : 1 - rk * 0.55);
    const beat = pausing ? 1 + Math.max(0, Math.sin((lt - tm.timerEnd) * 14 - i * 0.9)) * 0.03 : 1;
    const pop = right ? 1 + bump(prog(reveal, 0, 0.5)) * 0.14 + (reveal > 0 ? 0.03 : 0) : 1 - rk * 0.04;
    const wobble = !right && reveal > 0 ? Math.sin(reveal * 40) * Math.exp(-reveal * 6) * 10 : 0;
    withScale(c, b.x + b.w / 2, b.y + b.h / 2, pop * beat, () => {
      c.translate(wobble, 0);
      const base = paletteOf(i, OPTION_COLOURS);
      const fill = right ? mix(base, RIGHT, rk) : mix(base, '#9aa0a6', rk);
      chunkyBox(c, b.x, b.y, b.w, b.h, 34, fill, 'rgba(0,0,0,0.25)', 10);
      // Letter in a white circle: at the left, or on the top edge of a narrow box (answers in a row).
      const narrow = b.w < 420;
      const r = narrow ? 34 : Math.min(46, b.h * 0.36);
      const lx = narrow ? b.x + b.w / 2 : b.x + 24 + r;
      const ly = b.y + b.h / 2 + (narrow ? 12 : 0);
      const cy0 = narrow ? b.y + 4 : ly;
      c.beginPath();
      c.arc(lx, cy0, r, 0, Math.PI * 2);
      c.fillStyle = '#ffffff';
      c.fill();
      textBlock(c, [OPTION_LETTERS[i]], r * 1.2, lx, cy0 + 3, fill);
      // A small picture on the option, if it has one.
      let tx = narrow ? b.x + 24 : lx + r + 30;
      const op = d.card.optionPictures[i] ? a.images.get(d.card.optionPictures[i]!) : undefined;
      if (op) {
        const s = b.h - 28;
        c.save();
        rr(c, tx, b.y + 14, s, s, 18);
        c.fillStyle = '#ffffff';
        c.fill();
        c.clip();
        coverImage(c, op, tx, b.y + 14, s, s);
        c.restore();
        tx += s + 20;
      }
      const tw = b.x + b.w - (narrow ? 24 : 70) - tx;
      const ft = fitText(c, text, tw, 2, b.h * 0.4, 26);
      textBlock(c, ft.lines, ft.size, tx + tw / 2, ly + 3, inkOf('option', '#ffffff'), 'rgba(0,0,0,0.18)');
      // Tick or cross.
      const bk = easeOutBack(prog(reveal, 0.1, 0.4));
      if (bk > 0) withScale(c, b.x + b.w - 10, b.y + 10, bk, () => (right ? tick(c, b.x + b.w - 10, b.y + 10, 40) : cross(c, b.x + b.w - 10, b.y + 10, 28)));
    });
    }, lt - tm.options[i], right && reveal >= 0 ? reveal : undefined);
  });

  // Confetti from the right answer (unless a pixel effect plays there instead).
  if (reveal > 0 && reveal < 2 && !ownConfettiOff()) {
    const g = boxes[d.card.answer];
    const r = rand(d.n * 101);
    const cols = ['#ffd23f', '#ff6b8b', '#4cc9f0', '#22c55e', '#9b5de5', '#ffffff'];
    for (let i = 0; i < 46; i++) {
      const ang = r() * Math.PI * 2;
      const sp = 380 + r() * 620;
      const x = g.x + g.w / 2 + Math.cos(ang) * sp * reveal;
      const y = g.y + g.h / 2 + Math.sin(ang) * sp * reveal * 0.7 + 900 * reveal * reveal;
      c.save();
      c.globalAlpha = 1 - clamp01((reveal - 1.1) / 0.9);
      c.translate(x, y);
      c.rotate(reveal * (6 + r() * 10));
      c.fillStyle = cols[i % cols.length];
      c.fillRect(-9, -5, 18, 10);
      c.restore();
    }
  }

  // The hosts: Zubo jumps and gives a thumbs-up at the reveal; Dinko pops up from the corner.
  const jump = reveal > 0 ? bump(prog(reveal, 0, 0.6)) * 0.22 : 0;
  const dinkoIn = easeOutBack(prog(lt, tm.card + 0.3, 0.5));
  const oops = reveal > 0 && d.guess ? Math.sin(reveal * 18) * Math.exp(-reveal * 3) * 18 : 0;
  drawHosts(f, {
    zubo: { ...G.zubo, x: img ? G.zubo.x : G.zubo.x + 10, thumbs: reveal > 0.05, jump },
    dinko: { ...G.dinko, x: G.dinko.x + oops, y: G.dinko.y + (1 - dinkoIn) * 320, jump: d.guess ? 0 : jump, thumbs: !d.guess && reveal > 0.05 },
  });
  // Dinko's guess in a bubble.
  if (d.guess && tm.guess !== null && hostShown(f, 'dinko')) {
    const k = lt < tm.think + 0.4 ? easeOutBack(prog(lt, tm.guess - 0.1, 0.3)) : 1 - prog(lt, tm.think + 0.4, 0.25);
    const B = G.bubble;
    bubble(c, d.guess.text, B.x, B.bottom, B.w, B.tx, B.ty, k, { size: 44, bottom: true, fill: '#e9fbe0' });
  }

  // The explanation slides up after the answer.
  if (tm.explain !== null && d.explanation) {
    const k = easeOutCubic(prog(lt, tm.explain - 0.2, 0.45));
    if (k > 0) explainCard(c, p.voice.lang, d.explanation, k, G.explain);
  }
}

// ------------------------------------------------------------- round card

function drawRound(f: Frame) {
  const { c, p, lt } = f;
  const d = f.s.data as RoundData;
  const w = wordsFor(p.voice.lang);
  const [c1, c2] = ROUND_COLOURS[d.round];
  const shared = cardStyle(activeLook().card);
  if (shared) {
    drawTitleCard(c, shared.id, { lt, colours: [c1, c2], level: w.level(d.level), title: w.roundTitle(d.round), filled: d.round === 'easy' ? 1 : d.round === 'medium' ? 2 : 3 });
    cardHosts(f, lt, { zubo: { x: 20, y: 560, size: 440 }, dinko: { x: 1580, y: 720, size: 320 } });
    return;
  }
  const tall = isTall();
  const g = c.createRadialGradient(W / 2, H / 2, 50, W / 2, H / 2, W * 0.7);
  g.addColorStop(0, c1);
  g.addColorStop(1, c2);
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  // Turning sun rays.
  c.save();
  c.translate(W / 2 + (tall ? 0 : 230), H / 2);
  c.rotate(lt * 0.35);
  c.fillStyle = 'rgba(255,255,255,0.1)';
  for (let i = 0; i < 16; i++) {
    c.rotate((Math.PI * 2) / 16);
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(1400, -150);
    c.lineTo(1400, 150);
    c.closePath();
    if (i % 2) c.fill();
  }
  c.restore();
  if (tall) {
    // A Short: the words a little smaller, the hosts at the bottom.
    tallBox(c, 500, 760, 0.8, () => roundWords(f, d, W / 2));
    cardHosts(f, lt, { zubo: { x: 40, y: 440, size: 500 }, dinko: { x: 1560, y: 700, size: 340 } });
    return;
  }
  roundWords(f, d, W / 2 + 150);
  const jump = bump(prog(lt, 0.5, 0.6)) * 0.18;
  drawHosts(f, {
    zubo: { x: 40, y: 440, size: 500, thumbs: lt > 1 && lt < 1.8, jump },
    dinko: { x: 1560, y: 700, size: 340, flip: true, jump: bump(prog(lt, 0.7, 0.6)) * 0.2 },
  });
}

/** The level, the round's name and its stars, centred on cx. */
function roundWords(f: Frame, d: RoundData, cx: number) {
  const { c, p, lt } = f;
  const w = wordsFor(p.voice.lang);
  const c2 = ROUND_COLOURS[d.round][1];
  const lk = easeOutBack(prog(lt, 0.35, 0.4));
  element(c, 'badge', cx - 190, 280, 380, 100, () => withScale(c, cx, 330, lk, () => {
    chunkyBox(c, cx - 180, 285, 360, 90, 45, fillOf('badge', '#ffffff'), 'rgba(0,0,0,0.25)', 8);
    textBlock(c, [w.level(d.level)], 54, cx, 333, inkOf('badge', c2));
  }));
  const zk = prog(lt, 0.55, 0.5);
  if (zk > 0) {
    const z = 1 + (1 - easeOutBack(zk)) * 1.6;
    c.save();
    c.globalAlpha = clamp01(zk * 2.5);
    const title = fitText(c, w.roundTitle(d.round).toUpperCase(), 1000, 1, 170, 80, 900);
    element(c, 'title', cx - 560, 420, 1120, 200, () => withScale(c, cx, 520, z, () => textBlock(c, title.lines, title.size, cx, 520, inkOf('title', '#ffffff'), INK, 900)));
    c.restore();
  }
  // Stars for how hard it is.
  const filled = d.round === 'easy' ? 1 : d.round === 'medium' ? 2 : 3;
  for (let i = 0; i < 3; i++) {
    const k = easeOutBack(prog(lt, 1 + i * 0.18, 0.35));
    withScale(c, cx - 150 + i * 150, 720, k, () => star(c, cx - 150 + i * 150, 720 + (i === 1 ? -20 : 0), 62, i < filled ? '#ffd23f' : 'rgba(255,255,255,0.35)', INK, 9));
  }
}

// ------------------------------------------------------------- the template

export const gk4: Template<Gk4Block> = {
  id: 'gk4',
  name: '4-option GK',
  about: 'A round of questions with options A to D, a timer and the answer reveal.',
  kind: 'round',
  colour: '#16a37a',
  create: () => newGk4('easy'),
  build(b, x) {
    const cards = readyCards(b);
    if (!cards.length) return;
    const w = wordsFor(x.p.voice.lang);
    const group = `gk4-${b.id}`;
    const roundColour = ROUND_COLOURS[b.difficulty][0];
    // Round card.
    {
      const start = x.t;
      const len = x.say('zubo', w.sayRound(b.difficulty), start + 0.7);
      x.sfx('sfx:whoosh', start, 0.7);
      x.sfx('sfx:tada', start + 0.55, 0.7);
      x.scene('round', Math.max(2.6, 0.7 + len + 0.9), { round: b.difficulty, level: x.level } satisfies RoundData, { splash: roundColour });
    }
    cards.forEach((card, i) => {
      const n = x.questionsBefore + i + 1;
      const options = cardOptions(card);
      const start = x.t;
      const think = Math.max(2, Math.min(30, card.time ?? b.time));
      const pause = Math.max(0, Math.min(5, b.pause));
      const pick = b.dinkoGuess ? dinkoPick(options.length, card.answer, n) : -1;
      const guessText = pick >= 0 ? w.sayGuess(OPTION_LETTERS[pick], options[pick]) : '';
      const answerText = w.sayAnswer(OPTION_LETTERS[card.answer], options[card.answer]);
      const explanation = b.explain ? card.explanation.trim() : '';
      // Work out the lengths first (without saying anything), then say each line at its time.
      const lenOf = (who: 'zubo' | 'dinko', text: string) => (text ? x.measure(who, text) : null);
      const said = { question: lenOf('zubo', card.question) ?? 0, guess: lenOf('dinko', guessText), answer: lenOf('zubo', answerText) ?? 0, explain: lenOf('zubo', explanation) };
      const times = questionTimes(options.length, said, think, pause);
      x.say('zubo', card.question, start + times.voice);
      if (times.guess !== null) x.say('dinko', guessText, start + times.guess);
      x.say('zubo', answerText, start + times.answerVoice);
      if (times.explain !== null) x.say('zubo', explanation, start + times.explain);
      x.sfx('sfx:whoosh', start, 0.55);
      if (card.picture) x.sfx('sfx:pop', start + times.picture, 0.7);
      times.options.forEach((o) => x.sfx('sfx:bubble', start + o, 0.35));
      for (let k = 0; k < think; k++) x.sfx('sfx:tick', start + times.think + k, k >= think - 3 ? 0.75 : 0.45);
      x.sfx('sfx:yes', start + times.reveal, 0.85);
      x.sfx('sfx:sparkle', start + times.reveal + 0.1, 0.5);
      if (pick >= 0) x.sfx('sfx:wrong', start + times.reveal + 0.45, 0.25);
      const data: QuestionData = { card, options, n, total: x.count, round: b.difficulty, times, guess: pick >= 0 ? { index: pick, text: guessText } : null, explanation };
      x.scene('question', times.end, data, { group, splash: x.p.colours[0] });
    });
  },
  draw(f) {
    if (f.s.kind === 'round') drawRound(f);
    else drawQuestion(f);
  },
  sceneLabel(s) {
    if (s.kind === 'round') return `${(s.data as RoundData).round[0].toUpperCase()}${(s.data as RoundData).round.slice(1)} round`;
    return `Q${(s.data as QuestionData).n}`;
  },
  count: (b) => readyCards(b).length,
  summary: (b) => {
    const ready = readyCards(b).length;
    return `${b.difficulty} · ${ready} question${ready === 1 ? '' : 's'}`;
  },
};
