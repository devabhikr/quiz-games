/**
 * Template "True or False": a statement, an optional picture in a white card,
 * and two big buttons, TRUE (green, tick) and FALSE (red, cross), on a moving
 * checkerboard. Zubo reads the statement, Dinko shouts the wrong button (it
 * wobbles with his name tag on it), the timer bar runs out at the bottom, then
 * the right button pops and glows, the wrong one greys out, and a rubber stamp
 * slams onto the card: TRUE! or FALSE!
 *
 * Without a picture the statement sits big in the white card instead.
 */
import { newGameCard, type GameCard, type QuizLang, type Round } from '../model';
import { bump, chunkyBox, clamp01, coverImage, cross, easeOutBack, easeOutCubic, fitText, H, INK, isTall, mix, prog, RIGHT, rr, textBlock, tick, W, withScale, WRONG, type Ctx, themedBackground } from '../draw/kit';
import { capsuleTimer, confetti, explanationBox, floatingDots, gameHosts, gameTemplate, labelPill, levelCard, numberStar, TALL, topTitle, type GameQuestion } from './roundKit';
import type { Frame, GameSpec } from './types';
import { element } from '../look/active';

const WORDS: Record<QuizLang, { title: string; t: string; f: string; ask: string; yes: string; no: string; gt: string; gf: string }> = {
  en: { title: 'True or False', t: 'True', f: 'False', ask: 'True or false?', yes: "It's true!", no: "It's false!", gt: 'True! Totally true!', gf: 'False! So false!' },
  hi: { title: 'सच या झूठ', t: 'सच', f: 'झूठ', ask: 'सच या झूठ?', yes: 'यह सच है!', no: 'यह झूठ है!', gt: 'सच! बिल्कुल सच!', gf: 'झूठ! पक्का झूठ!' },
};

const T = (prompt: string, truth: boolean, explanation = '') => newGameCard({ prompt, truth, explanation });
const SAMPLES: Record<Round, () => GameCard[]> = {
  easy: () => [T('A cow says moo.', true, 'Cows say moo to talk to each other.'), T('Fish can walk on land.', false, 'Fish swim in water with their fins.'), T('The sun is hot.', true, 'The sun is a giant ball of very hot gas.')],
  medium: () => [T('A spider has 6 legs.', false, 'Spiders have 8 legs. Insects have 6.'), T('Penguins can fly.', false, 'Penguins cannot fly, but they are super swimmers!'), T('The Moon goes around the Earth.', true, 'It takes the Moon about a month.')],
  hard: () => [T('A tomato is a fruit.', true, 'Tomatoes grow from flowers and have seeds.'), T('Bats are birds.', false, 'Bats are mammals that can fly.'), T('Sound is faster than light.', false, 'Light is faster, so you see lightning before you hear thunder.')],
};

export const tfSpec: GameSpec = {
  fields: [
    { key: 'prompt', kind: 'long', label: 'Statement', placeholder: 'Type a statement, like "Penguins can fly."' },
    { key: 'truth', kind: 'truth', label: 'Is it true?' },
    { key: 'picture', kind: 'picture', label: 'Picture (optional)' },
  ],
  problem: (c) => (c.prompt.trim() ? '' : 'Type the statement.'),
  blank: () => newGameCard(),
  sample: (r) => SAMPLES[r](),
  time: { easy: 4, medium: 5, hard: 6 },
  columns: ['prompt', 'truth', 'explanation'],
  pastePlaceholder: 'Penguins can fly - False\nA cow says moo - True\nThe sun is hot | T | It is a giant ball of hot gas.',
  pasteHelp: 'One statement per line, then " - " and True or False (T and F work too). Add " - " and an explanation if you like. Rows from Google Sheets or Excel work too (statement, True/False, explanation).',
};

const CHECK: [string, string] = ['#1fbf75', '#17a865'];

/** Where the card and the two buttons go. */
export function tfLayout(picture: boolean) {
  if (isTall())
    return picture
      ? { card: { x: 140, y: 450, w: 800, h: 540 }, buttons: [{ x: 70, y: 1090, w: 450, h: 150 }, { x: 560, y: 1090, w: 450, h: 150 }] }
      : { card: { x: 60, y: 430, w: 960, h: 560 }, buttons: [{ x: 70, y: 1080, w: 450, h: 160 }, { x: 560, y: 1080, w: 450, h: 160 }] };
  return picture
    ? { card: { x: 640, y: 250, w: 640, h: 440 }, buttons: [{ x: 540, y: 755, w: 400, h: 120 }, { x: 980, y: 755, w: 400, h: 120 }] }
    : { card: { x: 420, y: 250, w: 1080, h: 420 }, buttons: [{ x: 540, y: 735, w: 400, h: 140 }, { x: 980, y: 735, w: 400, h: 140 }] };
}

function checker(c: Ctx, t: number, round: Round) {
  const base = round === 'easy' ? CHECK : round === 'medium' ? (['#ff9f1c', '#f08a00'] as [string, string]) : (['#7b5cff', '#6544f0'] as [string, string]);
  c.fillStyle = base[0];
  c.fillRect(0, 0, W, H);
  const s = 120;
  const off = (t * 30) % (s * 2);
  c.fillStyle = base[1];
  for (let y = -s * 2; y < H + s; y += s)
    for (let x = -s * 2; x < W + s; x += s) if (((x + y) / s) % 2 === 0) c.fillRect(x + off, y + off, s, s);
  floatingDots(c, t, 21, 0.08, 12);
}

/** A rubber stamp: a rounded box outline with the word, tilted. */
function stamp(c: Ctx, text: string, cx: number, cy: number, colour: string, k: number) {
  if (k <= 0) return;
  const s = 1 + (1 - easeOutBack(k)) * 1.4;
  c.save();
  c.globalAlpha = clamp01(k * 3);
  c.translate(cx, cy);
  c.rotate(-0.18);
  c.scale(s, s);
  const ft = fitText(c, text.toUpperCase(), 420, 1, 96, 40, 900);
  const w = 460;
  const h = 150;
  rr(c, -w / 2, -h / 2, w, h, 26);
  c.fillStyle = 'rgba(255,255,255,0.9)';
  c.fill();
  c.lineWidth = 12;
  c.strokeStyle = colour;
  c.stroke();
  textBlock(c, ft.lines, ft.size, 0, 6, colour, undefined, 900);
  c.restore();
}

function drawQuestion(f: Frame, d: GameQuestion) {
  const { c, a, lt, p } = f;
  const w = WORDS[p.voice.lang];
  const tm = d.times;
  themedBackground(c, f.p, f.a, f.t, () => checker(c, f.t, d.round));
  const img = d.card.picture ? a.images.get(d.card.picture) : undefined;
  const L = tfLayout(!!img);
  // When the explanation slides in, everything moves up to make room.
  const ex = tm.explain !== null && d.explanation ? easeOutCubic(prog(lt, tm.explain - 0.2, 0.45)) : 0;
  numberStar(c, d.n, prog(lt, tm.card, 0.4));
  const tall = isTall();
  topTitle(c, img ? d.card.prompt : w.ask, tall ? TALL.title : img ? 120 : 110, Math.min(prog(lt, tm.card, 0.45), 1 - ex), { maxW: 1460, size: img ? 64 : 86, lines: tall ? 3 : 2 });
  c.save();
  c.translate(0, -ex * (tall ? 260 : img ? 110 : 150));

  // The card: the picture, or the statement in big letters.
  const reveal = lt - tm.reveal;
  const ck = prog(lt, tm.picture - 0.1, 0.5);
  if (ck > 0) {
    const { x, y, w: cw, h } = L.card;
    const s = easeOutBack(ck) * (1 + bump(prog(reveal, 0, 0.5)) * 0.03);
    withScale(c, x + cw / 2, y + h / 2, s, () => {
      chunkyBox(c, x - 16, y - 16, cw + 32, h + 32, 44, '#ffffff', 'rgba(0,0,0,0.28)', 12);
      if (img) {
        c.save();
        rr(c, x, y, cw, h, 30);
        c.clip();
        coverImage(c, img, x, y, cw, h);
        c.restore();
      } else {
        const ft = fitText(c, d.card.prompt, cw - 100, 4, 84, 36, 900);
        textBlock(c, ft.lines, ft.size, x + cw / 2, y + h / 2, INK, undefined, 900);
      }
    });
  }

  // The two buttons.
  const pausing = lt >= tm.timerEnd && lt < tm.reveal;
  const dinkoOn = d.guess ? (d.card.truth ? 1 : 0) : -1;
  [true, false].forEach((val, i) => {
    const b = L.buttons[i];
    const k = prog(lt, tm.options[Math.min(i, tm.options.length - 1)], 0.45);
    if (k <= 0) return;
    const right = val === d.card.truth;
    const rk = prog(reveal, 0, 0.35);
    const base = val ? RIGHT : WRONG;
    const fill = right ? mix(base, '#ffffff', rk * 0.12) : mix(base, '#9aa0a6', rk);
    const beat = pausing ? 1 + Math.max(0, Math.sin((lt - tm.timerEnd) * 14 - i * 1.6)) * 0.04 : lt >= tm.think && lt < tm.timerEnd ? 1 + Math.sin(lt * 4 + i * Math.PI) * 0.015 : 1;
    const pop = right ? 1 + bump(prog(reveal, 0, 0.5)) * 0.16 + (reveal > 0 ? 0.06 : 0) : 1 - rk * 0.08;
    // Dinko's pick wobbles while he shouts.
    const shouting = i === dinkoOn && tm.guess !== null && lt > tm.guess && lt < tm.think + 0.5;
    const wob = shouting ? Math.sin(lt * 30) * 0.04 : 0;
    const cx = b.x + b.w / 2;
    const cy = b.y + b.h / 2;
    // The buttons are the answers part: tap one to restyle them both.
    element(c, 'option', b.x, b.y, b.w, b.h, () => {
      c.globalAlpha = clamp01(k * 3) * (right ? 1 : 1 - rk * 0.4);
      c.translate(cx, cy + (1 - easeOutBack(k)) * 200);
      c.rotate(wob);
      c.scale(pop * beat, pop * beat);
      c.translate(-cx, -cy);
      if (right && reveal > 0) {
        // Glow ring.
        const g = 0.5 + 0.5 * Math.sin(reveal * 8);
        rr(c, b.x - 18, b.y - 18, b.w + 36, b.h + 36, 50);
        c.fillStyle = `rgba(255,255,255,${0.35 + g * 0.3})`;
        c.fill();
      }
      chunkyBox(c, b.x, b.y, b.w, b.h, 36, fill, 'rgba(0,0,0,0.3)', 12);
      rr(c, b.x + 14, b.y + 10, b.w - 28, b.h * 0.3, 20);
      c.fillStyle = 'rgba(255,255,255,0.2)';
      c.fill();
      const label = val ? w.t : w.f;
      const ft = fitText(c, label.toUpperCase(), b.w - 150, 1, b.h * 0.5, 30, 900);
      textBlock(c, ft.lines, ft.size, cx - 30, cy + 4, '#ffffff', 'rgba(0,0,0,0.25)', 900);
      // A small tick or cross icon on the button.
      const ix = b.x + b.w - 62;
      if (val) tick(c, ix, cy, 32);
      else cross(c, ix, cy, 30);
    }, undefined, right && reveal >= 0 ? reveal : undefined);
    // Dinko's name tag on his pick.
    if (i === dinkoOn && tm.guess !== null) {
      const tk = lt < tm.reveal + 0.8 ? easeOutBack(prog(lt, tm.guess, 0.35)) : 1 - prog(lt, tm.reveal + 0.8, 0.3);
      labelPill(c, 'Dinko', cx, b.y - 22, tk, { fill: '#8bd65a', ink: INK, size: 30, maxW: 220 });
    }
  });

  // The stamp on the card.
  const st = prog(reveal, 0.15, 0.3);
  stamp(c, d.card.truth ? `${w.t}!` : `${w.f}!`, L.card.x + L.card.w - 120, L.card.y + 70, d.card.truth ? '#16a34a' : '#dc2626', st);

  const rb = L.buttons[d.card.truth ? 0 : 1];
  confetti(c, rb.x + rb.w / 2, rb.y + rb.h / 2, reveal, d.n * 131);
  c.restore();

  capsuleTimer(f, tm, { x: 560, y: 962, w: 800, fill: '#37d67a' });
  gameHosts(f, d, { bubble: { x: 1460, bottom: 690, w: 440, tx: 1720, ty: 800 } });
  explanationBox(f, d);
}

export const tf = gameTemplate({
  id: 'tf',
  name: 'True or False',
  about: 'A statement and two big buttons, TRUE and FALSE. Dinko shouts the wrong one.',
  colour: '#22b573',
  spec: tfSpec,
  rules: {
    title: (lang) => WORDS[lang].title,
    question: (card, lang) => `${card.prompt.trim()} ${WORDS[lang].ask}`,
    answer: (card, lang) => (card.truth ? WORDS[lang].yes : WORDS[lang].no),
    guess: (card, lang) => (card.truth ? WORDS[lang].gf : WORDS[lang].gt),
    parts: () => 2,
    extra: () => null,
  },
  drawQuestion,
  drawRound: (f, d) => levelCard(f, d, ['#38e08c', '#0f9a5a']),
});
