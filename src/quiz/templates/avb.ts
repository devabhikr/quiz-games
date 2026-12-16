/**
 * Template "A vs B pictures": a question across the top and two big picture
 * cards side by side, each with a label inside ("A. CHEETAH"), and a VS badge
 * between them on a teal screen with soft rings. Dinko's pick wobbles with
 * his name tag on it.
 *
 * At the reveal the wrong card gets a red cross badge and goes grey, the right
 * one gets a green edge, a green label and a tick. Then the right card grows
 * into the middle and the wrong one shrinks off to the side.
 *
 * A card without a picture shows its name in big letters on a colour.
 */
import { newGameCard, type GameCard, type QuizLang, type Round } from '../model';
import { bump, chunkyBox, clamp01, coverImage, cross, easeInOut, easeOutBack, fitText, H, INK, isTall, mix, prog, RIGHT, rr, textBlock, tick, W, withScale, WRONG, type Ctx, themedBackground } from '../draw/kit';
import type { Img } from '../mascot';
import { blankWith, capsuleTimer, confetti, explanationBox, gameHosts, gameTemplate, labelPill, levelCard, numberStar, TALL, topTitle, type GameQuestion } from './roundKit';
import type { Frame, GameSpec } from './types';

const LETTERS = ['A', 'B'];

const Q = (prompt: string, a: string, b: string, pick: number, explanation = '') =>
  newGameCard({ prompt, items: [{ text: a, picture: null }, { text: b, picture: null }], pick, explanation });
const SAMPLES: Record<Round, () => GameCard[]> = {
  easy: () => [
    Q('Which animal has the longest neck?', 'Zebra', 'Giraffe', 1, 'A giraffe can reach leaves at the top of tall trees.'),
    Q('Which one lives in water?', 'Fish', 'Cat', 0),
    Q('Which one is bigger?', 'Elephant', 'Mouse', 0),
  ],
  medium: () => [
    Q('Which animal is the fastest on land?', 'Cheetah', 'Gazelle', 0, 'A cheetah can run as fast as a car on the highway.'),
    Q('Which one can fly?', 'Bat', 'Penguin', 0),
    Q('Which one is a fruit?', 'Carrot', 'Apple', 1),
  ],
  hard: () => [
    Q('Which animal can sleep standing up?', 'Horse', 'Dog', 0),
    Q('Which planet is bigger?', 'Mars', 'Jupiter', 1, 'Jupiter is the biggest planet. All the others could fit inside it!'),
    Q('Which one is a mammal?', 'Shark', 'Dolphin', 1, 'Dolphins breathe air and feed their babies milk.'),
  ],
};

const named = (c: GameCard) => c.items.slice(0, 2).filter((i) => i.text.trim() || i.picture).length;

export const avbSpec: GameSpec = {
  fields: [
    { key: 'prompt', kind: 'text', label: 'Question', placeholder: 'Which animal is the fastest on land?' },
    { key: 'items', kind: 'items', label: 'The two pictures (tap the right one)', min: 2, max: 2, pictures: true, pick: true, placeholder: 'Name, like Cheetah' },
  ],
  problem: (c) => (!c.prompt.trim() ? 'Type the question.' : named(c) < 2 ? 'Add both pictures or names.' : c.pick > 1 ? 'Tap the right one.' : ''),
  blank: blankWith(2),
  sample: (r) => SAMPLES[r](),
  time: { easy: 5, medium: 5, hard: 6 },
  columns: ['prompt', 'items'],
  pastePlaceholder: 'Which animal is the fastest on land? - Cheetah* - Gazelle\nWhich one can fly? | Bat* | Penguin',
  pasteHelp: 'One question per line, then " - " and the two names. Put * after the right one. Add the pictures on each card after pasting. Rows from Google Sheets or Excel work too (question, A, B).',
};

const WORDS: Record<QuizLang, { title: string; or: string; right: string; easy: string }> = {
  en: { title: 'A vs B', or: 'or', right: "It's", easy: 'Easy peasy!' },
  hi: { title: 'A या B', or: 'या', right: 'सही जवाब', easy: 'आसान!' },
};

const nameOf = (c: GameCard, i: number) => c.items[i]?.text.trim() || LETTERS[i];

// ------------------------------------------------------------- drawing

const CARD = { w: 640, h: 470, y: 245 };
const XS = [250, 1030];

/**
 * Where the two cards go: side by side on the wide page, one above the other
 * in a Short. Gives each card's centre, the card size, where the VS badge goes,
 * and where the right and the wrong card end up after the reveal.
 */
function geometry() {
  if (isTall())
    return { w: 760, h: 400, at: [[540, 620], [540, 1080]], vs: [540, 850], right: [540, 760, 1.12], wrong: [860, 1180, 0.45], title: TALL.title };
  const cy = CARD.y + CARD.h / 2;
  return { w: CARD.w, h: CARD.h, at: [[XS[0] + CARD.w / 2, cy], [XS[1] + CARD.w / 2, cy]], vs: [W / 2, cy], right: [780, cy, 1.12], wrong: [1520, cy + 60, 0.55], title: 112 };
}
const SOLID = ['#ff8a3d', '#9b5de5'];

function rings(c: Ctx, t: number, round: Round) {
  const [a, b] = round === 'easy' ? ['#19b3a6', '#0a7f8a'] : round === 'medium' ? ['#3f8cff', '#1c4fc4'] : ['#9b5de5', '#5b2ea6'];
  const g = c.createRadialGradient(W / 2, H / 2, 100, W / 2, H / 2, W * 0.7);
  g.addColorStop(0, a);
  g.addColorStop(1, b);
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  c.strokeStyle = 'rgba(255,255,255,0.07)';
  c.lineWidth = 40;
  const off = (t * 40) % 160;
  for (let r = off; r < W; r += 160) {
    c.beginPath();
    c.arc(W / 2, H / 2, r, 0, Math.PI * 2);
    c.stroke();
  }
}

function badge(c: Ctx, x: number, y: number, ok: boolean, k: number) {
  if (k <= 0) return;
  withScale(c, x, y, easeOutBack(k), () => {
    c.beginPath();
    c.arc(x, y, 46, 0, Math.PI * 2);
    c.fillStyle = '#ffffff';
    c.fill();
    c.beginPath();
    c.arc(x, y, 38, 0, Math.PI * 2);
    c.fillStyle = ok ? RIGHT : WRONG;
    c.fill();
    if (ok) tick(c, x, y, 26);
    else cross(c, x, y, 22);
  });
}

function card(c: Ctx, img: Img | undefined, i: number, name: string, x: number, y: number, w: number, h: number, state: { right: boolean; rk: number; t: number; cheer?: number }) {
  const { right, rk } = state;
  const edge = right ? mix('#ffffff', RIGHT, rk) : '#ffffff';
  const fr = 14;
  chunkyBox(c, x - fr, y - fr, w + fr * 2, h + fr * 2, 34, edge, 'rgba(0,0,0,0.3)', 12);
  c.save();
  rr(c, x, y, w, h, 24);
  c.clip();
  if (img) coverImage(c, img, x, y, w, h);
  else {
    const g = c.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, mix(SOLID[i], '#ffffff', 0.25));
    g.addColorStop(1, SOLID[i]);
    c.fillStyle = g;
    c.fillRect(x, y, w, h);
    const ft = fitText(c, name.toUpperCase(), w - 80, 2, 120, 40, 900);
    textBlock(c, ft.lines, ft.size, x + w / 2, y + h * 0.42, '#ffffff', INK, 900);
  }
  if (!right && rk > 0) {
    c.fillStyle = `rgba(70,70,90,${rk * 0.5})`;
    c.fillRect(x, y, w, h);
  }
  c.restore();
  // The label inside, at the bottom.
  const fill = right ? mix('#ffffff', RIGHT, rk) : mix('#ffffff', '#8e6bb8', rk);
  const ink = rk > 0.5 ? '#ffffff' : INK;
  labelPill(c, `${LETTERS[i]}. ${name}`, x + w / 2, y + h - 52, 1, { fill, ink, size: Math.max(28, 46 * (w / CARD.w)), maxW: w - 60, right: state.cheer });
}

function drawQuestion(f: Frame, d: GameQuestion) {
  const { c, lt, a } = f;
  const tm = d.times;
  const reveal = lt - tm.reveal;
  const rk = prog(reveal, 0, 0.35);
  const swap = easeInOut(prog(reveal, 0.9, 0.7));
  themedBackground(c, f.p, f.a, f.t, () => rings(c, f.t, d.round));
  numberStar(c, d.n, prog(lt, tm.card, 0.4), 92, 82, '#ffd23f');
  const G = geometry();
  topTitle(c, d.card.prompt, G.title, prog(lt, tm.card, 0.45), { maxW: 1500, size: 66, lines: isTall() ? 3 : 2 });

  const pick = Math.min(1, Math.max(0, d.card.pick));
  const dinko = d.guess ? 1 - pick : -1;
  const pausing = lt >= tm.timerEnd && lt < tm.reveal;
  [0, 1].forEach((i) => {
    const k = prog(lt, tm.options[Math.min(i, tm.options.length - 1)], 0.5);
    if (k <= 0) return;
    const right = i === pick;
    const item = d.card.items[i];
    const img = item?.picture ? a.images.get(item.picture) : undefined;
    // Where the card is now: side by side, then the right one grows into the middle.
    const [baseCx, cy0] = G.at[i];
    const [endCx, endCy, endS] = right ? G.right : G.wrong;
    const cx = baseCx + (endCx - baseCx) * swap;
    const cy = cy0 + (endCy - cy0) * swap;
    const s = 1 + (endS - 1) * swap;
    const w = G.w * s;
    const h = G.h * s;
    const shouting = i === dinko && tm.guess !== null && lt > tm.guess && lt < tm.think + 0.5;
    const beat = pausing ? 1 + Math.max(0, Math.sin((lt - tm.timerEnd) * 12 - i * 1.6)) * 0.03 : 1;
    const pop = right ? 1 + bump(prog(reveal, 0, 0.5)) * 0.06 : 1;
    c.save();
    c.globalAlpha = clamp01(k * 3);
    c.translate(cx, cy + (1 - easeOutBack(k)) * 300);
    c.rotate((shouting ? Math.sin(lt * 30) * 0.03 : 0) + (i ? 0.015 : -0.015) * (1 - swap));
    c.scale(beat * pop, beat * pop);
    c.translate(-cx, -cy);
    card(c, img, i, nameOf(d.card, i), cx - w / 2, cy - h / 2, w, h, { right, rk, t: lt, cheer: right && reveal >= 0 ? reveal : undefined });
    badge(c, cx - w / 2 + 8, cy - h / 2 + 8, right, prog(reveal, 0.05, 0.35));
    c.restore();
    if (i === dinko && tm.guess !== null) {
      const tk = lt < tm.reveal + 0.8 ? easeOutBack(prog(lt, tm.guess, 0.35)) : 1 - prog(lt, tm.reveal + 0.8, 0.3);
      labelPill(c, 'Dinko', cx + w / 2 - 80, cy - h / 2 - 10, tk, { fill: '#8bd65a', ink: INK, size: 32, maxW: 220 });
    }
  });

  // VS badge between the cards.
  const vk = prog(lt, tm.options[tm.options.length - 1] + 0.15, 0.4) * (1 - prog(reveal, 0, 0.3));
  if (vk > 0) {
    const s = easeOutBack(vk) * (1 + Math.sin(lt * 5) * 0.05);
    const [vx, vy] = G.vs;
    withScale(c, vx, vy, s, () => {
      c.beginPath();
      c.arc(vx, vy, 72, 0, Math.PI * 2);
      c.fillStyle = INK;
      c.fill();
      c.beginPath();
      c.arc(vx, vy, 62, 0, Math.PI * 2);
      c.fillStyle = '#ffd23f';
      c.fill();
      textBlock(c, ['VS'], 62, vx, vy + 3, INK, undefined, 900);
    });
  }
  confetti(c, G.right[0], G.right[1], reveal - 0.9, d.n * 59);

  capsuleTimer(f, tm, { x: 560, y: 815, w: 800, fill: '#5ee06e', track: 'rgba(255,255,255,0.6)' });
  gameHosts(f, d, { bubble: { x: 1090, bottom: 1040, w: 520, tx: 1700, ty: 900 } });
  explanationBox(f, d);
}

export const avb = gameTemplate({
  id: 'avb',
  name: 'A vs B pictures',
  about: 'Two big pictures, A and B. Pick the right one; the winner grows at the reveal.',
  colour: '#19b3a6',
  spec: avbSpec,
  rules: {
    title: (lang) => WORDS[lang].title,
    question: (card, lang) => `${card.prompt.trim()} A, ${nameOf(card, 0)}, ${WORDS[lang].or} B, ${nameOf(card, 1)}?`,
    answer: (card, lang) => {
      const i = Math.min(1, Math.max(0, card.pick));
      return `${WORDS[lang].right} ${LETTERS[i]}, ${nameOf(card, i)}!`;
    },
    guess: (card, lang) => {
      const i = 1 - Math.min(1, Math.max(0, card.pick));
      return `${LETTERS[i]}! ${nameOf(card, i)}! ${WORDS[lang].easy}`;
    },
    parts: () => 2,
    extra: () => null,
  },
  drawQuestion,
  drawRound: (f, d) => levelCard(f, d, ['#2ad1c1', '#0a7f8a']),
});
