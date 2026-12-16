/**
 * Library: changes between scenes. "Cover" changes hide the old scene under a
 * colour and then show the new one (they need no extra canvas); "move"
 * changes move the two whole scenes (they draw each scene on its own canvas).
 * The look of the scene coming in picks one for a new block (round card,
 * intro, ending) and one between the questions of a round.
 */
import { clamp01, easeInOut, easeOutCubic, H, rand, W, type Ctx } from '../draw/kit';
import { star } from '../mascot';

export interface Transition {
  id: string;
  name: string;
  kind: 'cover' | 'move' | 'cut';
}

export const TRANSITIONS: Transition[] = [
  { id: 'splash', name: 'Paint splash', kind: 'cover' },
  { id: 'slide', name: 'Slide', kind: 'move' },
  { id: 'push-up', name: 'Push up', kind: 'move' },
  { id: 'zoom', name: 'Zoom through', kind: 'move' },
  { id: 'flip', name: 'Card flip', kind: 'move' },
  { id: 'circle', name: 'Circle', kind: 'cover' },
  { id: 'wipe', name: 'Wipe', kind: 'cover' },
  { id: 'stars', name: 'Stars', kind: 'cover' },
  { id: 'curtain', name: 'Curtain', kind: 'cover' },
  { id: 'blinds', name: 'Blinds', kind: 'cover' },
  { id: 'bubbles', name: 'Bubbles', kind: 'cover' },
  { id: 'cut', name: 'Straight cut', kind: 'cut' },
];

export const transitionOf = (id: string | undefined) => (id ? TRANSITIONS.find((x) => x.id === id) : undefined);

/** Paint blobs that grow to cover the screen. */
function splash(c: Ctx, cover: number, colour: string, seed: number) {
  const r = rand(seed);
  c.fillStyle = colour;
  for (let i = 0; i < 14; i++) {
    const x = r() * W;
    const y = r() * H;
    const lag = r() * 0.35;
    const k = clamp01((cover - lag) / (1 - lag));
    const rad = easeOutCubic(k) * (420 + r() * 300);
    if (rad <= 0) continue;
    c.beginPath();
    c.arc(x, y, rad, 0, Math.PI * 2);
    c.fill();
    // Drops around the blob.
    for (let j = 0; j < 5; j++) {
      const an = r() * Math.PI * 2;
      const d = rad * (1.05 + r() * 0.35);
      c.beginPath();
      c.arc(x + Math.cos(an) * d, y + Math.sin(an) * d, rad * (0.06 + r() * 0.08), 0, Math.PI * 2);
      c.fill();
    }
  }
}

/**
 * Draws a cover change: `cover` goes 0 → 1 while the old scene is hidden and
 * 1 → 0 while the new one shows. `opening` is true in the second half.
 */
export function drawCover(c: Ctx, id: string, cover: number, opening: boolean, colour: string, seed: number) {
  if (cover <= 0) return;
  const diag = Math.hypot(W, H);
  if (cover > 0.985 && id !== 'circle') {
    c.fillStyle = colour;
    c.fillRect(0, 0, W, H);
    return;
  }
  c.save();
  c.fillStyle = colour;
  switch (id) {
    case 'circle': {
      // A ring closes in to a dot, then opens out again.
      c.beginPath();
      c.rect(0, 0, W, H);
      c.arc(W / 2, H / 2, (1 - cover) * diag * 0.55, 0, Math.PI * 2, true);
      c.fill('evenodd');
      break;
    }
    case 'wipe': {
      // A slanted band crosses the screen, left to right, both halves.
      const k = opening ? 1 - cover : cover;
      const slant = H * 0.35;
      const lead = -slant + k * (W + slant * 2);
      c.beginPath();
      if (!opening) {
        c.moveTo(0, 0);
        c.lineTo(lead + slant, 0);
        c.lineTo(lead, H);
        c.lineTo(0, H);
      } else {
        c.moveTo(lead + slant, 0);
        c.lineTo(W, 0);
        c.lineTo(W, H);
        c.lineTo(lead, H);
      }
      c.closePath();
      c.fill();
      break;
    }
    case 'stars': {
      const r = rand(seed);
      for (let i = 0; i < 16; i++) {
        const x = r() * W;
        const y = r() * H;
        const lag = r() * 0.3;
        const k = clamp01((cover - lag) / (1 - lag));
        const size = easeOutCubic(k) * (460 + r() * 220);
        if (size > 2) star(c, x, y, size, colour, colour, 1);
      }
      break;
    }
    case 'curtain': {
      // Two stage curtains close, then open.
      const half = (W / 2) * easeInOut(cover);
      for (const side of [0, 1]) {
        const x0 = side ? W - half : 0;
        c.fillStyle = colour;
        c.fillRect(x0, 0, half + 2, H);
        c.fillStyle = 'rgba(0,0,0,0.14)';
        for (let x = x0 + 40; x < x0 + half; x += 90) c.fillRect(x, 0, 18, H);
      }
      break;
    }
    case 'blinds': {
      const n = 9;
      const band = H / n;
      for (let i = 0; i < n; i++) {
        const k = clamp01((cover - (i / n) * 0.3) / 0.7);
        c.fillRect(0, i * band, W, band * easeInOut(k) + 1);
      }
      break;
    }
    case 'bubbles': {
      // Bubbles rise from the bottom and fill the screen.
      const r = rand(seed);
      for (let i = 0; i < 40; i++) {
        const x = r() * W;
        const lag = r() * 0.4;
        const k = clamp01((cover - lag) / (1 - lag));
        const rad = 80 + r() * 180;
        const y = H + rad - easeOutCubic(k) * (H + rad * 2) * (0.5 + r() * 0.6);
        c.beginPath();
        c.arc(x, y, rad * (0.4 + k * 1.2), 0, Math.PI * 2);
        c.fill();
      }
      c.fillRect(0, H - H * easeInOut(cover), W, H);
      break;
    }
    default:
      splash(c, cover, colour, seed);
  }
  c.restore();
}

/**
 * Draws a move change from the old scene (canvas `a`) to the new one
 * (canvas `b`), `k` from 0 to 1. The canvases are `scale` × the page.
 */
export function drawMove(c: Ctx, id: string, k: number, a: CanvasImageSource, b: CanvasImageSource, scale: number) {
  const e = easeInOut(k);
  const w = W * scale;
  const h = H * scale;
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  switch (id) {
    case 'push-up':
      c.drawImage(a, 0, -e * h);
      c.drawImage(b, 0, (1 - e) * h);
      break;
    case 'zoom': {
      // The old scene grows and fades as the new one comes from small.
      c.drawImage(b, 0, 0);
      const s = 1 + e * 0.8;
      c.globalAlpha = 1 - e;
      c.drawImage(a, (w - w * s) / 2, (h - h * s) / 2, w * s, h * s);
      c.globalAlpha = 1;
      if (k < 1) {
        const s2 = 0.6 + e * 0.4;
        c.globalAlpha = e;
        c.drawImage(b, (w - w * s2) / 2, (h - h * s2) / 2, w * s2, h * s2);
      }
      break;
    }
    case 'flip': {
      // The old scene turns on its edge, the new one turns back.
      c.fillStyle = '#111';
      c.fillRect(0, 0, w, h);
      const first = k < 0.5;
      const sx = Math.max(0.001, first ? 1 - easeInOut(k * 2) : easeInOut((k - 0.5) * 2));
      c.drawImage(first ? a : b, (w - w * sx) / 2, 0, w * sx, h);
      break;
    }
    default: {
      // Slide to the left, with a soft shadow on the edge.
      c.drawImage(a, -e * w, 0);
      c.drawImage(b, (1 - e) * w, 0);
      c.setTransform(scale, 0, 0, scale, 0, 0);
      const edge = (1 - e) * W;
      const g = c.createLinearGradient(edge - 40, 0, edge, 0);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, 'rgba(0,0,0,0.25)');
      c.fillStyle = g;
      c.fillRect(edge - 40, 0, 40, H);
    }
  }
  c.restore();
}
