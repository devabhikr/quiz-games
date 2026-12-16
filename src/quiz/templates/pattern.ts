/**
 * Template "What comes next?": a little train chugs in across the screen, each
 * wagon carrying one thing of a pattern (🍎 🍌 🍎 🍌 🍎 ...), and the last wagon
 * carries a big "?". Three buttons show what could come next.
 *
 * At the reveal the right thing jumps into the last wagon, the train toots
 * with puffs of smoke, the right button turns green and confetti bursts. In
 * a Short the wagons stand in rows of four, with no engine.
 */
import { newGameCard, type GameCard, type GameItem, type QuizLang, type Round } from '../model';
import { chunkyBox, easeOutBack, easeOutCubic, H, INK, isTall, prog, rand, rr, textBlock, W, withScale, type Ctx, themedBackground } from '../draw/kit';
import type { Img } from '../mascot';
import { element } from '../look/active';
import { cardSeed, choiceRow, dinkoChoice, drawThing, steadyShuffle, type Choice } from './choices';
import { capsuleTimer, confetti, explanationBox, gameHosts, gameTemplate, levelCard, numberStar, sinceOf, TALL, topTitle, type GameQuestion } from './roundKit';
import type { Frame, GameSpec } from './types';

const WORDS: Record<QuizLang, { title: string; ask: string; it: (l: string) => string; silly: (l: string) => string }> = {
  en: { title: 'What Comes Next?', ask: 'What comes next?', it: (l) => `It's ${l}! The pattern goes on!`, silly: (l) => `${l}! Choo choo, I'm sure!` },
  hi: { title: 'आगे क्या आएगा?', ask: 'आगे क्या आएगा?', it: (l) => `${l}! पैटर्न ऐसे ही चलता है!`, silly: (l) => `${l}! छुक छुक, पक्का!` },
};

/** Things to fill the buttons with when a pattern has fewer than three different things. */
const SPARE = ['⭐', '🎈', '🍀', '🌙', '🍩', '🐸'];

const P = (things: string[], explanation = '') => newGameCard({ items: things.map((text) => ({ text, picture: null })), explanation });
const SAMPLES: Record<Round, () => GameCard[]> = {
  easy: () => [P(['🍎', '🍌', '🍎', '🍌', '🍎', '🍌']), P(['🔴', '🔵', '🔴', '🔵', '🔴']), P(['🐶', '🐱', '🐶', '🐱', '🐶', '🐱'])],
  medium: () => [P(['⭐', '⭐', '🌙', '⭐', '⭐', '🌙']), P(['🐸', '🐟', '🐢', '🐸', '🐟', '🐢'], 'Three things, again and again.'), P(['🟥', '🟨', '🟨', '🟥', '🟨', '🟨'])],
  hard: () => [P(['1', '2', '3', '1', '2', '3', '1']), P(['🌱', '🌿', '🌳', '🌱', '🌿', '🌳'], 'A seed grows into a tree.'), P(['🔺', '🔺', '🟦', '🔺', '🔺', '🟦', '🔺'])],
};

const filled = (i: GameItem) => !!(i.text.trim() || i.picture);
const keyOf = (i: GameItem) => i.picture ?? `t:${i.text.trim()}`;
/** The pattern as shown (all but the last thing) and the hidden last thing. */
export function patternOf(c: GameCard): { shown: GameItem[]; next: GameItem | null } {
  const things = c.items.filter(filled);
  if (things.length < 2) return { shown: things, next: null };
  return { shown: things.slice(0, -1), next: things[things.length - 1] };
}

export const patternSpec: GameSpec = {
  fields: [
    { key: 'items', kind: 'items', label: 'The pattern, in order. The LAST one is the answer (it stays hidden).', min: 4, max: 9, pictures: true, pick: false, placeholder: '🍎' },
  ],
  problem: (c) => (c.items.filter(filled).length < 4 ? 'Add at least 4 things: the pattern, then what comes next last.' : ''),
  blank: () => newGameCard({ items: [0, 1, 2, 3, 4].map(() => ({ text: '', picture: null })) }),
  sample: (r) => SAMPLES[r](),
  time: { easy: 6, medium: 7, hard: 8 },
  columns: ['items'],
  pastePlaceholder: '🍎, 🍌, 🍎, 🍌, 🍎, 🍌\n🔴 - 🔵 - 🔴 - 🔵 - 🔴',
  pasteHelp: 'One pattern per line, with commas or " - " between the things. The last thing is the answer, and it stays hidden.',
};

/** The three things to pick from (the right one among them) and where it is. */
export function patternChoices(c: GameCard): { items: GameItem[]; pick: number } {
  const { shown, next } = patternOf(c);
  if (!next) return { items: [], pick: 0 };
  const seen = new Set([keyOf(next)]);
  const others: GameItem[] = [];
  for (const i of steadyShuffle(shown, cardSeed(c, 2))) {
    if (seen.has(keyOf(i))) continue;
    seen.add(keyOf(i));
    others.push(i);
  }
  for (const s of SPARE) {
    if (others.length >= 2) break;
    if (!seen.has(`t:${s}`)) others.push({ text: s, picture: null });
  }
  const items = steadyShuffle([next, ...others.slice(0, 2)], cardSeed(c, 4));
  return { items, pick: items.indexOf(next) };
}

// ------------------------------------------------------------- drawing

function sky(c: Ctx, t: number, round: Round) {
  const top = round === 'easy' ? '#ffb86b' : round === 'medium' ? '#ff8fab' : '#b48cff';
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, top);
  g.addColorStop(0.7, '#fff1d6');
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  // Clouds drifting.
  const r = rand(31);
  c.fillStyle = 'rgba(255,255,255,0.75)';
  for (let i = 0; i < 6; i++) {
    const x = ((r() * W + t * (14 + i * 4)) % (W + 400)) - 200;
    const y = 160 + r() * H * 0.25;
    for (const [dx, dy, rr0] of [[0, 0, 50], [50, -20, 60], [110, 0, 48]]) {
      c.beginPath();
      c.arc(x + dx, y + dy, rr0, 0, Math.PI * 2);
      c.fill();
    }
  }
}

const WAGON_COLOURS = ['#ff6b6b', '#4cc9f0', '#ffd23f', '#8ac926', '#9b5de5', '#ff8fab'];

function wagon(c: Ctx, x: number, y: number, w: number, h: number, colour: string, spin: number) {
  chunkyBox(c, x, y, w, h, 18, colour, 'rgba(0,0,0,0.3)', 8);
  c.fillStyle = 'rgba(255,255,255,0.85)';
  rr(c, x + 12, y + 12, w - 24, h - 30, 14);
  c.fill();
  for (const wx of [x + w * 0.25, x + w * 0.75]) wheel(c, wx, y + h + 6, Math.min(26, w * 0.13), spin);
}

function wheel(c: Ctx, x: number, y: number, r: number, spin: number) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fillStyle = INK;
  c.fill();
  c.strokeStyle = '#ffffff';
  c.lineWidth = 4;
  c.beginPath();
  c.moveTo(x + Math.cos(spin) * r * 0.7, y + Math.sin(spin) * r * 0.7);
  c.lineTo(x - Math.cos(spin) * r * 0.7, y - Math.sin(spin) * r * 0.7);
  c.stroke();
}

function engine(c: Ctx, x: number, y: number, h: number, spin: number, toot: number) {
  const w = h * 1.3;
  chunkyBox(c, x, y + h * 0.3, w, h * 0.7, 18, '#e63946', 'rgba(0,0,0,0.3)', 8);
  chunkyBox(c, x + w * 0.5, y - h * 0.05, w * 0.5, h * 0.55, 14, '#1d3557', 'rgba(0,0,0,0.3)', 6);
  c.fillStyle = '#a8dadc';
  c.fillRect(x + w * 0.58, y + h * 0.05, w * 0.32, h * 0.25);
  c.fillStyle = '#1d3557';
  c.fillRect(x + w * 0.12, y + h * 0.02, h * 0.18, h * 0.3);
  for (const wx of [x + w * 0.25, x + w * 0.72]) wheel(c, wx, y + h + 6, Math.min(30, h * 0.2), spin);
  // Smoke puffs (more when it toots).
  for (let i = 0; i < 4; i++) {
    const age = ((spin * 0.25 + i * 0.25) % 1) + toot * 0.3;
    c.globalAlpha = Math.max(0, 0.6 - age * 0.5);
    c.beginPath();
    c.arc(x + w * 0.21 - age * 60, y - age * 120, 18 + age * 30 + toot * 20, 0, Math.PI * 2);
    c.fillStyle = '#ffffff';
    c.fill();
  }
  c.globalAlpha = 1;
}

function drawItem(f: Frame, item: GameItem, x: number, y: number, s: number) {
  const img: Img | undefined = item.picture ? f.a.images.get(item.picture) : undefined;
  drawThing(f.c, img, item.text.trim(), x, y, s);
}

function drawQuestion(f: Frame, d: GameQuestion) {
  const { c, lt, a, p } = f;
  const tm = d.times;
  const lang = p.voice.lang;
  const reveal = lt - tm.reveal;
  const tall = isTall();
  themedBackground(c, p, a, f.t, () => sky(c, f.t, d.round));
  numberStar(c, d.n, prog(lt, tm.card, 0.4), 92, 82, '#e63946');
  topTitle(c, WORDS[lang].ask, tall ? TALL.title : 112, prog(lt, tm.card, 0.45), { maxW: 1300, size: 76 });

  const { shown, next } = patternOf(d.card);
  const cars = shown.length + 1;
  const toot = reveal > 0 ? Math.max(0, 1 - reveal) : 0;
  const arrive = easeOutCubic(prog(lt, tm.picture - 0.2, 1.1));
  const jump = easeOutBack(prog(reveal, 0.05, 0.45));
  if (tall) {
    // Rows of four wagons, no engine.
    const per = 4;
    const w = 220;
    const h = 170;
    const gap = 26;
    const rows = Math.ceil(cars / per);
    const top = 470 + (2 - rows) * 110;
    for (let i = 0; i < cars; i++) {
      const rowI = Math.floor(i / per);
      const inRow = Math.min(per, cars - rowI * per);
      const x = W / 2 - (inRow * w + (inRow - 1) * gap) / 2 + (i % per) * (w + gap);
      const y = top + rowI * (h + 70);
      const k = prog(lt, tm.picture + i * 0.08, 0.35);
      if (k <= 0) continue;
      withScale(c, x + w / 2, y + h / 2, easeOutBack(k), () => {
        wagon(c, x, y, w, h, WAGON_COLOURS[i % WAGON_COLOURS.length], lt * 4);
        if (i < shown.length) drawItem(f, shown[i], x + w / 2, y + h / 2 - 8, h * 0.62);
        else question(f, next, x + w / 2, y + h / 2 - 8, h * 0.62, jump);
      });
    }
  } else {
    const eh = 170;
    const gap = 18;
    const w = Math.min(190, (W - 360 - eh * 1.3) / cars - gap);
    const h = Math.min(170, w * 0.9);
    const total = eh * 1.3 + cars * (w + gap);
    const y = 470;
    const x0 = W / 2 - total / 2 + (1 - arrive) * (W + 200);
    const spin = lt * 5 * (1 - arrive) + lt * 0.5;
    const shake = reveal > 0 && reveal < 1 ? Math.sin(reveal * 40) * 3 : 0;
    element(c, 'picture', x0, y - eh * 0.1, total, eh + 40, () => {
      engine(c, x0, y + shake, eh, spin, toot);
      for (let i = 0; i < cars; i++) {
        const x = x0 + eh * 1.3 + gap + i * (w + gap);
        const wy = y + (eh - h) + shake * (i % 2 ? 1 : -1);
        c.fillStyle = INK;
        c.fillRect(x - gap, wy + h * 0.6, gap, 8);
        wagon(c, x, wy, w, h, WAGON_COLOURS[i % WAGON_COLOURS.length], spin);
        if (i < shown.length) drawItem(f, shown[i], x + w / 2, wy + h / 2 - 8, h * 0.62);
        else question(f, next, x + w / 2, wy + h / 2 - 8, h * 0.62, jump);
      }
    }, sinceOf(arrive));
    // The track.
    c.fillStyle = '#6b4226';
    c.fillRect(0, y + eh + 34, W, 12);
  }
  confetti(c, W / 2, tall ? 600 : 520, reveal, d.n * 71);

  const { items, pick } = patternChoices(d.card);
  const choices: Choice[] = items.map((i) => ({ text: i.text.trim(), img: i.picture ? a.images.get(i.picture) : undefined, big: true }));
  choiceRow(f, d, choices, pick, dinkoChoice(choices.length, pick, d.n), tall ? { y: 1110, w: 320, h: 150, gap: 20 } : { y: 770, w: 300, h: 150, gap: 50 });
  capsuleTimer(f, tm, { x: 560, y: 965, w: 800, fill: '#e63946', track: 'rgba(29,43,83,0.25)' });
  gameHosts(f, d, { bubble: { x: 1200, bottom: 420, w: 440, tx: 1740, ty: 880 } });
  explanationBox(f, d);
}

/** The last wagon's "?" (wobbling), and the answer jumping in at the reveal. */
function question(f: Frame, next: GameItem | null, x: number, y: number, s: number, jump: number) {
  const { c, lt } = f;
  if (jump <= 0) {
    const wob = Math.sin(lt * 5) * 0.12;
    c.save();
    c.translate(x, y);
    c.rotate(wob);
    textBlock(c, ['?'], s, 0, 4, '#ff6b8b', INK, 900);
    c.restore();
    return;
  }
  if (next) withScale(c, x, y, jump, () => drawItem(f, next, x, y - (1 - Math.min(1, jump)) * 120, s));
}

export const pattern = gameTemplate({
  id: 'pattern',
  name: 'What comes next?',
  about: 'A little train carries a pattern, and the last wagon has a "?". Pick what comes next from three.',
  colour: '#e63946',
  spec: patternSpec,
  rules: {
    title: (lang) => WORDS[lang].title,
    question: (_card, lang) => WORDS[lang].ask,
    answer: (card, lang) => WORDS[lang].it('ABC'[patternChoices(card).pick] ?? 'A'),
    guess: (card, lang, n) => {
      const { items, pick } = patternChoices(card);
      const w = dinkoChoice(items.length, pick, n);
      return w >= 0 ? WORDS[lang].silly('ABC'[w]) : '';
    },
    parts: () => 3,
    extra: () => null,
  },
  drawQuestion,
  drawRound: (f, d) => levelCard(f, d, ['#ff8fab', '#e63946']),
});
