/**
 * Library: how a part comes in (entrances) and how its text moves (text
 * animations). The game template says WHEN a part comes in (a progress from
 * 0 to 1); the entrance only says HOW, so any entrance fits any game.
 */
import { clamp01, easeOutBack, easeOutCubic } from '../draw/kit';

type Ctx = CanvasRenderingContext2D;

export interface Motion {
  id: string;
  name: string;
}

export const ENTRANCES: Motion[] = [
  { id: 'pop', name: 'Pop' },
  { id: 'slide-right', name: 'Slide from right' },
  { id: 'slide-left', name: 'Slide from left' },
  { id: 'slide-up', name: 'Rise up' },
  { id: 'drop', name: 'Drop' },
  { id: 'bounce', name: 'Bounce' },
  { id: 'zoom', name: 'Zoom' },
  { id: 'spin', name: 'Spin' },
  { id: 'flip', name: 'Flip' },
  { id: 'fade', name: 'Fade' },
  { id: 'swing', name: 'Swing down' },
  { id: 'roll', name: 'Roll in' },
  { id: 'jelly', name: 'Jelly' },
  { id: 'unfold', name: 'Unfold' },
];

/** How a part keeps moving once it is in. */
export const MOVES: Motion[] = [
  { id: 'float', name: 'Float' },
  { id: 'sway', name: 'Sway' },
  { id: 'breathe', name: 'Breathe' },
  { id: 'drift', name: 'Drift' },
  { id: 'hop', name: 'Little hops' },
];

/** What the right answer does at the reveal. */
export const CHEERS: Motion[] = [
  { id: 'wiggle', name: 'Wiggle' },
  { id: 'jump', name: 'Jump' },
  { id: 'grow', name: 'Grow' },
  { id: 'spin', name: 'Spin' },
  { id: 'heartbeat', name: 'Heartbeat' },
  { id: 'jelly', name: 'Jelly' },
];

export const TEXT_ANIMS: Motion[] = [
  { id: 'none', name: 'Still' },
  { id: 'typewriter', name: 'Typewriter' },
  { id: 'words', name: 'Word by word' },
  { id: 'drop', name: 'Letters drop' },
  { id: 'wave', name: 'Wave' },
  { id: 'pulse', name: 'Pulse' },
  { id: 'rainbow', name: 'Rainbow' },
  { id: 'jelly', name: 'Jelly' },
];

export function easeOutBounce(k: number) {
  const n = 7.5625;
  const d = 2.75;
  if (k < 1 / d) return n * k * k;
  if (k < 2 / d) return n * (k -= 1.5 / d) * k + 0.75;
  if (k < 2.5 / d) return n * (k -= 2.25 / d) * k + 0.9375;
  return n * (k -= 2.625 / d) * k + 0.984375;
}

/**
 * Moves the canvas for a part coming in, `k` from 0 (not in yet) to 1 (in).
 * Gives how see-through it should be (0 = hidden). Call inside save/restore.
 */
export function enter(c: Ctx, kind: string, k: number, x: number, y: number, w: number, h: number): number {
  if (k <= 0) return 0;
  if (k >= 1) return 1;
  const cx = x + w / 2;
  const cy = y + h / 2;
  const around = (sx: number, sy: number, rot = 0) => {
    c.translate(cx, cy);
    if (rot) c.rotate(rot);
    c.scale(sx, sy);
    c.translate(-cx, -cy);
  };
  const e = easeOutBack(k);
  switch (kind) {
    case 'slide-right':
      c.translate((1 - e) * 1100, 0);
      return clamp01(k * 3);
    case 'slide-left':
      c.translate(-(1 - e) * 1100, 0);
      return clamp01(k * 3);
    case 'slide-up':
      c.translate(0, (1 - e) * 700);
      return clamp01(k * 3);
    case 'drop':
      c.translate(0, (1 - e) * -620);
      return 1;
    case 'bounce':
      c.translate(0, (1 - easeOutBounce(k)) * -700);
      return 1;
    case 'zoom': {
      const s = 1 + (1 - easeOutCubic(k)) * 1.6;
      around(s, s);
      return clamp01(k * 2);
    }
    case 'spin':
      around(Math.max(0.001, e), Math.max(0.001, e), (1 - easeOutCubic(k)) * -Math.PI);
      return 1;
    case 'flip':
      around(Math.max(0.001, e), 1);
      return 1;
    case 'fade':
      return easeOutCubic(k);
    case 'swing': {
      // Hangs from its top middle and swings down into place.
      const a = (1 - easeOutBack(k)) * -1.2 + Math.sin(k * Math.PI * 3) * 0.2 * (1 - k);
      c.translate(cx, y);
      c.rotate(a);
      c.translate(-cx, -y);
      return clamp01(k * 4);
    }
    case 'roll':
      c.translate(-(1 - easeOutCubic(k)) * 1200, 0);
      around(1, 1, (1 - easeOutCubic(k)) * -Math.PI * 2);
      return clamp01(k * 3);
    case 'jelly': {
      const j = Math.sin(k * Math.PI * 3.5) * (1 - k) * 0.35;
      around(Math.max(0.001, e * (1 + j)), Math.max(0.001, e * (1 - j)));
      return 1;
    }
    case 'unfold':
      around(1, Math.max(0.001, e));
      return clamp01(k * 2);
    default: // pop
      around(Math.max(0.001, e), Math.max(0.001, e));
      return 1;
  }
}

/**
 * Keeps a part moving once it is in. `t` is the time in the scene and `phase`
 * a number per part, so parts side by side don't move together.
 */
export function idle(c: Ctx, kind: string, t: number, phase: number, x: number, y: number, w: number, h: number) {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const a = t + phase;
  const size = Math.min(1, 200 / Math.max(60, h));
  switch (kind) {
    case 'float':
      c.translate(0, Math.sin(a * 2.2) * 12 * size);
      break;
    case 'sway':
      c.translate(cx, cy);
      c.rotate(Math.sin(a * 1.8) * 0.035);
      c.translate(-cx, -cy);
      break;
    case 'breathe': {
      const s = 1 + Math.sin(a * 2.4) * 0.03;
      c.translate(cx, cy);
      c.scale(s, s);
      c.translate(-cx, -cy);
      break;
    }
    case 'drift':
      c.translate(Math.sin(a * 1.3) * 14 * size, Math.cos(a * 1.7) * 6 * size);
      break;
    case 'hop': {
      // A small hop every 1.6 seconds.
      const p = ((a % 1.6) + 1.6) % 1.6;
      c.translate(0, p < 0.4 ? -Math.sin((p / 0.4) * Math.PI) * 16 * size : 0);
      break;
    }
  }
}

/** The right answer's moment at the reveal, `t` seconds after it. Plays for about 1.5 seconds. */
export function cheer(c: Ctx, kind: string, t: number, x: number, y: number, w: number, h: number) {
  if (t < 0 || t > 1.6) return;
  const cx = x + w / 2;
  const cy = y + h / 2;
  const k = t / 1.6;
  const fade = 1 - k;
  const around = (sx: number, sy: number, rot = 0) => {
    c.translate(cx, cy);
    if (rot) c.rotate(rot);
    c.scale(sx, sy);
    c.translate(-cx, -cy);
  };
  switch (kind) {
    case 'wiggle':
      around(1, 1, Math.sin(t * 22) * 0.08 * fade);
      break;
    case 'jump': {
      const p = (t % 0.53) / 0.53;
      c.translate(0, -Math.sin(p * Math.PI) * 60 * fade);
      break;
    }
    case 'grow': {
      const s = 1 + Math.sin(Math.min(1, t / 0.5) * Math.PI) * 0.18;
      around(s, s);
      break;
    }
    case 'spin':
      around(1, 1, easeOutCubic(Math.min(1, t / 0.8)) * Math.PI * 2);
      break;
    case 'heartbeat': {
      const p = t % 0.8;
      const s = 1 + (p < 0.12 ? p / 0.12 : p < 0.24 ? 1 - (p - 0.12) / 0.12 : p < 0.36 ? (p - 0.24) / 0.12 * 0.6 : p < 0.48 ? 0.6 - ((p - 0.36) / 0.12) * 0.6 : 0) * 0.12 * fade;
      around(s, s);
      break;
    }
    case 'jelly': {
      const j = Math.sin(t * 16) * 0.12 * fade;
      around(1 + j, 1 - j);
      break;
    }
  }
}

/** A text animation that changes how the letters are drawn. */
export const animatesText = (kind: string | undefined) => !!kind && kind !== 'none';

const RAINBOW = ['#ff4e6a', '#ff9f1c', '#ffd23f', '#22c55e', '#3fa9f5', '#9b5de5'];

/**
 * Draws centred lines of text with an animation. `at` is the time (s) since
 * the text came in. `font` must already be set on `c`.
 */
export function animatedLines(c: Ctx, kind: string, lines: string[], size: number, x: number, y: number, fill: string, outline: string | undefined, at: number) {
  const lh = size * 1.12;
  const top = y - ((lines.length - 1) * lh) / 2;
  c.textAlign = 'left';
  c.textBaseline = 'middle';
  const total = lines.reduce((n, l) => n + [...l].length, 0);
  let index = 0;
  let wordIndex = 0;
  lines.forEach((line, li) => {
    const chars = [...line];
    const width = c.measureText(line).width;
    const left = x - width / 2;
    const ly = top + li * lh;
    if (kind === 'pulse' || kind === 'jelly') {
      const sx = kind === 'pulse' ? 1 + Math.sin(at * 4) * 0.04 : 1 + Math.sin(at * 6) * 0.05;
      const sy = kind === 'pulse' ? sx : 1 - Math.sin(at * 6) * 0.05;
      c.save();
      c.translate(x, ly);
      c.scale(sx, sy);
      c.translate(-x, -ly);
    }
    let prefix = '';
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      const cx = left + c.measureText(prefix).width;
      prefix += ch;
      const n = index++;
      if (ch === ' ') {
        wordIndex++;
        continue;
      }
      let dy = 0;
      let alpha = 1;
      let col = fill;
      let s = 1;
      switch (kind) {
        case 'typewriter':
          if (at * 28 < n) alpha = 0;
          break;
        case 'words': {
          const k = clamp01((at - wordIndex * 0.14) / 0.25);
          s = easeOutBack(k);
          alpha = k > 0 ? 1 : 0;
          break;
        }
        case 'drop': {
          const k = clamp01((at - (n / Math.max(1, total)) * 0.6) / 0.35);
          dy = (1 - easeOutBounce(k)) * -size * 1.4;
          alpha = k > 0 ? 1 : 0;
          break;
        }
        case 'wave':
          dy = Math.sin(at * 6 - n * 0.45) * size * 0.08;
          break;
        case 'rainbow':
          col = RAINBOW[(n + Math.floor(at * 6)) % RAINBOW.length];
          break;
      }
      if (alpha <= 0 || s <= 0.01) continue;
      const w = c.measureText(ch).width;
      c.save();
      c.globalAlpha *= alpha;
      if (s !== 1) {
        c.translate(cx + w / 2, ly + dy);
        c.scale(s, s);
        c.translate(-(cx + w / 2), -(ly + dy));
      }
      if (outline) {
        c.lineWidth = size * 0.16;
        c.strokeStyle = outline;
        c.lineJoin = 'round';
        c.strokeText(ch, cx, ly + dy);
      }
      c.fillStyle = col;
      c.fillText(ch, cx, ly + dy);
      c.restore();
    }
    wordIndex++;
    if (kind === 'pulse' || kind === 'jelly') c.restore();
  });
  c.textAlign = 'center';
}
