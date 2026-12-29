/**
 * Draws one frame of a Memory Flash Reel on a 2D canvas, in 1080 × 1920
 * design units (the caller scales the canvas for 720p, 1080p or 4K).
 * Things are emojis or letters, shapes drawn in code, or your own pictures.
 * Each thing is drawn once into a small picture (a sprite) and then stamped
 * into its box, so a 4K export stays quick.
 */
import { isTall, setPage } from '@/quiz/draw/kit';
import { backgroundStyle } from '@/quiz/look/backgrounds';
import { FONT, shade, type Pic } from '@/cupShuffle/draw';
import { cellName, clamp01, ease, H, LABEL_ROOM, phaseOf, roundAt, rowName, TIME, W, type Plan, type RoundPlan, type Thing } from './plan';
import type { ShapeName } from './recipe';

export { FONT };

/** Your pictures (used by rounds filled with "My pictures") and the background. */
export interface Pictures {
  list: (Pic | null | undefined)[];
  background?: Pic | null;
}

type Ctx = CanvasRenderingContext2D;
type AnyCanvas = HTMLCanvasElement | OffscreenCanvas;

const EMOJI_FONT = FONT.replace(/sans-serif$/, '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif');

// ------------------------------------------------------------------ small canvases

let makeCanvas = (w: number, h: number): AnyCanvas => {
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }
  return new OffscreenCanvas(w, h);
};
/** For tools that draw outside a browser (the sample renderer). */
export function setCanvasMaker(f: (w: number, h: number) => AnyCanvas) {
  makeCanvas = f;
  sprites.clear();
}

// ------------------------------------------------------------------ colours and text

function rgb(hex: string): [number, number, number] {
  let h = hex.replace('#', '');
  if (h.length === 3 || h.length === 4) h = h.slice(0, 3).replace(/./g, (c) => c + c);
  const n = parseInt(h.slice(0, 6), 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
/** a → b by k (0..1). */
export function mixColor(a: string, b: string, k: number): string {
  const x = rgb(a);
  const y = rgb(b);
  const f = (i: number) => Math.round(x[i] + (y[i] - x[i]) * k);
  return `rgb(${f(0)},${f(1)},${f(2)})`;
}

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

function wrap(ctx: Ctx, text: string, maxW: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const w of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${w}` : w;
    if (ctx.measureText(next).width > maxW && line) {
      lines.push(line);
      line = w;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/** 0 → 1 with a little overshoot (things pop in). */
const popIn = (t: number, at: number, len = 0.35) => {
  const u = clamp01((t - at) / len);
  const c1 = 1.70158;
  return 1 + (c1 + 1) * (u - 1) ** 3 + c1 * (u - 1) ** 2;
};

// ------------------------------------------------------------------ shapes and things

/** A shape drawn in code, centred at (x, y), fitting a box of size s. */
export function drawShape(ctx: Ctx, shape: ShapeName, color: string, x: number, y: number, s: number) {
  const r = s * 0.42;
  ctx.save();
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.45, r * 0.1, x, y, r * 1.25);
  g.addColorStop(0, mixColor(color, '#ffffff', 0.55));
  g.addColorStop(0.5, color);
  g.addColorStop(1, mixColor(color, '#000000', 0.35));
  ctx.fillStyle = g;
  ctx.strokeStyle = mixColor(color, '#000000', 0.5);
  ctx.lineWidth = Math.max(1, s * 0.03);
  ctx.lineJoin = 'round';
  ctx.beginPath();
  const poly = (n: number, rot: number, rr = r) => {
    for (let i = 0; i < n; i++) {
      const a = rot + (i * Math.PI * 2) / n;
      ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath();
  };
  switch (shape) {
    case 'circle':
      ctx.arc(x, y, r, 0, Math.PI * 2);
      break;
    case 'square':
      roundRect(ctx, x - r * 0.88, y - r * 0.88, r * 1.76, r * 1.76, r * 0.25);
      break;
    case 'triangle':
      poly(3, -Math.PI / 2, r * 1.05);
      break;
    case 'star':
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const rr = i % 2 ? r * 0.45 : r * 1.05;
        ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr + r * 0.06);
      }
      ctx.closePath();
      break;
    case 'heart':
      ctx.moveTo(x, y + r * 0.95);
      ctx.bezierCurveTo(x - r * 1.45, y - r * 0.05, x - r * 0.75, y - r * 1.25, x, y - r * 0.42);
      ctx.bezierCurveTo(x + r * 0.75, y - r * 1.25, x + r * 1.45, y - r * 0.05, x, y + r * 0.95);
      ctx.closePath();
      break;
    case 'diamond':
      poly(4, -Math.PI / 2, r * 1.05);
      break;
    case 'hexagon':
      poly(6, 0, r);
      break;
    case 'arrow':
      ctx.moveTo(x - r, y - r * 0.28);
      ctx.lineTo(x + r * 0.15, y - r * 0.28);
      ctx.lineTo(x + r * 0.15, y - r * 0.72);
      ctx.lineTo(x + r, y);
      ctx.lineTo(x + r * 0.15, y + r * 0.72);
      ctx.lineTo(x + r * 0.15, y + r * 0.28);
      ctx.lineTo(x - r, y + r * 0.28);
      ctx.closePath();
      break;
    case 'drop':
      ctx.moveTo(x, y - r * 1.05);
      ctx.bezierCurveTo(x + r * 0.35, y - r * 0.45, x + r * 0.85, y, x + r * 0.78, y + r * 0.38);
      ctx.arc(x, y + r * 0.38, r * 0.78, 0, Math.PI);
      ctx.bezierCurveTo(x - r * 0.85, y, x - r * 0.35, y - r * 0.45, x, y - r * 1.05);
      ctx.closePath();
      break;
    case 'moon':
      ctx.arc(x, y, r, Math.PI * 0.35, Math.PI * 1.65);
      ctx.arc(x + r * 0.45, y, r * 0.78, Math.PI * 1.45, Math.PI * 0.55, true);
      ctx.closePath();
      break;
  }
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.ellipse(x - r * 0.35, y - r * 0.42, r * 0.2, r * 0.12, -0.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** One thing (emoji, letter, shape or picture) centred at (x, y), fitting a box of size s. */
export function drawThing(ctx: Ctx, th: Thing, x: number, y: number, s: number, pics: Pictures, t: number) {
  if (th.kind === 'picture') {
    const pic = pics.list[th.pic];
    if (pic) {
      const k = Math.min((s * 0.92) / pic.w, (s * 0.92) / pic.h);
      ctx.drawImage(pic.frame(t), x - (pic.w * k) / 2, y - (pic.h * k) / 2, pic.w * k, pic.h * k);
      return;
    }
    // No picture yet: a numbered grey circle so the round still plays.
    drawShape(ctx, 'circle', '#9aa0b0', x, y, s);
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${s * 0.42}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(th.pic + 1), x, y);
    return;
  }
  if (th.kind === 'shape') {
    drawShape(ctx, th.shape, th.color, x, y, s);
    return;
  }
  const text = th.text || '?';
  let size = s * 0.78;
  ctx.font = `800 ${size}px ${EMOJI_FONT}`;
  const w0 = ctx.measureText(text).width;
  if (w0 > s * 0.92) {
    size *= (s * 0.92) / w0;
    ctx.font = `800 ${size}px ${EMOJI_FONT}`;
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const m = ctx.measureText(text);
  const up = m.actualBoundingBoxAscent ?? size * 0.7;
  const down = m.actualBoundingBoxDescent ?? size * 0.1;
  ctx.fillStyle = th.color;
  ctx.fillText(text, x, y + (up - down) / 2);
}

// ------------------------------------------------------------------ sprites

interface Sprite {
  canvas: AnyCanvas;
  src: unknown;
}
const sprites = new Map<string, Sprite>();

function sprite(th: Thing, px: number, pics: Pictures, t: number): AnyCanvas {
  const pic = th.kind === 'picture' ? pics.list[th.pic] : null;
  const src = pic ? pic.frame(t) : null;
  const key = `${px}|${th.kind}|${th.text}|${th.shape}|${th.color}|${th.pic}|${pic ? 1 : 0}`;
  const hit = sprites.get(key);
  if (hit && hit.src === src) return hit.canvas;
  if (sprites.size > 160) sprites.clear();
  const canvas = hit?.canvas ?? makeCanvas(px, px);
  const c = canvas.getContext('2d') as Ctx;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, px, px);
  drawThing(c, th, px / 2, px / 2, px, pics, t);
  sprites.set(key, { canvas, src });
  return canvas;
}

// ------------------------------------------------------------------ background

function background(ctx: Ctx, plan: Plan, pics: Pictures, t: number) {
  const b = plan.recipe.background;
  const style = backgroundStyle(b.style);
  if (b.picture && pics.background) {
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
    const glow = ctx.createRadialGradient(W / 2, 960, 0, W / 2, 960, 800);
    glow.addColorStop(0, shade(b.glow, 0, 0.5));
    glow.addColorStop(1, shade(b.glow, 0, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);
  }
}

// ------------------------------------------------------------------ title, dots, intro, round card, ending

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
    ctx.fillStyle = shade(r.colors.text, 0, 0.6);
    ctx.fillText(r.handle, W / 2, 150);
  }
  if (r.badge) {
    ctx.font = `800 30px ${FONT}`;
    const bw = ctx.measureText(r.badge).width + 44;
    ctx.fillStyle = r.colors.badge;
    roundRect(ctx, W / 2 - bw / 2, 205, bw, 52, 14);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(r.badge, W / 2, 242);
  }
  const size = fitFont(ctx, r.title, 900, 88, 980);
  ctx.font = `900 ${size}px ${FONT}`;
  ctx.fillStyle = r.colors.text;
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 16;
  ctx.fillText(r.title, W / 2, 340);
  ctx.shadowBlur = 0;
  richText(ctx, r.subtitle, W / 2, 395, 34, 960, r.colors.text, r.colors.accent, r.colors.accent2);
  ctx.restore();
}

/** A dot for each round: done, now, still to come. */
function dots(ctx: Ctx, plan: Plan, t: number) {
  const n = plan.rounds.length;
  if (n < 2) return;
  const r = plan.recipe;
  const gap = 34;
  ctx.save();
  ctx.globalAlpha = ease((t - 0.3) / 0.5);
  plan.rounds.forEach((rp, i) => {
    const x = W / 2 + (i - (n - 1) / 2) * gap;
    const y = 440;
    const done = t >= rp.reveal;
    const now = t >= rp.start && t < rp.end;
    ctx.beginPath();
    ctx.arc(x, y, now ? 11 : 8, 0, Math.PI * 2);
    ctx.fillStyle = done ? r.colors.accent : shade(r.colors.text, 0, 0.22);
    ctx.fill();
    if (now) {
      ctx.lineWidth = 3;
      ctx.strokeStyle = r.colors.text;
      ctx.stroke();
    }
  });
  ctx.restore();
}

function centreLines(ctx: Ctx, text: string, y: number, size: number, color: string, maxLines = 3) {
  ctx.font = `900 ${size}px ${FONT}`;
  const lines = wrap(ctx, text, 900).slice(0, maxLines);
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  lines.forEach((l, i) => ctx.fillText(l, W / 2, y + (i - (lines.length - 1) / 2) * size * 1.18));
}

function intro(ctx: Ctx, plan: Plan, t: number) {
  if (t >= TIME.intro) return;
  const r = plan.recipe;
  const out = clamp01((t - (TIME.intro - 0.35)) / 0.35);
  const k = popIn(t, 0.35, 0.45) * (1 - out);
  if (k <= 0) return;
  ctx.save();
  ctx.translate(W / 2, 960);
  ctx.scale(k, k);
  ctx.translate(-W / 2, -960);
  ctx.shadowColor = 'rgba(0,0,0,0.4)';
  ctx.shadowBlur = 20;
  centreLines(ctx, r.texts.intro.replace(/\{n\}/g, String(plan.rounds.length)), 960, 84, r.colors.accent);
  ctx.restore();
}

function roundCard(ctx: Ctx, plan: Plan, rp: RoundPlan, t: number) {
  const r = plan.recipe;
  const out = clamp01((t - (rp.gridIn - 0.05)) / 0.3);
  if (t < rp.start || out >= 1) return;
  const k = popIn(t, rp.start, 0.4) * (1 - ease(out));
  ctx.save();
  ctx.translate(W / 2, 960);
  ctx.scale(k, k);
  ctx.globalAlpha = 1 - out;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  roundRect(ctx, -330, -170, 660, rp.round.label ? 340 : 260, 40);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 120px ${FONT}`;
  ctx.fillStyle = r.colors.text;
  ctx.fillText(`${r.texts.round} ${rp.index + 1}`.trim(), 0, -60);
  ctx.font = `800 44px ${FONT}`;
  ctx.fillStyle = shade(r.colors.text, 0, 0.7);
  ctx.fillText(`${rp.index + 1} / ${plan.rounds.length}`, 0, 40);
  if (rp.round.label) {
    const s = fitFont(ctx, rp.round.label, 900, 54, 600);
    ctx.font = `900 ${s}px ${FONT}`;
    ctx.fillStyle = r.colors.accent;
    ctx.fillText(rp.round.label, 0, 118);
  }
  ctx.restore();
}

function outro(ctx: Ctx, plan: Plan, t: number) {
  if (t < plan.outro) return;
  const r = plan.recipe;
  const k = popIn(t, plan.outro + 0.05, 0.45);
  ctx.save();
  ctx.translate(W / 2, 960);
  ctx.scale(k, k);
  ctx.translate(-W / 2, -960);
  ctx.shadowColor = 'rgba(0,0,0,0.4)';
  ctx.shadowBlur = 20;
  centreLines(ctx, r.texts.outro, 960, 76, r.colors.text, 4);
  ctx.restore();
}

// ------------------------------------------------------------------ the grid

/** The back of a card: the card colour with a "?". */
function cardBack(ctx: Ctx, plan: Plan, box: number, glow: number) {
  const r = plan.recipe;
  // The glowing card turns toward the accent colour, so it stands out from the others.
  const c = glow > 0 ? mixColor(r.colors.card, r.colors.accent, 0.35 + 0.25 * glow) : r.colors.card;
  const g = ctx.createLinearGradient(0, -box / 2, 0, box / 2);
  g.addColorStop(0, mixColor(c, '#ffffff', 0.22));
  g.addColorStop(1, mixColor(c, '#000000', 0.25));
  if (glow > 0) {
    ctx.shadowColor = r.colors.accent;
    ctx.shadowBlur = 30 + 40 * glow;
  }
  ctx.fillStyle = g;
  roundRect(ctx, -box / 2, -box / 2, box, box, box * 0.2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.lineWidth = Math.max(2, box * (glow > 0 ? 0.07 : 0.04));
  ctx.strokeStyle = glow > 0 ? r.colors.accent : mixColor(c, '#ffffff', 0.4);
  roundRect(ctx, -box / 2 + box * 0.07, -box / 2 + box * 0.07, box * 0.86, box * 0.86, box * 0.15);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = `900 ${box * 0.5}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('?', 0, box * 0.03);
}

/**
 * How far each card is turned at time t: 0 = face up, 1 = face down.
 * Cards turn over when hiding starts and back just before the timer starts
 * (`which` rounds: they stay down, and the answer card turns up at the answer).
 */
export function flipOf(rp: RoundPlan, i: number, t: number, delay: number): number {
  if (rp.hide !== 'flip') return 0;
  const down = clamp01((t - rp.hideAt - delay) / TIME.flip);
  if (rp.round.change === 'which') {
    if (i === rp.answer.cells[0]) return down * (1 - ease((t - rp.reveal) / TIME.flip));
    return down;
  }
  const up = clamp01((t - (rp.find - TIME.flip - 0.08) - delay) / TIME.flip);
  return Math.min(down, 1 - up);
}

/** Which grid is showing: the first one until the change, then the changed one. */
function boardAt(rp: RoundPlan, t: number) {
  const swapAt = rp.hide === 'flip' ? rp.hideAt + TIME.flip + 0.1 : rp.hideAt + TIME.hide / 2;
  return t < swapAt ? rp.before : rp.after;
}

function grid(ctx: Ctx, plan: Plan, rp: RoundPlan, t: number, pics: Pictures) {
  const r = plan.recipe;
  if (t < rp.gridIn) return;
  const outAt = rp.reveal + TIME.reveal;
  const cell = rp.cell;
  const box = cell * 0.88;
  const s = cell * 0.74 * r.itemSize;
  const scaleNow = Math.abs(ctx.getTransform().a) || 1;
  const px = Math.max(8, Math.ceil((s * scaleNow * 1.25) / 8) * 8);
  const board = boardAt(rp, t);
  const cx0 = rp.cells[0].x;
  const cy0 = rp.cells[0].y;
  const mid = { x: (cx0 + rp.cells[rp.cells.length - 1].x) / 2, y: (cy0 + rp.cells[rp.cells.length - 1].y) / 2 };
  const far = Math.hypot(cx0 - mid.x, cy0 - mid.y) || 1;
  const revealK = ease((t - rp.reveal) / 0.35);
  const gone = clamp01((t - outAt) / TIME.gridOut);
  const answerCells = new Set(rp.answer.cells);
  const which = rp.round.change === 'which';

  // Row letters and column numbers.
  if (r.labels) {
    ctx.save();
    ctx.globalAlpha = clamp01((t - rp.gridIn) / 0.3) * (1 - gone) * 0.75;
    ctx.fillStyle = r.colors.text;
    const fs = Math.max(16, Math.min(32, cell * 0.3));
    ctx.font = `800 ${fs}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const top = cy0 - cell / 2 - LABEL_ROOM / 2;
    const left = cx0 - cell / 2 - LABEL_ROOM / 2;
    for (let c = 0; c < rp.cols; c++) ctx.fillText(String(c + 1), rp.cells[c].x, top);
    for (let row = 0; row < rp.rows; row++) ctx.fillText(rowName(row), left, rp.cells[row * rp.cols].y);
    ctx.restore();
  }

  // Moved: a faint copy where it was, and an arrow to where it is now.
  if (rp.round.change === 'moved' && t >= rp.reveal && gone < 1) {
    const from = rp.cells[rp.answer.from];
    const to = rp.cells[rp.answer.cells[0]];
    const th = rp.things[rp.before[rp.answer.from]!];
    ctx.save();
    ctx.globalAlpha = 0.35 * revealK * (1 - gone);
    ctx.drawImage(sprite(th, px, pics, t), from.x - s / 2, from.y - s / 2, s, s);
    ctx.restore();
    arrow(ctx, from, to, cell, r.colors.ring, ease((t - rp.reveal - 0.2) / 0.45) * (1 - gone), false);
  }

  rp.cells.forEach((p, i) => {
    const d = Math.hypot(p.x - mid.x, p.y - mid.y) / far;
    const inK = popIn(t, rp.gridIn + d * 0.3, 0.3);
    const outK = 1 - ease(clamp01((t - outAt - d * 0.15) / Math.max(0.05, TIME.gridOut - 0.15)));
    const k = Math.max(0, inK * outK);
    if (k <= 0.001) return;
    const flip = flipOf(rp, i, t, d * 0.08);
    const faceDown = flip > 0.5;
    const turn = Math.abs(Math.cos(flip * Math.PI));
    const thing = board[i];
    const isAnswer = answerCells.has(i);
    const row = Math.floor(i / rp.cols);
    const col = i % rp.cols;
    const phase = (row + col) * 0.55;
    const bob = r.wiggle && !faceDown ? Math.sin(t * 3 + phase) * cell * 0.022 : 0;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.globalAlpha = isAnswer ? 1 : 1 - 0.6 * revealK;
    ctx.scale(k * Math.max(0.02, turn), k);
    if (faceDown) {
      // The glowing card in a "What was here?" round.
      const glow = which && isAnswer && t >= rp.find - 0.1 ? 0.6 + 0.4 * Math.sin(t * 7) : 0;
      if (glow > 0) ctx.scale(1.06 + 0.06 * glow, 1.06 + 0.06 * glow);
      cardBack(ctx, plan, box, glow);
    } else {
      if (r.background.tiles) {
        ctx.fillStyle = shade(r.background.tileColor, 0, thing === null ? 0.35 : 0.9);
        roundRect(ctx, -box / 2, -box / 2, box, box, box * 0.2);
        ctx.fill();
      } else if (thing === null) {
        ctx.setLineDash([box * 0.08, box * 0.06]);
        ctx.lineWidth = Math.max(2, box * 0.025);
        ctx.strokeStyle = shade(r.colors.text, 0, 0.35);
        roundRect(ctx, -box / 2 + 4, -box / 2 + 4, box - 8, box - 8, box * 0.2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      let show = thing;
      let alpha = 1;
      let pulse = 1;
      // Missing: it comes back, see-through, in its box.
      if (rp.round.change === 'missing' && isAnswer && t >= rp.reveal) {
        show = rp.answer.thing;
        alpha = 0.85 * ease((t - rp.reveal - 0.1) / 0.35);
      }
      if (isAnswer && t >= rp.reveal) pulse = 1 + 0.25 * Math.sin(Math.PI * clamp01((t - rp.reveal) / 0.5)) + 0.06 * revealK;
      if (show !== null) {
        ctx.translate(0, bob);
        ctx.scale(pulse, pulse);
        ctx.globalAlpha *= alpha;
        ctx.drawImage(sprite(rp.things[show], px, pics, t), -s / 2, -s / 2, s, s);
      }
    }
    ctx.restore();
  });

  // Blackout: the grid goes dark for a moment while the change happens.
  if (rp.hide === 'blackout' && t >= rp.hideAt && t < rp.find) {
    const u = (t - rp.hideAt) / TIME.hide;
    const a = Math.min(clamp01(u / 0.2), clamp01((1 - u) / 0.2));
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(0,0,0,0.97)';
    ctx.fillRect(0, AREA_TOP, W, AREA_BOTTOM - AREA_TOP);
    ctx.font = `800 170px ${EMOJI_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🙈', W / 2, 960 + Math.sin(t * 9) * 6);
    ctx.restore();
  }

  // Circles round the answer, and a two-way arrow for a swap.
  if (t >= rp.reveal && gone < 1) {
    const draw = ease((t - rp.reveal) / 0.4);
    ctx.save();
    ctx.globalAlpha = 1 - gone;
    for (const i of rp.answer.cells) {
      const p = rp.cells[i];
      ctx.lineCap = 'round';
      ctx.shadowColor = r.colors.ring;
      ctx.shadowBlur = 24;
      ctx.strokeStyle = r.colors.ring;
      ctx.lineWidth = Math.max(7, cell * 0.07);
      ctx.beginPath();
      ctx.arc(p.x, p.y, (cell * 0.58 + 6) * (1 + 0.05 * Math.sin(t * 8)), -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * draw);
      ctx.stroke();
    }
    ctx.restore();
    if (rp.round.change === 'swap') arrow(ctx, rp.cells[rp.answer.cells[0]], rp.cells[rp.answer.cells[1]], cell, r.colors.ring, ease((t - rp.reveal - 0.2) / 0.45) * (1 - gone), true);
  }
}

const AREA_TOP = 465;
const AREA_BOTTOM = 1455;

/** A curved arrow from a to b (both ends for a swap), drawn up to `k` (0..1). */
function arrow(ctx: Ctx, a: { x: number; y: number }, b: { x: number; y: number }, cell: number, color: string, k: number, both: boolean) {
  if (k <= 0) return;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const pad = Math.min(cell * 0.62, len * 0.3);
  const ux = dx / len;
  const uy = dy / len;
  const s = { x: a.x + ux * pad, y: a.y + uy * pad };
  const e = { x: b.x - ux * pad, y: b.y - uy * pad };
  const bend = Math.min(160, len * 0.3);
  const c = { x: (s.x + e.x) / 2 - uy * bend, y: (s.y + e.y) / 2 + ux * bend };
  const at = (u: number) => ({ x: (1 - u) ** 2 * s.x + 2 * (1 - u) * u * c.x + u * u * e.x, y: (1 - u) ** 2 * s.y + 2 * (1 - u) * u * c.y + u * u * e.y });
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(6, cell * 0.06);
  ctx.lineCap = 'round';
  ctx.shadowColor = 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = 10;
  ctx.setLineDash([ctx.lineWidth * 2, ctx.lineWidth * 1.6]);
  ctx.beginPath();
  const steps = 30;
  for (let i = 0; i <= steps * k; i++) {
    const p = at(i / steps);
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
  ctx.stroke();
  ctx.setLineDash([]);
  const head = (tip: { x: number; y: number }, from: { x: number; y: number }) => {
    const ang = Math.atan2(tip.y - from.y, tip.x - from.x);
    const hs = Math.max(22, cell * 0.16);
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.lineTo(tip.x - Math.cos(ang - 0.45) * hs, tip.y - Math.sin(ang - 0.45) * hs);
    ctx.lineTo(tip.x - Math.cos(ang + 0.45) * hs, tip.y - Math.sin(ang + 0.45) * hs);
    ctx.closePath();
    ctx.fill();
  };
  if (k >= 1) {
    head(e, at(0.9));
    if (both) head(s, at(0.1));
  }
  ctx.restore();
}

// ------------------------------------------------------------------ bottom: memorize, question, timer, answer

function timerBar(ctx: Ctx, plan: Plan, y0: number, word: string, left: number, total: number, color: string, hotColor: string, hot: boolean) {
  const r = plan.recipe;
  ctx.font = `800 30px ${FONT}`;
  ctx.fillStyle = shade(r.colors.text, 0, 0.85);
  if (word) {
    const s = fitFont(ctx, word, 900, 44, 960);
    ctx.font = `900 ${s}px ${FONT}`;
    ctx.fillStyle = color;
    spaced(ctx, word, W / 2, y0, 4);
  }
  ctx.font = `900 84px ${FONT}`;
  ctx.fillStyle = hot ? hotColor : r.colors.text;
  const beat = hot ? 1 + 0.12 * Math.max(0, Math.cos(((left % 1) - 1) * Math.PI * 2)) * (1 - (left % 1)) : 1;
  ctx.save();
  ctx.translate(W / 2, y0 + 96);
  ctx.scale(beat, beat);
  ctx.fillText(String(Math.ceil(left)), 0, 0);
  ctx.restore();
  ctx.fillStyle = shade(r.colors.text, 0, 0.18);
  roundRect(ctx, W / 2 - 380, y0 + 126, 760, 22, 11);
  ctx.fill();
  ctx.fillStyle = hot ? hotColor : color;
  roundRect(ctx, W / 2 - 380, y0 + 126, 760 * (total > 0 ? clamp01(left / total) : 0), 22, 11);
  ctx.fill();
}

/** The answer under the grid: the things in small boxes, and where they are. */
function answerLine(ctx: Ctx, plan: Plan, rp: RoundPlan, y: number, pics: Pictures, t: number) {
  const r = plan.recipe;
  const a = rp.answer;
  type Part = { thing: number } | { text: string; color: string };
  const parts: Part[] = [];
  const c = rp.round.change;
  if (c === 'changed') parts.push({ thing: a.thing }, { text: '→', color: r.colors.text }, { thing: a.other });
  else if (c === 'swap') parts.push({ thing: a.thing }, { text: '⇄', color: r.colors.text }, { thing: a.other });
  else parts.push({ thing: c === 'moved' ? rp.before[a.from]! : a.thing });
  if (r.labels) parts.push({ text: c === 'moved' ? `${cellName(a.from, rp.cols)} → ${a.where}` : a.where, color: r.colors.accent });
  const size = 104;
  const gap = 22;
  ctx.font = `900 58px ${FONT}`;
  const widths = parts.map((p) => ('thing' in p ? size : ctx.measureText(p.text).width));
  const total = widths.reduce((x, w) => x + w, 0) + gap * (parts.length - 1);
  let x = W / 2 - total / 2;
  parts.forEach((p, i) => {
    if ('thing' in p) {
      ctx.fillStyle = r.background.tiles ? shade(r.background.tileColor, 0, 0.92) : 'rgba(0,0,0,0.35)';
      roundRect(ctx, x, y - size / 2, size, size, 22);
      ctx.fill();
      drawThing(ctx, rp.things[p.thing], x + size / 2, y, size * 0.82, pics, t);
    } else {
      ctx.font = `900 58px ${FONT}`;
      ctx.fillStyle = p.color;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.text, x, y + 2);
      ctx.textAlign = 'center';
    }
    x += widths[i] + gap;
  });
}

function bottom(ctx: Ctx, plan: Plan, rp: RoundPlan, t: number, pics: Pictures) {
  const r = plan.recipe;
  const y0 = 1510;
  const ph = phaseOf(rp, t);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  if (ph === 'memorize' || (ph === 'card' && t >= rp.memo - 0.2)) {
    ctx.globalAlpha = ease((t - (rp.memo - 0.2)) / 0.3);
    timerBar(ctx, plan, y0, r.texts.memorize, Math.max(0, rp.hideAt - t), rp.round.look, r.colors.accent2, r.colors.accent2, false);
  } else if (ph === 'find') {
    const total = rp.round.seconds;
    const left = Math.max(0, rp.reveal - t);
    const hot = left <= 3;
    ctx.globalAlpha = ease((t - rp.find) / 0.3);
    timerBar(ctx, plan, y0, r.texts.ask[rp.round.change], left, total, r.colors.accent, r.colors.badge, hot);
    if (r.hurry && hot && r.texts.hurry) {
      const k = popIn(t, rp.reveal - 3, 0.3);
      ctx.save();
      ctx.translate(W / 2 + Math.sin(t * 40) * 3, y0 + 214);
      ctx.rotate(-0.05);
      ctx.scale(k, k);
      ctx.font = `900 64px ${FONT}`;
      ctx.lineWidth = 10;
      ctx.strokeStyle = 'rgba(0,0,0,0.65)';
      ctx.strokeText(r.texts.hurry, 0, 0);
      ctx.fillStyle = r.colors.badge;
      ctx.fillText(r.texts.hurry, 0, 0);
      ctx.restore();
    }
  } else if (ph === 'answer' && t < rp.end) {
    const k = popIn(t, rp.reveal + 0.1, 0.35);
    const out = 1 - clamp01((t - (rp.reveal + TIME.reveal)) / TIME.gridOut);
    ctx.globalAlpha = out;
    ctx.translate(W / 2, y0 + 20);
    ctx.scale(k, k);
    ctx.translate(-W / 2, 0);
    if (r.texts.answer) {
      const s = fitFont(ctx, r.texts.answer, 900, 64, 960);
      ctx.font = `900 ${s}px ${FONT}`;
      ctx.fillStyle = r.colors.ring;
      ctx.shadowColor = shade(r.colors.ring, 0, 0.6);
      ctx.shadowBlur = 26;
      ctx.fillText(r.texts.answer, W / 2, 0);
      ctx.shadowBlur = 0;
    }
    answerLine(ctx, plan, rp, 110, pics, t);
  }
  ctx.restore();
}

/** Draws the whole frame at time t. The canvas must already be scaled to 1080 × 1920 units. */
export function drawMemoryFrame(ctx: Ctx, plan: Plan, t: number, pics: Pictures = { list: [] }) {
  background(ctx, plan, pics, t);
  header(ctx, plan, t);
  dots(ctx, plan, t);
  intro(ctx, plan, t);
  const rp = roundAt(plan, t);
  if (rp) {
    grid(ctx, plan, rp, t, pics);
    roundCard(ctx, plan, rp, t);
    bottom(ctx, plan, rp, t, pics);
  }
  outro(ctx, plan, t);
}
