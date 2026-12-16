/**
 * Library: backgrounds. Each one fills the 1920 × 1080 page, moves gently with
 * time and uses the two colours you pick (some are scenes with their own
 * colours, tinted by yours). Any game can use any of them.
 */
import { H, mix, rand, W } from '../draw/kit';
import { star } from '../mascot';

type Ctx = CanvasRenderingContext2D;

export interface BackgroundStyle {
  id: string;
  name: string;
  /** Colours it starts with when picked. */
  colours: [string, string];
  draw(c: Ctx, t: number, colours: [string, string]): void;
}

const hex = (c: string) => /^#[0-9a-f]{6}$/i.test(c);
const shade = (c: string, k: number) => (hex(c) ? mix(c, k > 0 ? '#ffffff' : '#000000', Math.abs(k)) : c);

function gradient(c: Ctx, a: string, b: string, vertical = false) {
  const g = vertical ? c.createLinearGradient(0, 0, 0, H) : c.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, a);
  g.addColorStop(1, b);
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
}

function puffyCloud(c: Ctx, x: number, y: number, s: number) {
  c.beginPath();
  c.arc(x, y, s * 0.5, 0, Math.PI * 2);
  c.arc(x + s * 0.5, y - s * 0.25, s * 0.6, 0, Math.PI * 2);
  c.arc(x + s * 1.1, y, s * 0.5, 0, Math.PI * 2);
  c.rect(x, y - s * 0.1, s * 1.1, s * 0.6);
  c.fill();
}

export const BACKGROUNDS: BackgroundStyle[] = [
  {
    id: 'bubbles',
    name: 'Bubbles',
    colours: ['#5b3cc4', '#ff7eb3'],
    draw(c, t, [a, b]) {
      gradient(c, a, b);
      const r = rand(7);
      for (let i = 0; i < 16; i++) {
        const x = r() * W;
        const size = 30 + r() * 110;
        const speed = 18 + r() * 40;
        const y = H + size - ((r() * (H + size * 2) + t * speed) % (H + size * 2));
        c.beginPath();
        c.arc(x + Math.sin(t * 0.6 + i) * 20, y, size, 0, Math.PI * 2);
        c.fillStyle = 'rgba(255,255,255,0.08)';
        c.fill();
      }
      for (let i = 0; i < 10; i++) {
        const x = r() * W;
        const y = r() * H;
        const tw = 0.5 + 0.5 * Math.sin(t * 2.2 + i * 1.7);
        c.globalAlpha = 0.25 + tw * 0.45;
        star(c, x, y, 8 + tw * 6, '#ffffff', '#ffffff', 0);
        c.globalAlpha = 1;
      }
    },
  },
  {
    id: 'sunburst',
    name: 'Sun rays',
    colours: ['#ffb703', '#fb5607'],
    draw(c, t, [a, b]) {
      const g = c.createRadialGradient(W / 2, H / 2, 40, W / 2, H / 2, W * 0.7);
      g.addColorStop(0, a);
      g.addColorStop(1, b);
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
      c.save();
      c.translate(W / 2, H / 2);
      c.rotate(t * 0.08);
      c.fillStyle = 'rgba(255,255,255,0.12)';
      for (let i = 0; i < 20; i += 2) {
        const a0 = (i / 20) * Math.PI * 2;
        const a1 = ((i + 1) / 20) * Math.PI * 2;
        c.beginPath();
        c.moveTo(0, 0);
        c.lineTo(Math.cos(a0) * 1600, Math.sin(a0) * 1600);
        c.lineTo(Math.cos(a1) * 1600, Math.sin(a1) * 1600);
        c.closePath();
        c.fill();
      }
      c.restore();
    },
  },
  {
    id: 'dots',
    name: 'Polka dots',
    colours: ['#ff7aa2', '#ffb3c8'],
    draw(c, t, [a, b]) {
      c.fillStyle = a;
      c.fillRect(0, 0, W, H);
      c.fillStyle = b;
      const s = 120;
      const off = (t * 30) % s;
      for (let y = -s; y < H + s; y += s)
        for (let x = -s; x < W + s; x += s) {
          const odd = Math.round((y + s) / s) % 2 ? s / 2 : 0;
          c.beginPath();
          c.arc(x + odd + off, y + off, 22, 0, Math.PI * 2);
          c.fill();
        }
    },
  },
  {
    id: 'stripes',
    name: 'Candy stripes',
    colours: ['#4cc9f0', '#4361ee'],
    draw(c, t, [a, b]) {
      c.fillStyle = a;
      c.fillRect(0, 0, W, H);
      c.fillStyle = b;
      const s = 140;
      const off = (t * 40) % (s * 2);
      for (let x = -H - s * 2 + off; x < W + s; x += s * 2) {
        c.beginPath();
        c.moveTo(x, H);
        c.lineTo(x + s, H);
        c.lineTo(x + s + H, 0);
        c.lineTo(x + H, 0);
        c.closePath();
        c.fill();
      }
    },
  },
  {
    id: 'checker',
    name: 'Checkerboard',
    colours: ['#7ae582', '#25a18e'],
    draw(c, t, [a, b]) {
      c.fillStyle = a;
      c.fillRect(0, 0, W, H);
      c.fillStyle = b;
      const s = 120;
      const off = (t * 25) % (s * 2);
      for (let y = -s * 2; y < H + s; y += s)
        for (let x = -s * 2; x < W + s; x += s) if ((Math.round(x / s) + Math.round(y / s)) % 2 === 0) c.fillRect(x + off, y + off, s, s);
      c.fillStyle = 'rgba(0,0,0,0.08)';
      c.fillRect(0, 0, W, H);
    },
  },
  {
    id: 'night',
    name: 'Night sky',
    colours: ['#0b1d51', '#5b2a86'],
    draw(c, t, [a, b]) {
      gradient(c, a, b, true);
      const r = rand(21);
      for (let i = 0; i < 70; i++) {
        const x = r() * W;
        const y = r() * H;
        const tw = 0.5 + 0.5 * Math.sin(t * (1.5 + r() * 2) + i);
        c.globalAlpha = 0.3 + 0.7 * tw;
        star(c, x, y, 3 + r() * 7, '#ffffff', '#ffffff', 0);
      }
      c.globalAlpha = 1;
      c.beginPath();
      c.arc(1650, 190, 90, 0, Math.PI * 2);
      c.fillStyle = '#fff3c4';
      c.fill();
      c.beginPath();
      c.arc(1690, 160, 80, 0, Math.PI * 2);
      c.fillStyle = a;
      c.fill();
    },
  },
  {
    id: 'sky',
    name: 'Sunny sky',
    colours: ['#5ec8ff', '#c9f0ff'],
    draw(c, t, [a, b]) {
      gradient(c, a, b, true);
      c.fillStyle = 'rgba(255,255,255,0.9)';
      const r = rand(5);
      for (let i = 0; i < 7; i++) {
        const s = 90 + r() * 90;
        const speed = 10 + r() * 20;
        const x = ((r() * (W + 600) + t * speed) % (W + 600)) - 300;
        puffyCloud(c, x, 120 + r() * (H - 300), s);
      }
    },
  },
  {
    id: 'hills',
    name: 'Green hills',
    colours: ['#8fd3ff', '#58b947'],
    draw(c, t, [sky, grass]) {
      gradient(c, sky, shade(sky, 0.5), true);
      c.beginPath();
      c.arc(260, 200, 110, 0, Math.PI * 2);
      c.fillStyle = '#ffd93d';
      c.fill();
      c.save();
      c.translate(260, 200);
      c.rotate(t * 0.3);
      c.strokeStyle = 'rgba(255,217,61,0.6)';
      c.lineWidth = 10;
      for (let i = 0; i < 12; i++) {
        c.rotate(Math.PI / 6);
        c.beginPath();
        c.moveTo(140, 0);
        c.lineTo(190, 0);
        c.stroke();
      }
      c.restore();
      const hill = (y: number, amp: number, col: string, ph: number) => {
        c.beginPath();
        c.moveTo(0, H);
        for (let x = 0; x <= W; x += 40) c.lineTo(x, y + Math.sin(x / 260 + ph) * amp);
        c.lineTo(W, H);
        c.closePath();
        c.fillStyle = col;
        c.fill();
      };
      hill(760, 50, shade(grass, 0.25), 0.5);
      hill(880, 40, grass, 2.1);
    },
  },
  {
    id: 'ocean',
    name: 'Under the sea',
    colours: ['#0096c7', '#023e8a'],
    draw(c, t, [a, b]) {
      gradient(c, a, b, true);
      // Light rays.
      c.fillStyle = 'rgba(255,255,255,0.06)';
      for (let i = 0; i < 6; i++) {
        const x = 200 + i * 320 + Math.sin(t * 0.4 + i) * 40;
        c.beginPath();
        c.moveTo(x, 0);
        c.lineTo(x + 120, 0);
        c.lineTo(x + 320, H);
        c.lineTo(x + 140, H);
        c.closePath();
        c.fill();
      }
      const r = rand(9);
      c.strokeStyle = 'rgba(255,255,255,0.45)';
      c.lineWidth = 3;
      for (let i = 0; i < 26; i++) {
        const x = r() * W;
        const size = 6 + r() * 18;
        const speed = 40 + r() * 70;
        const y = H + 40 - ((r() * (H + 80) + t * speed) % (H + 80));
        c.beginPath();
        c.arc(x + Math.sin(t * 2 + i) * 10, y, size, 0, Math.PI * 2);
        c.stroke();
      }
      c.fillStyle = '#e9c46a';
      c.beginPath();
      c.moveTo(0, H);
      for (let x = 0; x <= W; x += 60) c.lineTo(x, H - 60 - Math.sin(x / 200) * 20);
      c.lineTo(W, H);
      c.fill();
    },
  },
  {
    id: 'confetti',
    name: 'Confetti',
    colours: ['#fff6e0', '#ffe0ec'],
    draw(c, t, [a, b]) {
      gradient(c, a, b);
      const cols = ['#ff6b8b', '#4cc9f0', '#ffd23f', '#22c55e', '#9b5de5'];
      const r = rand(13);
      for (let i = 0; i < 60; i++) {
        const x = r() * W;
        const speed = 50 + r() * 60;
        const y = ((r() * (H + 60) + t * speed) % (H + 60)) - 30;
        c.save();
        c.translate(x + Math.sin(t + i) * 20, y);
        c.rotate(t * (1 + r() * 3) + i);
        c.fillStyle = cols[i % cols.length];
        c.fillRect(-10, -5, 20, 10);
        c.restore();
      }
    },
  },
  {
    id: 'chalk',
    name: 'Chalkboard',
    colours: ['#2f5d50', '#1f3d34'],
    draw(c, t, [a, b]) {
      gradient(c, a, b);
      const r = rand(3);
      c.strokeStyle = 'rgba(255,255,255,0.06)';
      c.lineWidth = 30;
      for (let i = 0; i < 8; i++) {
        c.beginPath();
        c.moveTo(r() * W, r() * H);
        c.quadraticCurveTo(r() * W, r() * H, r() * W, r() * H);
        c.stroke();
      }
      c.lineWidth = 34;
      c.strokeStyle = '#a0682d';
      c.strokeRect(17, 17, W - 34, H - 34);
      c.fillStyle = 'rgba(255,255,255,0.35)';
      c.font = '700 40px sans-serif';
      c.textAlign = 'left';
      c.fillText('½  +  ×  ÷  ★', 80 + Math.sin(t * 0.3) * 6, 1010);
    },
  },
  {
    id: 'paper',
    name: 'Notebook',
    colours: ['#fffdf5', '#7ab8ff'],
    draw(c, _t, [paper, lines]) {
      c.fillStyle = paper;
      c.fillRect(0, 0, W, H);
      c.strokeStyle = lines;
      c.globalAlpha = 0.45;
      c.lineWidth = 3;
      for (let y = 90; y < H; y += 60) {
        c.beginPath();
        c.moveTo(0, y);
        c.lineTo(W, y);
        c.stroke();
      }
      c.globalAlpha = 1;
      c.strokeStyle = '#ff6b8b';
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(160, 0);
      c.lineTo(160, H);
      c.stroke();
    },
  },
  {
    id: 'space',
    name: 'Space',
    colours: ['#120338', '#000000'],
    draw(c, t, [a, b]) {
      const g = c.createRadialGradient(W * 0.7, H * 0.3, 50, W / 2, H / 2, W);
      g.addColorStop(0, a);
      g.addColorStop(1, b);
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
      const r = rand(31);
      for (let i = 0; i < 120; i++) {
        const z = 0.3 + r() * 0.7;
        const x = (((r() * W - t * 40 * z) % W) + W) % W;
        c.globalAlpha = z;
        c.fillStyle = '#ffffff';
        c.fillRect(x, r() * H, 3 * z, 3 * z);
      }
      c.globalAlpha = 1;
      c.beginPath();
      c.arc(1580, 820, 160, 0, Math.PI * 2);
      c.fillStyle = '#ff9e6d';
      c.fill();
      c.save();
      c.translate(1580, 820);
      c.rotate(-0.3);
      c.scale(1, 0.25);
      c.beginPath();
      c.arc(0, 0, 260, 0, Math.PI * 2);
      c.lineWidth = 30;
      c.strokeStyle = 'rgba(255,220,180,0.7)';
      c.stroke();
      c.restore();
    },
  },
];

export const backgroundStyle = (id: string | undefined) => (id ? BACKGROUNDS.find((b) => b.id === id) : undefined);
