/**
 * Template "Country without vowels": "GUESS THE COUNTRY" with the country's
 * name in letter tiles and the vowels missing (B R _ Z _ L). The screen's
 * colour changes with every question (green, purple, pink, blue, orange) on a
 * dotted pattern, and a small ladder on the left shows the round (Easy,
 * Medium, Hard).
 *
 * How hard: Easy leaves empty tiles where the vowels go, Medium puts a yellow
 * "?" in them, Hard takes the vowel tiles out altogether (BRZL).
 *
 * At the reveal the tiles turn dark, the vowels drop in in yellow, and when
 * the card has a photo the name slides down and the photo pops in above it.
 */
import { newGameCard, type GameCard, type QuizLang, type Round } from '../model';
import { bump, chunkyBox, easeInOut, easeOutBack, fitText, H, INK, isTall, mix, prog, rr, textBlock, W, withScale, type Ctx, themedBackground, isDark } from '../draw/kit';
import { element, paletteOf } from '../look/active';
import { capsuleTimer, confetti, explanationBox, gameHosts, gameTemplate, levelCard, numberCoin, photoCard, topTitle, type GameQuestion } from './roundKit';
import type { Frame, GameSpec } from './types';

const WORDS: Record<QuizLang, { title: string; ask: string; it: (n: string) => string; silly: string[]; rounds: string[] }> = {
  en: {
    title: 'Guess the Country',
    ask: 'Guess the country! The vowels are missing!',
    it: (n) => `It's ${n}!`,
    silly: ['Banana Land!', 'Pizza-stan!', 'Dinosaur Island!', 'Is it... my backyard?', 'Cheese-a-land!'],
    rounds: ['Easy', 'Medium', 'Hard'],
  },
  hi: {
    title: 'देश पहचानो',
    ask: 'देश पहचानो! इसमें स्वर गायब हैं!',
    it: (n) => `यह ${n} है!`,
    silly: ['केला देश!', 'पिज़्ज़ा-स्तान!', 'डायनासोर द्वीप!', 'मेरा आंगन?', 'चीज़ लैंड!'],
    rounds: ['आसान', 'मीडियम', 'मुश्किल'],
  },
};

const VOWELS = /^[AEIOUÁÉÍÓÚÀÈÌÒÙÂÊÎÔÛÄËÏÖÜ]$/;

export interface CountryTile {
  ch: string;
  vowel: boolean;
  space: boolean;
}

/** The tiles of a name: one per letter, vowels marked, spaces kept. */
export function countryTiles(name: string): CountryTile[] {
  return Array.from(name.trim().toUpperCase().replace(/\s+/g, ' ')).map((ch) => ({ ch, vowel: VOWELS.test(ch), space: ch === ' ' }));
}

/** What the puzzle shows before the reveal for a round. */
export function puzzleText(name: string, round: Round): string {
  return countryTiles(name)
    .filter((t) => !(round === 'hard' && t.vowel))
    .map((t) => (t.space ? ' ' : t.vowel ? (round === 'medium' ? '?' : '_') : t.ch))
    .join('');
}

const C = (answer: string, explanation = '') => newGameCard({ answer, explanation });
const SAMPLES: Record<Round, () => GameCard[]> = {
  easy: () => [C('Brazil', 'Brazil has the biggest rainforest in the world, the Amazon.'), C('Spain'), C('Japan')],
  medium: () => [C('Bahamas'), C('Canada', 'Canada has more lakes than any other country.'), C('Mexico')],
  hard: () => [C('Australia', 'Kangaroos and koalas live in Australia.'), C('Argentina'), C('Indonesia')],
};

export const countrySpec: GameSpec = {
  fields: [
    { key: 'answer', kind: 'text', label: 'Country', placeholder: 'Brazil' },
    { key: 'picture', kind: 'picture', label: 'Photo for the reveal (optional)' },
  ],
  problem: (c) => (!c.answer.trim() ? 'Type the country.' : !countryTiles(c.answer).some((t) => t.vowel) ? 'This name has no vowels to hide.' : ''),
  blank: () => newGameCard(),
  sample: (r) => SAMPLES[r](),
  time: { easy: 5, medium: 6, hard: 7 },
  columns: ['answer', 'explanation'],
  pastePlaceholder: 'Brazil\nCanada - It has more lakes than any other country.\nJapan',
  pasteHelp: 'One country per line. Add " - " and a fact if you like. The vowels are hidden for you. Rows from Google Sheets or Excel work too (country, fact).',
};

// ------------------------------------------------------------- drawing

const SCREENS: [string, string][] = [
  ['#47e57f', '#1fbf5f'],
  ['#c084fc', '#8b4fe0'],
  ['#ff6fb5', '#e33d8f'],
  ['#5cb8ff', '#2a7de1'],
  ['#ffb347', '#f07f1a'],
];

function dotted(c: Ctx, t: number, n: number) {
  const [a, b] = SCREENS[(n - 1) % SCREENS.length];
  const g = c.createRadialGradient(W / 2, H * 0.45, 100, W / 2, H * 0.45, W * 0.7);
  g.addColorStop(0, a);
  g.addColorStop(1, b);
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  c.fillStyle = 'rgba(255,255,255,0.1)';
  const step = 64;
  const off = (t * 12) % step;
  for (let y = -step; y < H + step; y += step)
    for (let x = -step; x < W + step; x += step) {
      const r = 4 + 3 * Math.sin((x + y) / 300 + t);
      c.beginPath();
      c.arc(x + off + ((y / step) % 2) * (step / 2), y + off, r, 0, Math.PI * 2);
      c.fill();
    }
}

/** The ladder on the left: Easy, Medium, Hard, with this round lit. */
function ladder(c: Ctx, words: string[], round: Round, k: number, top = 200) {
  if (k <= 0) return;
  const at = round === 'easy' ? 0 : round === 'medium' ? 1 : 2;
  c.save();
  c.globalAlpha = Math.min(1, k * 2);
  c.translate((1 - easeOutBack(k)) * -260, 0);
  words.forEach((w, i) => {
    const y = top + i * 62;
    const on = i === at;
    rr(c, -30, y, on ? 260 : 220, 48, 24);
    c.fillStyle = on ? '#ffffff' : 'rgba(255,255,255,0.28)';
    c.fill();
    const ft = fitText(c, w.toUpperCase(), 180, 1, 30, 16, 900);
    textBlock(c, ft.lines, ft.size, on ? 115 : 95, y + 26, on ? INK : '#ffffff', undefined, 900);
  });
  c.restore();
}

function tileRow(c: Ctx, tiles: CountryTile[], round: Round, cy: number, scale: number, lt: number, tm: GameQuestion['times']) {
  const reveal = lt - tm.reveal;
  // Before the reveal the hard round has no vowel tiles; they grow in at the reveal.
  const grow = round === 'hard' ? easeInOut(prog(reveal, 0, 0.5)) : 1;
  const widthOf = (t: CountryTile) => (t.vowel ? grow : 1);
  const count = tiles.reduce((s, t) => s + widthOf(t), 0);
  const gap = 0.14;
  const size = Math.min(130, Math.min(1500, W - 80) / (count + gap * (count - 1))) * scale;
  const total = count * size + Math.max(0, count - 1) * size * gap;
  let x = W / 2 - total / 2;
  const dark = prog(reveal, 0, 0.3);
  // The tiles are the "answers" part: tap them to restyle (a palette colours them).
  element(c, 'option', x, cy - size / 2, total, size, () =>
    tiles.forEach((t, i) => {
    const wk = widthOf(t);
    const cx = x + (size * wk) / 2;
    x += size * wk * (1 + gap);
    if (t.space || wk <= 0.01) return;
    const k = prog(lt, tm.options[0] + i * 0.06, 0.35);
    if (k <= 0) return;
    const vk = t.vowel ? easeOutBack(prog(reveal, 0.15 + i * 0.05, 0.4)) : 0;
    const hop = t.vowel ? bump(prog(reveal, 0.15 + i * 0.05, 0.45)) * 30 * scale : Math.sin(lt * 3 + i * 0.6) * 3;
    const s = easeOutBack(k) * (t.vowel && round === 'hard' ? grow : 1);
    withScale(c, cx, cy - hop, s, () => {
      const base = paletteOf(i, ['#ffffff']);
      const fill = mix(base, '#1b1b2a', dark);
      const ink = isDark(base) ? '#ffffff' : INK;
      chunkyBox(c, cx - size / 2, cy - hop - size / 2, size, size, size * 0.18, fill, 'rgba(0,0,0,0.3)', 8 * scale);
      const y = cy - hop + 3;
      if (!t.vowel) {
        const ft = fitText(c, t.ch, size * 0.8, 1, size * 0.66, 12, 900);
        textBlock(c, ft.lines, ft.size, cx, y, mix(ink, '#ffffff', dark), undefined, 900);
      } else if (vk > 0) {
        withScale(c, cx, y, vk, () => {
          const ft = fitText(c, t.ch, size * 0.8, 1, size * 0.66, 12, 900);
          textBlock(c, ft.lines, ft.size, cx, y, '#ffd23f', undefined, 900);
        });
      } else if (round === 'medium') {
        const wob = Math.sin(lt * 4 + i) * 0.1;
        c.save();
        c.translate(cx, y);
        c.rotate(wob);
        textBlock(c, ['?'], size * 0.62, 0, 0, '#ffb400', INK, 900);
        c.restore();
      }
    });
    }),
    undefined,
    reveal >= 0 ? reveal : undefined,
  );
}

function drawQuestion(f: Frame, d: GameQuestion) {
  const { c, lt, a, p } = f;
  const tm = d.times;
  const lang = p.voice.lang;
  const reveal = lt - tm.reveal;
  const img = d.card.picture ? a.images.get(d.card.picture) : undefined;
  const ex = tm.explain !== null && d.explanation ? easeInOut(prog(lt, tm.explain - 0.2, 0.45)) : 0;
  themedBackground(c, f.p, f.a, f.t, () => dotted(c, f.t, d.n));
  numberCoin(c, d.n, prog(lt, tm.card, 0.4), 86, 80, '#ff9f1c');
  // With a photo and a fact box there is no room for the title, so it fades out.
  const tall = isTall();
  topTitle(c, WORDS[lang].title, tall ? 230 : 92, prog(lt, tm.card, 0.45) * (img ? 1 - ex : 1), { size: 76 });
  ladder(c, WORDS[lang].rounds, d.round, prog(lt, tm.card + 0.2, 0.45), tall ? 380 : 200);

  // With a photo, the name moves down and the photo pops in above it.
  const move = img ? easeInOut(prog(reveal, 1.0, 0.6)) : 0;
  c.save();
  c.translate(0, -ex * (tall ? 240 : img ? 70 : 140));
  if (img) {
    if (tall) photoCard(c, img, W / 2 - 450, 580, 900, 500, prog(reveal, 1.15, 0.55), { rot: -0.02 });
    else photoCard(c, img, W / 2 - 370, 210, 740, 470, prog(reveal, 1.15, 0.55), { rot: -0.02 });
  }
  const [y1, y2] = tall ? [800, 1170] : [520, 790];
  tileRow(c, countryTiles(d.card.answer), d.round, y1 + (y2 - y1) * move, 1 - move * (tall ? 0.3 : 0.45), lt, tm);
  confetti(c, W / 2, y1, reveal - 0.4, d.n * 29);
  c.restore();

  capsuleTimer(f, tm, { x: 560, y: 820, w: 800, fill: '#ffd23f', track: 'rgba(29,43,83,0.55)' });
  gameHosts(f, d, { bubble: { x: 1240, bottom: 1030, w: 440, tx: 1720, ty: 880 } });
  explanationBox(f, d);
}

export const country = gameTemplate({
  id: 'country',
  name: 'Country without vowels',
  about: 'A country with its vowels missing (B R _ Z _ L). Harder rounds hide more. A photo pops in at the reveal.',
  colour: '#ff6fb5',
  spec: countrySpec,
  rules: {
    title: (lang) => WORDS[lang].title,
    question: (_card, lang) => WORDS[lang].ask,
    answer: (card, lang) => WORDS[lang].it(card.answer.trim()),
    guess: (_card, lang, n) => WORDS[lang].silly[n % WORDS[lang].silly.length],
    parts: () => 1,
    extra: () => null,
  },
  drawQuestion,
  drawRound: (f, d) => levelCard(f, d, ['#ff6fb5', '#b0247a']),
});
