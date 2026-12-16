/**
 * Drawing your own pictures and videos: in a box, fitted (all of it shows) or
 * filling the box (the edges are cut off). A file that is missing in this
 * browser draws a clear note instead, so the video still plays.
 */
import { clamp01, FONT, type Assets, type Ctx } from './kit';
import { enter } from '../look/motion';
import { overlayWindow } from '../timeline';
import type { Frame } from '../templates/types';

/** What a missing or not-yet-picked file says on screen. */
export function missingNote(src: string, kind: 'video' | 'image'): string {
  if (!src) return kind === 'image' ? 'Pick a picture for this block' : 'Pick a video or picture for this block';
  return kind === 'image' ? 'Picture missing: add it again' : 'Video missing: add it again';
}

function note(c: Ctx, text: string, x: number, y: number, w: number, h: number) {
  c.save();
  c.fillStyle = 'rgba(20,22,30,0.85)';
  c.fillRect(x, y, w, h);
  c.setLineDash([Math.max(8, w / 60), Math.max(6, w / 80)]);
  c.lineWidth = Math.max(3, w / 300);
  c.strokeStyle = 'rgba(255,255,255,0.55)';
  c.strokeRect(x + c.lineWidth, y + c.lineWidth, w - c.lineWidth * 2, h - c.lineWidth * 2);
  const size = Math.max(18, Math.min(64, w / 18));
  c.font = `800 ${size}px ${FONT}`;
  c.fillStyle = '#ffffff';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(text, x + w / 2, y + h / 2, w * 0.9);
  c.restore();
}

/**
 * Draws file `src` in the box (x, y, w, h). Gives false when it could not be
 * drawn (missing, or a video with no frame yet).
 */
export function drawMedia(c: Ctx, a: Assets, src: string, kind: 'video' | 'image', x: number, y: number, w: number, h: number, fit: 'fit' | 'fill'): boolean {
  const el = src ? a.media?.get(src) : undefined;
  if (!el) {
    note(c, missingNote(src, kind), x, y, w, h);
    return false;
  }
  let iw = 0;
  let ih = 0;
  if (el.kind === 'image') {
    iw = el.img.width;
    ih = el.img.height;
  } else {
    if (el.video.readyState < 2) return false;
    iw = el.video.videoWidth;
    ih = el.video.videoHeight;
  }
  if (!iw || !ih) return false;
  const k = fit === 'fill' ? Math.max(w / iw, h / ih) : Math.min(w / iw, h / ih);
  const dw = iw * k;
  const dh = ih * k;
  c.save();
  c.beginPath();
  c.rect(x, y, w, h);
  c.clip();
  c.imageSmoothingQuality = 'high';
  c.drawImage(el.kind === 'image' ? el.img : el.video, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  c.restore();
  return true;
}

/** How long an overlay takes to come in, and to go. */
export const OVERLAY_IN = 0.5;
export const OVERLAY_OUT = 0.3;

/** Your own pictures and videos on top of the block that is on (drawn after the scene). */
export function drawOverlays(f: Frame) {
  const b = f.p.blocks[f.s.block];
  const span = f.tl.spans[f.s.block];
  if (!b?.overlays?.length || !span) return;
  const { c } = f;
  for (const o of b.overlays) {
    const w = overlayWindow(o, span.start, span.end);
    if (!w || f.t < w.start || f.t >= w.end) continue;
    c.save();
    const k = clamp01((f.t - w.start) / OVERLAY_IN);
    const alpha = o.enter ? enter(c, o.enter, Math.max(0.0001, k), o.x, o.y, o.w, o.h) : 1;
    const out = w.end < span.end ? clamp01((w.end - f.t) / OVERLAY_OUT) : 1;
    c.globalAlpha *= alpha * out;
    if (c.globalAlpha > 0.001) {
      c.shadowColor = 'rgba(0,0,0,0.35)';
      c.shadowBlur = 24;
      c.fillStyle = 'rgba(0,0,0,0.001)';
      c.fillRect(o.x, o.y, o.w, o.h);
      c.shadowColor = 'transparent';
      drawMedia(c, f.a, o.src, o.kind, o.x, o.y, o.w, o.h, 'fill');
    }
    c.restore();
  }
}
