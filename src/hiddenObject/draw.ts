/**
 * Draws one frame of a Hidden Object Reel on a 2D canvas, in 1080 × 1920
 * design units (the caller scales the canvas for 720p, 1080p or 4K).
 * Things are emojis or letters, shapes drawn in code, or your own pictures.
 * Each thing is drawn once into a small picture (a sprite) and then stamped
 * where it goes, so a busy picture with hundreds of things stays quick at 4K.
 */
import { isTall, setPage } from '@/quiz/draw/kit';
import { backgroundStyle } from '@/quiz/look/backgrounds';
import { FONT, shade, type Pic } from '@/cupShuffle/draw';
import { cameraAt, clamp01, ease, H, LABEL_ROOM, phaseOf, roundAt, rowName, SCENE, TIME, toScreen, W, type Plan, type RoundPlan, type Thing } from './plan';
import type { ShapeName } from './recipe';

export { FONT };

/** Your pictures (things and targets), the background, and your own busy picture for the board. */
export interface Pictures {
  list: (Pic | null | undefined)[];
  background?: Pic | null;
  scene?: Pic | null;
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
/** Is a colour light (so dark things show on it)? */
export function isLight(hex: string): boolean {
  const [r, g, b] = rgb(hex);
  return r * 0.299 + g * 0.587 + b * 0.114 > 150;
}

/** Outline for big words: dark on dark backgrounds, light on light ones. */
function outline(plan: Plan): string {
  return isLight(plan.recipe.background.top) ? 'rgba(255,255,255,0.85)' : 'rgba(0,0,0,0.55)';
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

/** The words of a round's question with {name} and {n} filled in. */
export function fill(text: string, rp: RoundPlan): string {
  return text
    .replace(/\{name\}/g, rp.round.target.name)
    .replace(/\{n\}/g, String(rp.hidden.length))
    .replace(/\s+/g, ' ')
    .replace(/THE !/g, 'IT!')
    .trim();
}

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
  let size = s * 0.8;
  ctx.font = `800 ${size}px ${EMOJI_FONT}`;
  const w0 = ctx.measureText(text).width;
  if (w0 > s * 0.94) {
    size *= (s * 0.94) / w0;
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
  if (sprites.size > 200) sprites.clear();
  const canvas = hit?.canvas ?? makeCanvas(px, px);
  const c = canvas.getContext('2d') as Ctx;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, px, px);
  drawThing(c, th, px / 2, px / 2, px, pics, t);
  sprites.set(key, { canvas, src });
  return canvas;
}

/** Sprite size in real pixels for a thing drawn `s` units wide at the current scale (and zoom). */
function spritePx(ctx: Ctx, s: number, zoom = 1) {
  const scaleNow = Math.abs(ctx.getTransform().a) || 1;
  return Math.max(16, Math.min(1024, Math.ceil((s * scaleNow * zoom * 1.15) / 16) * 16));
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
  const out = clamp01((t - (rp.show - 0.05)) / 0.3);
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

/** Before the picture: the thing to find, big, in a glowing circle, with its name. */
function showCard(ctx: Ctx, plan: Plan, rp: RoundPlan, t: number, pics: Pictures) {
  const r = plan.recipe;
  if (t < rp.show || t >= rp.find + 0.3) return;
  const out = clamp01((t - (rp.sceneIn - 0.1)) / 0.35);
  const k = popIn(t, rp.show, 0.45) * (1 - ease(out));
  if (k <= 0.001) return;
  const cy = 960;
  ctx.save();
  ctx.globalAlpha = 1 - out;
  ctx.translate(W / 2, cy);
  ctx.scale(k, k);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (r.texts.show) {
    const s = fitFont(ctx, r.texts.show.replace(/\{n\}/g, String(rp.hidden.length)), 900, 76, 900);
    ctx.font = `900 ${s}px ${FONT}`;
    ctx.lineWidth = 12;
    ctx.strokeStyle = outline(plan);
    const words = r.texts.show.replace(/\{n\}/g, String(rp.hidden.length));
    ctx.strokeText(words, 0, -280);
    ctx.fillStyle = r.colors.accent;
    ctx.fillText(words, 0, -280);
  }
  // Rays behind the circle.
  ctx.save();
  ctx.rotate(t * 0.6);
  ctx.fillStyle = shade(r.colors.accent, 0, 0.18);
  for (let i = 0; i < 12; i++) {
    ctx.rotate((Math.PI * 2) / 12);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-40, -300);
    ctx.lineTo(40, -300);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  const bob = Math.sin(t * 4) * 8;
  ctx.shadowColor = shade(r.colors.accent, 0, 0.8);
  ctx.shadowBlur = 50;
  ctx.fillStyle = r.background.scene;
  ctx.beginPath();
  ctx.arc(0, bob, 190, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.lineWidth = 12;
  ctx.strokeStyle = r.colors.accent;
  ctx.stroke();
  drawThing(ctx, rp.things[0], 0, bob, 270, pics, t);
  if (rp.hidden.length > 1) {
    ctx.font = `900 80px ${FONT}`;
    ctx.lineWidth = 12;
    ctx.strokeStyle = outline(plan);
    ctx.strokeText(`×${rp.hidden.length}`, 210, 150 + bob);
    ctx.fillStyle = r.colors.badge;
    ctx.fillText(`×${rp.hidden.length}`, 210, 150 + bob);
  }
  if (rp.round.target.name) {
    const s = fitFont(ctx, rp.round.target.name, 900, 72, 860);
    ctx.font = `900 ${s}px ${FONT}`;
    ctx.lineWidth = 12;
    ctx.strokeStyle = outline(plan);
    ctx.strokeText(rp.round.target.name, 0, 290);
    ctx.fillStyle = r.colors.text;
    ctx.fillText(rp.round.target.name, 0, 290);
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

// ------------------------------------------------------------------ the busy picture

const RADIUS = 34;

/** A small label chip ("C4") at (x, y). */
function chip(ctx: Ctx, text: string, x: number, y: number, bg: string, fg: string, k: number) {
  if (k <= 0) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k, k);
  ctx.font = `900 46px ${FONT}`;
  const w = ctx.measureText(text).width + 36;
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 14;
  ctx.fillStyle = bg;
  roundRect(ctx, -w / 2, -32, w, 64, 20);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, 2);
  ctx.restore();
}

function scene(ctx: Ctx, plan: Plan, rp: RoundPlan, t: number, pics: Pictures) {
  const r = plan.recipe;
  if (t < rp.sceneIn) return;
  const outAt = rp.allAt + TIME.all;
  const gone = clamp01((t - outAt) / TIME.sceneOut);
  if (gone >= 1) return;
  const inK = popIn(t, rp.sceneIn, 0.45);
  const cam = cameraAt(plan, rp, t);
  const cx = SCENE.x + SCENE.w / 2;
  const cy = SCENE.y + SCENE.h / 2;

  ctx.save();
  ctx.globalAlpha = 1 - gone;
  // The board pops in from the middle.
  const boardK = Math.max(0.001, 0.85 + 0.15 * inK) * (1 - 0.08 * gone);
  ctx.translate(cx, cy);
  ctx.scale(boardK, boardK);
  ctx.translate(-cx, -cy);
  ctx.globalAlpha *= clamp01(inK);

  // The board.
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 30;
  ctx.fillStyle = r.background.scene;
  roundRect(ctx, SCENE.x, SCENE.y, SCENE.w, SCENE.h, RADIUS);
  ctx.fill();
  ctx.restore();

  // Row letters and column numbers (they fade while the camera is zoomed in).
  if (r.labels) {
    const { cols, rows } = r.grid;
    ctx.save();
    ctx.globalAlpha *= 0.85 * (1 - clamp01((cam.zoom - 1) / 0.25));
    ctx.fillStyle = r.colors.text;
    ctx.font = `800 30px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let c = 0; c < cols; c++) ctx.fillText(String(c + 1), SCENE.x + ((c + 0.5) * SCENE.w) / cols, SCENE.y - LABEL_ROOM / 2 - 2);
    for (let row = 0; row < rows; row++) ctx.fillText(rowName(row), SCENE.x - LABEL_ROOM / 2 - 2, SCENE.y + ((row + 0.5) * SCENE.h) / rows);
    ctx.restore();
  }

  // Everything inside the board, seen through the camera.
  ctx.save();
  roundRect(ctx, SCENE.x, SCENE.y, SCENE.w, SCENE.h, RADIUS);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);
  if (r.background.scenePicture && pics.scene) {
    const p = pics.scene;
    const k = Math.max(SCENE.w / p.w, SCENE.h / p.h);
    ctx.drawImage(p.frame(t), SCENE.x + (SCENE.w - p.w * k) / 2, SCENE.y + (SCENE.h - p.h * k) / 2, p.w * k, p.h * k);
  }
  const far = Math.hypot(SCENE.w, SCENE.h) / 2;
  const pxCrowd = spritePx(ctx, rp.base * 1.25, plan.recipe.zoom);
  for (const it of rp.items) {
    const d = Math.hypot(it.x - cx, it.y - cy) / far;
    const k = popIn(t, rp.sceneIn + d * 0.35, 0.3);
    if (k <= 0.001) continue;
    const s = it.s * k;
    const rot = it.rot + (r.wiggle ? Math.sin(t * 2.2 + it.phase) * 0.12 : 0);
    const px = it.target ? spritePx(ctx, it.s, plan.recipe.zoom) : pxCrowd;
    ctx.save();
    ctx.translate(it.x, it.y);
    if (rot) ctx.rotate(rot);
    ctx.drawImage(sprite(rp.things[it.thing], px, pics, t), -s / 2, -s / 2, s, s);
    ctx.restore();
  }
  // Grid lines: faint while looking (if asked), clear at the answer.
  const lineK = Math.max(r.gridLines ? 0.35 : 0, r.labels ? 0.7 * ease((t - rp.reveal) / 0.4) : 0);
  if (lineK > 0) {
    const { cols, rows } = r.grid;
    const ink = isLight(r.background.scene) ? '#1d2b53' : '#ffffff';
    ctx.globalAlpha *= lineK;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3 / cam.zoom;
    ctx.setLineDash([14 / cam.zoom, 10 / cam.zoom]);
    ctx.beginPath();
    for (let c = 1; c < cols; c++) {
      const x = SCENE.x + (c * SCENE.w) / cols;
      ctx.moveTo(x, SCENE.y);
      ctx.lineTo(x, SCENE.y + SCENE.h);
    }
    for (let row = 1; row < rows; row++) {
      const y = SCENE.y + (row * SCENE.h) / rows;
      ctx.moveTo(SCENE.x, y);
      ctx.lineTo(SCENE.x + SCENE.w, y);
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();

  // The answer: a spotlight on each target in turn, then on all of them.
  if (t >= rp.reveal) answerMarks(ctx, plan, rp, t, cam);

  // A thin frame round the board.
  ctx.lineWidth = 6;
  ctx.strokeStyle = shade(r.colors.text, 0, 0.35);
  roundRect(ctx, SCENE.x, SCENE.y, SCENE.w, SCENE.h, RADIUS);
  ctx.stroke();
  ctx.restore();
}

function answerMarks(ctx: Ctx, plan: Plan, rp: RoundPlan, t: number, cam: ReturnType<typeof cameraAt>) {
  const r = plan.recipe;
  const n = rp.hidden.length;
  const tourEnd = rp.reveal + n * TIME.focus;
  const all = t >= tourEnd;
  // Which targets get a circle now, and how far each circle is drawn.
  const marks: { i: number; draw: number }[] = [];
  rp.hidden.forEach((_, i) => {
    const arrived = rp.reveal + i * TIME.focus + TIME.zoom;
    if (all) marks.push({ i, draw: 1 });
    else if (i < cam.focus) marks.push({ i, draw: 1 });
    else if (i === cam.focus && t >= arrived - 0.05) marks.push({ i, draw: ease((t - arrived + 0.05) / 0.4) });
  });
  const dark = all ? 0.45 * (1 - ease((t - rp.allAt - TIME.all + 0.3) / 0.3)) : 0.58 * ease((t - rp.reveal) / 0.35);
  const holes = rp.hidden.map((h, i) => {
    const it = rp.items[h.item];
    const p = toScreen(cam, it);
    const rad = Math.max(it.s * cam.zoom * 0.72, 44);
    // While the camera is on one target, the light is only on that one.
    const on = all || i <= cam.focus;
    return { p, rad, on, it };
  });
  ctx.save();
  roundRect(ctx, SCENE.x, SCENE.y, SCENE.w, SCENE.h, RADIUS);
  ctx.clip();
  if (dark > 0) {
    ctx.fillStyle = `rgba(0,0,0,${dark})`;
    ctx.beginPath();
    ctx.rect(SCENE.x - 10, SCENE.y - 10, SCENE.w + 20, SCENE.h + 20);
    for (const h of holes) if (h.on) {
      ctx.moveTo(h.p.x + h.rad, h.p.y);
      ctx.arc(h.p.x, h.p.y, h.rad, 0, Math.PI * 2, true);
    }
    ctx.fill('evenodd');
  }
  for (const m of marks) {
    const h = holes[m.i];
    const wob = 1 + 0.05 * Math.sin(t * 8 + m.i);
    ctx.lineCap = 'round';
    ctx.shadowColor = r.colors.ring;
    ctx.shadowBlur = 24;
    ctx.strokeStyle = r.colors.ring;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(h.p.x, h.p.y, (h.rad + 8) * wob, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * m.draw);
    ctx.stroke();
    ctx.shadowBlur = 0;
  }
  ctx.restore();
  // Place chips ("C4") next to the circles, kept on screen.
  if (r.labels)
    for (const m of marks) {
      const h = holes[m.i];
      const below = h.p.y + h.rad + 56 < SCENE.y + SCENE.h - 10;
      const y = below ? h.p.y + h.rad + 50 : h.p.y - h.rad - 50;
      const x = Math.min(SCENE.x + SCENE.w - 70, Math.max(SCENE.x + 70, h.p.x));
      chip(ctx, rp.hidden[m.i].where, x, y, r.colors.ring, '#ffffff', popIn(t, all ? tourEnd : rp.reveal + m.i * TIME.focus + TIME.zoom + 0.15, 0.3));
    }
}

// ------------------------------------------------------------------ bottom: question, timer, answer

function timerBar(ctx: Ctx, plan: Plan, rp: RoundPlan, y0: number, word: string, left: number, total: number, hot: boolean, pics: Pictures, t: number) {
  const r = plan.recipe;
  if (word) {
    const s = fitFont(ctx, word, 900, 48, 960);
    ctx.font = `900 ${s}px ${FONT}`;
    ctx.fillStyle = r.colors.accent;
    spaced(ctx, word, W / 2, y0, 3);
  }
  // The target, small, beside the countdown, so viewers remember what they look for.
  const tx = W / 2 - 190;
  const ty = y0 + 70;
  ctx.fillStyle = r.background.scene;
  roundRect(ctx, tx - 50, ty - 50, 100, 100, 24);
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = r.colors.accent;
  ctx.stroke();
  drawThing(ctx, rp.things[0], tx, ty, 82, pics, t);
  if (rp.hidden.length > 1) {
    ctx.font = `900 54px ${FONT}`;
    ctx.fillStyle = r.colors.text;
    ctx.textAlign = 'center';
    ctx.fillText(`×${rp.hidden.length}`, W / 2 + 190, y0 + 90);
  }
  ctx.textAlign = 'center';
  ctx.font = `900 84px ${FONT}`;
  ctx.fillStyle = hot ? r.colors.badge : r.colors.text;
  const beat = hot ? 1 + 0.12 * Math.max(0, Math.cos(((left % 1) - 1) * Math.PI * 2)) * (1 - (left % 1)) : 1;
  ctx.save();
  ctx.translate(W / 2, y0 + 96);
  ctx.scale(beat, beat);
  ctx.fillText(String(Math.ceil(left)), 0, 0);
  ctx.restore();
  ctx.fillStyle = shade(r.colors.text, 0, 0.18);
  roundRect(ctx, W / 2 - 380, y0 + 136, 760, 22, 11);
  ctx.fill();
  ctx.fillStyle = hot ? r.colors.badge : r.colors.accent;
  roundRect(ctx, W / 2 - 380, y0 + 136, 760 * (total > 0 ? clamp01(left / total) : 0), 22, 11);
  ctx.fill();
}

/** The answer under the picture: the target in a small box and its places. */
function answerLine(ctx: Ctx, plan: Plan, rp: RoundPlan, y: number, pics: Pictures, t: number) {
  const r = plan.recipe;
  const size = 104;
  const gap = 24;
  const words = r.labels ? rp.hidden.map((h) => h.where).join(' · ') : '';
  ctx.font = `900 58px ${FONT}`;
  const tw = words ? Math.min(760, ctx.measureText(words).width) : 0;
  const total = size + (words ? gap + tw : 0);
  let x = W / 2 - total / 2;
  ctx.fillStyle = r.background.scene;
  roundRect(ctx, x, y - size / 2, size, size, 22);
  ctx.fill();
  drawThing(ctx, rp.things[0], x + size / 2, y, size * 0.82, pics, t);
  x += size + gap;
  if (words) {
    const s = fitFont(ctx, words, 900, 58, 760);
    ctx.font = `900 ${s}px ${FONT}`;
    ctx.fillStyle = r.colors.accent;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(words, x, y + 2);
    ctx.textAlign = 'center';
  }
}

function bottom(ctx: Ctx, plan: Plan, rp: RoundPlan, t: number, pics: Pictures) {
  const r = plan.recipe;
  const y0 = 1512;
  const ph = phaseOf(rp, t);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  if (ph === 'find') {
    const total = rp.round.seconds;
    const left = Math.max(0, rp.reveal - t);
    const hot = left <= 3;
    ctx.globalAlpha = ease((t - rp.find) / 0.3);
    const ask = fill(rp.hidden.length > 1 ? r.texts.findMany : r.texts.find, rp);
    timerBar(ctx, plan, rp, y0, ask, left, total, hot, pics, t);
    if (r.hurry && hot && r.texts.hurry) {
      const k = popIn(t, rp.reveal - 3, 0.3);
      ctx.save();
      ctx.translate(W / 2 + Math.sin(t * 40) * 3, y0 + 228);
      ctx.rotate(-0.05);
      ctx.scale(k, k);
      ctx.font = `900 64px ${FONT}`;
      ctx.lineWidth = 10;
      ctx.strokeStyle = outline(plan);
      ctx.strokeText(r.texts.hurry, 0, 0);
      ctx.fillStyle = r.colors.badge;
      ctx.fillText(r.texts.hurry, 0, 0);
      ctx.restore();
    }
  } else if (ph === 'answer' && t < rp.end) {
    const k = popIn(t, rp.reveal + 0.1, 0.35);
    const out = 1 - clamp01((t - (rp.allAt + TIME.all)) / TIME.sceneOut);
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
export function drawHiddenFrame(ctx: Ctx, plan: Plan, t: number, pics: Pictures = { list: [] }) {
  background(ctx, plan, pics, t);
  header(ctx, plan, t);
  dots(ctx, plan, t);
  intro(ctx, plan, t);
  const rp = roundAt(plan, t);
  if (rp) {
    scene(ctx, plan, rp, t, pics);
    showCard(ctx, plan, rp, t, pics);
    roundCard(ctx, plan, rp, t);
    bottom(ctx, plan, rp, t, pics);
  }
  outro(ctx, plan, t);
}
