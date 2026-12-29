/**
 * Draws one frame of a Which Path Reel on a 2D canvas, in 1080 × 1920 design
 * units (the caller scales the canvas for 720p, 1080p or 4K).
 * Characters, prizes and traps are emojis or letters, or your own pictures;
 * each is drawn once into a small picture (a sprite) and then stamped, so a
 * 4K export stays quick.
 */
import { isTall, setPage } from '@/quiz/draw/kit';
import { backgroundStyle } from '@/quiz/look/backgrounds';
import { FONT, shade, type Pic } from '@/cupShuffle/draw';
import { clamp01, ease, H, LAYOUT, letter, phaseOf, pointAt, roundAt, TIME, W, type Path, type Plan, type RoundPlan, type Thing } from './plan';
import { PATH_COLORS, type PathStyle } from './recipe';

export { FONT };

/** Your pictures: 'start-0' … 'start-5', 'prize', 'trap', and the background. */
export interface Pictures {
  slots: Record<string, Pic | null | undefined>;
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

function fitFont(ctx: Ctx, text: string, weight: number, size: number, maxW: number, family = FONT) {
  let s = size;
  ctx.font = `${weight} ${s}px ${family}`;
  while (s > 18 && ctx.measureText(text).width > maxW) {
    s -= 2;
    ctx.font = `${weight} ${s}px ${family}`;
  }
  return s;
}

/** Text with *accent* and ^accent2^ words, centred at (x, y). */
function richText(ctx: Ctx, text: string, x: number, y: number, size: number, maxW: number, base: string, accent: string, accent2: string) {
  const parts = text.split(/(\*[^*]+\*|\^[^^]+\^)/).filter(Boolean);
  const plain = parts.map((p) => p.replace(/^[*^]|[*^]$/g, '')).join('');
  const s = fitFont(ctx, plain, 700, size, maxW, EMOJI_FONT);
  ctx.font = `700 ${s}px ${EMOJI_FONT}`;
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

// ------------------------------------------------------------------ things (characters, prize, traps)

/** One thing centred at (x, y), fitting a box of size s. */
export function drawThing(ctx: Ctx, th: Thing, x: number, y: number, s: number, pics: Pictures, t: number) {
  const pic = th.pic ? pics.slots[th.pic] : null;
  if (pic) {
    const k = Math.min((s * 0.94) / pic.w, (s * 0.94) / pic.h);
    ctx.drawImage(pic.frame(t), x - (pic.w * k) / 2, y - (pic.h * k) / 2, pic.w * k, pic.h * k);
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
  // Letters and words get a dark edge so they read on any background.
  if (/^[\p{L}\p{N}]+$/u.test(text)) {
    ctx.lineWidth = size * 0.12;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.strokeText(text, x, y + (up - down) / 2);
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, x, y + (up - down) / 2);
}

interface Sprite {
  canvas: AnyCanvas;
  src: unknown;
}
const sprites = new Map<string, Sprite>();

function sprite(th: Thing, px: number, pics: Pictures, t: number): AnyCanvas {
  const pic = th.pic ? pics.slots[th.pic] : null;
  const src = pic ? pic.frame(t) : null;
  const key = `${px}|${th.text}|${th.pic}|${pic ? 1 : 0}`;
  const hit = sprites.get(key);
  if (hit && hit.src === src) return hit.canvas;
  if (sprites.size > 120) sprites.clear();
  const canvas = hit?.canvas ?? makeCanvas(px, px);
  const c = canvas.getContext('2d') as Ctx;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, px, px);
  drawThing(c, th, px / 2, px / 2, px, pics, t);
  sprites.set(key, { canvas, src });
  return canvas;
}

/** Stamps a thing centred at (x, y), size s, at the canvas's current scale. */
function stamp(ctx: Ctx, th: Thing, x: number, y: number, s: number, pics: Pictures, t: number) {
  const scaleNow = Math.abs(ctx.getTransform().a) || 1;
  const px = Math.max(8, Math.ceil((s * scaleNow * 1.2) / 8) * 8);
  ctx.drawImage(sprite(th, px, pics, t), x - s / 2, y - s / 2, s, s);
}

// ------------------------------------------------------------------ background, title, intro, round card, ending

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
    const y = 445;
    const done = t >= rp.traces[rp.winner].to;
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
  ctx.font = `900 ${size}px ${EMOJI_FONT}`;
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
  const out = clamp01((t - (rp.pathsIn - 0.05)) / 0.3);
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

// ------------------------------------------------------------------ the paths

/** Traces the path from distance a to b as one line (no stroke yet). */
function pathLine(ctx: Ctx, path: Path, a: number, b: number) {
  ctx.beginPath();
  if (b <= a) return;
  const p0 = pointAt(path, a);
  ctx.moveTo(p0.x, p0.y);
  for (let i = 0; i < path.pts.length; i++) {
    const d = path.dist[i];
    if (d <= a) continue;
    if (d >= b) break;
    ctx.lineTo(path.pts[i].x, path.pts[i].y);
  }
  const p1 = pointAt(path, b);
  ctx.lineTo(p1.x, p1.y);
}

/** One path in its style, from the start to distance `upTo`. */
function drawPath(ctx: Ctx, style: PathStyle, path: Path, upTo: number, color: string, w: number) {
  if (upTo <= 0) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  pathLine(ctx, path, 0, upTo);
  switch (style) {
    case 'line':
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.lineWidth = w + 7;
      ctx.stroke();
      ctx.strokeStyle = color;
      ctx.lineWidth = w;
      ctx.stroke();
      break;
    case 'pipe': {
      ctx.strokeStyle = mixColor(color, '#000000', 0.62);
      ctx.lineWidth = w * 1.55;
      ctx.stroke();
      ctx.strokeStyle = mixColor(color, '#000000', 0.18);
      ctx.lineWidth = w * 1.25;
      ctx.stroke();
      ctx.strokeStyle = color;
      ctx.lineWidth = w * 0.8;
      ctx.stroke();
      ctx.save();
      ctx.translate(-w * 0.2, -w * 0.2);
      ctx.strokeStyle = mixColor(color, '#ffffff', 0.7);
      ctx.globalAlpha = 0.8;
      ctx.lineWidth = w * 0.26;
      ctx.stroke();
      ctx.restore();
      break;
    }
    case 'rope':
      ctx.strokeStyle = mixColor(color, '#000000', 0.6);
      ctx.lineWidth = w * 1.2 + 4;
      ctx.stroke();
      ctx.strokeStyle = color;
      ctx.lineWidth = w * 1.2;
      ctx.stroke();
      // Twists: short dark and light stripes along the rope.
      ctx.lineCap = 'butt';
      ctx.setLineDash([w * 0.42, w * 0.5]);
      ctx.strokeStyle = mixColor(color, '#000000', 0.35);
      ctx.lineWidth = w * 0.95;
      ctx.stroke();
      ctx.lineDashOffset = w * 0.46;
      ctx.setLineDash([w * 0.14, w * 0.78]);
      ctx.strokeStyle = mixColor(color, '#ffffff', 0.45);
      ctx.lineWidth = w * 0.7;
      ctx.stroke();
      ctx.setLineDash([]);
      break;
    case 'neon':
      ctx.strokeStyle = 'rgba(0,0,0,0.7)';
      ctx.lineWidth = w + 8;
      ctx.stroke();
      ctx.shadowColor = color;
      ctx.shadowBlur = w * 1.6;
      ctx.strokeStyle = color;
      ctx.lineWidth = w * 0.85;
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = mixColor(color, '#ffffff', 0.75);
      ctx.lineWidth = w * 0.3;
      ctx.stroke();
      break;
  }
  ctx.restore();
}

/** A cap on the top and bottom of each pipe. */
function pipeCap(ctx: Ctx, x: number, y: number, w: number, color: string) {
  const cw = w * 2.3;
  const ch = w * 0.9;
  const g = ctx.createLinearGradient(x - cw / 2, 0, x + cw / 2, 0);
  g.addColorStop(0, mixColor(color, '#000000', 0.35));
  g.addColorStop(0.35, mixColor(color, '#ffffff', 0.45));
  g.addColorStop(1, mixColor(color, '#000000', 0.45));
  ctx.fillStyle = g;
  ctx.strokeStyle = mixColor(color, '#000000', 0.65);
  ctx.lineWidth = 3;
  roundRect(ctx, x - cw / 2, y - ch / 2, cw, ch, ch * 0.3);
  ctx.fill();
  ctx.stroke();
}

/** The glowing trace over a path, from the start to distance `upTo`. */
function drawTrace(ctx: Ctx, path: Path, upTo: number, color: string, w: number, glow: number) {
  if (upTo <= 0) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  pathLine(ctx, path, 0, upTo);
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.lineWidth = w * 0.95 + 6;
  ctx.stroke();
  ctx.shadowColor = color;
  ctx.shadowBlur = 18 + 22 * glow;
  ctx.strokeStyle = color;
  ctx.lineWidth = w * 0.95;
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = Math.max(2, w * 0.22);
  ctx.stroke();
  ctx.restore();
}

/** How far along its path the trace of path i is at time t (0..1). */
export function traceAt(rp: RoundPlan, i: number, t: number): number {
  const tr = rp.traces[i];
  if (!tr || !Number.isFinite(tr.from)) return 0;
  return ease((t - tr.from) / (tr.to - tr.from));
}

function maze(ctx: Ctx, plan: Plan, rp: RoundPlan, t: number, pics: Pictures) {
  const r = plan.recipe;
  if (t < rp.pathsIn) return;
  const rd = rp.round;
  const gone = clamp01((t - (rp.end - TIME.out)) / TIME.out);
  const grow = ease((t - rp.pathsIn) / (TIME.drawIn * 0.85));
  const winAt = rp.traces[rp.winner].to;
  const cheer = t >= winAt;
  const fade = cheer ? ease((t - winAt) / 0.4) : 0;
  const w = rp.width;
  const colorOf = (i: number) => (rd.colorful ? PATH_COLORS[i % PATH_COLORS.length] : rd.color || r.lineColor);
  ctx.save();
  ctx.globalAlpha = 1 - gone;

  // The paths, in a mixed order so it is not always the right one on top.
  const order = Array.from({ length: rp.n }, (_, i) => (i * 3 + rp.index) % rp.n);
  const seen = new Set<number>();
  const drawOrder = order.filter((i) => !seen.has(i) && (seen.add(i), true));
  for (let i = 0; i < rp.n; i++) if (!seen.has(i)) drawOrder.push(i);
  for (const i of drawOrder) {
    const path = rp.paths[i];
    ctx.save();
    if (i !== rp.winner) ctx.globalAlpha *= 1 - 0.55 * fade;
    drawPath(ctx, rd.style, path, path.length * grow, colorOf(i), w);
    ctx.restore();
  }
  if (rd.style === 'pipe')
    for (let i = 0; i < rp.n; i++) {
      pipeCap(ctx, rp.xs[i], LAYOUT.top - 2, w, colorOf(i));
      if (grow >= 1) pipeCap(ctx, rp.xs[rp.ends[i]], LAYOUT.bottom + 2, w, colorOf(i));
    }

  // The traces: wrong ones first, the winner on top.
  for (let i = 0; i < rp.n; i++) {
    if (i === rp.winner) continue;
    const k = traceAt(rp, i, t);
    if (k > 0) {
      ctx.save();
      ctx.globalAlpha *= 1 - 0.5 * fade;
      drawTrace(ctx, rp.paths[i], rp.paths[i].length * k, PATH_COLORS[i % PATH_COLORS.length], w, 0);
      ctx.restore();
    }
  }
  const kw = traceAt(rp, rp.winner, t);
  if (kw > 0) drawTrace(ctx, rp.paths[rp.winner], rp.paths[rp.winner].length * kw, cheer ? r.colors.ring : PATH_COLORS[rp.winner % PATH_COLORS.length], w, cheer ? 0.6 + 0.4 * Math.sin(t * 8) : 0);

  ends(ctx, plan, rp, t, pics);
  starts(ctx, plan, rp, t, pics);
  ctx.restore();
}

/** The characters at the top (and riding down their path while it is traced). */
function starts(ctx: Ctx, plan: Plan, rp: RoundPlan, t: number, pics: Pictures) {
  const r = plan.recipe;
  const s = rp.size;
  const winAt = rp.traces[rp.winner].to;
  for (let i = 0; i < rp.n; i++) {
    const x = rp.xs[i];
    const inK = popIn(t, rp.pathsIn + i * 0.07, 0.35);
    if (inK <= 0) continue;
    const k = traceAt(rp, i, t);
    const tr = rp.traces[i];
    const bob = r.wiggle && t < rp.reveal ? Math.sin(t * 3.2 + i * 1.3) * 7 : 0;
    // Letter under each character.
    if (r.labels) {
      ctx.save();
      ctx.translate(x, LAYOUT.letterY);
      ctx.scale(inK, inK);
      ctx.beginPath();
      ctx.arc(0, 0, 25, 0, Math.PI * 2);
      ctx.fillStyle = rp.round.colorful ? PATH_COLORS[i % PATH_COLORS.length] : 'rgba(0,0,0,0.55)';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 30px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(letter(i), 0, 2);
      ctx.restore();
    }
    const th = rp.starters[i];
    if (k <= 0) {
      ctx.save();
      ctx.translate(x, LAYOUT.startY + bob);
      ctx.scale(inK, inK);
      stamp(ctx, th, 0, 0, s, pics, t);
      ctx.restore();
      continue;
    }
    // Riding: a faint copy stays at the top, the character slides down its path.
    ctx.save();
    ctx.globalAlpha *= 0.3;
    stamp(ctx, th, x, LAYOUT.startY, s, pics, t);
    ctx.restore();
    const path = rp.paths[i];
    const arrived = t >= tr.to;
    const p = arrived ? { x: rp.xs[rp.ends[i]], y: LAYOUT.endY - s * 0.55 } : pointAt(path, path.length * k);
    const rs = s * 0.62;
    ctx.save();
    ctx.translate(p.x, p.y);
    if (arrived && i === rp.winner) {
      // The winner jumps for joy on the prize.
      const j = Math.abs(Math.sin((t - winAt) * 6)) * 26;
      ctx.translate(0, -j);
    } else if (arrived) ctx.rotate(-0.35);
    stamp(ctx, th, 0, 0, rs, pics, t);
    ctx.restore();
  }
}

/** The prize and the traps at the bottom. */
function ends(ctx: Ctx, plan: Plan, rp: RoundPlan, t: number, pics: Pictures) {
  const r = plan.recipe;
  const s = rp.size * 0.92;
  for (let e = 0; e < rp.n; e++) {
    const x = rp.xs[e];
    const y = LAYOUT.endY;
    const inK = popIn(t, rp.pathsIn + TIME.drawIn * 0.7 + e * 0.06, 0.35);
    if (inK <= 0) continue;
    const isPrize = e === rp.prizeEnd;
    const who = rp.ends.indexOf(e);
    const arrived = t >= rp.traces[who].to;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(inK, inK);
    // A soft pad under each end; the prize shines.
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.58, 0, Math.PI * 2);
    ctx.fillStyle = isPrize ? shade(r.colors.accent, 0, 0.28 + 0.1 * Math.sin(t * 4)) : 'rgba(0,0,0,0.3)';
    ctx.fill();
    let pulse = 1;
    if (isPrize && arrived) pulse = 1 + 0.18 * Math.sin(Math.PI * clamp01((t - rp.traces[who].to) / 0.5)) + 0.05 * Math.sin(t * 7);
    ctx.scale(pulse, pulse);
    stamp(ctx, rp.endThings[e], 0, 0, s, pics, t);
    ctx.restore();
    if (!arrived) continue;
    const k = popIn(t, rp.traces[who].to, 0.3);
    ctx.save();
    ctx.translate(x, y);
    if (isPrize) {
      // A green ring and little stars.
      ctx.strokeStyle = r.colors.ring;
      ctx.shadowColor = r.colors.ring;
      ctx.shadowBlur = 24;
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.68 * k, 0, Math.PI * 2);
      ctx.stroke();
      ctx.shadowBlur = 0;
      const u = clamp01((t - rp.traces[who].to) / 1.2);
      for (let q = 0; q < 10; q++) {
        const a = (q / 10) * Math.PI * 2 + 0.3;
        const d = s * (0.6 + 1.1 * ease(u));
        ctx.globalAlpha = 1 - u;
        ctx.fillStyle = q % 2 ? r.colors.accent : r.colors.ring;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * d, Math.sin(a) * d, 9 * (1 - u * 0.5), 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // A red cross on a trap.
      ctx.scale(k, k);
      ctx.translate(s * 0.34, -s * 0.34);
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.fillStyle = '#e8343f';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-9, -9);
      ctx.lineTo(9, 9);
      ctx.moveTo(9, -9);
      ctx.lineTo(-9, 9);
      ctx.stroke();
    }
    ctx.restore();
  }
}

// ------------------------------------------------------------------ bottom: question, timer, answer

/** The question with the prize put in for {prize} (a picture prize reads "PRIZE"). */
export function askText(plan: Plan, rp: RoundPlan): string {
  const prize = rp.endThings[rp.prizeEnd];
  return plan.recipe.texts.ask.replace(/\{prize\}/g, prize.pic ? 'PRIZE' : prize.text);
}

function timerBar(ctx: Ctx, plan: Plan, y0: number, word: string, left: number, total: number, color: string, hotColor: string, hot: boolean) {
  const r = plan.recipe;
  if (word) {
    const s = fitFont(ctx, word, 900, 50, 980, EMOJI_FONT);
    ctx.font = `900 ${s}px ${EMOJI_FONT}`;
    ctx.fillStyle = color;
    ctx.fillText(word, W / 2, y0);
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

/** The answer under the paths: the winner, its letter, an arrow and the prize. */
function answerLine(ctx: Ctx, plan: Plan, rp: RoundPlan, y: number, pics: Pictures, t: number) {
  const r = plan.recipe;
  const size = 104;
  const gap = 22;
  type Part = { thing: Thing } | { text: string; color: string };
  const parts: Part[] = [{ thing: rp.starters[rp.winner] }];
  if (r.labels) parts.push({ text: letter(rp.winner), color: r.colors.accent });
  parts.push({ text: '→', color: r.colors.text }, { thing: rp.endThings[rp.prizeEnd] });
  ctx.font = `900 64px ${FONT}`;
  const widths = parts.map((p) => ('thing' in p ? size : ctx.measureText(p.text).width));
  const total = widths.reduce((x, w) => x + w, 0) + gap * (parts.length - 1);
  let x = W / 2 - total / 2;
  parts.forEach((p, i) => {
    if ('thing' in p) {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      roundRect(ctx, x, y - size / 2, size, size, 22);
      ctx.fill();
      drawThing(ctx, p.thing, x + size / 2, y, size * 0.82, pics, t);
    } else {
      ctx.font = `900 64px ${FONT}`;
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
  const y0 = 1520;
  const ph = phaseOf(rp, t);
  const winAt = rp.traces[rp.winner].to;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  if (ph === 'draw' || ph === 'find') {
    const total = rp.round.seconds;
    const left = ph === 'draw' ? total : Math.max(0, rp.reveal - t);
    const hot = ph === 'find' && left <= 3;
    ctx.globalAlpha = ease((t - (rp.find - 0.4)) / 0.4);
    timerBar(ctx, plan, y0, askText(plan, rp), left, total, r.colors.accent, r.colors.badge, hot);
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
  } else if (t >= winAt && t < rp.end) {
    const k = popIn(t, winAt + 0.1, 0.35);
    const out = 1 - clamp01((t - (rp.end - TIME.out)) / TIME.out);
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
export function drawPathFrame(ctx: Ctx, plan: Plan, t: number, pics: Pictures = { slots: {} }) {
  background(ctx, plan, pics, t);
  header(ctx, plan, t);
  dots(ctx, plan, t);
  intro(ctx, plan, t);
  const rp = roundAt(plan, t);
  if (rp) {
    maze(ctx, plan, rp, t, pics);
    roundCard(ctx, plan, rp, t);
    bottom(ctx, plan, rp, t, pics);
  }
  outro(ctx, plan, t);
}
