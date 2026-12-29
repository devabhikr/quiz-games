/**
 * Draws one frame of a Find the Difference Reel on a 2D canvas, in
 * 1080 × 1920 design units (the caller scales the canvas for 720p, 1080p or
 * 4K). Things are emojis, letters, shapes or your own pictures; each is drawn
 * once into a small picture (a sprite) and then stamped, so a 4K export stays
 * quick. For your own scene picture, the changed copy is made once (colour
 * turned, a bit covered, flipped, zoomed, a sticker added) and kept.
 */
import { isTall, setPage } from '@/quiz/draw/kit';
import { backgroundStyle } from '@/quiz/look/backgrounds';
import { FONT, shade, type Pic } from '@/cupShuffle/draw';
import { rng } from '@/cupShuffle/plan';
import { clamp01, ease, foundAt, H, LAYOUT, phaseOf, roundAt, showsOriginal, TIME, W, type Change, type Item, type Look, type Plan, type Rect, type RoundPlan } from './plan';
import type { Shape, Theme } from './recipe';

export { FONT };

/** Your pictures: 'item-0' … 'item-7' (things for scenes), 'scene-0' … 'scene-5' (whole pictures), and the background. */
export interface Pictures {
  slots: Record<string, Pic | null | undefined>;
  background?: Pic | null;
}

type Ctx = CanvasRenderingContext2D;
type AnyCanvas = HTMLCanvasElement | OffscreenCanvas;
type Ctx2 = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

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
  built.clear();
}
const ctx2d = (c: AnyCanvas) => c.getContext('2d') as Ctx2 as Ctx;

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

/**
 * Turns colours round the colour wheel by `deg` (pixels RGBA). Grey parts are
 * tinted instead (a grey turned round the wheel stays grey). `weight(i)` says
 * how much each pixel changes (0 to 1), for soft edges.
 */
export function turnHue(data: Uint8ClampedArray, deg: number, weight: (pixel: number) => number = () => 1) {
  const shift = (((deg % 360) + 360) % 360) / 360;
  const tint = shift;
  for (let p = 0, i = 0; i < data.length; i += 4, p++) {
    if (data[i + 3] === 0) continue;
    const k = weight(p);
    if (k <= 0) continue;
    const r = data[i] / 255;
    const g = data[i + 1] / 255;
    const b = data[i + 2] / 255;
    const mx = Math.max(r, g, b);
    const mn = Math.min(r, g, b);
    const l = (mx + mn) / 2;
    let h = 0;
    let s = 0;
    const d = mx - mn;
    if (d > 1e-6) {
      s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
      h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
      h /= 6;
    }
    if (s < 0.14) {
      if (l < 0.13 || l > 0.9) continue;
      s = 0.55;
      h = tint;
    } else h = (h + shift) % 1;
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const pp = 2 * l - q;
    const f = (tt: number) => {
      const t = tt < 0 ? tt + 1 : tt > 1 ? tt - 1 : tt;
      if (t < 1 / 6) return pp + (q - pp) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return pp + (q - pp) * (2 / 3 - t) * 6;
      return pp;
    };
    const nr = f(h + 1 / 3) * 255;
    const ng = f(h) * 255;
    const nb = f(h - 1 / 3) * 255;
    data[i] = data[i] + (nr - data[i]) * k;
    data[i + 1] = data[i + 1] + (ng - data[i + 1]) * k;
    data[i + 2] = data[i + 2] + (nb - data[i + 2]) * k;
  }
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

// ------------------------------------------------------------------ shapes and things

function shapePath(ctx: Ctx, shape: Shape, x: number, y: number, s: number) {
  const r = s / 2;
  ctx.beginPath();
  switch (shape) {
    case 'circle':
      ctx.arc(x, y, r * 0.9, 0, Math.PI * 2);
      break;
    case 'square':
      roundRect(ctx, x - r * 0.8, y - r * 0.8, r * 1.6, r * 1.6, r * 0.22);
      break;
    case 'triangle':
      ctx.moveTo(x, y - r * 0.9);
      ctx.lineTo(x + r * 0.95, y + r * 0.75);
      ctx.lineTo(x - r * 0.95, y + r * 0.75);
      ctx.closePath();
      break;
    case 'diamond':
      ctx.moveTo(x, y - r * 0.95);
      ctx.lineTo(x + r * 0.7, y);
      ctx.lineTo(x, y + r * 0.95);
      ctx.lineTo(x - r * 0.7, y);
      ctx.closePath();
      break;
    case 'star':
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const rr = i % 2 ? r * 0.42 : r * 0.95;
        if (i) ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
        else ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      }
      ctx.closePath();
      break;
    case 'heart': {
      const k = r * 0.95;
      ctx.moveTo(x, y + k * 0.85);
      ctx.bezierCurveTo(x - k * 1.25, y + k * 0.05, x - k * 0.75, y - k * 1.05, x, y - k * 0.4);
      ctx.bezierCurveTo(x + k * 0.75, y - k * 1.05, x + k * 1.25, y + k * 0.05, x, y + k * 0.85);
      ctx.closePath();
      break;
    }
  }
}

type Proto = Pick<Item, 'text' | 'pic' | 'shape' | 'color'>;

/** One thing centred at (x, y), fitting a box of size s. */
export function drawThing(ctx: Ctx, th: Proto, x: number, y: number, s: number, pics: Pictures, t: number) {
  const pic = th.pic ? pics.slots[th.pic] : null;
  if (pic) {
    const k = Math.min((s * 0.94) / pic.w, (s * 0.94) / pic.h);
    ctx.drawImage(pic.frame(t), x - (pic.w * k) / 2, y - (pic.h * k) / 2, pic.w * k, pic.h * k);
    return;
  }
  if (th.shape) {
    ctx.save();
    shapePath(ctx, th.shape, x, y, s * 0.92);
    ctx.fillStyle = th.color || '#ff4d4d';
    ctx.fill();
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(2, s * 0.06);
    ctx.strokeStyle = mixColor(th.color || '#ff4d4d', '#000000', 0.45);
    ctx.stroke();
    // A shine in the top left.
    ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.beginPath();
    ctx.ellipse(x - s * 0.16, y - s * 0.2, s * 0.22, s * 0.12, -0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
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

function sprite(th: Proto, px: number, hue: number, pics: Pictures, t: number): AnyCanvas {
  const pic = th.pic ? pics.slots[th.pic] : null;
  const src = pic ? pic.frame(t) : null;
  const key = `${px}|${th.text}|${th.pic}|${th.shape}|${th.color}|${hue}|${pic ? 1 : 0}`;
  const hit = sprites.get(key);
  if (hit && hit.src === src) return hit.canvas;
  if (sprites.size > 240) sprites.clear();
  const canvas = hit?.canvas ?? makeCanvas(px, px);
  const c = ctx2d(canvas);
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, px, px);
  drawThing(c, th, px / 2, px / 2, px, pics, t);
  if (hue) {
    const img = c.getImageData(0, 0, px, px);
    turnHue(img.data, hue);
    c.putImageData(img, 0, 0);
  }
  sprites.set(key, { canvas, src });
  return canvas;
}

/** Stamps a thing centred at (x, y), size s, at the canvas's current scale. */
function stamp(ctx: Ctx, th: Proto, x: number, y: number, s: number, pics: Pictures, t: number, hue = 0, turn?: Look['turn']) {
  if (s <= 0) return;
  const scaleNow = Math.abs(ctx.getTransform().a) || 1;
  const px = Math.max(8, Math.min(1024, Math.ceil((s * scaleNow * 1.15) / 8) * 8));
  const img = sprite(th, px, hue, pics, t);
  if (!turn) {
    ctx.drawImage(img, x - s / 2, y - s / 2, s, s);
    return;
  }
  ctx.save();
  ctx.translate(x, y);
  if (turn === 'upside') ctx.rotate(Math.PI);
  else ctx.scale(-1, 1);
  ctx.drawImage(img, -s / 2, -s / 2, s, s);
  ctx.restore();
}

// ------------------------------------------------------------------ scene backgrounds

function sceneBackground(ctx: Ctx, rp: RoundPlan) {
  const { w, h } = rp;
  const theme: Theme | 'shapes' = rp.scene === 'shapes' ? 'shapes' : rp.round.theme;
  const rand = rng(rp.seed + 101);
  const grad = (stops: [number, string][], y0 = 0, y1 = h) => {
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    for (const [k, c] of stops) g.addColorStop(k, c);
    return g;
  };
  const blob = (x: number, y: number, r: number, c: string) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };
  switch (theme) {
    case 'jungle':
      ctx.fillStyle = grad([
        [0, '#c9f2a8'],
        [1, '#4fae4b'],
      ]);
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 9; i++) blob(rand() < 0.5 ? rand() * w * 0.2 : w - rand() * w * 0.2, rand() * h, 40 + rand() * 70, 'rgba(30,110,40,0.22)');
      ctx.fillStyle = 'rgba(90,60,20,0.18)';
      ctx.fillRect(0, h * 0.86, w, h * 0.14);
      break;
    case 'farm':
      ctx.fillStyle = grad([
        [0, '#9fd8ff'],
        [1, '#e9f7ff'],
      ]);
      ctx.fillRect(0, 0, w, h);
      blob(w * 0.9, h * 0.12, Math.min(w, h) * 0.09, 'rgba(255,230,120,0.75)');
      ctx.fillStyle = grad(
        [
          [0, '#9ddc72'],
          [1, '#5aa83f'],
        ],
        h * 0.4,
        h,
      );
      ctx.beginPath();
      ctx.moveTo(0, h * 0.5);
      ctx.quadraticCurveTo(w * 0.3, h * 0.36, w * 0.6, h * 0.48);
      ctx.quadraticCurveTo(w * 0.85, h * 0.56, w, h * 0.44);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();
      break;
    case 'sea':
      ctx.fillStyle = grad([
        [0, '#7fdcff'],
        [1, '#1565c0'],
      ]);
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      for (let i = 0; i < 4; i++) {
        const x = rand() * w;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + 60 + rand() * 60, 0);
        ctx.lineTo(x - 80 + rand() * 40, h);
        ctx.lineTo(x - 160, h);
        ctx.closePath();
        ctx.fill();
      }
      for (let i = 0; i < 14; i++) {
        ctx.strokeStyle = 'rgba(255,255,255,0.35)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(rand() * w, rand() * h, 3 + rand() * 6, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = '#f0d49a';
      ctx.beginPath();
      ctx.moveTo(0, h * 0.9);
      ctx.quadraticCurveTo(w * 0.5, h * 0.84, w, h * 0.92);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();
      break;
    case 'space':
      ctx.fillStyle = grad([
        [0, '#241a5c'],
        [1, '#05030f'],
      ]);
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 70; i++) blob(rand() * w, rand() * h, 0.8 + rand() * 1.8, `rgba(255,255,255,${0.35 + rand() * 0.5})`);
      blob(w * 0.15, h * 0.85, Math.min(w, h) * 0.3, 'rgba(120,80,255,0.12)');
      break;
    case 'park':
      ctx.fillStyle = grad([
        [0, '#c4ebff'],
        [0.5, '#eaf8ff'],
        [0.5, '#9be07a'],
        [1, '#62b34a'],
      ]);
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(230,200,150,0.7)';
      ctx.beginPath();
      ctx.moveTo(w * 0.42, h * 0.5);
      ctx.lineTo(w * 0.58, h * 0.5);
      ctx.lineTo(w * 0.75, h);
      ctx.lineTo(w * 0.25, h);
      ctx.closePath();
      ctx.fill();
      break;
    case 'food': {
      ctx.fillStyle = '#fff6f6';
      ctx.fillRect(0, 0, w, h);
      const sq = 56;
      ctx.fillStyle = 'rgba(255,90,90,0.18)';
      for (let y = 0; y < h; y += sq) for (let x = (Math.round(y / sq) % 2) * sq; x < w; x += sq * 2) ctx.fillRect(x, y, sq, sq);
      break;
    }
    case 'toys':
      ctx.fillStyle = '#ffe9b8';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#d9a46b';
      ctx.fillRect(0, h * 0.68, w, h * 0.32);
      ctx.strokeStyle = 'rgba(120,70,30,0.25)';
      ctx.lineWidth = 3;
      for (let y = h * 0.68 + 30; y < h; y += 34) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      break;
    case 'shapes':
      ctx.fillStyle = '#fdf6e3';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(0,0,0,0.06)';
      for (let y = 20; y < h; y += 40) for (let x = 20; x < w; x += 40) {
        ctx.beginPath();
        ctx.arc(x, y, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
  }
}

// ------------------------------------------------------------------ your own picture and its changed copy

const PIC_SCALE = 2;
const built = new Map<string, { a: AnyCanvas; b: AnyCanvas }>();

/** A round piece of `from`, drawn by `paint` into a w × w canvas, with a soft edge. */
function softPatch(size: number, paint: (c: Ctx) => void): AnyCanvas {
  const c = makeCanvas(size, size);
  const x = ctx2d(c);
  paint(x);
  const g = x.createRadialGradient(size / 2, size / 2, size * 0.34, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(0,0,0,1)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  x.globalCompositeOperation = 'destination-in';
  x.fillStyle = g;
  x.fillRect(0, 0, size, size);
  x.globalCompositeOperation = 'source-over';
  return c;
}

/** Applies one change to the copy b (made from a). */
export function applyChange(b: Ctx, a: AnyCanvas, c: Change, S: number, pics: Pictures) {
  const R = Math.max(4, c.r - 8);
  const size = Math.ceil(R * 2 * S);
  const at = (img: AnyCanvas) => b.drawImage(img, (c.x - R) * S, (c.y - R) * S, size, size);
  if (c.kind === 'color') {
    const x0 = Math.round((c.x - R) * S);
    const y0 = Math.round((c.y - R) * S);
    const img = b.getImageData(x0, y0, size, size);
    const px = img.data;
    // The colour round the edge of the spot is taken as the background: only what stands out from it
    // (the thing in the spot) changes colour, so it looks like that thing was painted, not a blob.
    let er = 0;
    let eg = 0;
    let eb = 0;
    let en = 0;
    for (let k = 0; k < 64; k++) {
      const a = (k / 64) * Math.PI * 2;
      const ex = Math.round(size / 2 + Math.cos(a) * size * 0.47);
      const ey = Math.round(size / 2 + Math.sin(a) * size * 0.47);
      if (ex < 0 || ey < 0 || ex >= size || ey >= size) continue;
      const i = (ey * size + ex) * 4;
      er += px[i];
      eg += px[i + 1];
      eb += px[i + 2];
      en++;
    }
    if (en) {
      er /= en;
      eg /= en;
      eb /= en;
    }
    turnHue(px, c.hue ?? 150, (p) => {
      const dx = (p % size) - size / 2;
      const dy = Math.floor(p / size) - size / 2;
      const d = Math.hypot(dx, dy) / (size / 2);
      const round = d >= 1 ? 0 : d < 0.7 ? 1 : (1 - d) / 0.3;
      if (!round) return 0;
      const i = p * 4;
      const far = Math.hypot(px[i] - er, px[i + 1] - eg, px[i + 2] - eb);
      return round * clamp01((far - 30) / 50);
    });
    b.putImageData(img, x0, y0);
  } else if (c.kind === 'flip' || c.kind === 'size') {
    at(
      softPatch(size, (x) => {
        x.translate(size / 2, size / 2);
        if (c.kind === 'flip') {
          if (c.turn === 'upside') x.rotate(Math.PI);
          else x.scale(-1, 1);
        } else x.scale(c.zoom ?? 1.4, c.zoom ?? 1.4);
        x.drawImage(a, -c.x * S, -c.y * S);
      }),
    );
  } else if (c.kind === 'missing') {
    at(
      softPatch(size, (x) => {
        x.drawImage(a, -((c.sx ?? c.x) - R) * S, -((c.sy ?? c.y) - R) * S);
      }),
    );
  } else if (c.kind === 'extra' && c.extra) {
    b.save();
    b.setTransform(S, 0, 0, S, 0, 0);
    b.shadowColor = 'rgba(0,0,0,0.35)';
    b.shadowBlur = 10;
    drawThing(b, c.extra, c.extra.x, c.extra.y, c.extra.s, pics, 0);
    b.restore();
  }
}

/** Your picture filling a round's picture box, and its changed copy (made once). */
function pictures2(rp: RoundPlan, pics: Pictures): { a: AnyCanvas; b: AnyCanvas } | null {
  const pic = pics.slots[`scene-${rp.round.picture}`];
  if (!pic) return null;
  const src = pic.frame(0);
  const key = `${rp.index}|${rp.seed}|${rp.round.picture}|${rp.w}x${rp.h}|${JSON.stringify(rp.changes)}`;
  const hit = built.get(key);
  if (hit && (hit as unknown as { src: unknown }).src === src) return hit;
  if (built.size > 12) built.clear();
  const S = PIC_SCALE;
  const cw = Math.round(rp.w * S);
  const ch = Math.round(rp.h * S);
  const a = makeCanvas(cw, ch);
  const ax = ctx2d(a);
  const k = Math.max(cw / pic.w, ch / pic.h);
  ax.drawImage(src, (cw - pic.w * k) / 2, (ch - pic.h * k) / 2, pic.w * k, pic.h * k);
  const b = makeCanvas(cw, ch);
  const bx = ctx2d(b);
  bx.drawImage(a, 0, 0);
  for (const c of rp.changes) applyChange(bx, a, c, S, pics);
  const out = Object.assign({ a, b }, { src });
  built.set(key, out);
  return out;
}

// ------------------------------------------------------------------ one picture box

function panel(ctx: Ctx, plan: Plan, rp: RoundPlan, rect: Rect, changed: boolean, t: number, pics: Pictures) {
  ctx.save();
  ctx.translate(rect.x, rect.y);
  ctx.save();
  roundRect(ctx, 0, 0, rect.w, rect.h, 28);
  ctx.clip();
  const own = rp.scene === 'picture' ? pictures2(rp, pics) : null;
  if (own) ctx.drawImage(changed ? own.b : own.a, 0, 0, rect.w, rect.h);
  else {
    sceneBackground(ctx, rp);
    rp.items.forEach((it, i) => {
      const L = changed ? rp.looks[i] : null;
      if (L?.hidden) return;
      const th: Proto = L?.swap ? { ...L.swap, color: it.color } : { ...it, color: L?.color ?? it.color };
      stamp(ctx, th, it.x + (L?.dx ?? 0), it.y + (L?.dy ?? 0), it.s * (L?.scale ?? 1), pics, t, L?.hue ?? 0, L?.turn);
    });
    if (changed) for (const c of rp.changes) if (c.extra) stamp(ctx, c.extra, c.extra.x, c.extra.y, c.extra.s, pics, t);
  }
  ctx.restore();
  ctx.lineWidth = 10;
  ctx.strokeStyle = plan.recipe.frame;
  roundRect(ctx, 0, 0, rect.w, rect.h, 28);
  ctx.stroke();
  ctx.restore();
}

/** The circles on one picture box. */
function circles(ctx: Ctx, plan: Plan, rp: RoundPlan, rect: Rect, t: number) {
  const ring = plan.recipe.colors.ring;
  rp.changes.forEach((c, i) => {
    const at = rp.circles[i];
    if (t < at) return;
    const sweep = ease((t - at) / 0.32);
    const k = popIn(t, at, 0.35);
    const x = rect.x + c.x;
    const y = rect.y + c.y;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(k, k);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, c.r, -Math.PI / 2, -Math.PI / 2 + sweep * Math.PI * 2);
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.lineWidth = 17;
    ctx.stroke();
    ctx.strokeStyle = ring;
    ctx.lineWidth = 10;
    ctx.stroke();
    // The number of the change, on the ring.
    const bx = Math.cos(-Math.PI / 4) * c.r;
    const by = Math.sin(-Math.PI / 4) * c.r;
    ctx.globalAlpha = clamp01((t - at - 0.15) / 0.2);
    ctx.beginPath();
    ctx.arc(bx, by, 22, 0, Math.PI * 2);
    ctx.fillStyle = ring;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 26px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(i + 1), bx, by + 1);
    ctx.restore();
  });
}

function boxes(ctx: Ctx, plan: Plan, rp: RoundPlan, t: number, pics: Pictures) {
  if (t < rp.panelsIn) return;
  const L = LAYOUT[plan.recipe.layout];
  const out = clamp01((t - (rp.end - TIME.out)) / TIME.out);
  const k = ease((t - rp.panelsIn) / TIME.panelIn);
  const slide = (1 - k) * (plan.recipe.layout === 'stack' ? W : W * 0.6) + out * 40;
  ctx.save();
  ctx.globalAlpha = 1 - out;
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  const draw = (rect: Rect, changed: boolean, dir: number, isB: boolean) => {
    ctx.save();
    ctx.translate(dir * slide, 0);
    ctx.save();
    ctx.shadowBlur = 24;
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    roundRect(ctx, rect.x, rect.y + 6, rect.w, rect.h, 28);
    ctx.fill();
    ctx.restore();
    panel(ctx, plan, rp, rect, changed, t, pics);
    if (isB || plan.recipe.circleBoth) circles(ctx, plan, rp, rect, t);
    ctx.restore();
  };
  draw(L.a, false, -1, false);
  draw(L.b, !showsOriginal(rp, t), 1, true);
  ctx.restore();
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
    const y = 440;
    const done = t >= (rp.circles[rp.circles.length - 1] ?? rp.reveal);
    const now = t >= rp.start && t < rp.end;
    ctx.beginPath();
    ctx.arc(x, y, now ? 10 : 7, 0, Math.PI * 2);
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
  const out = clamp01((t - (rp.panelsIn - 0.05)) / 0.3);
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

// ------------------------------------------------------------------ the timer and the count

export const askText = (plan: Plan, rp: RoundPlan) => plan.recipe.texts.ask.replace(/\{n\}/g, String(rp.changes.length));

function timerBar(ctx: Ctx, plan: Plan, y0: number, word: string, left: number, total: number, hot: boolean) {
  const r = plan.recipe;
  const color = r.colors.accent;
  const hotColor = r.colors.badge;
  if (word) {
    const s = fitFont(ctx, word, 900, 54, 980, EMOJI_FONT);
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

function bottom(ctx: Ctx, plan: Plan, rp: RoundPlan, t: number) {
  const r = plan.recipe;
  const y0 = LAYOUT[r.layout].timerY;
  const ph = phaseOf(rp, t);
  const n = rp.changes.length;
  const last = rp.circles[n - 1] ?? rp.reveal;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  if (ph === 'in' || ph === 'find') {
    const total = rp.round.seconds;
    const left = ph === 'in' ? total : Math.max(0, rp.reveal - t);
    const hot = ph === 'find' && left <= 3;
    ctx.globalAlpha = ease((t - (rp.find - 0.4)) / 0.4);
    timerBar(ctx, plan, y0, askText(plan, rp), left, total, hot);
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
  } else if (t >= rp.reveal && t < rp.end) {
    const out = 1 - clamp01((t - (rp.end - TIME.out)) / TIME.out);
    ctx.globalAlpha = out;
    const found = foundAt(rp, t);
    const allAt = last + 0.45;
    if (t < allAt || !r.texts.answer) {
      // The count, popping on each new circle.
      const k = found ? popIn(t, rp.circles[found - 1], 0.3) : 1;
      const word = r.texts.found.replace(/\{k\}/g, String(found)).replace(/\{n\}/g, String(n));
      ctx.translate(W / 2, y0 + 70);
      ctx.scale(k, k);
      const s = fitFont(ctx, word, 900, 96, 960);
      ctx.font = `900 ${s}px ${FONT}`;
      ctx.lineWidth = 12;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.strokeText(word, 0, 0);
      ctx.fillStyle = found ? r.colors.ring : r.colors.text;
      ctx.fillText(word, 0, 0);
    } else {
      const k = popIn(t, allAt, 0.4);
      const word = r.texts.answer.replace(/\{n\}/g, String(n));
      ctx.translate(W / 2, y0 + 70);
      ctx.scale(k, k);
      const s = fitFont(ctx, word, 900, 92, 960);
      ctx.font = `900 ${s}px ${FONT}`;
      ctx.lineWidth = 12;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.strokeText(word, 0, 0);
      ctx.fillStyle = r.colors.ring;
      ctx.shadowColor = shade(r.colors.ring, 0, 0.6);
      ctx.shadowBlur = 26;
      ctx.fillText(word, 0, 0);
      ctx.shadowBlur = 0;
      // A few sparkles round the words.
      const rand = rng(rp.seed + 7);
      for (let i = 0; i < 10; i++) {
        const a = rand() * Math.PI * 2;
        const d = 260 + rand() * 260 + (t - allAt) * 120;
        const life = clamp01(1 - (t - allAt - rand() * 0.3) / 1.4);
        if (life <= 0) continue;
        ctx.globalAlpha = out * life;
        ctx.fillStyle = i % 2 ? r.colors.accent : r.colors.accent2;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * d, Math.sin(a) * d * 0.35, 6 + rand() * 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

/** Draws the whole frame at time t. The canvas must already be scaled to 1080 × 1920 units. */
export function drawDiffFrame(ctx: Ctx, plan: Plan, t: number, pics: Pictures = { slots: {} }) {
  background(ctx, plan, pics, t);
  header(ctx, plan, t);
  dots(ctx, plan, t);
  intro(ctx, plan, t);
  const rp = roundAt(plan, t);
  if (rp) {
    boxes(ctx, plan, rp, t, pics);
    roundCard(ctx, plan, rp, t);
    bottom(ctx, plan, rp, t);
  }
  outro(ctx, plan, t);
}
