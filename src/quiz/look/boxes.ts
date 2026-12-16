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
];

export const boxStyle = (id: string | undefined) => (id ? BOXES.find((b) => b.id === id) : undefined);
