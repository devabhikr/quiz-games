/**
 * Round title cards ("Level 1 · Easy round" with stars), shared by every
 * game. A game draws its own card unless the look picks one of these. The
 * game says the words and colours; the card style says how it looks.
 */
import { bump, chunkyBox, clamp01, easeOutBack, fitText, H, INK, isTall, prog, rand, textBlock, W, withScale, type Ctx } from '../draw/kit';
import { star } from '../mascot';
import { element } from './active';
import { backgroundStyle } from './backgrounds';

export interface CardStyle {
  id: string;
  name: string;
}

export const CARDS: CardStyle[] = [
  { id: 'burst', name: 'Sun rays' },
  { id: 'banner', name: 'Ribbon banner' },
  { id: 'stars', name: 'Starry night' },
  { id: 'split', name: 'Two colours' },
  { id: 'clouds', name: 'Sky and clouds' },
  { id: 'stage', name: 'Stage curtains' },
];

export const cardStyle = (id: string | undefined) => (id ? CARDS.find((c) => c.id === id) : undefined);

export interface TitleCard {
  /** Seconds since the card came in. */
  lt: number;
  colours: [string, string];
  /** "Level 1" */
  level: string;
  /** "Easy round" */
  title: string;
  /** Stars filled out of 3. */
  filled: number;
  /** A smaller line above the title (the game's name). */
  game?: string;
}

function rays(c: Ctx, cx: number, cy: number, t: number) {
  c.save();
  c.translate(cx, cy);
  c.rotate(t * 0.35);
  c.fillStyle = 'rgba(255,255,255,0.1)';
  for (let i = 0; i < 18; i++) {
    c.rotate((Math.PI * 2) / 18);
    if (i % 2) continue;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(2400, -220);
    c.lineTo(2400, 220);
    c.closePath();
    c.fill();
  }
  c.restore();
}

/** Draws the card's backdrop. */
function backdrop(c: Ctx, id: string, d: TitleCard) {
  const [c1, c2] = d.colours;
  if (id === 'stars') {
    backgroundStyle('space')?.draw(c, d.lt, ['#0b1340', '#2a1b5e']);
    return;
  }
  if (id === 'clouds') {
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#5ec8ff');
    g.addColorStop(1, '#c9f0ff');
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
    const r = rand(11);
    c.fillStyle = 'rgba(255,255,255,0.9)';
    for (let i = 0; i < 8; i++) {
      const s = 0.6 + r() * 0.9;
      const speed = 20 + r() * 40;
      const x = ((r() * (W + 600) + d.lt * speed) % (W + 600)) - 300;
      const y = r() * H;
      for (const [dx, dy, rad] of [[0, 0, 70], [70, -30, 90], [150, 0, 70], [75, 20, 80]]) {
        c.beginPath();
        c.arc(x + dx * s, y + dy * s, rad * s, 0, Math.PI * 2);
        c.fill();
      }
    }
    return;
  }
  if (id === 'stage') {
    c.fillStyle = '#2b1238';
    c.fillRect(0, 0, W, H);
    // A spotlight on the middle.
    const g = c.createRadialGradient(W / 2, H * 0.48, 40, W / 2, H * 0.48, W * 0.42);
    g.addColorStop(0, 'rgba(255,240,180,0.55)');
    g.addColorStop(1, 'rgba(255,240,180,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
    // Curtains on both sides, opening a little as the card comes in.
    const open = easeOutBack(prog(d.lt, 0, 0.8));
    for (const side of [0, 1]) {
      const w = W * (0.5 - 0.32 * open);
      const x0 = side ? W - w : 0;
      c.fillStyle = '#c1121f';
      c.fillRect(x0, 0, w, H);
      c.fillStyle = 'rgba(0,0,0,0.18)';
      for (let x = x0 + 30; x < x0 + w; x += 70) c.fillRect(x, 0, 20, H);
    }
    c.fillStyle = '#9d0208';
    c.fillRect(0, 0, W, 70);
    c.fillStyle = '#ffd23f';
    c.fillRect(0, 64, W, 10);
    return;
  }
  if (id === 'split') {
    c.fillStyle = c1;
    c.fillRect(0, 0, W, H);
    c.fillStyle = c2;
    c.beginPath();
    const sway = Math.sin(d.lt * 1.2) * 40;
    c.moveTo(W * 0.62 + sway, 0);
    c.lineTo(W, 0);
    c.lineTo(W, H);
    c.lineTo(W * 0.38 + sway, H);
    c.closePath();
    c.fill();
    return;
  }
  const g = c.createRadialGradient(W / 2, H / 2, 50, W / 2, H / 2, W * 0.7);
  g.addColorStop(0, c1);
  g.addColorStop(1, c2);
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  if (id === 'burst') rays(c, W / 2, H / 2, d.lt);
  if (id === 'banner') {
    const r = rand(5);
    for (let i = 0; i < 40; i++) {
      c.fillStyle = ['#ffd23f', '#ffffff', '#4cc9f0', '#ff6b8b'][i % 4];
      c.globalAlpha = 0.35;
      const x = r() * W;
      const y = (r() * H + d.lt * (40 + r() * 60)) % H;
      c.fillRect(x, y, 14, 8);
    }
    c.globalAlpha = 1;
  }
}

/** Draws a whole round title card (without the hosts). */
export function drawTitleCard(c: Ctx, id: string, d: TitleCard) {
  backdrop(c, id, d);
  if (!isTall()) return titleWords(c, id, d);
  // A Short: the same card, smaller and lower, centred on the tall page.
  c.save();
  c.translate(W / 2, 720);
  c.scale(0.66, 0.66);
  c.translate(-W / 2, -470);
  try {
    titleWords(c, id, d);
  } finally {
    c.restore();
  }
}

function titleWords(c: Ctx, id: string, d: TitleCard) {
  const { lt } = d;
  const cx = W / 2;
  if (d.game) {
    const gk = easeOutBack(prog(lt, 0.2, 0.45));
    element(c, 'question', cx - 700, 120, 1400, 140, () => {
      const ft = fitText(c, d.game!.toUpperCase(), 1300, 1, 84, 40, 900);
      withScale(c, cx, 190, gk, () => textBlock(c, ft.lines, ft.size, cx, 190, '#ffffff', INK, 900));
    }, lt - 0.2);
  }
  const lk = easeOutBack(prog(lt, 0.35, 0.4));
  element(c, 'badge', cx - 190, 280, 380, 100, () => {
    withScale(c, cx, 330, lk, () => {
      chunkyBox(c, cx - 180, 285, 360, 90, 45, '#ffffff', 'rgba(0,0,0,0.25)', 8);
      textBlock(c, [d.level], 54, cx, 333, d.colours[1]);
    });
  }, lt - 0.35);
  const zk = prog(lt, 0.55, 0.5);
  element(c, 'title', cx - 800, 420, 1600, 200, () => {
    if (zk <= 0) return;
    const title = fitText(c, d.title.toUpperCase(), id === 'banner' ? 1180 : 1400, 1, 170, 80, 900);
    if (id === 'banner') {
      const bk = easeOutBack(zk);
      withScale(c, cx, 520, bk, () => {
        c.fillStyle = '#c0392b';
        c.beginPath();
        c.moveTo(cx - 760, 450);
        c.lineTo(cx - 640, 520);
        c.lineTo(cx - 760, 600);
        c.lineTo(cx - 600, 600);
        c.lineTo(cx - 600, 450);
        c.closePath();
        c.moveTo(cx + 760, 450);
        c.lineTo(cx + 640, 520);
        c.lineTo(cx + 760, 600);
        c.lineTo(cx + 600, 600);
        c.lineTo(cx + 600, 450);
        c.closePath();
        c.fill();
        chunkyBox(c, cx - 640, 430, 1280, 180, 26, '#ff4d6d', 'rgba(0,0,0,0.3)', 12);
        textBlock(c, title.lines, Math.min(title.size, 130), cx, 522, '#ffffff', INK, 900);
      });
      return;
    }
    const z = 1 + (1 - easeOutBack(zk)) * 1.6;
    c.save();
    c.globalAlpha *= clamp01(zk * 2.5);
    withScale(c, cx, 520, z, () => textBlock(c, title.lines, title.size, cx, 520 + Math.sin(lt * 2) * 5, '#ffffff', INK, 900));
    c.restore();
  }, lt - 0.55);
  for (let i = 0; i < 3; i++) {
    const k = easeOutBack(prog(lt, 1 + i * 0.18, 0.35));
    const sx = cx - 150 + i * 150;
    const sy = 740 + (i === 1 ? -20 : 0) - bump(prog(lt, 1.6 + i * 0.12, 0.4)) * 20;
    withScale(c, sx, 740, k, () => star(c, sx, sy, 62, i < d.filled ? '#ffd23f' : 'rgba(255,255,255,0.35)', INK, 9));
  }
}
