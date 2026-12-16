/**
 * Library: pixel effects. Small pixel-art effects (confetti, a firework, a
 * sparkle burst, falling stars, a puff of smoke, a comic POW) from pixelfx
 * (MIT, see `vendor/pixelfx/NOTICE.md`), played on top of the scene at a
 * moment the game already has: the intro, the round card, the right answer,
 * Dinko's wrong guess and the ending. They are off until you pick one.
 *
 * Each effect is simulated in its own small pixel picture and drawn scaled up
 * with hard pixel edges. It is stepped at a fixed 120 steps a second from the
 * moment it starts, so the same time always gives the same picture: in the
 * preview, when you scrub back, and in the 4K 60 fps export.
 */
import { clearFrame, composite, createFrame, createFx, MODULES, type PfxFrame, type PfxInstance } from '../vendor/pixelfx/all.js';
import { H, isTall, W } from '../draw/kit';
import type { Ctx } from '../draw/kit';
import { hostSpots } from '../draw/hosts';
import type { MakeCanvas } from '../mascot';

/** The moments an effect can play at. */
export type FxSlot = 'intro' | 'round' | 'right' | 'wrong' | 'end';

export const FX_SLOTS: { id: FxSlot; name: string }[] = [
  { id: 'intro', name: 'Intro' },
  { id: 'round', name: 'Round card' },
  { id: 'right', name: 'Right answer' },
  { id: 'wrong', name: 'Dinko was wrong' },
  { id: 'end', name: 'Ending' },
];

/** A good pick for each moment, for "Try pixel effects". */
export const FX_SUGGESTED: Record<FxSlot, string> = { intro: 'starfall', round: 'firework', right: 'confetti', wrong: 'poof', end: 'confetti' };

type Spot = 'middle' | 'floor' | 'sky' | 'dinko';

export interface PixelEffect {
  id: keyof typeof MODULES;
  name: string;
  /** Where it plays on the page. */
  spot: Spot;
  /** Page pixels per effect pixel on the wide page. */
  px: number;
}

export const PIXEL_EFFECTS: PixelEffect[] = [
  { id: 'confetti', name: 'Confetti', spot: 'floor', px: 7 },
  { id: 'firework', name: 'Firework', spot: 'sky', px: 4 },
  { id: 'sparkle', name: 'Sparkle burst', spot: 'middle', px: 7 },
  { id: 'starfall', name: 'Falling stars', spot: 'floor', px: 7 },
  { id: 'poof', name: 'Puff of smoke', spot: 'dinko', px: 5 },
  { id: 'pow', name: 'Comic POW!', spot: 'dinko', px: 4 },
];
export const pixelEffect = (id: string) => PIXEL_EFFECTS.find((e) => e.id === id);
export const effectName = (id: string) => pixelEffect(id)?.name ?? id;

/** Which moment a game's sound marks (the same cue the sound plays on). */
export function fxSlotOf(src: string, template: string): FxSlot | null {
  if (template === 'intro' || template === 'sting') return src === 'sfx:whoosh' ? 'intro' : null;
  if (template === 'outro') return src === 'sfx:clap' ? 'end' : null;
  if (src === 'sfx:yes') return 'right';
  if (src === 'sfx:wrong') return 'wrong';
  if (src === 'sfx:tada') return 'round';
  return null;
}

/** One effect on the timeline: what, when it starts, and the end of its scene (it fades out there). */
export interface FxCue {
  id: string;
  start: number;
  until: number;
}

/** How long an effect plays. */
export const fxLength = (id: string) => {
  const e = pixelEffect(id);
  return e ? MODULES[e.id].meta.duration : 0;
};

const FADE = 0.3;
const STEP = 1 / 120;

function anchor(spot: Spot): { x: number; y: number } {
  const tall = isTall();
  switch (spot) {
    case 'floor':
      return { x: W / 2, y: H * 0.99 };
    case 'sky':
      return { x: W / 2, y: H * (tall ? 0.3 : 0.34) };
    case 'dinko': {
      // On Dinko, where this frame drew him.
      const d = hostSpots.dinko;
      if (d) return { x: d.x, y: d.y + d.size * 0.25 };
      return tall ? { x: 920, y: 1700 } : { x: 1780, y: 960 };
    }
    default:
      return { x: W / 2, y: H * (tall ? 0.55 : 0.62) };
  }
}

interface Live {
  fx: PfxInstance;
  steps: number;
  frame: PfxFrame;
  pixels: HTMLCanvasElement | null;
}
const live = new Map<string, Live>();

function liveFor(cue: FxCue, e: PixelEffect, steps: number): Live {
  const key = `${cue.id}@${cue.start}`;
  let l = live.get(key);
  if (!l || l.steps > steps) {
    const mod = MODULES[e.id];
    const [w, h] = mod.meta.size;
    const [ox, oy] = mod.meta.origin;
    l = { fx: createFx(mod, { x: ox, y: oy }), steps: 0, frame: createFrame(w, h), pixels: l?.pixels ?? null };
    live.set(key, l);
    // Keep only a handful alive (an export walks forward through them one by one).
    if (live.size > 12) live.delete(live.keys().next().value!);
  }
  while (l.steps < steps) {
    l.fx.update(STEP);
    l.steps++;
  }
  return l;
}

/** Draws every effect that is playing at time t, on top of the scene. */
export function drawEffects(c: Ctx, cues: FxCue[] | undefined, t: number, make: MakeCanvas) {
  if (!cues?.length) return;
  for (const cue of cues) {
    const e = pixelEffect(cue.id);
    if (!e) continue;
    const lt = t - cue.start;
    const len = fxLength(cue.id);
    if (lt < 0 || lt >= len || t >= cue.until + FADE) continue;
    const fade = t > cue.until ? 1 - (t - cue.until) / FADE : 1;
    const l = liveFor(cue, e, Math.floor(lt / STEP + 1e-6));
    const { w, h } = l.frame;
    clearFrame(l.frame);
    l.fx.draw(l.frame);
    if (!l.pixels || l.pixels.width !== w || l.pixels.height !== h) l.pixels = make(w, h);
    const g = l.pixels.getContext('2d');
    const img = g?.createImageData(w, h);
    if (!g || !img || !(img.data instanceof Uint8ClampedArray)) continue;
    composite(l.frame, img.data, null);
    g.putImageData(img, 0, 0);
    const px = e.px * (isTall() ? 0.8 : 1);
    const [ox, oy] = MODULES[e.id].meta.origin;
    const at = anchor(e.spot);
    c.save();
    c.globalAlpha *= Math.max(0, fade);
    c.imageSmoothingEnabled = false;
    c.drawImage(l.pixels, at.x - ox * px, at.y - oy * px, w * px, h * px);
    c.restore();
  }
}
