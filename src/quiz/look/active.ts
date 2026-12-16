/**
 * The look of the scene being drawn right now. The renderer sets it before a
 * template draws a scene, so the shared drawing kit (fonts, boxes, the
 * background) and the templates can ask "which font, box, colour?" without
 * passing the look through every call. Drawing is synchronous, so one scene
 * at a time uses it.
 *
 * `element()` marks a part of the scene (the question box, the timer…): it
 * moves and sizes the part as the look says and, while the preview asks for
 * it, remembers where the part was drawn, so a tap on the preview can find it.
 */
import type { ElementStyle, Look, Role } from './types';
import { cheer, enter, idle } from './motion';

/** Where a part was drawn, in pixels of the canvas. */
export interface Hit {
  role: Role;
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Active {
  look: Look;
  /** The part being drawn (null = none). */
  role: Role | null;
  /** Collects where parts are drawn (preview only). */
  hits: Hit[] | null;
  /** Seconds since the part being drawn came in (for text animations). */
  since: number;
  /** Seconds into the scene. */
  lt: number;
}

const A: Active = { look: {}, role: null, hits: null, since: 0, lt: 0 };

/** `lt` is the time in the scene (parts that don't say when they came in use it). */
export function setActive(look: Look, hits: Hit[] | null = null, lt = 0) {
  A.look = look;
  A.role = null;
  A.hits = hits;
  A.since = lt;
  A.lt = lt;
}

export const activeLook = (): Look => A.look;
/** True when a pixel effect plays on the right answer here, so the game's own confetti steps aside for it. */
export const ownConfettiOff = () => A.look.fxOn === true && !!A.look.effects?.right;
export const activeRole = (): Role | null => A.role;
export const activeSince = () => A.since;
export const activeSceneTime = () => A.lt;
/** The font for text drawn now: the part's own, else the block's. */
export const activeFontId = (): string | undefined => (A.role ? A.look.el?.[A.role]?.font : undefined) || A.look.font;
/** The box style for boxes drawn now: the part's own, else the block's. */
export const activeBoxId = (): string | undefined => (A.role ? A.look.el?.[A.role]?.box : undefined) || A.look.box;
/** The text animation for text drawn now (only inside a part). */
export const activeTextAnim = (): string | undefined => (A.role ? A.look.el?.[A.role]?.text : undefined);
/** The style of a part in the scene being drawn (empty = all the template's own). */
export const styleOf = (role: Role): ElementStyle => A.look.el?.[role] ?? {};

/** A colour from the look, or the template's own. */
export const fillOf = (role: Role, fallback: string) => styleOf(role).fill || fallback;
export const inkOf = (role: Role, fallback: string) => styleOf(role).ink || fallback;
/** Answer i's colour: the look's palette, or the template's own. */
export const paletteOf = (i: number, fallback: string[]) => {
  const p = styleOf('option').palette;
  return (p && p.length ? p[i % p.length] : '') || fallback[i % fallback.length];
};

type Ctx = CanvasRenderingContext2D;

/** Records the rectangle (in the current drawing space) as a part, in canvas pixels. */
function record(c: Ctx, role: Role, x: number, y: number, w: number, h: number) {
  if (!A.hits || typeof c.getTransform !== 'function') return;
  const m = c.getTransform();
  const pts = [
    [x, y],
    [x + w, y],
    [x, y + h],
    [x + w, y + h],
  ].map(([px, py]) => [m.a * px + m.c * py + m.e, m.b * px + m.d * py + m.f]);
  const xs = pts.map((q) => q[0]);
  const ys = pts.map((q) => q[1]);
  const x0 = Math.min(...xs);
  const y0 = Math.min(...ys);
  const w0 = Math.max(...xs) - x0;
  const h0 = Math.max(...ys) - y0;
  if (w0 < 1 || h0 < 1) return;
  A.hits.push({ role, x: x0, y: y0, w: w0, h: h0 });
}

/**
 * Draws one part of the scene: moved and sized as its style says, and
 * remembered for taps. `x, y, w, h` is where the template puts it; `since`
 * is how long ago it came in (for its text animation). `right` is set on the
 * right answer only: seconds since the reveal (for its cheer).
 */
export function element(c: Ctx, role: Role, x: number, y: number, w: number, h: number, draw: () => void, since?: number, right?: number) {
  const s = styleOf(role);
  const prev = A.role;
  const prevSince = A.since;
  A.role = role;
  if (since !== undefined) A.since = since;
  c.save();
  const k = s.scale && s.scale > 0 ? s.scale : 1;
  if (s.dx || s.dy) c.translate(s.dx ?? 0, s.dy ?? 0);
  if (k !== 1) {
    c.translate(x + w / 2, y + h / 2);
    c.scale(k, k);
    c.translate(-(x + w / 2), -(y + h / 2));
  }
  record(c, role, x, y, w, h);
  try {
    // The template says when the part comes in; its style says how.
    if (s.enter && since !== undefined) {
      if (since < 0) return;
      const alpha = enter(c, s.enter, Math.min(1, since / 0.55), x, y, w, h);
      if (alpha <= 0) return;
      c.globalAlpha *= alpha;
    }
    // Keeps moving once it is in, each part a little out of step with the others.
    if (s.move) idle(c, s.move, A.lt, (x * 0.013 + y * 0.007) % (Math.PI * 2), x, y, w, h);
    // The right answer's own moment at the reveal.
    if (s.cheer && right !== undefined) cheer(c, s.cheer, right, x, y, w, h);
    draw();
  } finally {
    c.restore();
    A.role = prev;
    A.since = prevSince;
  }
}

/**
 * A template's own entrance progress for a part: when the part's style brings
 * its own entrance, the template draws it fully in (as soon as it is in) and
 * `element()` animates it, so two entrances never fight.
 */
export const ownEntrance = (role: Role, k: number) => (styleOf(role).enter ? (k > 0 ? 1 : 0) : k);

/** The part on top at canvas point (x, y); null = the background. */
export function hitAt(hits: Hit[], x: number, y: number): Hit | null {
  for (let i = hits.length - 1; i >= 0; i--) {
    const h = hits[i];
    if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) return h;
  }
  return null;
}
