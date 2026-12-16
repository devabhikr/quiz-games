/**
 * Template "Mix the colours": an art room with two paint pots that tip over
 * and pour into a big bowl in the middle, where the two colours swirl. Three
 * paint buttons show what they could make.
 *
 * At the reveal the swirl blends into the new colour, the bowl bubbles over
 * with sparkles, the right button turns green and confetti bursts.
 */
import { newGameCard, type GameCard, type QuizLang, type Round } from '../model';
import { clamp01, easeInOut, easeOutBack, H, INK, isTall, mix as mixHex, prog, rand, textBlock, W, withScale, type Ctx, themedBackground } from '../draw/kit';
import { element } from '../look/active';
import { cardSeed, choiceRow, dinkoChoice, steadyShuffle, type Choice } from './choices';
import { capsuleTimer, confetti, explanationBox, gameHosts, gameTemplate, levelCard, numberCoin, sinceOf, TALL, topTitle, type GameQuestion } from './roundKit';
import type { Frame, GameSpec } from './types';

/** The colours the game knows, by name (English and Hindi), with how they look. */
export const PAINTS: { en: string; hi: string; hex: string }[] = [
  { en: 'red', hi: 'लाल', hex: '#e63946' },
  { en: 'yellow', hi: 'पीला', hex: '#ffd23f' },
  { en: 'blue', hi: 'नीला', hex: '#2b6fe0' },
  { en: 'green', hi: 'हरा', hex: '#38b000' },
  { en: 'orange', hi: 'नारंगी', hex: '#ff8c1a' },
  { en: 'purple', hi: 'बैंगनी', hex: '#8e44ad' },
  { en: 'pink', hi: 'गुलाबी', hex: '#ff8fc1' },
  { en: 'brown', hi: 'भूरा', hex: '#8b5a2b' },
  { en: 'white', hi: 'सफ़ेद', hex: '#ffffff' },
  { en: 'black', hi: 'काला', hex: '#222222' },
  { en: 'grey', hi: 'स्लेटी', hex: '#9aa0a6' },
  { en: 'light blue', hi: 'आसमानी', hex: '#8fd3ff' },
  { en: 'teal', hi: 'फ़िरोज़ी', hex: '#14a3a0' },
  { en: 'peach', hi: 'आड़ू', hex: '#ffc49b' },
];

/** A colour by name (any case; "gray" works too), or null. */
export function paintOf(name: string) {
  const n = name.trim().toLowerCase().replace(/^gray$/, 'grey');
  return PAINTS.find((p) => p.en === n || p.hi === name.trim()) ?? null;
}

const WORDS: Record<QuizLang, { title: string; ask: (a: string, b: string) => string; it: (n: string) => string; silly: (n: string) => string; name: (p: (typeof PAINTS)[number]) => string }> = {
  en: {
    title: 'Mix the Colours',
    ask: (a, b) => `What do ${a} and ${b} make?`,
    it: (n) => `They make ${n}!`,
    silly: (n) => `${n.charAt(0).toUpperCase()}${n.slice(1)}! Like a rainbow!`,
    name: (p) => p.en,
  },
  hi: {
    title: 'रंग मिलाओ',
    ask: (a, b) => `${a} और ${b} मिलकर क्या बनाते हैं?`,
    it: (n) => `${n} बनता है!`,
    silly: (n) => `${n}! इंद्रधनुष जैसा!`,
    name: (p) => p.hi,
  },
};

const M = (a: string, b: string, makes: string, explanation = '') => newGameCard({ items: [a, b].map((text) => ({ text, picture: null })), answer: makes, explanation });
const SAMPLES: Record<Round, () => GameCard[]> = {
  easy: () => [M('red', 'yellow', 'orange', 'Red and yellow are both warm colours.'), M('blue', 'yellow', 'green'), M('red', 'white', 'pink')],
  medium: () => [M('red', 'blue', 'purple'), M('black', 'white', 'grey'), M('blue', 'white', 'light blue', 'Adding white makes a colour lighter.')],
  hard: () => [M('red', 'green', 'brown', 'Colours across the colour wheel make brown.'), M('blue', 'green', 'teal'), M('orange', 'white', 'peach')],
};

const two = (c: GameCard) => [c.items[0]?.text ?? '', c.items[1]?.text ?? ''].map((t) => paintOf(t));

export const mixSpec: GameSpec = {
  fields: [
    { key: 'items', kind: 'items', label: 'Two colours to mix', min: 2, max: 2, pictures: false, pick: false, placeholder: 'red' },
    { key: 'answer', kind: 'text', label: 'What they make', placeholder: 'orange' },
  ],
  problem: (c) => {
    const names = [c.items[0]?.text ?? '', c.items[1]?.text ?? '', c.answer];
    if (names.some((n) => !n.trim())) return 'Type two colours and what they make.';
    const odd = names.find((n) => !paintOf(n));
    if (odd) return `I don't know the colour "${odd.trim()}". Try: ${PAINTS.map((p) => p.en).join(', ')}.`;
    return '';
  },
  blank: () => newGameCard({ items: [0, 1].map(() => ({ text: '', picture: null })) }),
  sample: (r) => SAMPLES[r](),
  time: { easy: 5, medium: 6, hard: 7 },
  columns: ['items', 'answer'],
  pastePlaceholder: 'red, yellow - orange\nblue + yellow = green',
  pasteHelp: 'One per line: the two colours with a comma between them, then " - " and what they make.',
  // A pasted "red, yellow - orange" (or "red + yellow = orange") puts all three in the list: the last is the answer.
  tidy: (c) => {
    const items = c.items.flatMap((i) => (i.picture ? [i] : i.text.split(/\s*[,+]\s*/).map((text) => ({ text: text.trim(), picture: null })))).filter((i) => i.text || i.picture);
    if (items.length === 3 && !c.answer.trim()) return { ...c, answer: items[2].text, items: items.slice(0, 2) };
    return items.length >= 2 ? { ...c, items } : c;
  },
};

/** The three paints to pick from (the right one among them) and where it is. */
export function mixChoices(c: GameCard): { paints: (typeof PAINTS)[number][]; pick: number } {
  const right = paintOf(c.answer);
  if (!right) return { paints: [], pick: 0 };
  const used = new Set([right.en, ...two(c).map((p) => p?.en)]);
  const others = steadyShuffle(PAINTS.filter((p) => !used.has(p.en)), cardSeed(c, 6)).slice(0, 2);
  const paints = steadyShuffle([right, ...others], cardSeed(c, 8));
  return { paints, pick: paints.indexOf(right) };
}

// ------------------------------------------------------------- drawing

function artRoom(c: Ctx, t: number, round: Round) {
  const wall = round === 'easy' ? '#fff3c4' : round === 'medium' ? '#ffe0ec' : '#e3e0ff';
  c.fillStyle = wall;
  c.fillRect(0, 0, W, H);
  // Paint splats on the wall.
  const r = rand(41);
  for (let i = 0; i < 14; i++) {
    const x = r() * W;
    const y = r() * H;
    c.globalAlpha = 0.18;
    c.fillStyle = PAINTS[i % 8].hex;
    for (let k = 0; k < 5; k++) {
      c.beginPath();
      c.arc(x + Math.cos(k * 1.3 + i) * 30, y + Math.sin(k * 1.7 + i) * 30, 24 + ((k * 13) % 20), 0, Math.PI * 2);
      c.fill();
    }
  }
  c.globalAlpha = 1;
  // The table.
  c.fillStyle = '#c98b52';
  c.fillRect(0, H * 0.8, W, H * 0.2);
  c.fillStyle = 'rgba(0,0,0,0.12)';
  c.fillRect(0, H * 0.8, W, 10);
  void t;
}

function pot(c: Ctx, x: number, y: number, s: number, colour: string, tilt: number, label: string) {
  c.save();
  c.translate(x, y);
  c.rotate(tilt);
  // The tin.
  c.fillStyle = '#d7dde5';
  c.fillRect(-s / 2, -s / 2, s, s);
  c.fillStyle = '#b7c0cb';
  c.fillRect(-s / 2, -s / 2, s * 0.12, s);
  c.lineWidth = 6;
  c.strokeStyle = INK;
  c.strokeRect(-s / 2, -s / 2, s, s);
  // The paint at the top and a drip.
  c.beginPath();
  c.ellipse(0, -s / 2, s / 2, s * 0.14, 0, 0, Math.PI * 2);
  c.fillStyle = colour;
  c.fill();
  c.stroke();
  c.fillStyle = colour;
  c.fillRect(-s * 0.3, -s / 2, s * 0.16, s * 0.35);
  // Its name on a label.
  c.fillStyle = '#ffffff';
  c.fillRect(-s * 0.4, -s * 0.05, s * 0.8, s * 0.3);
  c.restore();
  textBlock(c, [label.toUpperCase()], Math.min(34, s * 0.16), x + Math.sin(tilt) * s * 0.1, y + s * 0.1, INK, undefined, 900);
}

const place = () =>
  isTall()
    ? { a: { x: 250, y: 560 }, b: { x: 830, y: 560 }, bowl: { x: W / 2, y: 900, r: 230 }, pot: 200, row: { y: 1120, w: 320, h: 130, gap: 20 } }
    : { a: { x: 560, y: 330 }, b: { x: 1360, y: 330 }, bowl: { x: W / 2, y: 560, r: 200 }, pot: 190, row: { y: 790, w: 380, h: 124, gap: 36 } };

function drawQuestion(f: Frame, d: GameQuestion) {
  const { c, lt, a, p } = f;
  const tm = d.times;
  const lang = p.voice.lang;
  const reveal = lt - tm.reveal;
  const tall = isTall();
  const L = place();
  const [pa, pb] = two(d.card);
  const right = paintOf(d.card.answer);
  themedBackground(c, p, a, f.t, () => artRoom(c, f.t, d.round));
  numberCoin(c, d.n, prog(lt, tm.card, 0.4));
  topTitle(c, WORDS[lang].ask(pa ? WORDS[lang].name(pa) : '', pb ? WORDS[lang].name(pb) : ''), tall ? TALL.title : 112, prog(lt, tm.card, 0.45), { maxW: 1400, size: 66 });
  if (!pa || !pb || !right) return;

  const pk = prog(lt, tm.picture - 0.15, 0.4);
  const pour = prog(lt, tm.picture + 0.5, 1.4);
  const tip = easeInOut(clamp01(pour * 3)) * (1 - easeInOut(clamp01((pour - 0.75) * 4)));
  const B = L.bowl;
  element(c, 'picture', B.x - B.r - 40, Math.min(L.a.y, L.b.y) - L.pot, B.r * 2 + 80, B.y - Math.min(L.a.y, L.b.y) + B.r + L.pot, () => {
    // The two streams of paint.
    if (tip > 0.3) {
      for (const [P, from, side] of [[pa, L.a, 1], [pb, L.b, -1]] as const) {
        c.strokeStyle = P.hex;
        c.lineWidth = 22;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(from.x + side * L.pot * 0.45, from.y - L.pot * 0.1);
        c.quadraticCurveTo(from.x + side * L.pot * 0.9, from.y + 40, B.x - side * B.r * 0.25, B.y - B.r * 0.3);
        c.stroke();
      }
    }
    // The bowl, filling up, the two colours swirling until the reveal.
    const level = clamp01(pour * 1.2);
    const blend = easeInOut(prog(reveal, 0, 0.8));
    withScale(c, B.x, B.y, easeOutBack(pk), () => {
      c.save();
      c.beginPath();
      c.arc(B.x, B.y - B.r * 0.15, B.r, 0, Math.PI);
      c.closePath();
      c.clip();
      const top = B.y - B.r * 0.15 + B.r * (1 - level);
      for (let i = 0; i < 6; i++) {
        const ang = lt * 1.6 + (i * Math.PI) / 3;
        const col = mixHex(i % 2 ? pa.hex : pb.hex, right.hex, blend);
        c.fillStyle = col;
        c.beginPath();
        c.moveTo(B.x, B.y);
        c.arc(B.x, B.y, B.r * 1.6, ang, ang + Math.PI / 3);
        c.closePath();
        c.fill();
      }
      // Cover what is above the paint with the bowl's inside.
      c.fillStyle = '#f4f1ea';
      c.fillRect(B.x - B.r, B.y - B.r * 1.2, B.r * 2, top - (B.y - B.r * 1.2));
      c.restore();
      // The bowl's rim and outside.
      c.lineWidth = 12;
      c.strokeStyle = INK;
      c.beginPath();
      c.arc(B.x, B.y - B.r * 0.15, B.r, 0, Math.PI);
      c.closePath();
      c.stroke();
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.ellipse(B.x, B.y - B.r * 0.15, B.r, 18, 0, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      // Bubbles and sparkles at the reveal.
      if (reveal > 0) {
        const r = rand(d.n * 13);
        for (let i = 0; i < 9; i++) {
          const age = (reveal * 0.8 + r()) % 1;
          c.globalAlpha = 1 - age;
          c.beginPath();
          c.arc(B.x + (r() - 0.5) * B.r * 1.4, B.y - B.r * 0.2 - age * 160, 10 + r() * 14, 0, Math.PI * 2);
          c.fillStyle = right.hex;
          c.fill();
          c.lineWidth = 3;
          c.strokeStyle = '#ffffff';
          c.stroke();
        }
        c.globalAlpha = 1;
      }
    });
    // The pots tip towards the bowl.
    if (pk > 0) {
      withScale(c, L.a.x, L.a.y, easeOutBack(pk), () => pot(c, L.a.x, L.a.y, L.pot, pa.hex, tip * 0.9, WORDS[lang].name(pa)));
      withScale(c, L.b.x, L.b.y, easeOutBack(pk), () => pot(c, L.b.x, L.b.y, L.pot, pb.hex, -tip * 0.9, WORDS[lang].name(pb)));
    }
  }, sinceOf(pk));
  confetti(c, B.x, B.y - B.r * 0.3, reveal, d.n * 83);

  const { paints, pick } = mixChoices(d.card);
  const choices: Choice[] = paints.map((pt) => ({ text: WORDS[lang].name(pt), swatch: pt.hex }));
  choiceRow(f, d, choices, pick, dinkoChoice(choices.length, pick, d.n), L.row);
  capsuleTimer(f, tm, { x: 560, y: 960, w: 800, fill: '#9b5de5', track: 'rgba(29,43,83,0.25)' });
  gameHosts(f, d, { bubble: { x: 1180, bottom: 740, w: 440, tx: 1740, ty: 880 } });
  explanationBox(f, d);
}

export const mix = gameTemplate({
  id: 'mix',
  name: 'Mix the colours',
  about: 'Two paint pots pour into a bowl and the colours swirl. Pick what they make from three.',
  colour: '#9b5de5',
  spec: mixSpec,
  rules: {
    title: (lang) => WORDS[lang].title,
    question: (card, lang) => {
      const [x, y] = two(card);
      return WORDS[lang].ask(x ? WORDS[lang].name(x) : '', y ? WORDS[lang].name(y) : '');
    },
    answer: (card, lang) => {
      const r = paintOf(card.answer);
      return WORDS[lang].it(r ? WORDS[lang].name(r) : card.answer);
    },
    guess: (card, lang, n) => {
      const { paints, pick } = mixChoices(card);
      const w = dinkoChoice(paints.length, pick, n);
      return w >= 0 ? WORDS[lang].silly(WORDS[lang].name(paints[w])) : '';
    },
    parts: () => 3,
    extra: () => null,
  },
  drawQuestion,
  drawRound: (f, d) => levelCard(f, d, ['#ff8fc1', '#9b5de5']),
});
