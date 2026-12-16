/**
 * The drawing kit every template shares: the page size, fonts, easing,
 * boxes, ticks and crosses, and the moving background. Only canvas 2D calls,
 * so it also runs outside the browser (for test pictures).
 */
import type { MascotPart, QuizProject, Round, Speaker } from '../model';
import { star, type Img, type MakeCanvas } from '../mascot';
import { activeBoxId, activeFontId, activeLook, activeSince, activeTextAnim } from '../look/active';
import { backgroundStyle } from '../look/backgrounds';
import { boxStyle } from '../look/boxes';
import { fontChoice } from '../look/fonts';
import { animatedLines, animatesText } from '../look/motion';

export interface Assets {
  /** Loaded pictures by their data URL (card pictures and the background). */
  images: Map<string, Img>;
  /** Each host's parts (built-in, or your own pictures). */
  hosts: Record<Speaker, Record<MascotPart, Img>>;
  makeCanvas: MakeCanvas;
  /** Your own pictures and videos ("media:<id>"), when loaded. A missing one draws a note to add it again. */
  media?: Map<string, MediaEl>;
}

/** A loaded file of your own: a picture, or a video (set to the right frame before drawing). */
export type MediaEl = { kind: 'image'; img: Img } | { kind: 'video'; video: HTMLVideoElement };

/**
 * The page being drawn: 1920 × 1080 for a long video, 1080 × 1920 for a
 * Short. These change with `setPage` (every frame sets them from its video),
 * and every file that imports them sees the new values.
 */
export let W = 1920;
export let H = 1080;
/** Draws on the tall page of a Short (true) or the wide page (false). */
export function setPage(tall: boolean) {
  W = tall ? 1080 : 1920;
  H = tall ? 1920 : 1080;
}
/** True while a Short (the tall page) is being drawn. */
export const isTall = () => H > W;


export type Ctx = CanvasRenderingContext2D;

export const FONT = `"Baloo 2","Nunito","Comic Sans MS","Chalkboard SE","Nirmala UI","Mangal","Noto Sans Devanagari","Noto Color Emoji","Segoe UI Emoji",sans-serif`;
/** A canvas font: the look's font for the part being drawn (or the block), else the built-in one. */
export const font = (size: number, weight = 800) => {
  const f = fontChoice(activeFontId());
  return f ? `${f.weight ?? weight} ${Math.round(size)}px ${f.family}` : `${weight} ${Math.round(size)}px ${FONT}`;
};

export const INK = '#1d2b53';
export const OPTION_COLOURS = ['#ff7a59', '#3fa9f5', '#9b5de5', '#f5a524'];
export const RIGHT = '#22c55e';
export const WRONG = '#ef4444';
export const ROUND_COLOURS: Record<Round, [string, string]> = {
  easy: ['#16c172', '#0ea5e9'],
  medium: ['#ff9f1c', '#ff4e6a'],
  hard: ['#e5383b', '#7b2ff7'],
};

// ------------------------------------------------------------- small helpers

export const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
/** 0 → 1 over `len` seconds starting at `at`. */
export const prog = (t: number, at: number, len: number) => clamp01((t - at) / len);
export const easeOutCubic = (k: number) => 1 - (1 - k) ** 3;
export const easeInOut = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);
/** Overshoots a little, then settles: a "pop". */
export const easeOutBack = (k: number) => {
  const c1 = 1.9;
  const c3 = c1 + 1;
  return k <= 0 ? 0 : k >= 1 ? 1 : 1 + c3 * (k - 1) ** 3 + c1 * (k - 1) ** 2;
};
/** A quick bump: 0 → 1 → 0. */
export const bump = (k: number) => (k <= 0 || k >= 1 ? 0 : Math.sin(k * Math.PI));

export function rand(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** True for a dark colour (#rgb or #rrggbb), so text on it can pick a light outline. */
export function isDark(colour: string): boolean {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(colour.trim());
  if (!m) return false;
  const h = m[1].length === 3 ? m[1].replace(/./g, (x) => x + x) : m[1];
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  return 0.299 * r + 0.587 * g + 0.114 * b < 110;
}

export function rr(c: Ctx, x: number, y: number, w: number, h: number, r: number) {
  const q = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + q, y);
  c.arcTo(x + w, y, x + w, y + h, q);
  c.arcTo(x + w, y + h, x, y + h, q);
  c.arcTo(x, y + h, x, y, q);
  c.arcTo(x, y, x + w, y, q);
  c.closePath();
}

export function mix(a: string, b: string, k: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (s: number) => Math.round(((pa >> s) & 255) * (1 - k) + ((pb >> s) & 255) * k);
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}

/** Splits text into lines that fit `maxW`, shrinking the size until it fits in `maxLines`. */
export function fitText(c: Ctx, text: string, maxW: number, maxLines: number, size: number, min: number, weight = 800): { lines: string[]; size: number } {
  for (let s = size; ; s -= 2) {
    c.font = font(s, weight);
    const words = text.split(/\s+/).filter(Boolean);
    const lines: string[] = [];
    let cur = '';
    for (const w of words) {
      const next = cur ? `${cur} ${w}` : w;
      if (c.measureText(next).width <= maxW || !cur) cur = next;
      else {
        lines.push(cur);
        cur = w;
      }
    }
    if (cur) lines.push(cur);
    const fits = lines.length <= maxLines && lines.every((l) => c.measureText(l).width <= maxW);
    if (fits || s <= min) return { lines: lines.slice(0, Math.max(maxLines, 1)), size: s };
  }
}

/** Centred lines of text with an optional outline. */
export function textBlock(c: Ctx, lines: string[], size: number, x: number, y: number, fill: string, outline?: string, weight = 800) {
  c.font = font(size, weight);
  const anim = activeTextAnim();
  if (animatesText(anim)) {
    animatedLines(c, anim!, lines, size, x, y, fill, outline, activeSince());
    return;
  }
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const lh = size * 1.12;
  const top = y - ((lines.length - 1) * lh) / 2;
  lines.forEach((l, i) => {
    if (outline) {
      c.lineWidth = size * 0.16;
      c.strokeStyle = outline;
      c.lineJoin = 'round';
      c.strokeText(l, x, top + i * lh);
    }
    c.fillStyle = fill;
    c.fillText(l, x, top + i * lh);
  });
}

/** A rounded box with a darker "3D" edge under it (or the look's box style). */
export function chunkyBox(c: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string, edge = 'rgba(0,0,0,0.22)', depth = 10) {
  const style = boxStyle(activeBoxId());
  if (style && style.id !== 'chunky') {
    style.draw(c, x, y, w, h, { fill, r, depth, edge });
    return;
  }
  rr(c, x, y + depth, w, h, r);
  c.fillStyle = edge;
  c.fill();
  rr(c, x, y, w, h, r);
  c.fillStyle = fill;
  c.fill();
}

export function withScale(c: Ctx, cx: number, cy: number, s: number, f: () => void) {
  if (s <= 0.001) return;
  c.save();
  c.translate(cx, cy);
  c.scale(s, s);
  c.translate(-cx, -cy);
  f();
  c.restore();
}

export function tick(c: Ctx, x: number, y: number, r: number) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fillStyle = '#ffffff';
  c.fill();
  c.lineWidth = r * 0.12;
  c.strokeStyle = RIGHT;
  c.stroke();
  c.beginPath();
  c.moveTo(x - r * 0.45, y + r * 0.02);
  c.lineTo(x - r * 0.12, y + r * 0.35);
  c.lineTo(x + r * 0.5, y - r * 0.35);
  c.lineWidth = r * 0.24;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.strokeStyle = RIGHT;
  c.stroke();
}

export function cross(c: Ctx, x: number, y: number, r: number) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fillStyle = WRONG;
  c.fill();
  c.lineWidth = r * 0.12;
  c.strokeStyle = '#ffffff';
  c.stroke();
  c.beginPath();
  const d = r * 0.38;
  c.moveTo(x - d, y - d);
  c.lineTo(x + d, y + d);
  c.moveTo(x + d, y - d);
  c.lineTo(x - d, y + d);
  c.lineWidth = r * 0.22;
  c.lineCap = 'round';
  c.strokeStyle = '#ffffff';
  c.stroke();
}

export function coverImage(c: Ctx, img: Img, x: number, y: number, w: number, h: number) {
  const k = Math.max(w / img.width, h / img.height);
  const iw = img.width * k;
  const ih = img.height * k;
  c.drawImage(img, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
}

// ------------------------------------------------------------- background

/** The look's background, when it picks one ('picture' = the video's picture). */
export function lookBackground(c: Ctx, p: QuizProject, a: Assets, t: number): boolean {
  const bg = activeLook().bg;
  if (!bg || !bg.kind || bg.kind === 'auto') return false;
  if (bg.kind === 'picture') {
    const img = p.background ? a.images.get(p.background) : undefined;
    if (!img) return false;
    const z = 1.04 + Math.sin(t * 0.15) * 0.03;
    withScale(c, W / 2, H / 2, z, () => coverImage(c, img, 0, 0, W, H));
    c.fillStyle = 'rgba(0,0,0,0.12)';
    c.fillRect(0, 0, W, H);
    return true;
  }
  const style = backgroundStyle(bg.kind);
  if (!style) return false;
  c.save();
  style.draw(c, t, bg.colours ?? style.colours);
  c.restore();
  return true;
}

/** A game's own background, unless the look picks another one. */
export function themedBackground(c: Ctx, p: QuizProject, a: Assets, t: number, own: () => void) {
  if (!lookBackground(c, p, a, t)) own();
}

export function background(c: Ctx, p: QuizProject, a: Assets, t: number, colours: [string, string] = p.colours) {
  if (lookBackground(c, p, a, t)) return;
  const img = p.background ? a.images.get(p.background) : undefined;
  if (img) {
    // Slow zoom so the background is never quite still.
    const z = 1.04 + Math.sin(t * 0.15) * 0.03;
    withScale(c, W / 2, H / 2, z, () => coverImage(c, img, 0, 0, W, H));
    c.fillStyle = 'rgba(0,0,0,0.12)';
    c.fillRect(0, 0, W, H);
    return;
  }
  const g = c.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, colours[0]);
  g.addColorStop(1, colours[1]);
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  // Soft bubbles floating up, and a few twinkling stars.
  const r = rand(7);
  for (let i = 0; i < 16; i++) {
    const x = r() * W;
    const size = 30 + r() * 110;
    const speed = 18 + r() * 40;
    const y = H + size - ((r() * (H + size * 2) + t * speed) % (H + size * 2));
    c.beginPath();
    c.arc(x + Math.sin(t * 0.6 + i) * 20, y, size, 0, Math.PI * 2);
    c.fillStyle = 'rgba(255,255,255,0.08)';
    c.fill();
  }
  for (let i = 0; i < 10; i++) {
    const x = r() * W;
    const y = r() * H;
    const tw = 0.5 + 0.5 * Math.sin(t * 2.2 + i * 1.7);
    c.globalAlpha = 0.25 + tw * 0.45;
    star(c, x, y, 8 + tw * 6, '#ffffff', '#ffffff', 0);
    c.globalAlpha = 1;
  }
}

