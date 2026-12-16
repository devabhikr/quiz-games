/**
 * The hosts, Zubo (a smart penguin with glasses and a bow tie) and Dinko (a
 * goofy baby dino with red spikes). These built-in parts are simple
 * placeholders drawn by code, the same size and parts as your own art will
 * be (see "Hosts" in the video settings), so the final 3D pictures drop in
 * without changing any template.
 */
import { DEFAULT_SHOULDER, hostShows, type MascotPart, type Speaker } from '../model';
import { draw, drawMascot, ell, INK, sharpMaker, star, type Img, type MakeCanvas } from '../mascot';
import { talking, voiceLevel } from '../talk';
import { chunkyBox, fitText, font, rr, type Ctx } from './kit';
import type { Frame } from '../templates/types';

type Parts = Record<MascotPart, Img>;

const NAVY = '#24407a';
const NAVY_DARK = '#182d57';
const ORANGE = '#ff9f1c';

/** Zubo: navy penguin, white belly and face, round glasses, red bow tie. Faces you. */
export function zuboParts(make: MakeCanvas): Parts {
  const body = draw(make, (c) => {
    ell(c, 150, 376, 42, 16, ORANGE);
    ell(c, 250, 376, 42, 16, ORANGE);
    // Left flipper (does not move), behind the body.
    c.save();
    c.translate(76, 250);
    c.rotate(0.35);
    ell(c, 0, 0, 24, 70, NAVY_DARK);
    c.restore();
    ell(c, 200, 220, 138, 160, NAVY);
    ell(c, 200, 262, 98, 112, '#ffffff', INK, 0);
    // Face: white mask with two bumps for the eyes.
    ell(c, 162, 158, 62, 56, '#ffffff', INK, 0);
    ell(c, 238, 158, 62, 56, '#ffffff', INK, 0);
    // A little hair tuft.
    c.strokeStyle = NAVY_DARK;
    c.lineWidth = 8;
    c.beginPath();
    c.moveTo(196, 62);
    c.quadraticCurveTo(186, 40, 204, 28);
    c.moveTo(206, 62);
    c.quadraticCurveTo(214, 44, 230, 42);
    c.stroke();
    // Cheeks.
    ell(c, 132, 205, 18, 10, 'rgba(255,120,150,0.55)', INK, 0);
    ell(c, 268, 205, 18, 10, 'rgba(255,120,150,0.55)', INK, 0);
    // Bow tie.
    c.fillStyle = '#e63946';
    c.strokeStyle = INK;
    c.lineWidth = 6;
    c.beginPath();
    c.moveTo(200, 262);
    c.lineTo(150, 240);
    c.lineTo(150, 284);
    c.closePath();
    c.moveTo(200, 262);
    c.lineTo(250, 240);
    c.lineTo(250, 284);
    c.closePath();
    c.fill();
    c.stroke();
    ell(c, 200, 262, 14, 14, '#c1121f', INK, 6);
  });
  const glasses = (c: CanvasRenderingContext2D) => {
    c.strokeStyle = '#2b2b2b';
    c.lineWidth = 9;
    for (const x of [160, 240]) {
      c.beginPath();
      c.arc(x, 150, 38, 0, Math.PI * 2);
      c.stroke();
    }
    c.beginPath();
    c.moveTo(198, 148);
    c.quadraticCurveTo(200, 140, 202, 148);
    c.stroke();
  };
  const eyes = draw(make, (c) => {
    for (const x of [160, 240]) {
      ell(c, x, 150, 34, 34, '#ffffff', INK, 0);
      ell(c, x + 4, 156, 14, 16, INK, INK, 0);
      ell(c, x + 9, 149, 5, 5, '#ffffff', INK, 0);
    }
    glasses(c);
  });
  const eyesClosed = draw(make, (c) => {
    c.strokeStyle = INK;
    c.lineWidth = 8;
    for (const x of [160, 240]) {
      c.beginPath();
      c.arc(x, 146, 20, 0.15 * Math.PI, 0.85 * Math.PI);
      c.stroke();
    }
    glasses(c);
  });
  const beak = (open: number) =>
    draw(make, (c) => {
      if (open > 0) ell(c, 200, 200 + open / 2, 18, open / 2 + 4, '#7a1631', INK, 0);
      c.fillStyle = ORANGE;
      c.strokeStyle = INK;
      c.lineWidth = 6;
      c.beginPath();
      c.moveTo(174, 192);
      c.quadraticCurveTo(200, 180, 226, 192);
      c.lineTo(200, 206);
      c.closePath();
      c.fill();
      c.stroke();
      c.beginPath();
      c.moveTo(182, 200 + open);
      c.lineTo(218, 200 + open);
      c.lineTo(200, 216 + open);
      c.closePath();
      c.fill();
      c.stroke();
    });
  const flipper = (cx: number, cy: number, rot: number) => (c: CanvasRenderingContext2D) => {
    c.save();
    c.translate(cx, cy);
    c.rotate(rot);
    ell(c, 0, 0, 25, 68, NAVY_DARK);
    c.restore();
  };
  const arm = draw(make, flipper(322, 270, -0.75));
  const armThumb = draw(make, (c) => {
    flipper(320, 168, 0.55)(c);
    star(c, 352, 108, 22, '#ffd23f');
  });
  return { body, eyes, eyesClosed, mouthClosed: beak(0), mouthHalf: beak(10), mouthOpen: beak(22), arm, armThumb };
}

const GREEN = '#5cc96b';
const GREEN_DARK = '#3a9e4c';
const SPIKE = '#e63946';

/** Dinko: green baby dino with red spikes, uneven eyes and a big snout. Faces right (mirrored when on the right). */
export function dinkoParts(make: MakeCanvas): Parts {
  const body = draw(make, (c) => {
    // Spikes along the back, head to tail.
    const spikes: [number, number, number][] = [
      [168, 72, -0.5], [126, 104, -0.85], [100, 150, -1.15], [92, 204, -1.4], [82, 256, -1.6], [56, 300, -1.9],
    ];
    for (const [x, y, a] of spikes) {
      c.save();
      c.translate(x, y);
      c.rotate(a);
      c.beginPath();
      c.moveTo(-20, 8);
      c.lineTo(0, -30);
      c.lineTo(20, 8);
      c.closePath();
      c.fillStyle = SPIKE;
      c.fill();
      c.lineWidth = 6;
      c.strokeStyle = INK;
      c.stroke();
      c.restore();
    }
    // Tail.
    c.beginPath();
    c.moveTo(110, 300);
    c.quadraticCurveTo(40, 330, 14, 290);
    c.quadraticCurveTo(50, 360, 140, 345);
    c.closePath();
    c.fillStyle = GREEN;
    c.fill();
    c.lineWidth = 8;
    c.strokeStyle = INK;
    c.stroke();
    // Legs.
    ell(c, 150, 372, 40, 20, GREEN_DARK);
    ell(c, 244, 372, 40, 20, GREEN_DARK);
    // Body, back arm, belly.
    ell(c, 196, 284, 104, 92, GREEN);
    ell(c, 140, 270, 22, 14, GREEN_DARK);
    ell(c, 212, 304, 62, 60, '#d4f5b9', INK, 0);
    // Head and long snout.
    ell(c, 206, 150, 100, 84, GREEN);
    ell(c, 292, 178, 74, 50, GREEN);
    c.beginPath();
    c.ellipse(240, 168, 70, 50, 0, 0, Math.PI * 2);
    c.fillStyle = GREEN;
    c.fill();
    // Nostrils and spots.
    ell(c, 340, 160, 6, 4, INK, INK, 0);
    ell(c, 322, 156, 6, 4, INK, INK, 0);
    ell(c, 160, 110, 10, 7, GREEN_DARK, INK, 0);
    ell(c, 140, 160, 7, 5, GREEN_DARK, INK, 0);
    ell(c, 170, 310, 9, 6, GREEN_DARK, INK, 0);
    // Cheek.
    ell(c, 250, 205, 18, 10, 'rgba(255,120,150,0.55)', INK, 0);
  });
  // Uneven eyes: one big, one small, looking two ways (goofy).
  const eyes = draw(make, (c) => {
    ell(c, 232, 118, 34, 36, '#ffffff', INK, 6);
    ell(c, 240, 126, 15, 17, INK, INK, 0);
    ell(c, 245, 119, 5, 6, '#ffffff', INK, 0);
    ell(c, 176, 126, 22, 24, '#ffffff', INK, 6);
    ell(c, 170, 124, 9, 10, INK, INK, 0);
  });
  const eyesClosed = draw(make, (c) => {
    c.strokeStyle = INK;
    c.lineWidth = 8;
    c.beginPath();
    c.arc(232, 114, 22, 0.15 * Math.PI, 0.85 * Math.PI);
    c.stroke();
    c.beginPath();
    c.arc(176, 122, 15, 0.15 * Math.PI, 0.85 * Math.PI);
    c.stroke();
  });
  const mouthClosed = draw(make, (c) => {
    c.strokeStyle = INK;
    c.lineWidth = 8;
    c.beginPath();
    c.moveTo(262, 200);
    c.quadraticCurveTo(306, 222, 348, 192);
    c.stroke();
    // One little tooth.
    c.fillStyle = '#ffffff';
    c.lineWidth = 4;
    c.beginPath();
    c.moveTo(316, 208);
    c.lineTo(324, 206);
    c.lineTo(320, 218);
    c.closePath();
    c.fill();
    c.stroke();
  });
  const mouth = (open: number) =>
    draw(make, (c) => {
      const shape = () => {
        c.beginPath();
        c.moveTo(258, 196);
        c.quadraticCurveTo(306, 196 + open * 2.2, 350, 190);
        c.quadraticCurveTo(306, 204, 258, 196);
        c.closePath();
      };
      shape();
      c.fillStyle = '#7a1631';
      c.fill();
      c.save();
      c.clip();
      ell(c, 302, 196 + open * 1.5, 24, open * 0.5, '#ff6b8b', INK, 0);
      c.restore();
      shape();
      c.lineWidth = 7;
      c.strokeStyle = INK;
      c.stroke();
      c.fillStyle = '#ffffff';
      c.lineWidth = 4;
      for (const x of [286, 318]) {
        c.beginPath();
        c.moveTo(x, 198);
        c.lineTo(x + 9, 198);
        c.lineTo(x + 4, 210);
        c.closePath();
        c.fill();
        c.stroke();
      }
    });
  const limb = (x1: number, y1: number, x2: number, y2: number) => (c: CanvasRenderingContext2D) => {
    c.strokeStyle = INK;
    c.lineWidth = 40;
    c.beginPath();
    c.moveTo(x1, y1);
    c.lineTo(x2, y2);
    c.stroke();
    c.strokeStyle = GREEN_DARK;
    c.lineWidth = 26;
    c.stroke();
  };
  const arm = draw(make, (c) => {
    limb(264, 240, 318, 282)(c);
    ell(c, 322, 286, 22, 20, GREEN_DARK, INK, 6);
  });
  const armThumb = draw(make, (c) => {
    limb(264, 240, 306, 186)(c);
    ell(c, 310, 178, 24, 22, GREEN_DARK, INK, 6);
    ell(c, 312, 146, 9, 18, GREEN_DARK, INK, 6);
  });
  return { body, eyes, eyesClosed, mouthClosed, mouthHalf: mouth(10), mouthOpen: mouth(22), arm, armThumb };
}

/** The built-in hosts' parts. `sharp` makes them bigger (3 for a 4K export; 1 keeps the preview light). */
export function builtinHosts(make: MakeCanvas, sharp = 1): Record<Speaker, Parts> {
  const m = sharpMaker(make, sharp);
  return { zubo: zuboParts(m), dinko: dinkoParts(m) };
}

/** Where a host stands in a frame and what it does. */
export interface HostPlace {
  x: number;
  /** Top of the picture; the feet are near y + size. */
  y: number;
  size: number;
  flip?: boolean;
  thumbs?: boolean;
  jump?: number;
}

/** Where each host was last drawn in this frame (its middle), so an effect can play on it. */
export const hostSpots: Partial<Record<Speaker, { x: number; y: number; size: number }>> = {};
export function forgetHostSpots() {
  delete hostSpots.zubo;
  delete hostSpots.dinko;
}

/** Whether a host is drawn in this frame's block (Video settings › Hosts › Where they show). */
export const hostShown = (f: Frame, who: Speaker) => hostShows(f.p, who, f.s.block);

/** Draws the hosts (when they are on). Each talks when its own voice line plays. */
export function drawHosts(f: Frame, places: Partial<Record<Speaker, HostPlace>>) {
  if (!f.p.hosts.on) return;
  for (const who of ['dinko', 'zubo'] as Speaker[]) {
    const at = places[who];
    if (!at || !hostShown(f, who)) continue;
    hostSpots[who] = { x: at.x + at.size / 2, y: at.y + at.size / 2, size: at.size };
    const art = f.p.hosts[who];
    drawMascot(f.c, f.a.hosts[who], { shoulder: art.shoulder ?? DEFAULT_SHOULDER[who] }, at.x, at.y, at.size, {
      t: f.t + (who === 'dinko' ? 0.7 : 0),
      level: voiceLevel(f.tl, f.t, who),
      talking: talking(f.tl, f.t, who),
      thumbs: !!at.thumbs,
      jump: at.jump ?? 0,
      flip: at.flip,
    });
  }
}

/**
 * A speech bubble with a tail pointing at (tx, ty). Grows in with `k` (0..1).
 * The text wraps to `w` and shrinks to fit 3 lines. With `bottom`, `top` is
 * where its bottom edge goes (so it grows upwards).
 */
export function bubble(c: Ctx, text: string, x: number, top: number, w: number, tx: number, ty: number, k: number, opts: { size?: number; bottom?: boolean; fill?: string } = {}) {
  if (k <= 0 || !text.trim()) return;
  const fill = opts.fill ?? '#ffffff';
  const ft = fitText(c, text, w - 70, 3, opts.size ?? 52, 28);
  const lh = ft.size * 1.15;
  const h = ft.lines.length * lh + 56;
  /** With `bottom`, `top` is where the bubble's bottom edge goes. */
  const y = opts.bottom ? top - h : top;
  const cx = x + w / 2;
  const cy = y + h / 2;
  c.save();
  c.translate(cx, cy);
  c.scale(k, k);
  c.translate(-cx, -cy);
  // Tail.
  const bx = Math.max(x + 60, Math.min(x + w - 60, tx));
  const by = ty > y ? y + h - 4 : y + 4;
  c.beginPath();
  c.moveTo(bx - 28, by);
  c.lineTo(tx, ty);
  c.lineTo(bx + 28, by);
  c.closePath();
  c.fillStyle = fill;
  c.fill();
  c.lineWidth = 6;
  c.strokeStyle = INK;
  c.stroke();
  chunkyBox(c, x, y, w, h, 40, fill, 'rgba(0,0,0,0.18)', 0);
  c.lineWidth = 6;
  c.strokeStyle = INK;
  rr(c, x, y, w, h, 40);
  c.stroke();
  // Hide the tail's join.
  c.beginPath();
  c.moveTo(bx - 22, by);
  c.lineTo(bx + 22, by);
  c.lineWidth = 9;
  c.strokeStyle = fill;
  c.stroke();
  c.font = font(ft.size);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = INK;
  ft.lines.forEach((l, i) => c.fillText(l, cx, y + 28 + lh / 2 + i * lh));
  c.restore();
}
