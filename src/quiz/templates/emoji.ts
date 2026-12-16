/**
 * Template "Emoji word": guess the word from emojis (🧊 + 🍦 = ice cream). A
 * light-blue sky with turning rays, "GUESS THE WORD" on top with WORD in
 * yellow, the emojis as big white-edged stickers with "+" between them
 * popping in one by one, and empty letter tiles under them that show how long
 * the word is. A pink timer bar runs at the bottom.
 *
 * At the reveal the tiles flip one by one to show the letters, and when the
 * card has a picture, the emojis make room and the picture pops in.
 */
import { newGameCard, type GameCard, type QuizLang, type Round } from '../model';
import { bump, chunkyBox, easeOutBack, easeOutCubic, fitText, font, INK, prog, rr, textBlock, W, withScale, type Ctx, themedBackground } from '../draw/kit';
import type { MakeCanvas } from '../mascot';
import { capsuleTimer, confetti, explanationBox, floatingDots, gameHosts, gameTemplate, levelCard, numberCoin, photoCard, sunburst, type GameQuestion } from './roundKit';
import type { Frame, GameSpec } from './types';

const WORDS: Record<QuizLang, { title: [string, string]; name: string; ask: string }> = {
  en: { title: ['GUESS THE', 'WORD'], name: 'Emoji Word', ask: 'Guess the word from the emojis!' },
  hi: { title: ['शब्द', 'पहचानो'], name: 'इमोजी शब्द', ask: 'इमोजी से शब्द पहचानो!' },
};

const SILLY: Record<QuizLang, string[]> = {
  en: ['Banana pajamas!', 'Is it... a flying sock?', "Spaghetti! It's always spaghetti!", 'My homework!', 'A sandwich! I knew it!', 'Pizza cat!'],
  hi: ['केला पजामा!', 'उड़ने वाला मोज़ा?', 'नूडल्स! हमेशा नूडल्स!', 'मेरा होमवर्क!', 'सैंडविच! मुझे पता था!', 'पिज़्ज़ा बिल्ली!'],
};

/** The emojis of a card, one by one (spaces and "+" left out). */
export function emojisOf(text: string): string[] {
  const clean = text.replace(/[+＋,]/g, ' ');
  const seg = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
  const parts = seg ? Array.from(seg.segment(clean), (s) => s.segment) : Array.from(clean);
  return parts.filter((p) => p.trim()).slice(0, 5);
}

/** The letters of the answer (spaces kept as gaps). */
export function lettersOf(text: string): string[] {
  const seg = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
  const t = text.trim().toUpperCase().replace(/\s+/g, ' ');
  return seg ? Array.from(seg.segment(t), (s) => s.segment) : Array.from(t);
}

const E = (prompt: string, answer: string, explanation = '') => newGameCard({ prompt, answer, explanation });
const SAMPLES: Record<Round, () => GameCard[]> = {
  easy: () => [E('🧊 🍦', 'Ice cream', 'Ice plus cream makes ice cream!'), E('☀️ 🌸', 'Sunflower', 'Sunflowers turn to face the sun.'), E('🌧️ 🎀', 'Rainbow')],
  medium: () => [E('⭐ 🐟', 'Starfish', 'A starfish can grow back a lost arm!'), E('☕ 🎂', 'Cupcake'), E('❄️ 👨', 'Snowman')],
  hard: () => [E('🧈 🪰', 'Butterfly'), E('🦶 ⚽', 'Football'), E('🐶 🏠', 'Doghouse')],
};

export const emojiSpec: GameSpec = {
  fields: [
    { key: 'prompt', kind: 'emoji', label: 'Emojis (2 to 5)', placeholder: '🧊 🍦' },
    { key: 'answer', kind: 'text', label: 'The word', placeholder: 'Ice cream' },
    { key: 'picture', kind: 'picture', label: 'Picture for the reveal (optional)' },
  ],
  problem: (c) => (!emojisOf(c.prompt).length ? 'Add the emojis.' : !c.answer.trim() ? 'Type the word.' : ''),
  blank: () => newGameCard(),
  sample: (r) => SAMPLES[r](),
  time: { easy: 6, medium: 7, hard: 8 },
  columns: ['prompt', 'answer', 'explanation'],
  pastePlaceholder: '🧊 🍦 - Ice cream\n⭐ 🐟 - Starfish - A starfish can grow back an arm!',
  pasteHelp: 'One per line: the emojis, then " - " and the word. Add " - " and an explanation if you like. Rows from Google Sheets or Excel work too (emojis, word, explanation).',
};

// ------------------------------------------------------------- stickers

const STICKER = 300;
const stickers = new Map<string, HTMLCanvasElement>();

/** An emoji with a thick white edge, made once and kept. */
function sticker(e: string, make: MakeCanvas): HTMLCanvasElement {
  const hit = stickers.get(e);
  if (hit) return hit;
  const pad = 26;
  const size = STICKER + pad * 2;
  const glyph = make(size, size);
  const g = glyph.getContext('2d')!;
  g.font = `${STICKER * 0.78}px "Noto Color Emoji","Apple Color Emoji","Segoe UI Emoji",sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(e, size / 2, size / 2 + STICKER * 0.04);
  const white = make(size, size);
  const w = white.getContext('2d')!;
  w.drawImage(glyph, 0, 0);
  w.globalCompositeOperation = 'source-in';
  w.fillStyle = '#ffffff';
  w.fillRect(0, 0, size, size);
  const out = make(size, size);
  const o = out.getContext('2d')!;
  o.globalAlpha = 0.18;
  o.drawImage(white, 0, 10);
  o.globalAlpha = 1;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    o.drawImage(white, Math.cos(a) * 12, Math.sin(a) * 12);
  }
  o.drawImage(glyph, 0, 0);
  if (stickers.size > 200) stickers.clear();
  stickers.set(e, out);
  return out;
}

// ------------------------------------------------------------- drawing

function title(c: Ctx, words: [string, string], k: number) {
  if (k <= 0) return;
  withScale(c, W / 2, 100, easeOutBack(k), () => {
    c.font = font(96, 900);
    const a = `${words[0]} `;
    const wa = c.measureText(a).width;
    const wb = c.measureText(words[1]).width;
    const x0 = W / 2 - (wa + wb) / 2;
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    c.lineWidth = 16;
    c.strokeStyle = INK;
    c.strokeText(a, x0, 104);
    c.strokeText(words[1], x0 + wa, 104);
    c.fillStyle = '#ffffff';
    c.fillText(a, x0, 104);
    c.fillStyle = '#ffd23f';
    c.fillText(words[1], x0 + wa, 104);
    c.textAlign = 'center';
  });
}

function tiles(c: Ctx, letters: string[], cy: number, k: number, reveal: number, t: number) {
  if (k <= 0) return;
  const n = letters.length;
  const gap = 14;
  const size = Math.min(118, (1500 - gap * (n - 1)) / n);
  const total = n * size + (n - 1) * gap;
  let x = W / 2 - total / 2;
  letters.forEach((ch, i) => {
    const x0 = x;
    x += size + gap;
    if (ch === ' ') return;
    const tk = easeOutBack(prog(k, i / (n + 4), 0.4));
    if (tk <= 0) return;
    // Flip: squash to 0 then open with the letter.
    const fl = prog(reveal, 0.1 + i * 0.07, 0.3);
    const sx = fl > 0 && fl < 1 ? Math.abs(Math.cos(fl * Math.PI)) : 1;
    const shown = fl >= 0.5;
    const hop = shown ? bump(prog(reveal, 0.25 + i * 0.07, 0.35)) * 26 : Math.sin(t * 3 + i * 0.7) * 4;
    const cx = x0 + size / 2;
    c.save();
    c.translate(cx, cy - hop);
    c.scale(sx * tk, tk);
    c.translate(-cx, -cy);
    chunkyBox(c, x0, cy - size / 2, size, size, size * 0.2, shown ? '#ffd23f' : '#ffffff', 'rgba(20,60,120,0.35)', 8);
    if (shown) {
      const ft = fitText(c, ch, size * 0.8, 1, size * 0.72, 16, 900);
      textBlock(c, ft.lines, ft.size, cx, cy + 3, INK, undefined, 900);
    } else {
      rr(c, x0 + size * 0.25, cy + size * 0.2, size * 0.5, size * 0.08, 4);
      c.fillStyle = 'rgba(29,43,83,0.25)';
      c.fill();
    }
    c.restore();
  });
}

function drawQuestion(f: Frame, d: GameQuestion) {
  const { c, lt, a, p } = f;
  const tm = d.times;
  const lang = p.voice.lang;
  const reveal = lt - tm.reveal;
  const img = d.card.picture ? a.images.get(d.card.picture) : undefined;
  const ex = tm.explain !== null && d.explanation ? easeOutCubic(prog(lt, tm.explain - 0.2, 0.45)) : 0;
  themedBackground(c, f.p, f.a, f.t, () => { sunburst(c, W / 2, 470, '#bfe6ff', '#4aa8ef', f.t, 22, 0.08); floatingDots(c, f.t, 5, 0.12, 16); });
  numberCoin(c, d.n, prog(lt, tm.card, 0.4), 90, 84, '#7ed957');
  title(c, WORDS[lang].title, prog(lt, tm.card, 0.45));

  c.save();
  c.translate(0, -ex * 150);
  // The emojis, with "+" between them.
  const es = emojisOf(d.card.prompt);
  const away = img ? easeOutCubic(prog(reveal, 0, 0.45)) : 0;
  const n = es.length;
  const size = Math.min(330, 1500 / (n + (n - 1) * 0.35));
  const step = size * 1.35;
  const x0 = W / 2 - ((n - 1) * step) / 2;
  const cy = 440;
  es.forEach((e, i) => {
    const k = prog(lt, tm.options[Math.min(i, tm.options.length - 1)], 0.45);
    if (k <= 0) return;
    const x = x0 + i * step;
    const bob = Math.sin(f.t * 2.2 + i) * 8;
    const s = easeOutBack(k) * (1 - away) * (1 + bump(prog(reveal, 0, 0.4)) * 0.08);
    if (s <= 0) return;
    const st = sticker(e, a.makeCanvas);
    c.save();
    c.translate(x, cy + bob);
    c.rotate((i % 2 ? 1 : -1) * 0.06 + Math.sin(f.t * 1.7 + i) * 0.03);
    c.scale(s, s);
    c.drawImage(st, -size * 0.6, -size * 0.6, size * 1.2, size * 1.2);
    c.restore();
    if (i < n - 1) {
      const pk = easeOutBack(prog(lt, tm.options[Math.min(i + 1, tm.options.length - 1)] - 0.15, 0.3)) * (1 - away);
      withScale(c, x + step / 2, cy, pk, () => textBlock(c, ['+'], 110, x + step / 2, cy + 4, '#ffffff', INK, 900));
    }
  });
  if (img) photoCard(c, img, W / 2 - 300, 230, 600, 400, prog(reveal, 0.15, 0.5), { rot: -0.03 });

  // Letter tiles: empty while you think, flipping at the reveal.
  tiles(c, lettersOf(d.card.answer), 745, prog(lt, tm.options[tm.options.length - 1] + 0.2, 0.9), reveal, f.t);
  confetti(c, W / 2, 700, reveal - 0.3, d.n * 97);
  c.restore();

  capsuleTimer(f, tm, { x: 560, y: 962, w: 800, fill: '#ff5fb8', track: 'rgba(255,255,255,0.65)' });
  gameHosts(f, d, { bubble: { x: 1420, bottom: 640, w: 460, tx: 1720, ty: 800 } });
  explanationBox(f, d);
}

export const emoji = gameTemplate({
  id: 'emoji',
  name: 'Emoji word',
  about: 'Emojis that add up to a word (🧊 + 🍦 = ice cream), with letter tiles that flip at the reveal.',
  colour: '#3fa9f5',
  spec: emojiSpec,
  rules: {
    title: (lang) => WORDS[lang].name,
    question: (_card, lang) => WORDS[lang].ask,
    answer: (card, lang) => (lang === 'hi' ? `जवाब है ${card.answer.trim()}!` : `It's ${card.answer.trim().toLowerCase()}!`),
    guess: (_card, lang, n) => SILLY[lang][n % SILLY[lang].length],
    parts: (card) => Math.max(1, emojisOf(card.prompt).length),
    extra: () => null,
  },
  drawQuestion,
  drawRound: (f, d) => levelCard(f, d, ['#9fd8ff', '#2f86d6']),
});
