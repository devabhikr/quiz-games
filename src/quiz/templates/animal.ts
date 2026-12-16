/**
 * Template "Guess the animal": a warm savanna-orange screen with drifting paw
 * prints and a wooden sign on top. A mystery frame on the left hides the
 * animal, and clue cards pop in one by one on the right while Zubo reads them.
 *
 * - A cut-out picture (a PNG with a see-through background) shows as a dark
 *   shadow with a "?" on it; at the reveal the colour floods in.
 * - A normal photo shows zoomed in through a small round peek hole; at the
 *   reveal the hole opens up and the whole photo shows.
 * - No picture: a big wobbling "?" and the name in big letters at the reveal.
 *
 * Dinko shouts a silly wrong animal. At the reveal the name drops onto the
 * frame on a yellow label and confetti bursts.
 */
import { newGameCard, type GameCard, type QuizLang, type Round } from '../model';
import { bump, chunkyBox, clamp01, coverImage, easeInOut, easeOutBack, easeOutCubic, fitText, font, H, INK, isTall, mix, prog, rand, rr, textBlock, W, withScale, type Ctx, themedBackground } from '../draw/kit';
import type { Img, MakeCanvas } from '../mascot';
import { blankWith, capsuleTimer, confetti, explanationBox, gameHosts, gameTemplate, labelPill, levelCard, numberCoin, type GameQuestion } from './roundKit';
import type { Frame, GameSpec } from './types';

const WORDS: Record<QuizLang, { title: string; ask: string }> = {
  en: { title: 'Guess the Animal', ask: 'Guess the animal!' },
  hi: { title: 'जानवर पहचानो', ask: 'जानवर पहचानो!' },
};

/** Dinko's silly guesses (one that matches the answer is skipped). */
const SILLY: Record<QuizLang, { animal: string; line: string }[]> = {
  en: [
    { animal: 'chicken', line: "It's a chicken! Bawk bawk!" },
    { animal: 'dragon', line: 'A dragon! Totally a dragon!' },
    { animal: 'cat', line: "It's a cat! Meow!" },
    { animal: 'goldfish', line: 'A goldfish! I know it!' },
    { animal: 'cow', line: "It's a cow! Moo!" },
    { animal: 'unicorn', line: 'A unicorn! Easy!' },
  ],
  hi: [
    { animal: 'मुर्गी', line: 'मुर्गी है! कुकड़ूँ कूँ!' },
    { animal: 'ड्रैगन', line: 'ड्रैगन! पक्का ड्रैगन!' },
    { animal: 'बिल्ली', line: 'बिल्ली है! म्याऊँ!' },
    { animal: 'मछली', line: 'सुनहरी मछली! मुझे पता है!' },
    { animal: 'गाय', line: 'गाय है! मूँ!' },
    { animal: 'यूनिकॉर्न', line: 'यूनिकॉर्न! आसान!' },
  ],
};

export const sillyGuess = (answer: string, lang: QuizLang, n: number) => {
  const list = SILLY[lang];
  const a = answer.trim().toLowerCase();
  for (let i = 0; i < list.length; i++) {
    const g = list[(n + i) % list.length];
    if (!a.includes(g.animal) && !g.animal.includes(a)) return g.line;
  }
  return list[0].line;
};

const A = (answer: string, clues: string[], explanation = '') => newGameCard({ answer, items: clues.map((text) => ({ text, picture: null })), explanation });
const SAMPLES: Record<Round, () => GameCard[]> = {
  easy: () => [
    A('Zebra', ['I have black and white stripes.', 'I look like a horse.'], 'No two zebras have the same stripes!'),
    A('Elephant', ['I have a long trunk.', 'I have big floppy ears.'], 'Elephants are the biggest animals on land.'),
    A('Duck', ['I say quack.', 'I love to swim in ponds.']),
  ],
  medium: () => [
    A('Giraffe', ['I have the longest neck.', 'I eat leaves from tall trees.', 'I have brown spots.'], 'A giraffe is as tall as two grown-ups standing on each other!'),
    A('Penguin', ['I am a bird, but I cannot fly.', 'I love the cold.', 'I am a super swimmer.'], 'Zubo is a penguin too!'),
    A('Kangaroo', ['I jump very high.', 'I carry my baby in a pouch.']),
  ],
  hard: () => [
    A('Octopus', ['I have eight arms.', 'I have three hearts.', 'I can squirt ink.'], 'An octopus can change colour to hide.'),
    A('Camel', ['I live in the desert.', 'I have humps on my back.', 'I can go days without water.']),
    A('Owl', ['I hunt at night.', 'I can turn my head almost all the way round.', 'I say hoot.']),
  ],
};

const cluesOf = (c: GameCard) => c.items.map((i) => i.text.trim()).filter(Boolean);
/** The clue cards: each a line to read, a picture, or both. */
const clueItems = (c: GameCard) => c.items.filter((i) => i.text.trim() || i.picture).slice(0, 3);

export const animalSpec: GameSpec = {
  fields: [
    { key: 'answer', kind: 'text', label: 'Animal name', placeholder: 'Zebra' },
    { key: 'picture', kind: 'picture', label: 'Animal picture (a cut-out PNG shows as a shadow first)' },
    { key: 'items', kind: 'items', label: 'Clues (a line, a picture, or both)', min: 1, max: 3, pictures: true, pick: false, placeholder: 'A clue, like "I have stripes."' },
  ],
  problem: (c) => (!c.answer.trim() ? "Type the animal's name." : !clueItems(c).length && !c.picture ? 'Add a clue or a picture.' : ''),
  blank: blankWith(2),
  sample: (r) => SAMPLES[r](),
  time: { easy: 6, medium: 7, hard: 8 },
  columns: ['answer', 'items'],
  pastePlaceholder: 'Zebra - I have stripes - I look like a horse\nElephant | I have a trunk | I have big ears\nExplanation: Elephants are the biggest land animals.',
  pasteHelp: 'One animal per line: its name, then up to 3 clues, with " - " between them. A line starting with "Explanation:" goes with the animal above. Rows from Google Sheets or Excel work too (name, clue, clue, clue).',
};

// ------------------------------------------------------------- the picture

interface Shadow {
  /** True when the picture has a see-through background (a cut-out). */
  cutout: boolean;
  /** The picture filled dark, same size as `img` (cut-outs only). */
  shadow: HTMLCanvasElement | null;
}
const shadows = new WeakMap<object, Shadow>();

/** Works out once per picture whether it is a cut-out, and makes its shadow. */
export function shadowOf(img: Img, make: MakeCanvas): Shadow {
  const hit = shadows.get(img);
  if (hit) return hit;
  let out: Shadow = { cutout: false, shadow: null };
  try {
    const k = Math.min(1, 512 / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * k));
    const h = Math.max(1, Math.round(img.height * k));
    const cv = make(w, h);
    const c = cv.getContext('2d')!;
    c.drawImage(img, 0, 0, w, h);
    const data = c.getImageData(0, 0, w, h).data;
    // Look along the edges: a cut-out is see-through there.
    let clear = 0;
    let n = 0;
    const at = (x: number, y: number) => data[(y * w + x) * 4 + 3];
    for (let x = 0; x < w; x += Math.max(1, Math.floor(w / 40))) {
      n += 2;
      if (at(x, 0) < 30) clear++;
      if (at(x, h - 1) < 30) clear++;
    }
    for (let y = 0; y < h; y += Math.max(1, Math.floor(h / 40))) {
      n += 2;
      if (at(0, y) < 30) clear++;
      if (at(w - 1, y) < 30) clear++;
    }
    if (clear / n > 0.6) {
      c.globalCompositeOperation = 'source-in';
      c.fillStyle = '#2b1a3f';
      c.fillRect(0, 0, w, h);
      out = { cutout: true, shadow: cv };
    }
  } catch {
    // A picture we cannot read pixels from shows as a photo.
  }
  shadows.set(img, out);
  return out;
}

function containRect(img: { width: number; height: number }, x: number, y: number, w: number, h: number) {
  const k = Math.min(w / img.width, h / img.height);
  const iw = img.width * k;
  const ih = img.height * k;
  return { x: x + (w - iw) / 2, y: y + (h - ih) / 2, w: iw, h: ih };
}

// ------------------------------------------------------------- drawing

const WIDE_FRAME = { x: 290, y: 230, w: 700, h: 540 };
const WIDE_CLUES = { x: 1080, y: 250, w: 640, h: 132, gap: 34 };
/** In a Short the picture is on top and the clues under it. */
const TALL_FRAME = { x: 150, y: 240, w: 780, h: 560 };
const TALL_CLUES = { x: 70, y: 900, w: 940, h: 116, gap: 22 };
const frame = () => (isTall() ? TALL_FRAME : WIDE_FRAME);

function savanna(c: Ctx, t: number, round: Round) {
  const top = round === 'easy' ? '#e9873a' : round === 'medium' ? '#d4602e' : '#b8452f';
  const g = c.createRadialGradient(W / 2, H * 0.4, 80, W / 2, H * 0.4, W * 0.8);
  g.addColorStop(0, mix(top, '#ffd59a', 0.35));
  g.addColorStop(1, mix(top, '#5a2410', 0.45));
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  // Paw prints drifting slowly up.
  const r = rand(77);
  c.fillStyle = 'rgba(255,255,255,0.08)';
  for (let i = 0; i < 16; i++) {
    const x = r() * W;
    const sp = 12 + r() * 18;
    const y = H + 100 - ((r() * H + t * sp) % (H + 200));
    paw(c, x, y, 34 + r() * 26, r() * 0.8 - 0.4);
  }
}

function paw(c: Ctx, x: number, y: number, s: number, rot: number) {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.beginPath();
  c.ellipse(0, s * 0.35, s * 0.55, s * 0.45, 0, 0, Math.PI * 2);
  c.fill();
  for (const [dx, dy] of [[-0.55, -0.35], [-0.2, -0.65], [0.2, -0.65], [0.55, -0.35]]) {
    c.beginPath();
    c.ellipse(dx * s, dy * s, s * 0.2, s * 0.26, 0, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();
}

/** The wooden sign with the game's name. */
function sign(c: Ctx, text: string, k: number) {
  if (k <= 0) return;
  const w = Math.min(900, W - 300);
  const h = 120;
  const x = W / 2 - w / 2;
  const y = 40;
  const swing = Math.sin(k * 6) * (1 - k) * 0.08;
  c.save();
  c.translate(W / 2, 0);
  c.rotate(swing);
  c.translate(-W / 2, (1 - easeOutBack(k)) * -200);
  // Ropes.
  c.strokeStyle = '#5b3416';
  c.lineWidth = 8;
  c.beginPath();
  c.moveTo(x + 140, 0);
  c.lineTo(x + 140, y + 20);
  c.moveTo(x + w - 140, 0);
  c.lineTo(x + w - 140, y + 20);
  c.stroke();
  chunkyBox(c, x, y, w, h, 30, '#a0622d', 'rgba(60,25,5,0.55)', 12);
  // Wood lines.
  c.save();
  rr(c, x, y, w, h, 30);
  c.clip();
  c.strokeStyle = 'rgba(90,45,15,0.35)';
  c.lineWidth = 4;
  for (let i = 1; i < 3; i++) {
    c.beginPath();
    c.moveTo(x, y + (h / 3) * i);
    c.bezierCurveTo(x + w * 0.3, y + (h / 3) * i - 8, x + w * 0.7, y + (h / 3) * i + 8, x + w, y + (h / 3) * i);
    c.stroke();
  }
  c.restore();
  const ft = fitText(c, text.toUpperCase(), w - 80, 1, 78, 36, 900);
  textBlock(c, ft.lines, ft.size, W / 2, y + h / 2 + 4, '#ffd23f', '#4a250b', 900);
  c.restore();
}

function questionMark(c: Ctx, x: number, y: number, size: number, t: number, alpha: number) {
  if (alpha <= 0) return;
  c.save();
  c.globalAlpha = alpha;
  c.translate(x, y);
  c.rotate(Math.sin(t * 2.4) * 0.12);
  const s = 1 + Math.sin(t * 3.2) * 0.05;
  c.scale(s, s);
  textBlock(c, ['?'], size, 0, 0, '#ffd23f', INK, 900);
  c.restore();
}

function mystery(f: Frame, d: GameQuestion, img: Img | undefined) {
  const { c, lt, a } = f;
  const tm = d.times;
  const F = frame();
  const k = prog(lt, tm.picture - 0.1, 0.5);
  if (k <= 0) return;
  const reveal = lt - tm.reveal;
  const rk = easeInOut(prog(reveal, 0, 0.7));
  const cx = F.x + F.w / 2;
  const cy = F.y + F.h / 2;
  withScale(c, cx, cy, easeOutBack(k) * (1 + bump(prog(reveal, 0, 0.5)) * 0.04), () => {
    chunkyBox(c, F.x - 18, F.y - 18, F.w + 36, F.h + 36, 48, '#fff4dc', 'rgba(60,25,5,0.45)', 14);
    c.save();
    rr(c, F.x, F.y, F.w, F.h, 34);
    c.clip();
    // Soft sky inside the frame.
    const sky = c.createLinearGradient(0, F.y, 0, F.y + F.h);
    sky.addColorStop(0, '#bfe8ff');
    sky.addColorStop(0.72, '#e9f8ff');
    sky.addColorStop(0.72, '#9ad06a');
    sky.addColorStop(1, '#79b84a');
    c.fillStyle = sky;
    c.fillRect(F.x, F.y, F.w, F.h);
    if (img) {
      const sh = shadowOf(img, a.makeCanvas);
      if (sh.cutout && sh.shadow) {
        const box = containRect(img, F.x + 40, F.y + 30, F.w - 80, F.h - 60);
        const bob = Math.sin(lt * 2) * 6 * (1 - rk);
        c.globalAlpha = 1;
        c.drawImage(sh.shadow, box.x, box.y + bob, box.w, box.h);
        c.globalAlpha = rk;
        c.drawImage(img, box.x, box.y + bob, box.w, box.h);
        c.globalAlpha = 1;
        questionMark(c, cx, cy, 220, lt, 1 - rk * 2);
      } else {
        // A peek hole that wanders a little, then opens up.
        const zoom = 3 - rk * 2;
        const hx = cx + Math.sin(lt * 0.9) * 120 * (1 - rk);
        const hy = cy + Math.cos(lt * 0.7) * 70 * (1 - rk);
        const rad = 120 + rk * Math.hypot(F.w, F.h);
        c.fillStyle = '#2b1a3f';
        c.fillRect(F.x, F.y, F.w, F.h);
        c.save();
        c.beginPath();
        c.arc(hx, hy, rad, 0, Math.PI * 2);
        c.clip();
        c.translate(cx, cy);
        c.scale(zoom, zoom);
        c.translate(-cx, -cy);
        coverImage(c, img, F.x, F.y, F.w, F.h);
        c.restore();
        if (rk < 1) {
          c.beginPath();
          c.arc(hx, hy, rad, 0, Math.PI * 2);
          c.lineWidth = 12;
          c.strokeStyle = `rgba(255,210,63,${1 - rk})`;
          c.stroke();
        }
        questionMark(c, F.x + F.w - 90, F.y + 100, 130, lt, 1 - rk * 2);
      }
    } else {
      questionMark(c, cx, cy - 10, 320, lt, 1 - rk * 1.5);
      if (rk > 0) {
        const ft = fitText(c, d.card.answer.toUpperCase(), F.w - 80, 2, 140, 50, 900);
        c.globalAlpha = rk;
        withScale(c, cx, cy, 0.6 + easeOutBack(rk) * 0.4, () => textBlock(c, ft.lines, ft.size, cx, cy, '#ffffff', INK, 900));
        c.globalAlpha = 1;
      }
    }
    c.restore();
  });
  // The name drops onto the frame.
  if (img) labelPill(c, d.card.answer, cx, F.y + F.h + 8, prog(reveal, 0.25, 0.45), { fill: '#ffd23f', size: 64, maxW: 640, right: reveal - 0.25 });
}

function clueCards(f: Frame, d: GameQuestion) {
  const { c, lt, a } = f;
  const tm = d.times;
  const clues = clueItems(d.card);
  const CLUES = isTall() ? TALL_CLUES : WIDE_CLUES;
  const reveal = lt - tm.reveal;
  const dim = prog(reveal, 0, 0.4);
  const total = clues.length * CLUES.h + (clues.length - 1) * CLUES.gap;
  const top = clues.length < 3 && !isTall() ? CLUES.y + (3 * CLUES.h + 2 * CLUES.gap - total) / 2 - 40 : CLUES.y;
  clues.forEach((clue, i) => {
    const text = clue.text.trim();
    const k = prog(lt, tm.options[Math.min(i, tm.options.length - 1)], 0.45);
    if (k <= 0) return;
    const x = CLUES.x;
    const y = top + i * (CLUES.h + CLUES.gap);
    const e = easeOutBack(k);
    c.save();
    c.globalAlpha = clamp01(k * 3) * (1 - dim * 0.25);
    c.translate((1 - e) * 500, 0);
    const tilt = (i % 2 ? 1 : -1) * 0.015;
    c.translate(x + CLUES.w / 2, y + CLUES.h / 2);
    c.rotate(tilt);
    c.translate(-(x + CLUES.w / 2), -(y + CLUES.h / 2));
    chunkyBox(c, x, y, CLUES.w, CLUES.h, 30, '#fffaf0', 'rgba(60,25,5,0.4)', 10);
    // Number badge with a paw.
    const bx = x + 70;
    const by = y + CLUES.h / 2;
    c.beginPath();
    c.arc(bx, by, 46, 0, Math.PI * 2);
    c.fillStyle = ['#ff8a3d', '#3fa9f5', '#9b5de5'][i % 3];
    c.fill();
    c.fillStyle = 'rgba(255,255,255,0.3)';
    paw(c, bx + 18, by + 14, 16, 0.3);
    textBlock(c, [String(i + 1)], 50, bx - 4, by + 2, '#ffffff', INK, 900);
    // A picture clue sits after the number; its line (if any) after it.
    const pic = clue.picture ? a.images.get(clue.picture) : undefined;
    let tx = x + 140;
    if (pic) {
      const ph = CLUES.h - 24;
      const pw = text ? ph * 1.3 : CLUES.w - 160;
      c.save();
      rr(c, tx, y + 12, pw, ph, 18);
      c.clip();
      if (text) coverImage(c, pic, tx, y + 12, pw, ph);
      else {
        const box = containRect(pic, tx, y + 12, pw, ph);
        c.drawImage(pic, box.x, box.y, box.w, box.h);
      }
      c.restore();
      tx += pw + 20;
    }
    if (!text) {
      c.restore();
      return;
    }
    const ft = fitText(c, text, x + CLUES.w - 30 - tx, 2, 46, 26, 800);
    c.textAlign = 'left';
    const lh = ft.size * 1.12;
    ft.lines.forEach((l, j) => {
      c.font = font(ft.size, 800);
      c.fillStyle = INK;
      c.textBaseline = 'middle';
      c.fillText(l, tx, by + (j - (ft.lines.length - 1) / 2) * lh + 2);
    });
    c.textAlign = 'center';
    c.restore();
  });
}

function drawQuestion(f: Frame, d: GameQuestion) {
  const { c, lt, a, p } = f;
  const tm = d.times;
  const img = d.card.picture ? a.images.get(d.card.picture) : undefined;
  const ex = tm.explain !== null && d.explanation ? easeOutCubic(prog(lt, tm.explain - 0.2, 0.45)) : 0;
  themedBackground(c, f.p, f.a, f.t, () => savanna(c, f.t, d.round));
  numberCoin(c, d.n, prog(lt, tm.card, 0.4));
  sign(c, WORDS[p.voice.lang].title, prog(lt, tm.card, 0.6));
  c.save();
  c.translate(0, -ex * (isTall() ? 300 : 60));
  mystery(f, d, img);
  clueCards(f, d);
  const F = frame();
  confetti(c, F.x + F.w / 2, F.y + F.h / 2, lt - tm.reveal, d.n * 173);
  c.restore();
  capsuleTimer(f, tm, { x: 560, y: 962, w: 800, fill: '#ffb347', track: 'rgba(60,25,5,0.55)', tall: { x: 200, y: 1300, w: 760 } });
  gameHosts(f, d, { zubo: { x: -60, y: 720, size: 330 }, bubble: { x: 1180, bottom: 905, w: 460, tx: 1720, ty: 850 } });
  explanationBox(f, d, { fill: '#fff4dc' });
}

const article = (name: string) => (/^[aeiou]/i.test(name.trim()) ? 'an' : 'a');

export const animal = gameTemplate({
  id: 'animal',
  name: 'Guess the animal',
  about: 'A hidden animal (a shadow or a peek hole) and up to 3 clues. Dinko shouts a silly animal.',
  colour: '#e9873a',
  spec: animalSpec,
  rules: {
    title: (lang) => WORDS[lang].title,
    question: (card, lang) => {
      const clues = cluesOf(card).map((t) => (/[.!?।]$/.test(t) ? t : `${t}.`));
      return [WORDS[lang].ask, ...clues].join(' ');
    },
    answer: (card, lang) => (lang === 'hi' ? `यह ${card.answer.trim()} है!` : `It's ${article(card.answer)} ${card.answer.trim().toLowerCase()}!`),
    guess: (card, lang, n) => sillyGuess(card.answer, lang, n),
    parts: (card) => Math.max(1, clueItems(card).length),
    extra: () => null,
  },
  drawQuestion,
  drawRound: (f, d) =>
    levelCard(f, d, ['#f4a259', '#b8452f'], {
      pattern: (c, t) => {
        c.fillStyle = 'rgba(255,255,255,0.1)';
        const r = rand(9);
        for (let i = 0; i < 14; i++) paw(c, r() * W, (r() * H + t * 20) % H, 40 + r() * 30, r() - 0.5);
      },
    }),
});
