/**
 * Template "Name from a letter": "Name a wild animal" with a big tilted
 * letter tile (L). A light aqua screen with a wavy band across the top that
 * holds the title, and a timer bar at the bottom.
 *
 * Dinko blurts out an animal that starts with the wrong letter. At the reveal
 * the letter tile flies up to the corner and the answers pop in as photo
 * cards with name labels (one big card, or up to four in a row). An answer
 * without a picture shows its name on a colour.
 */
import { newGameCard, type GameCard, type QuizLang, type Round } from '../model';
import { chunkyBox, easeInOut, easeOutBack, fitText, H, INK, isTall, mix, prog, rand, rr, textBlock, W, withScale, type Ctx, themedBackground } from '../draw/kit';
import { capsuleTimer, confetti, explanationBox, gameHosts, gameTemplate, labelPill, levelCard, numberCoin, photoCard, type GameQuestion } from './roundKit';
import type { Frame, GameSpec } from './types';

const WORDS: Record<QuizLang, { title: string; category: string; ask: (cat: string, l: string) => string; or: string }> = {
  en: { title: 'Name from a Letter', category: 'Name an animal', ask: (cat, l) => `${cat} that starts with ${l}!`, or: 'Or' },
  hi: { title: 'अक्षर से नाम', category: 'जानवर का नाम बताओ', ask: (cat, l) => `${cat}, जो ${l} से शुरू हो!`, or: 'या' },
};

/** Dinko's wrong guesses: an animal and the letter it really starts with. */
const WRONG_GUESSES: { first: string; en: string; hi: string }[] = [
  { first: 'C', en: 'Cat! Meow!', hi: 'बिल्ली! म्याऊँ!' },
  { first: 'D', en: 'A dog! Woof woof!', hi: 'कुत्ता! भौं भौं!' },
  { first: 'M', en: 'Monkey! Ooh ooh ah ah!', hi: 'बंदर! ऊ ऊ आ आ!' },
  { first: 'B', en: 'Banana! Wait, is that an animal?', hi: 'केला! रुको, ये जानवर है?' },
  { first: 'T', en: 'Tiger! Roar!', hi: 'बाघ! दहाड़!' },
  { first: 'F', en: 'A frog! Ribbit!', hi: 'मेंढक! टर्र टर्र!' },
];

export function wrongLetterGuess(letter: string, lang: QuizLang, n: number) {
  const l = letter.trim().toUpperCase();
  for (let i = 0; i < WRONG_GUESSES.length; i++) {
    const g = WRONG_GUESSES[(n + i) % WRONG_GUESSES.length];
    if (g.first !== l) return g[lang];
  }
  return WRONG_GUESSES[0][lang];
}

const answersOf = (c: GameCard) => c.items.filter((i) => i.text.trim() || i.picture);
const letterOf = (c: GameCard) => c.prompt.trim().toUpperCase();

const L = (prompt: string, names: string[], explanation = '') => newGameCard({ prompt, items: names.map((text) => ({ text, picture: null })), explanation });
const SAMPLES: Record<Round, () => GameCard[]> = {
  easy: () => [L('L', ['Lion', 'Leopard'], 'A lion is called the king of the jungle.'), L('C', ['Cat', 'Cow']), L('D', ['Dog', 'Duck'])],
  medium: () => [L('Z', ['Zebra']), L('G', ['Giraffe', 'Goat']), L('P', ['Penguin', 'Panda', 'Parrot'])],
  hard: () => [L('K', ['Kangaroo', 'Koala']), L('O', ['Owl', 'Octopus'], 'An octopus has eight arms and three hearts!'), L('H', ['Hippo', 'Horse', 'Hen'])],
};

export const letterSpec: GameSpec = {
  fields: [
    { key: 'prompt', kind: 'letter', label: 'Letter', placeholder: 'L' },
    { key: 'answer', kind: 'text', label: 'Question (optional)', placeholder: 'Name a wild animal' },
    { key: 'items', kind: 'items', label: 'Answers to show at the reveal', min: 1, max: 4, pictures: true, pick: false, placeholder: 'Lion' },
  ],
  problem: (c) => (!letterOf(c) ? 'Type a letter.' : !answersOf(c).length ? 'Add at least one answer.' : ''),
  blank: () => newGameCard({ items: [{ text: '', picture: null }] }),
  sample: (r) => SAMPLES[r](),
  time: { easy: 5, medium: 6, hard: 7 },
  columns: ['prompt', 'items'],
  pastePlaceholder: 'L - Lion - Leopard\nZ | Zebra\nP - Penguin, Panda, Parrot',
  pasteHelp: 'One letter per line, then " - " and up to 4 answers. Add pictures on each card after pasting. Rows from Google Sheets or Excel work too (letter, answer, answer…).',
};

// ------------------------------------------------------------- drawing

const COLOURS = ['#ff8a3d', '#3fa9f5', '#9b5de5', '#22b573'];

function aqua(c: Ctx, t: number, round: Round) {
  const [a, b] = round === 'easy' ? ['#d9f6ff', '#a5e4f7'] : round === 'medium' ? ['#ffe6f2', '#ffbfdc'] : ['#e9e2ff', '#c7b8ff'];
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, a);
  g.addColorStop(1, b);
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  // Soft hexagon dots.
  const r = rand(4);
  c.fillStyle = 'rgba(255,255,255,0.5)';
  for (let i = 0; i < 22; i++) {
    const x = r() * W + Math.sin(t * 0.5 + i) * 20;
    const y = 200 + r() * (H - 200) + Math.cos(t * 0.4 + i) * 16;
    const s = 16 + r() * 22;
    c.beginPath();
    for (let k = 0; k < 6; k++) c.lineTo(x + Math.cos((k / 6) * Math.PI * 2) * s, y + Math.sin((k / 6) * Math.PI * 2) * s);
    c.closePath();
    c.fill();
  }
}

/** The wavy band across the top with the title in it. */
function band(c: Ctx, text: string, t: number, k: number, round: Round) {
  const col = round === 'easy' ? '#1fb6e8' : round === 'medium' ? '#ff4fa0' : '#7a5cff';
  const drop = (1 - easeOutBack(k)) * -220;
  // A Short's band is deeper, so a long title can take two lines.
  const deep = isTall() ? 90 : 0;
  c.save();
  c.translate(0, drop);
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(W, 0);
  for (let x = W; x >= 0; x -= 20) c.lineTo(x, 175 + deep + Math.sin(x / 140 + t * 1.6) * 16 + Math.sin(x / 61 + t) * 6);
  c.closePath();
  c.fillStyle = mix(col, '#000000', 0.12);
  c.fill();
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(W, 0);
  for (let x = W; x >= 0; x -= 20) c.lineTo(x, 160 + deep + Math.sin(x / 140 + t * 1.6) * 16 + Math.sin(x / 61 + t) * 6);
  c.closePath();
  c.fillStyle = col;
  c.fill();
  const ft = fitText(c, text.toUpperCase(), Math.min(1400, W - 220), isTall() ? 2 : 1, 82, 36, 900);
  textBlock(c, ft.lines, ft.size, W / 2 + (isTall() ? 40 : 0), 86 + deep / 2, '#ffffff', INK, 900);
  c.restore();
}

function letterTile(c: Ctx, ch: string, x: number, y: number, s: number, rot: number, col: string) {
  const size = 340;
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.scale(s, s);
  c.fillStyle = 'rgba(0,0,0,0.18)';
  rr(c, -size / 2 + 12, -size / 2 + 16, size, size, 10);
  c.fill();
  rr(c, -size / 2, -size / 2, size, size, 10);
  c.fillStyle = '#ffffff';
  c.fill();
  rr(c, -size / 2 + 18, -size / 2 + 18, size - 36, size - 36, 6);
  c.fillStyle = col;
  c.fill();
  const ft = fitText(c, ch, size - 80, 1, 260, 80, 900);
  textBlock(c, ft.lines, ft.size, 0, 12, INK, '#ffffff', 900);
  c.restore();
}

/** Where the answer cards go for n answers. */
export function answerSlots(n: number) {
  if (isTall()) {
    // A Short: one big card, two stacked, or two columns for 3 or 4.
    if (n <= 1) return [{ x: 110, y: 520, w: 860, h: 600 }];
    if (n === 2) return [0, 1].map((i) => ({ x: 160, y: 470 + i * 410, w: 760, h: 360 }));
    const w = 460;
    const h = 330;
    return Array.from({ length: n }, (_, i) => {
      const row = Math.floor(i / 2);
      const alone = n === 3 && i === 2;
      return { x: alone ? W / 2 - w / 2 : 60 + (i % 2) * (w + 40), y: 500 + row * (h + 70), w, h };
    });
  }
  const sizes: [number, number][] = [[780, 500], [640, 430], [500, 360], [400, 300]];
  const [w, h] = sizes[Math.max(0, Math.min(3, n - 1))];
  const gap = 60;
  const total = n * w + (n - 1) * gap;
  const y = 250 + (520 - h) / 2;
  return Array.from({ length: n }, (_, i) => ({ x: W / 2 - total / 2 + i * (w + gap), y, w, h }));
}

function drawQuestion(f: Frame, d: GameQuestion) {
  const { c, lt, a, p } = f;
  const tm = d.times;
  const lang = p.voice.lang;
  const reveal = lt - tm.reveal;
  const fly = easeInOut(prog(reveal, 0, 0.6));
  themedBackground(c, f.p, f.a, f.t, () => aqua(c, f.t, d.round));
  const tileCol = d.round === 'easy' ? '#4fd0f5' : d.round === 'medium' ? '#ff8fc4' : '#a68dff';
  band(c, d.card.answer.trim() || WORDS[lang].category, f.t, prog(lt, tm.card, 0.5), d.round);
  numberCoin(c, d.n, prog(lt, tm.card + 0.2, 0.4), 86, 80, '#ffd23f');

  const ex = tm.explain !== null && d.explanation ? easeInOut(prog(lt, tm.explain - 0.2, 0.45)) : 0;
  c.save();
  const tall = isTall();
  c.translate(0, -ex * (tall ? 280 : 90));
  // The letter: big in the middle, wobbling; flies to the corner at the reveal.
  const k = prog(lt, tm.picture - 0.1, 0.55);
  if (k > 0) {
    const pausing = lt >= tm.timerEnd && lt < tm.reveal;
    const beat = pausing ? 1 + Math.max(0, Math.sin((lt - tm.timerEnd) * 12)) * 0.05 : 1 + Math.sin(lt * 3) * 0.02;
    const [x1, y1, x2, y2] = tall ? [W / 2, 700, 170, 330] : [W / 2, 520, 190, 300];
    const x = x1 + (x2 - x1) * fly;
    const y = y1 + (y2 - y1) * fly;
    const s = easeOutBack(k) * beat * (1 - fly * 0.6);
    letterTile(c, letterOf(d.card), x, y, s, -0.06 + Math.sin(lt * 1.3) * 0.03 + fly * -0.1, tileCol);
  }
  // The answers.
  const ans = answersOf(d.card);
  const slots = answerSlots(ans.length);
  const off = tall ? 0 : ans.length === 1 ? 60 : ans.length === 2 ? 40 : 0;
  ans.forEach((it, i) => {
    const s = slots[i];
    const pk = prog(reveal, 0.25 + i * 0.25, 0.5);
    if (pk <= 0) return;
    const img = it.picture ? a.images.get(it.picture) : undefined;
    const x = s.x + off;
    if (img) photoCard(c, img, x, s.y, s.w, s.h, pk, { rot: (i % 2 ? 1 : -1) * 0.025 });
    else {
      withScale(c, x + s.w / 2, s.y + s.h / 2, easeOutBack(pk), () => {
        chunkyBox(c, x - 14, s.y - 14, s.w + 28, s.h + 28, 40, '#ffffff', 'rgba(0,0,0,0.25)', 10);
        rr(c, x, s.y, s.w, s.h, 28);
        c.fillStyle = COLOURS[i % COLOURS.length];
        c.fill();
        const ft = fitText(c, it.text, s.w - 60, 2, s.h * 0.34, 30, 900);
        textBlock(c, ft.lines, ft.size, x + s.w / 2, s.y + s.h * 0.45, '#ffffff', INK, 900);
      });
    }
    if (img) labelPill(c, it.text || '?', x + s.w / 2, s.y + s.h + 8, prog(reveal, 0.45 + i * 0.25, 0.4), { fill: INK, ink: '#ffffff', size: ans.length > 2 ? 38 : 50, maxW: s.w, right: reveal - (0.45 + i * 0.25) });
  });
  confetti(c, W / 2, tall ? 800 : 500, reveal - 0.3, d.n * 83);
  c.restore();

  capsuleTimer(f, tm, { x: 560, y: 965, w: 800, fill: '#3ddc84', track: 'rgba(255,255,255,0.85)' });
  gameHosts(f, d, { bubble: { x: 1240, bottom: 860, w: 460, tx: 1720, ty: 840 } });
  explanationBox(f, d);
}

export const letter = gameTemplate({
  id: 'letter',
  name: 'Name from a letter',
  about: 'A big letter tile: name an animal (or anything) that starts with it. The answers pop in as pictures.',
  colour: '#1fb6e8',
  spec: letterSpec,
  rules: {
    title: (lang) => WORDS[lang].title,
    question: (card, lang) => WORDS[lang].ask(card.answer.trim().replace(/[.!?]$/, '') || WORDS[lang].category, letterOf(card)),
    answer: (card, lang) => {
      const names = answersOf(card)
        .map((it) => it.text.trim())
        .filter(Boolean);
      if (!names.length) return lang === 'hi' ? 'ये रहे!' : 'Here they are!';
      return names.map((t, i) => (i ? `${WORDS[lang].or} ${t}!` : `${t}!`)).join(' ');
    },
    guess: (card, lang, n) => wrongLetterGuess(letterOf(card), lang, n),
    parts: () => 1,
    extra: () => null,
  },
  drawQuestion,
  drawRound: (f, d) => levelCard(f, d, ['#5fd7f7', '#1388b8']),
});
