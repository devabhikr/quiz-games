/**
 * The quiz mascot, made of parts so your own character can drop in.
 *
 * Every part is a picture of the same size (draw them all on one page, for
 * example 400 × 400, and save each part as its own transparent PNG). The parts
 * are stacked: body, eyes (or closed eyes for a blink), mouth (closed, half or
 * open, picked by how loud the voice is at that moment) and the arm, which
 * turns around the shoulder point. The built-in hosts (Zubo and Dinko) are
 * simple placeholders drawn by code, in `draw/hosts.ts`.
 */
import type { MascotPart } from './model';

export type Img = CanvasImageSource & { width: number; height: number };
export type MakeCanvas = (w: number, h: number) => HTMLCanvasElement;

export const S = 400;
export const INK = '#1d2b53';

/**
 * A canvas maker that makes `sharp` times bigger canvases, already scaled, so
 * parts drawn on the 400 × 400 grid come out bigger. The preview uses 1 (light);
 * a 4K export uses 3 so the hosts stay sharp.
 */
export function sharpMaker(make: MakeCanvas, sharp: number): MakeCanvas {
  if (sharp === 1) return make;
  return (w, h) => {
    const cv = make(Math.round(w * sharp), Math.round(h * sharp));
    cv.getContext('2d')!.scale(sharp, sharp);
    return cv;
  };
}

/** A 400 × 400 part drawn by code. */
export function draw(make: MakeCanvas, f: (c: CanvasRenderingContext2D) => void): Img {
  const cv = make(S, S);
  const c = cv.getContext('2d')!;
  c.lineJoin = 'round';
  c.lineCap = 'round';
  f(c);
  return cv;
}

export function ell(c: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, fill: string, stroke = INK, lw = 8) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
  if (lw) {
    c.lineWidth = lw;
    c.strokeStyle = stroke;
    c.stroke();
  }
}

export function star(c: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string, stroke = INK, lw = 6) {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  c.closePath();
  c.fillStyle = fill;
  c.fill();
  if (lw) {
    c.lineWidth = lw;
    c.strokeStyle = stroke;
    c.stroke();
  }
}

export interface MascotPose {
  /** Seconds (for the bounce, blinks and wave). */
  t: number;
  /** Voice loudness now, 0..1 (picks the mouth). */
  level: number;
  talking: boolean;
  /** Thumbs-up arm instead of the waving arm. */
  thumbs: boolean;
  /** Jump height as a part of the size (0 = on the ground). */
  jump: number;
  /** Mirrored (faces the other way). */
  flip?: boolean;
  /** Arm still, without waving (for a host who is listening). */
  calm?: boolean;
}

/** Which mouth for a voice loudness. */
export const mouthFor = (level: number): MascotPart => (level < 0.12 ? 'mouthClosed' : level < 0.45 ? 'mouthHalf' : 'mouthOpen');

/** Blinks: a short blink about every 3 s (not evenly, so it looks alive). */
export function blinking(t: number): boolean {
  const period = 3.1;
  const k = t % period;
  const second = (t / period) % 3 < 1 ? 1.4 : -1;
  return k < 0.12 || (second > 0 && Math.abs(k - second) < 0.06);
}

/** Draws the mascot with its feet at (x, y + size), `size` wide. */
export function drawMascot(c: CanvasRenderingContext2D, parts: Record<MascotPart, Img>, settings: { shoulder: { x: number; y: number } }, x: number, y: number, size: number, pose: MascotPose) {
  const body = parts.body;
  const k = size / body.width;
  const h = body.height * k;
  const bounce = Math.sin(pose.t * Math.PI * 2 * (pose.talking ? 1.6 : 0.9)) * size * (pose.talking ? 0.012 : 0.008);
  const squash = 1 + Math.sin(pose.t * Math.PI * 2 * 0.9) * 0.012;
  const lift = pose.jump * size;
  c.save();
  if (pose.flip) {
    c.translate(x * 2 + size, 0);
    c.scale(-1, 1);
  }
  // Squash and stretch from the feet.
  c.translate(x + size / 2, y + h - lift + bounce);
  c.scale(1 / squash, squash);
  c.translate(-size / 2, -h);
  // Shadow on the ground (stays down while jumping).
  c.save();
  c.translate(0, lift - bounce);
  c.globalAlpha *= Math.max(0.15, 0.3 - pose.jump * 0.4);
  c.beginPath();
  c.ellipse(size / 2, h * 0.97, size * 0.32 * (1 - pose.jump * 0.5), size * 0.04, 0, 0, Math.PI * 2);
  c.fillStyle = '#000';
  c.fill();
  c.restore();
  c.scale(k, k);
  c.drawImage(body, 0, 0);
  c.drawImage(blinking(pose.t) ? parts.eyesClosed : parts.eyes, 0, 0);
  c.drawImage(parts[pose.talking ? mouthFor(pose.level) : 'mouthClosed'], 0, 0);
  // Arm, turned at the shoulder.
  const sx = settings.shoulder.x * body.width;
  const sy = settings.shoulder.y * body.height;
  const angle = pose.thumbs ? Math.sin(pose.t * 6) * 0.06 : pose.talking && !pose.calm ? -0.75 + Math.sin(pose.t * 9) * 0.45 : Math.sin(pose.t * 2) * 0.08;
  c.translate(sx, sy);
  c.rotate(angle);
  c.translate(-sx, -sy);
  c.drawImage(pose.thumbs ? parts.armThumb : parts.arm, 0, 0);
  c.restore();
}
