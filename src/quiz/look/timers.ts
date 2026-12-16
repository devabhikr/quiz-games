/**
 * Library: timers. Each draws the countdown in the space the game gives its
 * timer (a wide strip), so any game can use any of them. The game decides
 * when the timer runs; the style only decides how it looks.
 */
import { bump, clamp01, font, INK, mix, rr, textBlock, withScale } from '../draw/kit';
import { star } from '../mascot';

type Ctx = CanvasRenderingContext2D;

export interface TimerState {
  /** Part of the time left (1 = full, 0 = empty). */
  left: number;
  /** Seconds shown. */
  secs: number;
  /** Seconds to think in all. */
  think: number;
  /** Time in the scene (for wobbles). */
  lt: number;
  /** The last 3 seconds are running. */
  hurry: boolean;
  /** Main colour. */
  colour: string;
}

export interface TimerStyle {
  id: string;
  name: string;
  draw(c: Ctx, x: number, y: number, w: number, h: number, s: TimerState): void;
}

/** When the time runs, its colour goes from green to yellow to red. */
export const runColour = (left: number, base = '#2ecc71') => (left > 0.5 ? mix(/^#[0-9a-f]{6}$/i.test(base) ? base : '#2ecc71', '#f1c40f', (1 - left) * 2 * 0.6) : mix('#f1c40f', '#e74c3c', (0.5 - left) * 2));

function numberDot(c: Ctx, cx: number, cy: number, r: number, s: TimerState, ring: string) {
  const pulse = s.hurry ? 1 + bump(s.lt % 1) * 0.18 : 1;
  withScale(c, cx, cy, pulse, () => {
    c.beginPath();
    c.arc(cx, cy, r, 0, Math.PI * 2);
    c.fillStyle = '#ffffff';
    c.fill();
    c.lineWidth = r * 0.17;
    c.strokeStyle = ring;
    c.stroke();
    textBlock(c, [String(s.secs)], r * 0.95, cx, cy + r * 0.06, INK, undefined, 900);
  });
}

/** A round timer sits in the middle of the strip, a bit bigger than the strip is tall. */
const roundSpot = (x: number, y: number, w: number, h: number) => ({ cx: x + w / 2, cy: y + h / 2, r: Math.max(56, Math.min(110, h * 1.3)) });

export const TIMERS: TimerStyle[] = [
  {
    id: 'bar',
    name: 'Bar',
    draw(c, x, y, w, h, s) {
      rr(c, x, y, w, h, h / 2);
      c.fillStyle = 'rgba(0,0,0,0.25)';
      c.fill();
      const col = runColour(s.left, s.colour);
      if (s.left > 0) {
        rr(c, x + 6, y + 6, Math.max(h - 12, (w - 12) * s.left), h - 12, (h - 12) / 2);
        c.fillStyle = col;
        c.fill();
      }
      numberDot(c, x, y + h / 2, h * 0.95, s, col);
    },
  },
  {
    id: 'capsule',
    name: 'Striped capsule',
    draw(c, x, y, w, h, s) {
      rr(c, x - 8, y - 8, w + 16, h + 16, (h + 16) / 2);
      c.fillStyle = '#ffffff';
      c.fill();
      rr(c, x, y, w, h, h / 2);
      c.fillStyle = 'rgba(29,43,83,0.85)';
      c.fill();
      const fw = Math.max(h, w * s.left);
      if (s.left > 0) {
        c.save();
        rr(c, x, y, fw, h, h / 2);
        c.clip();
        c.fillStyle = runColour(s.left, s.colour);
        c.fillRect(x, y, fw, h);
        c.fillStyle = 'rgba(255,255,255,0.22)';
        const off = (s.lt * 60) % 40;
        for (let sx = x - 40 + off; sx < x + fw + 40; sx += 40) {
          c.beginPath();
          c.moveTo(sx, y + h);
          c.lineTo(sx + 18, y + h);
          c.lineTo(sx + 18 + h * 0.6, y);
          c.lineTo(sx + h * 0.6, y);
          c.closePath();
          c.fill();
        }
        c.restore();
        star(c, x + fw, y + h / 2 - Math.abs(Math.sin(s.lt * 9)) * 8, h * 0.62, '#ffd23f', INK, 6);
      }
      numberDot(c, x - 56, y + h / 2, 44, s, INK);
    },
  },
  {
    id: 'ring',
    name: 'Ring',
    draw(c, x, y, w, h, s) {
      const { cx, cy, r } = roundSpot(x, y, w, h);
      c.beginPath();
      c.arc(cx, cy, r, 0, Math.PI * 2);
      c.fillStyle = '#ffffff';
      c.fill();
      c.beginPath();
      c.arc(cx, cy, r * 0.82, 0, Math.PI * 2);
      c.lineWidth = r * 0.22;
      c.strokeStyle = 'rgba(0,0,0,0.12)';
      c.stroke();
      if (s.left > 0) {
        c.beginPath();
        c.arc(cx, cy, r * 0.82, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * s.left);
        c.lineCap = 'round';
        c.strokeStyle = runColour(s.left, s.colour);
        c.stroke();
      }
      const pulse = s.hurry ? 1 + bump(s.lt % 1) * 0.2 : 1;
      withScale(c, cx, cy, pulse, () => textBlock(c, [String(s.secs)], r * 0.9, cx, cy + r * 0.06, INK, undefined, 900));
    },
  },
  {
    id: 'pie',
    name: 'Clock',
    draw(c, x, y, w, h, s) {
      const { cx, cy, r } = roundSpot(x, y, w, h);
      c.beginPath();
      c.arc(cx, cy, r, 0, Math.PI * 2);
      c.fillStyle = '#ffffff';
      c.fill();
      c.lineWidth = r * 0.12;
      c.strokeStyle = INK;
      c.stroke();
      if (s.left > 0) {
        c.beginPath();
        c.moveTo(cx, cy);
        c.arc(cx, cy, r * 0.84, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * s.left);
        c.closePath();
        c.fillStyle = runColour(s.left, s.colour);
        c.fill();
      }
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        c.beginPath();
        c.moveTo(cx + Math.cos(a) * r * 0.86, cy + Math.sin(a) * r * 0.86);
        c.lineTo(cx + Math.cos(a) * r * 0.96, cy + Math.sin(a) * r * 0.96);
        c.lineWidth = 5;
        c.strokeStyle = INK;
        c.stroke();
      }
      const a = -Math.PI / 2 + Math.PI * 2 * (1 - s.left);
      c.beginPath();
      c.moveTo(cx, cy);
      c.lineTo(cx + Math.cos(a) * r * 0.75, cy + Math.sin(a) * r * 0.75);
      c.lineWidth = 9;
      c.lineCap = 'round';
      c.strokeStyle = INK;
      c.stroke();
      c.beginPath();
      c.arc(cx, cy, 10, 0, Math.PI * 2);
      c.fillStyle = INK;
      c.fill();
    },
  },
  {
    id: 'blocks',
    name: 'Battery',
    draw(c, x, y, w, h, s) {
      const n = Math.max(3, Math.min(15, Math.round(s.think)));
      const on = Math.ceil(s.left * n - 1e-6);
      rr(c, x - 10, y - 10, w + 20, h + 20, 14);
      c.fillStyle = '#ffffff';
      c.fill();
      c.fillStyle = '#ffffff';
      c.fillRect(x + w + 10, y + h * 0.25, 16, h * 0.5);
      const gap = 6;
      const bw = (w - gap * (n - 1)) / n;
      const col = runColour(s.left, s.colour);
      for (let i = 0; i < n; i++) {
        rr(c, x + i * (bw + gap), y, bw, h, 6);
        c.fillStyle = i < on ? col : 'rgba(0,0,0,0.12)';
        c.fill();
      }
    },
  },
  {
    id: 'number',
    name: 'Big number',
    draw(c, x, y, w, h, s) {
      const { cx, cy, r } = roundSpot(x, y, w, h);
      const k = 1 + bump((s.lt % 1) * 1.6) * (s.hurry ? 0.35 : 0.12);
      withScale(c, cx, cy, k, () => textBlock(c, [String(s.secs)], r * 1.6, cx, cy, s.hurry ? '#ff4e6a' : '#ffffff', INK, 900));
    },
  },
  {
    id: 'fuse',
    name: 'Fuse',
    draw(c, x, y, w, h, s) {
      const cy = y + h / 2;
      c.beginPath();
      c.arc(x + w + 30, cy, h * 1.2, 0, Math.PI * 2);
      c.fillStyle = INK;
      c.fill();
      c.beginPath();
      c.arc(x + w + 30 - h * 0.4, cy - h * 0.4, h * 0.3, 0, Math.PI * 2);
      c.fillStyle = 'rgba(255,255,255,0.35)';
      c.fill();
      const end = x + w * (1 - s.left);
      c.beginPath();
      c.moveTo(end, cy);
      for (let px = end; px <= x + w; px += 20) c.lineTo(px, cy + Math.sin(px / 30) * 6);
      c.lineWidth = 10;
      c.strokeStyle = '#c69c6d';
      c.stroke();
      if (s.left > 0) {
        const r = 18 + Math.sin(s.lt * 30) * 6;
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2 + s.lt * 8;
          c.beginPath();
          c.moveTo(end, cy);
          c.lineTo(end + Math.cos(a) * r * 1.6, cy + Math.sin(a) * r * 1.6);
          c.lineWidth = 4;
          c.strokeStyle = i % 2 ? '#ffd23f' : '#ff6b35';
          c.stroke();
        }
      }
      c.font = font(h * 0.9, 900);
      textBlock(c, [String(s.secs)], h * 0.9, x + w + 30, cy + 3, '#ffffff', undefined, 900);
    },
  },
  {
    id: 'hourglass',
    name: 'Sand timer',
    draw(c, x, y, w, h, s) {
      const { cx, cy, r } = roundSpot(x, y, w, h);
      const hw = r * 0.6;
      const hh = r;
      c.lineWidth = 8;
      c.strokeStyle = '#8d5524';
      c.fillStyle = 'rgba(255,255,255,0.85)';
      c.beginPath();
      c.moveTo(cx - hw, cy - hh);
      c.lineTo(cx + hw, cy - hh);
      c.lineTo(cx + 8, cy);
      c.lineTo(cx + hw, cy + hh);
      c.lineTo(cx - hw, cy + hh);
      c.lineTo(cx - 8, cy);
      c.closePath();
      c.fill();
      c.stroke();
      const sand = runColour(s.left, '#f4a261');
      const top = clamp01(s.left);
      c.fillStyle = sand;
      c.beginPath();
      c.moveTo(cx - hw * top, cy - hh * top);
      c.lineTo(cx + hw * top, cy - hh * top);
      c.lineTo(cx, cy);
      c.closePath();
      c.fill();
      const bot = 1 - top;
      c.beginPath();
      c.moveTo(cx - hw, cy + hh);
      c.lineTo(cx + hw, cy + hh);
      c.lineTo(cx + hw * (1 - bot * 0.9), cy + hh * (1 - bot * 0.9));
      c.lineTo(cx - hw * (1 - bot * 0.9), cy + hh * (1 - bot * 0.9));
      c.closePath();
      c.fill();
      if (s.left > 0 && s.left < 1) c.fillRect(cx - 3, cy, 6, hh);
      c.fillStyle = '#8d5524';
      rr(c, cx - hw - 16, cy - hh - 18, hw * 2 + 32, 18, 6);
      c.fill();
      rr(c, cx - hw - 16, cy + hh, hw * 2 + 32, 18, 6);
      c.fill();
      textBlock(c, [String(s.secs)], r * 0.55, cx + hw + r * 0.7, cy, '#ffffff', INK, 900);
    },
  },
];

export const timerStyle = (id: string | undefined) => (id ? TIMERS.find((t) => t.id === id) : undefined);

/** The timer's state at time `lt` in a question. */
export function timerState(tm: { think: number; timerEnd: number; reveal: number }, lt: number, colour = '#2ecc71'): TimerState {
  const think = tm.timerEnd - tm.think;
  const left = clamp01(1 - (lt - tm.think) / think);
  const secs = lt < tm.think ? Math.round(think) : Math.max(0, Math.ceil(left * think - 1e-6));
  return { left, secs, think, lt, hurry: lt >= tm.think && lt < tm.reveal && secs <= 3, colour };
}
