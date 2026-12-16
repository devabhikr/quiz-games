/**
 * Template "Count them": a sunny meadow with lots of the same thing (an emoji
 * or a picture) scattered over it, bobbing gently. Three number buttons wait
 * at the bottom.
 *
 * At the reveal the things get counted one by one: each gets a little number
 * bubble as it hops, the right number turns green and confetti bursts.
 */
import { newGameCard, type GameCard, type QuizLang, type Round } from '../model';
import { bump, chunkyBox, easeOutBack, H, INK, isTall, prog, rand, textBlock, W, withScale, type Ctx, themedBackground } from '../draw/kit';
import { element } from '../look/active';
import { cardSeed, choiceRow, dinkoChoice, drawThing, steadyShuffle, type Choice } from './choices';
import { capsuleTimer, confetti, explanationBox, gameHosts, gameTemplate, levelCard, numberCoin, sinceOf, TALL, topTitle, type GameQuestion } from './roundKit';
import type { Frame, GameSpec } from './types';

export const MAX_COUNT = 20;

const WORDS: Record<QuizLang, { title: string; ask: (thing: string) => string; it: (n: number) => string; silly: (n: number) => string }> = {
  en: {
    title: 'Count Them!',
    ask: (thing) => (thing ? `How many ${thing} can you count?` : 'How many can you count?'),
    it: (n) => `There ${n === 1 ? 'is' : 'are'} ${n}!`,
    silly: (n) => `${n}! I counted with my toes!`,
  },
  hi: {
    title: 'गिनती करो!',
    ask: (thing) => (thing ? `कितने ${thing} हैं? गिनो!` : 'कितने हैं? गिनो!'),
    it: (n) => `${n} हैं!`,
    silly: (n) => `${n}! मैंने पैरों से गिना!`,
  },
};

const C = (thing: string, n: number, explanation = '') => newGameCard({ prompt: thing, answer: String(n), explanation });
const SAMPLES: Record<Round, () => GameCard[]> = {
  easy: () => [C('🍎', 3), C('🐥', 5, 'Baby chickens are called chicks.'), C('⭐', 4)],
  medium: () => [C('🐞', 7, 'Ladybugs can have lots of spots, or none at all.'), C('🎈', 8), C('🐟', 6)],
  hard: () => [C('🦋', 11), C('🍓', 13), C('🌼', 12, 'A daisy closes its petals at night.')],
};

/** The number to count, or 0 when it is not a whole number from 1 to 20. */
export function countOf(c: GameCard): number {
  const n = Number(c.answer.trim());
  return Number.isInteger(n) && n >= 1 && n <= MAX_COUNT ? n : 0;
}

export const countSpec: GameSpec = {
  fields: [
    { key: 'prompt', kind: 'emoji', label: 'What to count: an emoji (or add a picture)', placeholder: '🍎' },
    { key: 'picture', kind: 'picture', label: 'Picture to count (optional)' },
    { key: 'answer', kind: 'text', label: `How many (1 to ${MAX_COUNT})`, placeholder: '5' },
  ],
  problem: (c) => {
    if (!c.prompt.trim() && !c.picture) return 'Add an emoji or a picture to count.';
    if (!countOf(c)) return `Type how many, from 1 to ${MAX_COUNT}.`;
    return '';
  },
  blank: () => newGameCard(),
  sample: (r) => SAMPLES[r](),
  time: { easy: 6, medium: 8, hard: 10 },
  columns: ['prompt', 'answer', 'explanation'],
  pastePlaceholder: '🍎 - 3\n🐞 - 7 - Ladybugs can have lots of spots.',
  pasteHelp: 'One per line: the emoji, then " - " and how many. Add " - " and a fact if you like. Paste and add pictures after if you like.',
};

/** The three numbers to pick from (the right one among them) and where it is. */
export function countChoices(c: GameCard): { numbers: number[]; pick: number } {
  const n = countOf(c) || 1;
  const near = [n - 2, n - 1, n + 1, n + 2].filter((x) => x >= 1 && x <= MAX_COUNT + 2);
  const two = steadyShuffle(near, cardSeed(c, 3)).slice(0, 2);
  const numbers = steadyShuffle([n, ...two], cardSeed(c, 5));
  return { numbers, pick: numbers.indexOf(n) };
}

/** Where each thing sits: spread out on a jiggled grid, the same every time for the card. */
export function countSpots(c: GameCard, box: { x: number; y: number; w: number; h: number }): { x: number; y: number; s: number }[] {
  const n = countOf(c) || 1;
  const aspect = box.w / box.h;
  let cols = Math.max(1, Math.round(Math.sqrt(n * aspect)));
  let rows = Math.ceil(n / cols);
  while (cols * rows < n + Math.ceil(n / 4) && cols * rows < n + 6) {
    if (box.w / (cols + 1) > box.h / (rows + 1)) cols++;
    else rows++;
  }
  const cw = box.w / cols;
  const ch = box.h / rows;
  const s = Math.min(cw, ch) * 0.74;
  const cells = steadyShuffle(Array.from({ length: cols * rows }, (_, i) => i), cardSeed(c, 9)).slice(0, n);
  // Count from top left to bottom right, like reading.
  cells.sort((p, q) => p - q);
  const r = rand(cardSeed(c, 11));
  return cells.map((i) => ({
    x: box.x + (i % cols) * cw + cw / 2 + (r() - 0.5) * (cw - s) * 0.8,
    y: box.y + Math.floor(i / cols) * ch + ch / 2 + (r() - 0.5) * (ch - s) * 0.8,
    s,
  }));
}

// ------------------------------------------------------------- drawing

function meadow(c: Ctx, t: number, round: Round) {
  const sky = round === 'easy' ? '#8fd8ff' : round === 'medium' ? '#9bc7ff' : '#b6a8ff';
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, sky);
  g.addColorStop(0.55, '#e8f8ff');
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  // The sun.
  c.beginPath();
  c.arc(W - 170, 150, 80, 0, Math.PI * 2);
  c.fillStyle = '#ffe066';
  c.fill();
  // Two green hills.
  const hill = (y: number, amp: number, colour: string, ph: number) => {
    c.beginPath();
    c.moveTo(0, H);
    for (let x = 0; x <= W; x += 40) c.lineTo(x, y + Math.sin(x / 260 + ph) * amp);
    c.lineTo(W, H);
    c.closePath();
    c.fillStyle = colour;
    c.fill();
  };
  hill(H * 0.42, 40, '#9be15d', 0.4);
  hill(H * 0.55, 30, '#6cc644', 2.1);
  // Little flowers swaying.
  const r = rand(23);
  for (let i = 0; i < 22; i++) {
    const x = r() * W;
    const y = H * 0.6 + r() * H * 0.4;
    const sw = Math.sin(t * 1.6 + i) * 4;
    c.fillStyle = ['#ffffff', '#ffd23f', '#ff8fab'][i % 3];
    for (let k = 0; k < 5; k++) {
      c.beginPath();
      c.arc(x + sw + Math.cos((k / 5) * Math.PI * 2) * 7, y + Math.sin((k / 5) * Math.PI * 2) * 7, 5, 0, Math.PI * 2);
      c.fill();
    }
  }
}

const field = () => (isTall() ? { x: 70, y: 420, w: 940, h: 600 } : { x: 300, y: 215, w: 1320, h: 520 });
const row = () => (isTall() ? { y: 1110, w: 320, h: 130, gap: 20 } : { y: 790, w: 340, h: 124, gap: 40 });

function drawQuestion(f: Frame, d: GameQuestion) {
  const { c, lt, a, p } = f;
  const tm = d.times;
  const lang = p.voice.lang;
  const reveal = lt - tm.reveal;
  const tall = isTall();
  themedBackground(c, p, a, f.t, () => meadow(c, f.t, d.round));
  numberCoin(c, d.n, prog(lt, tm.card, 0.4));
  const thing = d.card.prompt.trim();
  topTitle(c, WORDS[lang].ask(d.card.picture ? '' : thing), tall ? TALL.title : 112, prog(lt, tm.card, 0.45), { maxW: 1400, size: 70 });

  // A soft white board under the things, so they stand out from the meadow.
  const box = field();
  const bk = prog(lt, tm.picture - 0.15, 0.45);
  if (bk > 0) {
    element(c, 'picture', box.x - 20, box.y - 20, box.w + 40, box.h + 40, () =>
      withScale(c, box.x + box.w / 2, box.y + box.h / 2, easeOutBack(bk), () => chunkyBox(c, box.x - 20, box.y - 20, box.w + 40, box.h + 40, 40, 'rgba(255,255,255,0.82)', 'rgba(0,0,0,0.18)', 10)), sinceOf(bk));
  }
  const img = d.card.picture ? a.images.get(d.card.picture) : undefined;
  const spots = countSpots(d.card, box);
  const step = Math.min(0.28, 1.8 / spots.length);
  spots.forEach((sp, i) => {
    const k = prog(lt, tm.picture + (i / spots.length) * 0.7, 0.3);
    if (k <= 0) return;
    const counted = reveal - i * step;
    const hop = counted > 0 ? bump(prog(counted, 0, 0.35)) * sp.s * 0.25 : 0;
    const bob = Math.sin(f.t * 2.2 + i * 1.3) * sp.s * 0.04;
    withScale(c, sp.x, sp.y, easeOutBack(k), () => drawThing(c, img, thing, sp.x, sp.y + bob - hop, sp.s));
    if (counted > 0) {
      // The count bubble.
      const ck = easeOutBack(prog(counted, 0, 0.3));
      const bx = sp.x + sp.s * 0.36;
      const by = sp.y - sp.s * 0.36;
      withScale(c, bx, by, ck, () => {
        c.beginPath();
        c.arc(bx, by, Math.max(22, sp.s * 0.22), 0, Math.PI * 2);
        c.fillStyle = '#ff6b8b';
        c.fill();
        c.lineWidth = 5;
        c.strokeStyle = '#ffffff';
        c.stroke();
        textBlock(c, [String(i + 1)], Math.max(24, sp.s * 0.24), bx, by + 2, '#ffffff', undefined, 900);
      });
    }
  });
  const last = spots[spots.length - 1];
  confetti(c, W / 2, box.y + box.h / 2, reveal - spots.length * step, d.n * 61);
  if (last && reveal > spots.length * step) {
    const tk = easeOutBack(prog(reveal, spots.length * step, 0.4));
    withScale(c, W / 2, box.y + box.h / 2, tk, () => textBlock(c, [String(spots.length)], Math.min(260, box.h * 0.6), W / 2, box.y + box.h / 2, '#ffd23f', INK, 900));
  }

  const { numbers, pick } = countChoices(d.card);
  const choices: Choice[] = numbers.map((n) => ({ text: String(n), big: true }));
  choiceRow(f, d, choices, pick, dinkoChoice(choices.length, pick, d.n), row());
  capsuleTimer(f, tm, { x: 560, y: 960, w: 800, fill: '#22c55e', track: 'rgba(29,43,83,0.25)' });
  gameHosts(f, d, { bubble: { x: 1180, bottom: 760, w: 440, tx: 1740, ty: 880 } });
  explanationBox(f, d);
}

export const count = gameTemplate({
  id: 'count',
  name: 'Count them',
  about: 'Lots of the same thing on a sunny meadow and three numbers. At the reveal they get counted one by one.',
  colour: '#4caf50',
  spec: countSpec,
  rules: {
    title: (lang) => WORDS[lang].title,
    question: (_card, lang) => WORDS[lang].ask(''),
    answer: (card, lang) => WORDS[lang].it(countOf(card)),
    guess: (card, lang, n) => {
      const { numbers, pick } = countChoices(card);
      const w = dinkoChoice(numbers.length, pick, n);
      return w >= 0 ? WORDS[lang].silly(numbers[w]) : '';
    },
    parts: () => 3,
    extra: () => null,
  },
  drawQuestion,
  drawRound: (f, d) => levelCard(f, d, ['#6cc644', '#2e7d32']),
});
