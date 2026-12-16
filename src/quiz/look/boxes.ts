/**
 * Library: box styles. Each one draws a box in any colour and size, so every
 * game can use any of them. Add a style by adding an entry here.
 */
import { mix, rr } from '../draw/kit';

type Ctx = CanvasRenderingContext2D;

export interface BoxOpts {
  fill: string;
  /** Corner radius the template asked for. */
  r: number;
  /** Depth of the 3D edge the template asked for. */
  depth: number;
  edge: string;
}

export interface BoxStyle {
  id: string;
  name: string;
  draw(c: Ctx, x: number, y: number, w: number, h: number, o: BoxOpts): void;
}

const INK = '#1d2b53';

/** A colour as #rrggbb (named and rgb() colours pass through as they are). */
const hex = (c: string) => (/^#[0-9a-f]{6}$/i.test(c) ? c : null);
const lighten = (c: string, k: number) => (hex(c) ? mix(c, '#ffffff', k) : c);
const darken = (c: string, k: number) => (hex(c) ? mix(c, '#000000', k) : c);

function chunky(c: Ctx, x: number, y: number, w: number, h: number, o: BoxOpts) {
  rr(c, x, y + o.depth, w, h, o.r);
  c.fillStyle = o.edge;
  c.fill();
  rr(c, x, y, w, h, o.r);
  c.fillStyle = o.fill;
  c.fill();
}

/** A rounded rectangle with bumps all round, like a cloud. */
function cloudPath(c: Ctx, x: number, y: number, w: number, h: number) {
  const r = Math.max(14, Math.min(w, h) * 0.16);
  const nx = Math.max(2, Math.round(w / (r * 1.6)));
  const ny = Math.max(1, Math.round(h / (r * 1.6)));
  c.beginPath();
  for (let i = 0; i < nx; i++) c.arc(x + (w * (i + 0.5)) / nx, y, r, Math.PI, 0);
  for (let i = 0; i < ny; i++) c.arc(x + w, y + (h * (i + 0.5)) / ny, r, -Math.PI / 2, Math.PI / 2);
  for (let i = nx - 1; i >= 0; i--) c.arc(x + (w * (i + 0.5)) / nx, y + h, r, 0, Math.PI);
  for (let i = ny - 1; i >= 0; i--) c.arc(x, y + (h * (i + 0.5)) / ny, r, Math.PI / 2, (Math.PI * 3) / 2);
  c.closePath();
}

export const BOXES: BoxStyle[] = [
  { id: 'chunky', name: 'Chunky 3D', draw: chunky },
  {
    id: 'flat',
    name: 'Flat',
    draw(c, x, y, w, h, o) {
      rr(c, x, y, w, h, o.r);
      c.fillStyle = o.fill;
      c.fill();
    },
  },
  {
    id: 'pill',
    name: 'Pill',
    draw(c, x, y, w, h, o) {
      c.save();
      c.shadowColor = 'rgba(0,0,0,0.25)';
      c.shadowBlur = 18;
      c.shadowOffsetY = 6;
      rr(c, x, y, w, h, h / 2);
      c.fillStyle = o.fill;
      c.fill();
      c.restore();
    },
  },
  {
    id: 'comic',
    name: 'Comic',
    draw(c, x, y, w, h, o) {
      const r = Math.min(o.r, 18);
      rr(c, x + 10, y + 10, w, h, r);
      c.fillStyle = INK;
      c.fill();
      rr(c, x, y, w, h, r);
      c.fillStyle = o.fill;
      c.fill();
      c.lineWidth = 7;
      c.strokeStyle = INK;
      c.stroke();
    },
  },
  {
    id: 'sticker',
    name: 'Sticker',
    draw(c, x, y, w, h, o) {
      c.save();
      c.shadowColor = 'rgba(0,0,0,0.3)';
      c.shadowBlur = 16;
      c.shadowOffsetY = 8;
      rr(c, x - 10, y - 10, w + 20, h + 20, o.r + 10);
      c.fillStyle = '#ffffff';
      c.fill();
      c.restore();
      rr(c, x, y, w, h, o.r);
      c.fillStyle = o.fill;
      c.fill();
    },
  },
  {
    id: 'glossy',
    name: 'Glossy',
    draw(c, x, y, w, h, o) {
      rr(c, x, y + o.depth * 0.6, w, h, o.r);
      c.fillStyle = darken(o.fill, 0.35);
      c.fill();
      const g = c.createLinearGradient(0, y, 0, y + h);
      g.addColorStop(0, lighten(o.fill, 0.35));
      g.addColorStop(1, darken(o.fill, 0.1));
      rr(c, x, y, w, h, o.r);
      c.fillStyle = g;
      c.fill();
      rr(c, x + w * 0.04, y + h * 0.08, w * 0.92, h * 0.36, Math.min(o.r, h * 0.18));
      c.fillStyle = 'rgba(255,255,255,0.35)';
      c.fill();
    },
  },
  {
    id: 'neon',
    name: 'Neon',
    draw(c, x, y, w, h, o) {
      rr(c, x, y, w, h, o.r);
      c.fillStyle = 'rgba(10,8,40,0.78)';
      c.fill();
      c.save();
      c.shadowColor = o.fill;
      c.shadowBlur = 26;
      c.lineWidth = 8;
      c.strokeStyle = lighten(o.fill, 0.25);
      c.stroke();
      c.restore();
    },
  },
  {
    id: 'outline',
    name: 'Outline',
    draw(c, x, y, w, h, o) {
      rr(c, x, y, w, h, o.r);
      c.fillStyle = 'rgba(255,255,255,0.94)';
      c.fill();
      c.lineWidth = 10;
      c.strokeStyle = o.fill;
      c.stroke();
    },
  },
  {
    id: 'cloud',
    name: 'Cloud',
    draw(c, x, y, w, h, o) {
      c.save();
      c.translate(0, 8);
      cloudPath(c, x, y, w, h);
      c.fillStyle = 'rgba(0,0,0,0.18)';
      c.fill();
      c.restore();
      cloudPath(c, x, y, w, h);
      c.fillStyle = o.fill;
      c.fill();
    },
  },
  {
    id: 'ribbon',
    name: 'Ribbon',
    draw(c, x, y, w, h, o) {
      const n = Math.min(h * 0.45, w * 0.12);
      const path = (dy: number) => {
        c.beginPath();
        c.moveTo(x - n * 0.4, y + dy);
        c.lineTo(x + w + n * 0.4, y + dy);
        c.lineTo(x + w + n * 0.4 - n, y + h / 2 + dy);
        c.lineTo(x + w + n * 0.4, y + h + dy);
        c.lineTo(x - n * 0.4, y + h + dy);
        c.lineTo(x - n * 0.4 + n, y + h / 2 + dy);
        c.closePath();
      };
      path(o.depth * 0.7);
      c.fillStyle = darken(o.fill, 0.35);
      c.fill();
      path(0);
      c.fillStyle = o.fill;
      c.fill();
    },
  },
  {
    id: 'block',
    name: 'Blocky',
    draw(c, x, y, w, h, o) {
      c.fillStyle = darken(o.fill, 0.4);
      c.fillRect(x + 8, y + 8, w, h);
      c.fillStyle = o.fill;
      c.fillRect(x, y, w, h);
      c.fillStyle = 'rgba(255,255,255,0.25)';
      c.fillRect(x, y, w, 8);
    },
  },
  {
    id: 'bubble',
    name: 'Speech bubble',
    draw(c, x, y, w, h, o) {
      const r = Math.min(o.r + 10, h / 2);
      const tail = () => {
        c.beginPath();
        c.moveTo(x + w * 0.16, y + h - 4);
        c.lineTo(x + w * 0.1, y + h + Math.min(40, h * 0.35));
        c.lineTo(x + w * 0.28, y + h - 4);
        c.closePath();
      };
      c.save();
      c.translate(0, 7);
      rr(c, x, y, w, h, r);
      c.fillStyle = 'rgba(0,0,0,0.2)';
      c.fill();
      tail();
      c.fill();
      c.restore();
      c.fillStyle = o.fill;
      rr(c, x, y, w, h, r);
      c.fill();
      tail();
      c.fill();
    },
  },
  {
    id: 'candy',
    name: 'Candy stripes',
    draw(c, x, y, w, h, o) {
      rr(c, x, y + o.depth * 0.7, w, h, o.r);
      c.fillStyle = darken(o.fill, 0.35);
      c.fill();
      c.save();
      rr(c, x, y, w, h, o.r);
      c.fillStyle = o.fill;
      c.fill();
      c.clip();
      const step = Math.max(28, Math.min(w, h) * 0.32);
      c.fillStyle = 'rgba(255,255,255,0.28)';
      for (let i = -h; i < w + h; i += step * 2) {
        c.beginPath();
        c.moveTo(x + i, y + h);
        c.lineTo(x + i + step, y + h);
        c.lineTo(x + i + step + h, y);
        c.lineTo(x + i + h, y);
        c.closePath();
        c.fill();
      }
      c.restore();
    },
  },
  {
    id: 'wood',
    name: 'Wooden sign',
    draw(c, x, y, w, h, o) {
      const f = Math.max(8, Math.min(14, h * 0.1));
      rr(c, x - f, y - f + 8, w + f * 2, h + f * 2, o.r + f / 2);
      c.fillStyle = '#5b3416';
      c.fill();
      const g = c.createLinearGradient(0, y - f, 0, y + h + f);
      g.addColorStop(0, '#b87333');
      g.addColorStop(1, '#8a5224');
      rr(c, x - f, y - f, w + f * 2, h + f * 2, o.r + f / 2);
      c.fillStyle = g;
      c.fill();
      rr(c, x, y, w, h, o.r);
      c.fillStyle = o.fill;
      c.fill();
      c.fillStyle = '#e8c27a';
      for (const nx of [x - f / 2, x + w + f / 2]) {
        c.beginPath();
        c.arc(nx, y + h / 2, f * 0.28, 0, Math.PI * 2);
        c.fill();
      }
    },
  },
  {
    id: 'gummy',
    name: 'Jelly',
    draw(c, x, y, w, h, o) {
      c.save();
      c.shadowColor = darken(o.fill, 0.3);
      c.shadowBlur = 20;
      c.shadowOffsetY = 8;
      rr(c, x, y, w, h, Math.max(o.r, h * 0.3));
      const g = c.createRadialGradient(x + w * 0.35, y + h * 0.3, 4, x + w / 2, y + h / 2, Math.max(w, h) * 0.75);
      g.addColorStop(0, lighten(o.fill, 0.45));
      g.addColorStop(0.6, o.fill);
      g.addColorStop(1, darken(o.fill, 0.25));
      c.fillStyle = g;
      c.fill();
      c.restore();
      c.beginPath();
      c.ellipse(x + w * 0.28, y + h * 0.26, w * 0.16, h * 0.1, -0.25, 0, Math.PI * 2);
      c.fillStyle = 'rgba(255,255,255,0.55)';
      c.fill();
    },
  },
  {
    id: 'stitched',
    name: 'Stitched patch',
    draw(c, x, y, w, h, o) {
      rr(c, x, y + 6, w, h, o.r);
      c.fillStyle = 'rgba(0,0,0,0.2)';
      c.fill();
      rr(c, x, y, w, h, o.r);
      c.fillStyle = o.fill;
      c.fill();
      const i = Math.max(8, Math.min(16, h * 0.1));
      c.save();
      rr(c, x + i, y + i, w - i * 2, h - i * 2, Math.max(4, o.r - i));
      c.setLineDash([14, 10]);
      c.lineWidth = 4;
      c.strokeStyle = 'rgba(255,255,255,0.85)';
      c.stroke();
      c.restore();
    },
  },
  {
    id: 'pixel',
    name: 'Pixel game',
    draw(c, x, y, w, h, o) {
      const p = Math.max(6, Math.min(14, h * 0.08));
      // A box with stepped corners, like an old video game.
      const steps = (bx: number, by: number, bw: number, bh: number, col: string) => {
        c.fillStyle = col;
        c.fillRect(bx + p * 2, by, bw - p * 4, bh);
        c.fillRect(bx + p, by + p, bw - p * 2, bh - p * 2);
        c.fillRect(bx, by + p * 2, bw, bh - p * 4);
      };
      steps(x, y + p, w, h, darken(INK, 0.2));
      steps(x, y, w, h, INK);
      steps(x + p, y + p, w - p * 2, h - p * 2, o.fill);
      c.fillStyle = 'rgba(255,255,255,0.35)';
      c.fillRect(x + p * 3, y + p * 2, w - p * 6, p);
    },
  },
  {
    id: 'ticket',
    name: 'Ticket',
    draw(c, x, y, w, h, o) {
      const n = Math.min(h * 0.22, 30);
      const path = (dy: number) => {
        const r = Math.min(o.r, h * 0.2);
        c.beginPath();
        c.moveTo(x + r, y + dy);
        c.lineTo(x + w - r, y + dy);
        c.arcTo(x + w, y + dy, x + w, y + r + dy, r);
        c.lineTo(x + w, y + h / 2 - n + dy);
        c.arc(x + w, y + h / 2 + dy, n, -Math.PI / 2, Math.PI / 2, true);
        c.lineTo(x + w, y + h - r + dy);
        c.arcTo(x + w, y + h + dy, x + w - r, y + h + dy, r);
        c.lineTo(x + r, y + h + dy);
        c.arcTo(x, y + h + dy, x, y + h - r + dy, r);
        c.lineTo(x, y + h / 2 + n + dy);
        c.arc(x, y + h / 2 + dy, n, Math.PI / 2, -Math.PI / 2, true);
        c.lineTo(x, y + r + dy);
        c.arcTo(x, y + dy, x + r, y + dy, r);
        c.closePath();
      };
      path(o.depth * 0.6);
      c.fillStyle = darken(o.fill, 0.35);
      c.fill();
      path(0);
      c.fillStyle = o.fill;
      c.fill();
      c.save();
      c.setLineDash([10, 9]);
      c.lineWidth = 3;
      c.strokeStyle = 'rgba(255,255,255,0.6)';
      c.beginPath();
      c.moveTo(x + n * 1.6, y + 8);
      c.lineTo(x + n * 1.6, y + h - 8);
      c.stroke();
      c.restore();
    },
  },
];

export const boxStyle = (id: string | undefined) => (id ? BOXES.find((b) => b.id === id) : undefined);
