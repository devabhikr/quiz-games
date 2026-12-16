/**
 * Pieces the newer picture games share (Guess the shadow, Count them, What
 * comes next, Mix the colours): a row of three answer buttons that can show a
 * word, a picture, an emoji or a paint swatch, a "thing" drawn from a picture
 * or an emoji, a dark shadow of it, and a steady shuffle made from a card's id.
 */
import type { GameCard, QuizLang } from '../model';
import { chunkyBox, clamp01, coverImage, cross, easeOutBack, fitText, INK, OPTION_COLOURS, prog, rand, RIGHT, rr, textBlock, tick, W, withScale, type Ctx } from '../draw/kit';
import type { Img, MakeCanvas } from '../mascot';
import { element, inkOf, ownEntrance, paletteOf } from '../look/active';
import { shadowOf } from './animal';
import { dinkoPick } from './gk4';
import { labelPill, sinceOf, type GameQuestion } from './roundKit';
import type { Frame } from './types';

/** A number made from a card's id, the same every time (for a steady shuffle or scatter). */
export function cardSeed(c: Pick<GameCard, 'id'>, salt = 0): number {
  let h = 7 + salt;
  for (const ch of c.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

/** `list` in an order that stays the same for the card. */
export function steadyShuffle<T>(list: T[], seed: number): T[] {
  const r = rand(seed);
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** "a cat", "an owl" (English); other languages keep the word as it is. */
export const withA = (lang: QuizLang, word: string) => (lang === 'en' ? `${/^[aeiou]/i.test(word.trim()) ? 'an' : 'a'} ${word.trim()}` : word.trim());

/** Which wrong answer Dinko picks (-1 when there is none). */
export const dinkoChoice = (n: number, pick: number, qNo: number) => dinkoPick(n, pick, qNo);

/** A picture (fills a rounded square) or an emoji / word (fits the square). */
export function drawThing(c: Ctx, img: Img | undefined, text: string, x: number, y: number, s: number) {
  if (img) {
    c.save();
    rr(c, x - s / 2, y - s / 2, s, s, s * 0.16);
    c.clip();
    coverImage(c, img, x - s / 2, y - s / 2, s, s);
    c.restore();
    return;
  }
  if (!text.trim()) return;
  const ft = fitText(c, text, s * 0.95, 2, s * 0.78, 10, 900);
  textBlock(c, ft.lines, ft.size, x, y + s * 0.04, INK, undefined, 900);
}

const shapes = new Map<string, HTMLCanvasElement>();

/**
 * The dark shape of an emoji or a cut-out picture, `s` across (null for a
 * photo with no see-through background, which has no outline to show).
 */
export function silhouette(make: MakeCanvas, img: Img | undefined, text: string, s: number, colour = '#1a1036'): HTMLCanvasElement | Img | null {
  if (img) {
    const sh = shadowOf(img, make);
    return sh.cutout ? sh.shadow : null;
  }
  const key = `${text}|${Math.round(s)}|${colour}`;
  const hit = shapes.get(key);
  if (hit) return hit;
  try {
    const cv = make(Math.ceil(s), Math.ceil(s));
    const c = cv.getContext('2d');
    if (!c) return null;
    drawThing(c, undefined, text, s / 2, s / 2, s);
    c.globalCompositeOperation = 'source-in';
    c.fillStyle = colour;
    c.fillRect(0, 0, s, s);
    if (shapes.size > 60) shapes.clear();
    shapes.set(key, cv);
    return cv;
  } catch {
    return null;
  }
}

/** Draws a shape (from `silhouette`) or a picture centred at (x, y), fitted into `s`. */
export function drawFitted(c: Ctx, img: { width: number; height: number } & CanvasImageSource, x: number, y: number, s: number) {
  const k = Math.min(s / img.width, s / img.height);
  const w = img.width * k;
  const h = img.height * k;
  c.drawImage(img, x - w / 2, y - h / 2, w, h);
}

/** One answer button's face: a word, a picture, an emoji, or a paint swatch with its name. */
export interface Choice {
  text: string;
  img?: Img;
  /** A colour to show as a paint blob beside the word. */
  swatch?: string;
  /** Show the text big, as a picture (an emoji). */
  big?: boolean;
}

export interface ChoiceRow {
  y: number;
  w: number;
  h: number;
  gap: number;
}

/**
 * A row of answer buttons with letters (A, B, C), popping in at the question's
 * option times. Dinko's tag sits on his wrong pick. At the reveal the wrong
 * ones fade with a cross and the right one turns green with a tick (and plays
 * its cheer from the look).
 */
export function choiceRow(f: Frame, d: GameQuestion, choices: Choice[], pick: number, dinko: number, row: ChoiceRow) {
  const { c, lt } = f;
  const tm = d.times;
  const reveal = lt - tm.reveal;
  const n = choices.length;
  const total = n * row.w + (n - 1) * row.gap;
  const x0 = W / 2 - total / 2;
  choices.forEach((ch, i) => {
    const k = prog(lt, tm.options[Math.min(i, tm.options.length - 1)], 0.35);
    if (k <= 0) return;
    const x = x0 + i * (row.w + row.gap);
    const y = row.y;
    const right = i === pick;
    const dim = reveal > 0 && !right ? clamp01(reveal / 0.4) : 0;
    const base = paletteOf(i, OPTION_COLOURS);
    element(c, 'option', x, y, row.w, row.h, () =>
      withScale(c, x + row.w / 2, y + row.h / 2, easeOutBack(ownEntrance('option', k)) * (right && reveal > 0 ? 1 + Math.sin(clamp01(reveal / 0.5) * Math.PI) * 0.08 : 1), () => {
        c.globalAlpha *= 1 - dim * 0.55;
        chunkyBox(c, x, y, row.w, row.h, Math.min(34, row.h / 3), right && reveal > 0 ? RIGHT : base, 'rgba(0,0,0,0.3)', 10);
        // The letter in a white circle.
        const r = Math.min(30, row.h * 0.24);
        const lx = x + r + 14;
        const ly = y + r + 12;
        c.beginPath();
        c.arc(lx, ly, r, 0, Math.PI * 2);
        c.fillStyle = '#ffffff';
        c.fill();
        textBlock(c, ['ABCDEF'[i]], r * 1.25, lx, ly + 2, INK, undefined, 900);
        const ink = inkOf('option', '#ffffff');
        const inner = row.h - 30;
        if (ch.img || ch.big) {
          if (ch.img) drawThing(c, ch.img, '', x + row.w / 2 + r * 0.6, y + row.h / 2, inner);
          else {
            const ft = fitText(c, ch.text, row.w - r * 2 - 50, 1, inner * 0.82, 14, 900);
            textBlock(c, ft.lines, ft.size, x + row.w / 2 + r * 0.6, y + row.h / 2 + 4, INK, undefined, 900);
          }
        } else if (ch.swatch) {
          const br = Math.min(row.h * 0.3, 44);
          const bx = x + r * 2 + 30 + br;
          blob(c, bx, y + row.h / 2 + 4, br, ch.swatch);
          const ft = fitText(c, ch.text.toUpperCase(), row.w - (bx - x) - br - 24, 1, Math.min(46, row.h * 0.36), 16, 900);
          textBlock(c, ft.lines, ft.size, (bx + br + x + row.w) / 2 + 4, y + row.h / 2 + 4, ink, 'rgba(0,0,0,0.35)', 900);
        } else {
          const ft = fitText(c, ch.text.toUpperCase(), row.w - r * 2 - 50, 2, Math.min(52, row.h * 0.4), 16, 900);
          textBlock(c, ft.lines, ft.size, x + row.w / 2 + r * 0.7, y + row.h / 2 + 4, ink, 'rgba(0,0,0,0.35)', 900);
        }
        if (reveal > 0) {
          const mk = easeOutBack(prog(reveal, 0.1, 0.35));
          if (mk > 0) withScale(c, x + row.w - 12, y + 10, mk, () => (right ? tick(c, x + row.w - 12, y + 10, 30) : cross(c, x + row.w - 12, y + 10, 26)));
        }
      }), sinceOf(k), right && reveal >= 0 ? reveal : undefined);
  });
  // Dinko's tag on his pick, until a moment after the reveal.
  if (dinko >= 0 && d.guess && tm.guess !== null) {
    const tk = lt < tm.reveal + 0.8 ? easeOutBack(prog(lt, tm.guess, 0.35)) : 1 - prog(lt, tm.reveal + 0.8, 0.3);
    labelPill(c, 'Dinko', x0 + dinko * (row.w + row.gap) + row.w / 2, row.y - 8, tk, { fill: '#8bd65a', ink: INK, size: 28, maxW: 200 });
  }
}

/** A round paint blob with a shine. */
export function blob(c: Ctx, x: number, y: number, r: number, colour: string) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fillStyle = colour;
  c.fill();
  c.lineWidth = Math.max(3, r * 0.12);
  c.strokeStyle = 'rgba(255,255,255,0.9)';
  c.stroke();
  c.beginPath();
  c.ellipse(x - r * 0.35, y - r * 0.38, r * 0.22, r * 0.14, -0.6, 0, Math.PI * 2);
  c.fillStyle = 'rgba(255,255,255,0.55)';
  c.fill();
}
