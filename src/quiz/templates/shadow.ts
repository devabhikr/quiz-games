/**
 * Template "Guess the shadow": a dark theatre stage with a spotlight. In the
 * light stands a black shadow of something (an emoji, or a picture with a
 * see-through background), and three name buttons wait under it.
 *
 * At the reveal the colour pours into the shadow from the bottom up, a ring of
 * light flashes, the right name turns green and confetti bursts. A plain photo
 * (no see-through background) shows dark through a small round peek hole
 * that opens at the reveal.
 */
import { newGameCard, type GameCard, type QuizLang, type Round } from '../model';
import { clamp01, coverImage, easeOutBack, easeOutCubic, H, INK, isTall, prog, rand, textBlock, W, withScale, type Ctx, themedBackground } from '../draw/kit';
import { element } from '../look/active';
import { choiceRow, dinkoChoice, drawFitted, drawThing, silhouette, withA, type Choice } from './choices';
import { capsuleTimer, confetti, explanationBox, gameHosts, gameTemplate, levelCard, numberStar, sinceOf, TALL, topTitle, type GameQuestion } from './roundKit';
import type { Frame, GameSpec } from './types';

const WORDS: Record<QuizLang, { title: string; ask: string; it: (n: string) => string; silly: (n: string) => string }> = {
  en: { title: 'Guess the Shadow', ask: 'Whose shadow is this?', it: (n) => `It's ${withA('en', n)}!`, silly: (n) => `It's ${withA('en', n)}! I'm super sure!` },
  hi: { title: 'परछाई पहचानो', ask: 'यह किसकी परछाई है?', it: (n) => `यह ${n} है!`, silly: (n) => `${n}! पक्का!` },
};

const S = (thing: string, names: string[], pick: number, explanation = '') => newGameCard({ prompt: thing, items: names.map((text) => ({ text, picture: null })), pick, explanation });
const SAMPLES: Record<Round, () => GameCard[]> = {
  easy: () => [S('🐘', ['Elephant', 'Mouse', 'Lion'], 0, 'Elephants use their trunks like a hand.'), S('🦒', ['Horse', 'Giraffe', 'Dog'], 1), S('🐢', ['Frog', 'Fish', 'Turtle'], 2)],
  medium: () => [S('🦋', ['Bird', 'Butterfly', 'Bee'], 1), S('🐙', ['Octopus', 'Spider', 'Starfish'], 0, 'An octopus has eight arms.'), S('🚲', ['Car', 'Scooter', 'Bicycle'], 2)],
  hard: () => [S('🦩', ['Swan', 'Flamingo', 'Heron'], 1, 'Flamingos are pink because of the food they eat.'), S('🦔', ['Hedgehog', 'Porcupine', 'Mouse'], 0), S('🎻', ['Guitar', 'Banjo', 'Violin'], 2)],
};

const names = (c: GameCard) => c.items.map((i) => i.text.trim());

export const shadowSpec: GameSpec = {
  fields: [
    { key: 'prompt', kind: 'emoji', label: 'Emoji to hide as a shadow (or add a picture)', placeholder: '🐘' },
    { key: 'picture', kind: 'picture', label: 'Picture (a cut-out PNG makes the best shadow)' },
    { key: 'items', kind: 'items', label: 'Three names to pick from (tap the right one)', min: 3, max: 3, pictures: false, pick: true, placeholder: 'Elephant' },
  ],
  problem: (c) => {
    if (!c.prompt.trim() && !c.picture) return 'Add an emoji or a picture.';
    if (names(c).filter(Boolean).length < 3) return 'Type three names.';
    return '';
  },
  blank: () => newGameCard({ items: [0, 1, 2].map(() => ({ text: '', picture: null })) }),
  sample: (r) => SAMPLES[r](),
  time: { easy: 5, medium: 6, hard: 7 },
  columns: ['prompt', 'items'],
  pastePlaceholder: '🐘 - Elephant* - Mouse - Lion\n🦒 | Horse | Giraffe* | Dog',
  pasteHelp: 'One per line: the emoji, then three names with " - " between them. Put * after the right name. Paste names and add pictures after if you like.',
};

const answerOf = (c: GameCard) => names(c)[c.pick] ?? names(c)[0] ?? '';

// ------------------------------------------------------------- drawing

function stage(c: Ctx, t: number, round: Round) {
  const top = round === 'easy' ? '#1d2b6b' : round === 'medium' ? '#2a1a5e' : '#3d1240';
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, top);
  g.addColorStop(1, '#0b0b24');
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  // Twinkling stars.
  const r = rand(19);
  for (let i = 0; i < 40; i++) {
    const x = r() * W;
    const y = r() * H * 0.7;
    c.globalAlpha = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(t * 2 + i));
    c.fillStyle = '#ffffff';
    c.fillRect(x, y, 3, 3);
  }
  c.globalAlpha = 1;
  // Red curtains at the sides.
  for (const side of [0, 1]) {
    const x = side ? W - 150 : 0;
    const cg = c.createLinearGradient(x, 0, x + 150, 0);
    cg.addColorStop(side ? 1 : 0, '#7a0d1e');
    cg.addColorStop(side ? 0 : 1, '#c4243c');
    c.fillStyle = cg;
    c.fillRect(x, 0, 150, H);
    c.fillStyle = 'rgba(0,0,0,0.18)';
    for (let k = 0; k < 4; k++) c.fillRect(x + 18 + k * 34, 0, 8, H);
  }
}

/** The spotlight beam and the pool of light it makes. */
function spotlight(c: Ctx, cx: number, cy: number, r: number, k: number) {
  if (k <= 0) return;
  c.save();
  c.globalAlpha = k;
  const beam = c.createLinearGradient(0, 0, 0, cy + r);
  beam.addColorStop(0, 'rgba(255,248,200,0.05)');
  beam.addColorStop(1, 'rgba(255,248,200,0.28)');
  c.beginPath();
  c.moveTo(cx - 60, 0);
  c.lineTo(cx + 60, 0);
  c.lineTo(cx + r * 1.05, cy + r * 0.55);
  c.lineTo(cx - r * 1.05, cy + r * 0.55);
  c.closePath();
  c.fillStyle = beam;
  c.fill();
  const g = c.createRadialGradient(cx, cy, 10, cx, cy, r);
  g.addColorStop(0, 'rgba(255,250,215,0.95)');
  g.addColorStop(0.75, 'rgba(255,240,170,0.75)');
  g.addColorStop(1, 'rgba(255,240,170,0)');
  c.beginPath();
  c.arc(cx, cy, r, 0, Math.PI * 2);
  c.fillStyle = g;
  c.fill();
  c.restore();
}

/** Where the shadow stands and the buttons go, on the wide or the tall page. */
const place = () =>
  isTall()
    ? { cx: W / 2, cy: 720, r: 330, s: 480, row: { y: 1110, w: 320, h: 130, gap: 20 } }
    : { cx: W / 2, cy: 450, r: 300, s: 430, row: { y: 790, w: 380, h: 124, gap: 36 } };

function drawQuestion(f: Frame, d: GameQuestion) {
  const { c, lt, a, p } = f;
  const tm = d.times;
  const lang = p.voice.lang;
  const reveal = lt - tm.reveal;
  const tall = isTall();
  const L = place();
  themedBackground(c, p, a, f.t, () => stage(c, f.t, d.round));
  numberStar(c, d.n, prog(lt, tm.card, 0.4), tall ? 92 : 240, 82, '#ffd23f');
  topTitle(c, WORDS[lang].ask, tall ? TALL.title : 112, prog(lt, tm.card, 0.45), { maxW: 1300, size: 72 });

  const pk = prog(lt, tm.picture - 0.15, 0.5);
  spotlight(c, L.cx, L.cy, L.r, pk);
  const img = d.card.picture ? a.images.get(d.card.picture) : undefined;
  const text = d.card.prompt.trim();
  const fill = easeOutCubic(prog(reveal, 0, 0.7));
  if (pk > 0) {
    const bob = Math.sin(lt * 2.2) * 8;
    element(c, 'picture', L.cx - L.s / 2, L.cy - L.s / 2, L.s, L.s, () =>
      withScale(c, L.cx, L.cy + bob, easeOutBack(pk), () => {
        const shape = silhouette(a.makeCanvas, img, text, L.s);
        if (shape) {
          // The shadow, then the real colours pouring in from the bottom.
          if (fill < 1) drawFitted(c, shape, L.cx, L.cy + bob, L.s);
          if (fill > 0) {
            c.save();
            c.beginPath();
            c.rect(L.cx - L.s, L.cy + bob + L.s / 2 - L.s * fill, L.s * 2, L.s * fill + 4);
            c.clip();
            if (img) drawFitted(c, img, L.cx, L.cy + bob, L.s);
            else drawThing(c, undefined, text, L.cx, L.cy + bob, L.s);
            c.restore();
          }
        } else if (img) {
          // A photo: dark, seen through a peek hole that opens at the reveal.
          const hole = L.s * (0.32 + 0.68 * fill);
          c.save();
          c.beginPath();
          c.arc(L.cx, L.cy + bob, hole / 2 + (fill > 0.99 ? L.s : 0), 0, Math.PI * 2);
          c.clip();
          coverImage(c, img, L.cx - L.s / 2, L.cy + bob - L.s / 2, L.s, L.s);
          c.fillStyle = `rgba(10,8,30,${0.85 * (1 - fill)})`;
          c.fillRect(L.cx - L.s / 2, L.cy + bob - L.s / 2, L.s, L.s);
          c.restore();
          if (fill < 1) textBlock(c, ['?'], 120, L.cx, L.cy + bob, '#ffffff', INK, 900);
        }
      }), sinceOf(pk));
  }
  // A ring of light at the reveal.
  if (reveal > 0 && reveal < 1) {
    c.save();
    c.globalAlpha = 1 - clamp01(reveal);
    c.lineWidth = 16;
    c.strokeStyle = '#fff3a0';
    c.beginPath();
    c.arc(L.cx, L.cy, L.r * (0.6 + reveal * 0.8), 0, Math.PI * 2);
    c.stroke();
    c.restore();
  }
  confetti(c, L.cx, L.cy, reveal, d.n * 53);

  const choices: Choice[] = names(d.card).map((text) => ({ text }));
  choiceRow(f, d, choices, d.card.pick, dinkoChoice(choices.length, d.card.pick, d.n), L.row);
  capsuleTimer(f, tm, { x: 560, y: 960, w: 800, fill: '#ffd23f', track: 'rgba(255,255,255,0.35)' });
  gameHosts(f, d, { bubble: { x: 1180, bottom: 740, w: 440, tx: 1740, ty: 880 } });
  explanationBox(f, d);
}

export const shadow = gameTemplate({
  id: 'shadow',
  name: 'Guess the shadow',
  about: 'A black shadow in a spotlight and three names. At the reveal the colours pour in.',
  colour: '#3d3a9e',
  spec: shadowSpec,
  rules: {
    title: (lang) => WORDS[lang].title,
    question: (_card, lang) => WORDS[lang].ask,
    answer: (card, lang) => WORDS[lang].it(answerOf(card)),
    guess: (card, lang, n) => {
      const w = dinkoChoice(3, card.pick, n);
      return w >= 0 ? WORDS[lang].silly(names(card)[w]) : '';
    },
    parts: () => 3,
    extra: () => null,
  },
  drawQuestion,
  drawRound: (f, d) => levelCard(f, d, ['#3d3a9e', '#0b0b24']),
});
