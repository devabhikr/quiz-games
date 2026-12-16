/**
 * Template "Spot the odd one out": a white board full of the same picture (or
 * emoji) with one that is a little different hiding among them. Bigger grids
 * on harder rounds (4×3, 6×4, 8×5). A detective look: a deep purple screen
 * with a magnifying glass that drifts over the board while you look.
 *
 * Dinko points at a wrong one (it wobbles with his name tag). At the reveal
 * the board dims, the odd one grows with a pulsing ring, and Zubo says which
 * row and number it was.
 */
import { newGameCard, type GameCard, type QuizLang, type Round } from '../model';
import { chunkyBox, clamp01, coverImage, easeOutBack, easeOutCubic, fitText, H, INK, isTall, prog, rr, textBlock, W, withScale, type Ctx, themedBackground } from '../draw/kit';
import type { Img } from '../mascot';
import { blankWith, capsuleTimer, confetti, explanationBox, floatingDots, gameHosts, gameTemplate, labelPill, levelCard, numberStar, TALL, topTitle, type GameQuestion } from './roundKit';
import type { Frame, GameSpec } from './types';

const GRIDS: Record<Round, [number, number]> = { easy: [4, 3], medium: [6, 4], hard: [8, 5] };

const WORDS: Record<QuizLang, { title: string; ask: string; found: (r: number, n: number) => string; silly: string[] }> = {
  en: {
    title: 'Spot the Odd One',
    ask: 'Spot the different one!',
    found: (r, n) => `Found it! Row ${r}, number ${n}!`,
    silly: ['That one! I see it!', "This one! I'm super sure!", 'Ooh, ooh, that one!'],
  },
  hi: {
    title: 'अलग वाला ढूंढो',
    ask: 'अलग वाला ढूंढो!',
    found: (r, n) => `मिल गया! लाइन ${r}, नंबर ${n}!`,
    silly: ['वो वाला! मुझे दिख गया!', 'ये वाला! पक्का!', 'ओह, वो वाला!'],
  },
};

const O = (same: string, odd: string, prompt = '') => newGameCard({ prompt, items: [{ text: same, picture: null }, { text: odd, picture: null }] });
const SAMPLES: Record<Round, () => GameCard[]> = {
  easy: () => [O('🐻', '🐼', 'Spot the different bear!'), O('🍎', '🍏'), O('🐱', '🐶')],
  medium: () => [O('🐟', '🐠', 'Find the different fish!'), O('🙂', '🙃'), O('🌝', '🌚')],
  hard: () => [O('😀', '😃'), O('⭐', '🌟'), O('🐞', '🪲')],
};

const filled = (c: GameCard, i: number) => !!(c.items[i]?.text.trim() || c.items[i]?.picture);

export const oddSpec: GameSpec = {
  fields: [
    { key: 'prompt', kind: 'text', label: 'Question (optional)', placeholder: 'Spot the different bear!' },
    { key: 'items', kind: 'items', label: 'First the one that repeats, then the different one (a picture, or an emoji)', min: 2, max: 2, pictures: true, pick: false, placeholder: '🐻' },
  ],
  problem: (c) => {
    if (!filled(c, 0) || !filled(c, 1)) return 'Add the one that repeats and the different one.';
    const [a, b] = c.items;
    if (!a.picture && !b.picture && a.text.trim() === b.text.trim()) return 'The two must be different.';
    return '';
  },
  blank: blankWith(2),
  sample: (r) => SAMPLES[r](),
  time: { easy: 6, medium: 8, hard: 10 },
  columns: ['prompt', 'items'],
  pastePlaceholder: 'Spot the different bear! - 🐻 - 🐼\nFind the odd fruit | 🍎 | 🍏',
  pasteHelp: 'One per line: the question, then " - ", the one that repeats, " - ", and the different one. Emojis work, or paste names and add pictures after. Rows from Google Sheets or Excel work too (question, same, different).',
};

/** Where the odd one sits: the same place every time for a card. */
export function oddSpot(c: GameCard, round: Round): { cols: number; rows: number; at: number; dinko: number } {
  const [cols, rows] = GRIDS[round];
  let h = 7;
  for (const ch of c.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const at = h % (cols * rows);
  // Dinko points somewhere else, not next door.
  const dinko = (at + Math.floor((cols * rows) / 2) + 1) % (cols * rows);
  return { cols, rows, at, dinko };
}

// ------------------------------------------------------------- drawing

const WIDE_BOARD = { x: 290, y: 200, w: 1340, h: 650 };
/** In a Short the board keeps its rows and columns (the hosts say "row 2, number 3"), only narrower. */
const TALL_BOARD = { x: 40, y: 440, w: 1000, h: 820 };

function detective(c: Ctx, t: number, round: Round) {
  const [a, b] = round === 'easy' ? ['#5b3fd1', '#2a1a78'] : round === 'medium' ? ['#7a2fb8', '#3a1060'] : ['#c03a7a', '#55103a'];
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, a);
  g.addColorStop(1, b);
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  // Tiny question marks floating.
  c.save();
  c.globalAlpha = 0.1;
  for (let i = 0; i < 14; i++) {
    const x = ((i * 389) % W) + Math.sin(t * 0.6 + i) * 30;
    const y = (H + 80 - ((i * 211 + t * (14 + (i % 5) * 4)) % (H + 160)));
    textBlock(c, ['?'], 60 + (i % 3) * 20, x, y, '#ffffff', undefined, 900);
  }
  c.restore();
  floatingDots(c, t, 3, 0.08, 12);
}

function thing(c: Ctx, img: Img | undefined, text: string, x: number, y: number, s: number) {
  if (img) {
    c.save();
    rr(c, x - s / 2, y - s / 2, s, s, s * 0.16);
    c.clip();
    coverImage(c, img, x - s / 2, y - s / 2, s, s);
    c.restore();
  } else {
    const ft = fitText(c, text, s * 0.9, 1, s * 0.78, 10, 800);
    textBlock(c, ft.lines, ft.size, x, y + s * 0.04, INK, undefined, 800);
  }
}

function lens(c: Ctx, x: number, y: number, k: number) {
  if (k <= 0) return;
  c.save();
  c.globalAlpha = k;
  c.translate(x, y);
  c.rotate(-0.6);
  rr(c, 70, -18, 150, 36, 18);
  c.fillStyle = '#8a4b1f';
  c.fill();
  c.beginPath();
  c.arc(0, 0, 86, 0, Math.PI * 2);
  c.fillStyle = 'rgba(190,230,255,0.18)';
  c.fill();
  c.lineWidth = 18;
  c.strokeStyle = '#ffd23f';
  c.stroke();
  c.lineWidth = 5;
  c.strokeStyle = INK;
  c.beginPath();
  c.arc(0, 0, 96, 0, Math.PI * 2);
  c.stroke();
  c.beginPath();
  c.arc(-30, -30, 18, 0, Math.PI * 2);
  c.fillStyle = 'rgba(255,255,255,0.6)';
  c.fill();
  c.restore();
}

function drawQuestion(f: Frame, d: GameQuestion) {
  const { c, lt, a, p } = f;
  const tm = d.times;
  const lang = p.voice.lang;
  const reveal = lt - tm.reveal;
  const ex = tm.explain !== null && d.explanation ? easeOutCubic(prog(lt, tm.explain - 0.2, 0.45)) : 0;
  themedBackground(c, f.p, f.a, f.t, () => detective(c, f.t, d.round));
  numberStar(c, d.n, prog(lt, tm.card, 0.4), 92, 82, '#ff6b8b');
  const tall = isTall();
  const BOARD = tall ? TALL_BOARD : WIDE_BOARD;
  topTitle(c, d.card.prompt.trim() || WORDS[lang].ask, tall ? TALL.title : 112, prog(lt, tm.card, 0.45), { maxW: 1480, size: 70, lines: tall ? 3 : 2 });

  const { cols, rows, at, dinko } = oddSpot(d.card, d.round);
  const items = d.card.items;
  const imgs = [0, 1].map((i) => (items[i]?.picture ? a.images.get(items[i].picture!) : undefined));
  const texts = [0, 1].map((i) => items[i]?.text.trim() ?? '');

  c.save();
  c.translate(0, -ex * (tall ? 260 : 110));
  const pad = tall ? 26 : 34;
  const cell = Math.min((BOARD.w - pad * 2) / cols, (BOARD.h - pad * 2) / rows);
  // The board hugs the grid.
  const bw = cell * cols + pad * 2;
  const bh = cell * rows + pad * 2;
  const bx = W / 2 - bw / 2;
  const by = BOARD.y + (BOARD.h - bh) / 2;
  const bk = prog(lt, tm.picture - 0.1, 0.5);
  if (bk > 0) {
    withScale(c, W / 2, by + bh / 2, easeOutBack(bk), () => chunkyBox(c, bx, by, bw, bh, 40, '#ffffff', 'rgba(0,0,0,0.35)', 14));
  }
  const gx = bx + pad;
  const gy = by + pad;
  const s = cell * 0.82;
  const dim = clamp01(prog(reveal, 0, 0.4));
  const start = tm.options[0];
  const shouting = d.guess && tm.guess !== null && lt > tm.guess && lt < tm.think + 0.5;
  for (let i = 0; i < cols * rows; i++) {
    const cx = gx + (i % cols) * cell + cell / 2;
    const cy = gy + Math.floor(i / cols) * cell + cell / 2;
    const k = prog(lt, start + (i / (cols * rows)) * 0.8, 0.3);
    if (k <= 0) continue;
    const odd = i === at;
    const grow = odd ? 1 + easeOutBack(prog(reveal, 0.05, 0.45)) * 0.55 : 1;
    const wob = i === dinko && shouting ? Math.sin(lt * 30) * 0.12 : Math.sin(f.t * 2 + i * 0.9) * 0.03;
    c.save();
    c.globalAlpha = clamp01(k * 3) * (odd ? 1 : 1 - dim * 0.7);
    c.translate(cx, cy);
    c.rotate(wob);
    const sc = easeOutBack(k) * grow;
    c.scale(sc, sc);
    if (odd && reveal > 0) {
      // Spotlight ring.
      const pulse = 1 + Math.sin(reveal * 8) * 0.06;
      c.beginPath();
      c.arc(0, 0, s * 0.72 * pulse, 0, Math.PI * 2);
      c.fillStyle = '#fff4b0';
      c.fill();
      c.lineWidth = 10;
      c.strokeStyle = '#22c55e';
      c.stroke();
    }
    thing(c, odd ? imgs[1] : imgs[0], odd ? texts[1] : texts[0], 0, 0, s);
    c.restore();
  }
  // Dinko's tag on his pick.
  if (d.guess && tm.guess !== null) {
    const tk = lt < tm.reveal + 0.8 ? easeOutBack(prog(lt, tm.guess, 0.35)) : 1 - prog(lt, tm.reveal + 0.8, 0.3);
    const dx = gx + (dinko % cols) * cell + cell / 2;
    const dy = gy + Math.floor(dinko / cols) * cell;
    labelPill(c, 'Dinko', dx, dy + 6, tk, { fill: '#8bd65a', ink: INK, size: 28, maxW: 200 });
  }
  // The magnifying glass drifts over the board while you look.
  const lk = prog(lt, tm.think - 0.3, 0.4) * (1 - prog(lt, tm.reveal - 0.3, 0.3));
  const u = lt * 0.55;
  lens(c, W / 2 + Math.sin(u) * BOARD.w * 0.39, BOARD.y + BOARD.h / 2 + Math.sin(u * 1.7) * BOARD.h * 0.3, lk);
  const ox = gx + (at % cols) * cell + cell / 2;
  const oy = gy + Math.floor(at / cols) * cell + cell / 2;
  confetti(c, ox, oy, reveal, d.n * 41);
  c.restore();

  capsuleTimer(f, tm, { x: 440, y: 905, w: 720, fill: '#ff6b8b', track: 'rgba(255,255,255,0.6)' });
  gameHosts(f, d, { bubble: { x: 1210, bottom: 1050, w: 440, tx: 1720, ty: 900 } });
  explanationBox(f, d);
}

export const odd = gameTemplate({
  id: 'odd',
  name: 'Spot the odd one',
  about: 'A board full of the same picture with one different one hiding. Bigger boards on harder rounds.',
  colour: '#7a5cff',
  spec: oddSpec,
  rules: {
    title: (lang) => WORDS[lang].title,
    question: (card, lang) => card.prompt.trim() || WORDS[lang].ask,
    answer: (card, lang, round) => {
      const { cols, at } = oddSpot(card, round);
      return WORDS[lang].found(Math.floor(at / cols) + 1, (at % cols) + 1);
    },
    guess: (_card, lang, n) => WORDS[lang].silly[n % WORDS[lang].silly.length],
    parts: () => 1,
    extra: () => null,
  },
  drawQuestion,
  drawRound: (f, d) => levelCard(f, d, ['#7a5cff', '#2a1a78']),
});
