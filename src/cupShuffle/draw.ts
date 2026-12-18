/**
 * Draws one frame of a Cup Shuffle video on a 2D canvas, in 1080 × 1920
 * design units (the caller scales the canvas for 720p, 1080p or 4K).
 * Cups and hidden things are drawn in code, or are your own pictures.
 */
import { isTall, setPage } from '@/quiz/draw/kit';
import { backgroundStyle } from '@/quiz/look/backgrounds';
import { clamp01, ease, frameAt, H, W, type Plan } from './plan';
import type { CupShape, ItemShape } from './recipe';

/** A picture you picked: a still (PNG, JPG, WebP, SVG) or the frames of a GIF. */
export interface Pic {
  w: number;
  h: number;
  /** The picture to show at time t (GIFs play, stills ignore t). */
  frame: (t: number) => CanvasImageSource;
}

export interface Pictures {
  cup?: Pic | null;
  target1?: Pic | null;
  target2?: Pic | null;
  background?: Pic | null;
}

type Ctx = CanvasRenderingContext2D;

export const FONT = '"Poppins", "Arial Black", "Segoe UI", sans-serif';

// ------------------------------------------------------------------ colours

function rgb(hex: string): [number, number, number] {
  let h = hex.replace('#', '');
  if (h.length === 3 || h.length === 4) h = h.slice(0, 3).replace(/./g, (c) => c + c);
  const n = parseInt(h.slice(0, 6), 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
/** Mixes a colour toward white (k > 0) or black (k < 0). */
export function shade(hex: string, k: number, alpha = 1): string {
  const [r, g, b] = rgb(hex);
  const to = k > 0 ? 255 : 0;
  const m = Math.abs(k);
  const f = (v: number) => Math.round(v + (to - v) * m);
  return `rgba(${f(r)},${f(g)},${f(b)},${alpha})`;
}

// ------------------------------------------------------------------ text

function fitFont(ctx: Ctx, text: string, weight: number, size: number, maxW: number) {
  let s = size;
  ctx.font = `${weight} ${s}px ${FONT}`;
  while (s > 18 && ctx.measureText(text).width > maxW) {
    s -= 2;
    ctx.font = `${weight} ${s}px ${FONT}`;
  }
  return s;
}

/** Text with *accent* and ^accent2^ words, centred at (x, y). */
function richText(ctx: Ctx, text: string, x: number, y: number, size: number, maxW: number, base: string, accent: string, accent2: string) {
  const parts = text.split(/(\*[^*]+\*|\^[^^]+\^)/).filter(Boolean);
  const plain = parts.map((p) => p.replace(/^[*^]|[*^]$/g, '')).join('');
  const s = fitFont(ctx, plain, 700, size, maxW);
  ctx.font = `700 ${s}px ${FONT}`;
  let cx = x - ctx.measureText(plain).width / 2;
  ctx.textAlign = 'left';
  for (const p of parts) {
    const isA = p.startsWith('*') && p.endsWith('*') && p.length > 1;
    const isB = p.startsWith('^') && p.endsWith('^') && p.length > 1;
    const word = isA || isB ? p.slice(1, -1) : p;
    ctx.fillStyle = isA ? accent : isB ? accent2 : base;
    ctx.fillText(word, cx, y);
    cx += ctx.measureText(word).width;
  }
  ctx.textAlign = 'center';
}

function spaced(ctx: Ctx, text: string, x: number, y: number, gap: number) {
  // Letter spacing by hand (works on every canvas).
  const chars = [...text];
  const widths = chars.map((c) => ctx.measureText(c).width);
  const total = widths.reduce((a, b) => a + b, 0) + gap * (chars.length - 1);
  let cx = x - total / 2;
  ctx.textAlign = 'left';
  chars.forEach((c, i) => {
    ctx.fillText(c, cx, y);
    cx += widths[i] + gap;
  });
  ctx.textAlign = 'center';
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/** Fits a picture inside a box (keeps its shape), standing on the box's bottom middle. */
function drawFit(ctx: Ctx, pic: Pic, t: number, cx: number, bottom: number, bw: number, bh: number) {
  const k = Math.min(bw / pic.w, bh / pic.h);
  const w = pic.w * k;
  const h = pic.h * k;
  ctx.drawImage(pic.frame(t), cx - w / 2, bottom - h, w, h);
}

// ------------------------------------------------------------------ background

function background(ctx: Ctx, plan: Plan, pics: Pictures, t: number) {
  const b = plan.recipe.background;
  const style = backgroundStyle(b.style);
  if (b.picture && pics.background) {
    // Your picture or GIF fills the screen, darkened a little so the cups stand out.
    const p = pics.background;
    const k = Math.max(W / p.w, H / p.h);
    ctx.fillStyle = b.bottom;
    ctx.fillRect(0, 0, W, H);
    ctx.drawImage(p.frame(t), (W - p.w * k) / 2, (H - p.h * k) / 2, p.w * k, p.h * k);
    ctx.fillStyle = `rgba(0,0,0,${b.dim})`;
    ctx.fillRect(0, 0, W, H);
  } else if (style) {
    // A background from the quiz studio's library, drawn on the tall (9:16) page.
    const wasTall = isTall();
    setPage(true);
    ctx.save();
    style.draw(ctx, t, [b.top, b.bottom]);
    ctx.restore();
    setPage(wasTall);
  } else {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, b.top);
    g.addColorStop(1, b.bottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
  if (!style || b.picture) {
    const c = plan.grid.center;
    const glow = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, 760);
    glow.addColorStop(0, shade(b.glow, 0, 0.55));
    glow.addColorStop(1, shade(b.glow, 0, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);
  }
  const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.75);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, W, H);
}

// ------------------------------------------------------------------ cups

/** Draws a cup standing at (x, base), w wide and h tall. */
export function drawCup(ctx: Ctx, shape: CupShape, color: string, x: number, base: number, w: number, h: number, pic: Pic | null | undefined, t: number) {
  if (shape === 'picture') {
    if (pic) drawFit(ctx, pic, t, x, base, w * 1.15, h * 1.15);
    else drawCup(ctx, 'cup', color, x, base, w, h, null, t);
    return;
  }
  const side = (x0: number, x1: number, y0: number, y1: number) => {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, shade(color, -0.55));
    g.addColorStop(0.22, shade(color, 0.28));
    g.addColorStop(0.42, shade(color, 0.05));
    g.addColorStop(0.78, shade(color, -0.32));
    g.addColorStop(1, shade(color, -0.62));
    return g;
  };
  if (shape === 'cup') {
    const top = base - h;
    const tw = w * 0.31;
    const rimH = w * 0.13;
    const topH = w * 0.09;
    ctx.beginPath();
    ctx.moveTo(x - tw, top + topH * 0.2);
    ctx.lineTo(x - w * 0.5, base - rimH * 0.2);
    ctx.ellipse(x, base - rimH * 0.2, w * 0.5, rimH, 0, Math.PI, 0, true);
    ctx.lineTo(x + tw, top + topH * 0.2);
    ctx.closePath();
    ctx.fillStyle = side(x - w / 2, x + w / 2, 0, 0);
    ctx.fill();
    // Ribs near the top, like a real cup.
    ctx.strokeStyle = shade(color, -0.45, 0.55);
    ctx.lineWidth = Math.max(1.5, w * 0.012);
    for (const k of [0.12, 0.2]) {
      const yy = top + h * k;
      const half = tw + (w * 0.5 - tw) * k;
      ctx.beginPath();
      ctx.ellipse(x, yy, half, topH * (1 + k), 0, 0, Math.PI);
      ctx.stroke();
    }
    // The lip at the bottom.
    ctx.beginPath();
    ctx.ellipse(x, base - rimH * 0.2, w * 0.5, rimH, 0, 0, Math.PI);
    ctx.lineWidth = Math.max(2, w * 0.035);
    ctx.strokeStyle = shade(color, 0.35, 0.9);
    ctx.stroke();
    // A soft shine down the side.
    const shine = ctx.createLinearGradient(x - w * 0.3, 0, x - w * 0.1, 0);
    shine.addColorStop(0, 'rgba(255,255,255,0)');
    shine.addColorStop(0.5, 'rgba(255,255,255,0.28)');
    shine.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = shine;
    ctx.beginPath();
    ctx.moveTo(x - tw * 0.7, top + topH);
    ctx.lineTo(x - tw * 0.25, top + topH);
    ctx.lineTo(x - w * 0.2, base - rimH);
    ctx.lineTo(x - w * 0.38, base - rimH);
    ctx.closePath();
    ctx.fill();
    // The round top (the cup's bottom, facing up).
    const tg = ctx.createRadialGradient(x - tw * 0.3, top - topH * 0.3, 1, x, top, tw);
    tg.addColorStop(0, '#ffffff');
    tg.addColorStop(0.7, shade(color, 0.75));
    tg.addColorStop(1, shade(color, 0.35));
    ctx.fillStyle = tg;
    ctx.beginPath();
    ctx.ellipse(x, top + topH * 0.2, tw, topH, 0, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  if (shape === 'box') {
    const bw = w * 0.92;
    const bh = h * 0.78;
    const depth = w * 0.14;
    const left = x - bw / 2;
    const top = base - bh;
    ctx.fillStyle = side(left, left + bw, 0, 0);
    roundRect(ctx, left, top, bw, bh, w * 0.05);
    ctx.fill();
    ctx.fillStyle = shade(color, 0.35);
    ctx.beginPath();
    ctx.moveTo(left, top + 2);
    ctx.lineTo(left + depth, top - depth * 0.8);
    ctx.lineTo(left + bw - depth, top - depth * 0.8);
    ctx.lineTo(left + bw, top + 2);
    ctx.closePath();
    ctx.fill();
    // Lid band and ribbon.
    ctx.fillStyle = shade(color, -0.35);
    ctx.fillRect(left, top + bh * 0.16, bw, bh * 0.07);
    ctx.fillStyle = shade(color, 0.55, 0.9);
    ctx.fillRect(x - bw * 0.06, top, bw * 0.12, bh);
    return;
  }
  if (shape === 'hat') {
    const brimH = w * 0.14;
    const cw = w * 0.62;
    const top = base - h * 0.95;
    ctx.fillStyle = shade(color, -0.4);
    ctx.beginPath();
    ctx.ellipse(x, base - brimH * 0.5, w * 0.52, brimH, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = side(x - cw / 2, x + cw / 2, 0, 0);
    ctx.fillRect(x - cw / 2, top, cw, base - brimH * 0.5 - top);
    ctx.beginPath();
    ctx.ellipse(x, base - brimH * 0.5, cw / 2, brimH * 0.55, 0, 0, Math.PI);
    ctx.fill();
    ctx.fillStyle = shade(color, 0.6, 0.85);
    ctx.fillRect(x - cw / 2, base - h * 0.34, cw, h * 0.1);
    ctx.fillStyle = shade(color, 0.2);
    ctx.beginPath();
    ctx.ellipse(x, top, cw / 2, brimH * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  if (shape === 'dome') {
    const plateH = w * 0.1;
    const dh = h * 0.8;
    const g = ctx.createRadialGradient(x - w * 0.18, base - dh * 0.75, 2, x, base - dh * 0.4, w * 0.62);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.35, shade(color, 0.3));
    g.addColorStop(1, shade(color, -0.5));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, base - plateH, w * 0.47, dh, 0, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = shade(color, 0.45);
    ctx.beginPath();
    ctx.ellipse(x, base - plateH * 0.6, w * 0.52, plateH, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = shade(color, 0.6);
    ctx.beginPath();
    ctx.arc(x, base - plateH - dh - w * 0.04, w * 0.07, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  // chest
  const cw = w * 0.95;
  const bodyH = h * 0.5;
  const lidH = h * 0.32;
  const left = x - cw / 2;
  const bodyTop = base - bodyH;
  ctx.fillStyle = side(left, left + cw, 0, 0);
  roundRect(ctx, left, bodyTop, cw, bodyH, w * 0.04);
  ctx.fill();
  ctx.fillStyle = shade(color, 0.12);
  ctx.beginPath();
  ctx.moveTo(left, bodyTop);
  ctx.bezierCurveTo(left, bodyTop - lidH * 1.25, left + cw, bodyTop - lidH * 1.25, left + cw, bodyTop);
  ctx.closePath();
  ctx.fill();
  const gold = '#e9b53c';
  ctx.fillStyle = gold;
  for (const k of [0.16, 0.84]) ctx.fillRect(left + cw * k - w * 0.035, bodyTop - lidH * 0.92, w * 0.07, bodyH + lidH * 0.92);
  ctx.fillRect(left, bodyTop - w * 0.02, cw, w * 0.04);
  roundRect(ctx, x - w * 0.08, bodyTop - w * 0.02, w * 0.16, w * 0.2, w * 0.03);
  ctx.fill();
  ctx.fillStyle = '#4a3410';
  ctx.beginPath();
  ctx.arc(x, bodyTop + w * 0.08, w * 0.025, 0, Math.PI * 2);
  ctx.fill();
}

/** Draws a hidden thing with its centre at (x, y), r is its radius. */
export function drawItem(ctx: Ctx, shape: ItemShape, color: string, x: number, y: number, r: number, pic: Pic | null | undefined, t: number, glow: number) {
  if (glow > 0) {
    const g = ctx.createRadialGradient(x, y, r * 0.3, x, y, r * 3.6);
    g.addColorStop(0, shade(color, 0.2, 0.75 * glow));
    g.addColorStop(1, shade(color, 0, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y + r * 0.4, r * 3.6, r * 2.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (shape === 'picture') {
    if (pic) drawFit(ctx, pic, t, x, y + r, r * 2.4, r * 2.4);
    else drawItem(ctx, 'ball', color, x, y, r, null, t, 0);
    return;
  }
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r * 1.1);
  g.addColorStop(0, shade(color, 0.85));
  g.addColorStop(0.45, color);
  g.addColorStop(1, shade(color, -0.45));
  ctx.fillStyle = g;
  ctx.beginPath();
  if (shape === 'ball') ctx.arc(x, y, r, 0, Math.PI * 2);
  else if (shape === 'coin') ctx.ellipse(x, y, r, r * 0.95, 0, 0, Math.PI * 2);
  else if (shape === 'star') {
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rr = i % 2 ? r * 0.48 : r * 1.2;
      ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath();
  } else if (shape === 'gem') {
    ctx.moveTo(x - r, y - r * 0.3);
    ctx.lineTo(x - r * 0.55, y - r * 0.85);
    ctx.lineTo(x + r * 0.55, y - r * 0.85);
    ctx.lineTo(x + r, y - r * 0.3);
    ctx.lineTo(x, y + r);
    ctx.closePath();
  } else {
    // heart
    ctx.moveTo(x, y + r * 0.95);
    ctx.bezierCurveTo(x - r * 1.5, y - r * 0.1, x - r * 0.75, y - r * 1.3, x, y - r * 0.45);
    ctx.bezierCurveTo(x + r * 0.75, y - r * 1.3, x + r * 1.5, y - r * 0.1, x, y + r * 0.95);
    ctx.closePath();
  }
  ctx.fill();
  if (shape === 'coin') {
    ctx.strokeStyle = shade(color, -0.35);
    ctx.lineWidth = r * 0.12;
    ctx.beginPath();
    ctx.ellipse(x, y, r * 0.7, r * 0.66, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (shape === 'gem') {
    ctx.strokeStyle = shade(color, 0.6, 0.7);
    ctx.lineWidth = r * 0.06;
    ctx.beginPath();
    ctx.moveTo(x - r, y - r * 0.3);
    ctx.lineTo(x + r, y - r * 0.3);
    ctx.moveTo(x - r * 0.3, y - r * 0.85);
    ctx.lineTo(x, y + r);
    ctx.lineTo(x + r * 0.3, y - r * 0.85);
    ctx.stroke();
  }
  // Little shine.
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.ellipse(x - r * 0.35, y - r * 0.4, r * 0.22, r * 0.14, -0.6, 0, Math.PI * 2);
  ctx.fill();
}

// ------------------------------------------------------------------ the frame

/** 0 → 1 with a little overshoot (things pop in). */
const popIn = (t: number, at: number, len = 0.35) => {
  const u = clamp01((t - at) / len);
  const c1 = 1.70158;
  return 1 + (c1 + 1) * (u - 1) ** 3 + c1 * (u - 1) ** 2;
};

function header(ctx: Ctx, plan: Plan, t: number) {
  const r = plan.recipe;
  const k = ease(t / 0.5);
  ctx.save();
  ctx.globalAlpha = k;
  ctx.translate(0, (1 - k) * -40);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  if (r.handle) {
    ctx.font = `600 28px ${FONT}`;
    ctx.fillStyle = shade(r.colors.text, 0, 0.55);
    ctx.fillText(r.handle, W / 2, 150);
  }
  if (r.badge) {
    ctx.font = `800 30px ${FONT}`;
    const bw = ctx.measureText(r.badge).width + 44;
    ctx.fillStyle = r.colors.badge;
    roundRect(ctx, W / 2 - bw / 2, 212, bw, 52, 14);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(r.badge, W / 2, 249);
  }
  const size = fitFont(ctx, r.title, 900, 92, 960);
  ctx.font = `900 ${size}px ${FONT}`;
  ctx.fillStyle = r.colors.text;
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 18;
  ctx.fillText(r.title, W / 2, 355);
  ctx.shadowBlur = 0;
  richText(ctx, r.subtitle, W / 2, 412, 36, 940, r.colors.text, r.colors.accent, r.colors.accent2);
  ctx.restore();
}

function bottomText(ctx: Ctx, plan: Plan, t: number) {
  const r = plan.recipe;
  const T = plan.t;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const y0 = 1520;
  if (t >= T.ready && t < T.guess) {
    // "STAY FOCUSED", the seconds left and a shrinking bar.
    const left = Math.max(0, T.shuffleEnd - Math.max(t, T.shuffle));
    const total = T.shuffleEnd - T.shuffle;
    ctx.globalAlpha = ease((t - T.ready) / 0.3);
    ctx.font = `700 26px ${FONT}`;
    ctx.fillStyle = shade(r.colors.text, 0, 0.75);
    if (r.texts.focus) spaced(ctx, r.texts.focus, W / 2, y0, 6);
    ctx.font = `800 70px ${FONT}`;
    ctx.fillStyle = r.colors.text;
    ctx.fillText(`${Math.ceil(left)}s`, W / 2, y0 + 82);
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    roundRect(ctx, W / 2 - 200, y0 + 108, 400, 10, 5);
    ctx.fill();
    ctx.fillStyle = r.colors.accent;
    roundRect(ctx, W / 2 - 200, y0 + 108, 400 * (total > 0 ? left / total : 0), 10, 5);
    ctx.fill();
  } else if (t >= T.guess && t < T.answer) {
    const left = T.answer - t;
    const k = popIn(t, T.guess);
    ctx.translate(W / 2, y0 + 10);
    ctx.scale(k, k);
    const size = fitFont(ctx, r.texts.guess, 900, 64, 940);
    ctx.font = `900 ${size}px ${FONT}`;
    ctx.fillStyle = r.colors.accent;
    ctx.fillText(r.texts.guess, 0, 0);
    // Ring timer.
    const cy = 110;
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.arc(0, cy, 54, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = r.colors.accent;
    ctx.beginPath();
    ctx.arc(0, cy, 54, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (left / r.guessSeconds));
    ctx.stroke();
    ctx.font = `800 54px ${FONT}`;
    ctx.fillStyle = r.colors.text;
    ctx.textBaseline = 'middle';
    ctx.fillText(String(Math.ceil(left)), 0, cy + 3);
  } else if (t >= T.answer + 0.45 && t < T.outro) {
    const k = popIn(t, T.answer + 0.45);
    ctx.translate(W / 2, y0 + 30);
    ctx.scale(k, k);
    const size = fitFont(ctx, r.texts.answer, 900, 76, 940);
    ctx.font = `900 ${size}px ${FONT}`;
    ctx.fillStyle = r.colors.accent;
    ctx.shadowColor = shade(r.colors.accent, 0, 0.7);
    ctx.shadowBlur = 30;
    ctx.fillText(r.texts.answer, 0, 0);
  } else if (t >= T.outro) {
    ctx.globalAlpha = ease((t - T.outro) / 0.4);
    const words = r.texts.outro.split(' ');
    const lines: string[] = [];
    ctx.font = `800 54px ${FONT}`;
    let line = '';
    for (const w of words) {
      const next = line ? `${line} ${w}` : w;
      if (ctx.measureText(next).width > 900 && line) {
        lines.push(line);
        line = w;
      } else line = next;
    }
    if (line) lines.push(line);
    ctx.fillStyle = r.colors.text;
    lines.slice(0, 3).forEach((l, i) => ctx.fillText(l, W / 2, y0 + i * 66));
  }
  ctx.restore();
}

function bigCountdown(ctx: Ctx, plan: Plan, t: number) {
  const T = plan.t;
  if (!plan.recipe.twists.countdown || t < T.ready || t >= T.shuffle) return;
  const i = Math.floor((t - T.ready) / 0.5);
  if (i > 2) return;
  const u = (t - T.ready - i * 0.5) / 0.5;
  ctx.save();
  ctx.translate(plan.grid.center.x, plan.grid.center.y);
  const k = 0.6 + 0.6 * ease(u * 2);
  ctx.scale(k, k);
  ctx.globalAlpha = u < 0.75 ? 1 : 1 - (u - 0.75) / 0.25;
  ctx.font = `900 260px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 16;
  ctx.strokeStyle = 'rgba(0,0,0,0.6)';
  ctx.strokeText(String(3 - i), 0, 0);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(String(3 - i), 0, 0);
  ctx.restore();
}

function banners(ctx: Ctx, plan: Plan, t: number) {
  for (const b of plan.banners) {
    const u = (t - b.at) / 1.0;
    if (u < 0 || u > 1) continue;
    ctx.save();
    ctx.translate(W / 2, plan.grid.center.y);
    ctx.rotate(-0.06);
    const k = popIn(t, b.at, 0.3);
    ctx.scale(k, k);
    ctx.globalAlpha = u > 0.75 ? 1 - (u - 0.75) / 0.25 : 1;
    const size = fitFont(ctx, b.text, 900, 120, 900);
    ctx.font = `900 ${size}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 14;
    ctx.strokeStyle = '#000000';
    ctx.strokeText(b.text, 0, 0);
    ctx.fillStyle = plan.recipe.colors.badge;
    ctx.fillText(b.text, 0, 0);
    ctx.restore();
  }
}

/** Draws the whole frame at time t. The canvas must already be scaled to 1080 × 1920 units. */
export function drawCupFrame(ctx: Ctx, plan: Plan, t: number, pics: Pictures = {}) {
  const r = plan.recipe;
  const g = plan.grid;
  const f = frameAt(plan, t);
  background(ctx, plan, pics, t);
  const showNumbers = r.twists.numbers && (f.phase === 'guess' || f.phase === 'answer' || f.phase === 'outro');
  const answerOn = t >= plan.t.answer + 0.45;
  const order = f.poses.map((_, i) => i).sort((a, b) => f.poses[a].z - f.poses[b].z);
  for (const cup of order) {
    const p = f.poses[cup];
    const w = g.cupW * p.scale;
    const h = g.cupH * p.scale;
    const ti = plan.targets.indexOf(cup);
    ctx.save();
    if (answerOn && ti < 0) ctx.globalAlpha = 0.45;
    // Shadow on the table.
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + w * 0.02, w * 0.55, w * 0.12, 0, 0, Math.PI * 2);
    ctx.fill();
    if (ti >= 0 && p.lift > 0.01) {
      const tg = r.targets[ti] ?? r.targets[0];
      const ir = w * 0.19;
      ctx.globalAlpha = clamp01(p.lift * 2.5);
      drawItem(ctx, tg.shape, tg.color, p.x, p.y - ir * 1.05, ir, ti === 0 ? pics.target1 : pics.target2, t, 1);
      ctx.globalAlpha = answerOn && ti < 0 ? 0.45 : 1;
    }
    const up = p.lift * h * 0.95;
    drawCup(ctx, r.cup.shape, r.cup.color, p.x, p.y - up, w, h, pics.cup, t);
    if (showNumbers) {
      const slot = f.slots[cup];
      const br = Math.max(20, w * 0.17);
      const by = p.y - up - h * 0.42;
      const hit = answerOn && ti >= 0;
      ctx.fillStyle = hit ? r.colors.accent : 'rgba(255,255,255,0.92)';
      ctx.beginPath();
      ctx.arc(p.x, by, br, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#111111';
      ctx.font = `800 ${Math.round(br * 1.15)}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(slot + 1), p.x, by + br * 0.06);
    }
    ctx.restore();
  }
  if (f.dark > 0) {
    ctx.fillStyle = `rgba(0,0,0,${0.97 * f.dark})`;
    ctx.fillRect(0, 0, W, H);
  }
  header(ctx, plan, t);
  bigCountdown(ctx, plan, t);
  banners(ctx, plan, t);
  bottomText(ctx, plan, t);
}
