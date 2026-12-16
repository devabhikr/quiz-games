/**
 * The tall page of a Short (1080 × 1920): where things go, and small pieces
 * every template uses to draw its tall layout.
 */
import { drawHosts } from '../draw/hosts';
import { bump, chunkyBox, fitText, INK, isTall, prog, textBlock, W, type Ctx } from '../draw/kit';
import type { Frame } from './types';

/**
 * Where things go on the tall page of a Short (1080 × 1920). The question and
 * the answers sit between the title and the timer, clear of the bottom of the
 * screen, where YouTube shows the Short's title; the hosts stand at the bottom.
 */
export const TALL = {
  /** Centre of the title (the question) at the top. */
  title: 250,
  /** Where a game's question and answers go. */
  body: { top: 400, bottom: 1270 },
  timer: { x: 200, y: 1320, w: 760 },
  zubo: { x: -30, y: 1490, size: 360 },
  dinko: { x: 770, y: 1580, size: 300 },
  bubble: { x: 300, bottom: 1610, w: 520, tx: 870, ty: 1660 },
  /** Bottom edge of the explanation box. */
  explain: 1580,
};

/** Picks the wide or the tall value, by the page being drawn. */
export const wt = <T>(wide: T, tall: T): T => (isTall() ? tall : wide);

/**
 * Draws a picture made for the wide page (centred on W / 2, around y0) on the
 * tall page: scaled by k and centred at y. Title cards use it, so they look the
 * same in a Short, only smaller and lower.
 */
export function tallBox(c: Ctx, y0: number, y: number, k: number, f: () => void) {
  c.save();
  c.translate(W / 2, y);
  c.scale(k, k);
  c.translate(-W / 2, -y0);
  try {
    f();
  } finally {
    c.restore();
  }
}

/** Where the hosts stand on a level card: beside the title on the wide page, at the bottom of a Short. */
export function cardHosts(f: Frame, lt: number, wide: { zubo: { x: number; y: number; size: number }; dinko: { x: number; y: number; size: number } }) {
  const z = wt(wide.zubo, { x: 20, y: 1360, size: 440 });
  const d = wt(wide.dinko, { x: 690, y: 1450, size: 360 });
  drawHosts(f, {
    zubo: { ...z, thumbs: lt > 1 && lt < 1.8, jump: bump(prog(lt, 0.5, 0.6)) * 0.18 },
    dinko: { ...d, flip: true, jump: bump(prog(lt, 0.7, 0.6)) * 0.2 },
  });
}

/** The "Did you know?" box: across the bottom of a long video, or a wider one in a Short. */
export function explainCard(c: Ctx, lang: string, text: string, k: number, bottom: number, fill = '#fff7d6') {
  const tall = isTall();
  const bw = tall ? W - 80 : 1240;
  const bx = (W - bw) / 2;
  c.save();
  c.translate(0, (1 - k) * 420);
  const ft = fitText(c, text, bw - 160, tall ? 4 : 3, 46, 28);
  const h = ft.lines.length * ft.size * 1.15 + 110;
  const y = bottom - h;
  chunkyBox(c, bx, y, bw, h, 36, fill, 'rgba(0,0,0,0.25)', 10);
  chunkyBox(c, bx + 30, y - 26, 300, 56, 28, '#ffd23f', 'rgba(0,0,0,0.2)', 5);
  textBlock(c, [lang === 'hi' ? 'क्या आप जानते हैं?' : 'Did you know?'], 34, bx + 180, y + 3, INK, undefined, 900);
  textBlock(c, ft.lines, ft.size, W / 2, y + 40 + (h - 40) / 2, INK, undefined, 700);
  c.restore();
}

