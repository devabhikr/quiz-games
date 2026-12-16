/**
 * Shorts: a vertical (9:16) video of a minute or less, made from the same
 * questions as the long video. Pick one round and how many of its questions;
 * the short has that round (its title card and questions) and a quick ending.
 *
 * For now each frame is the long video's frame, sharp in the middle of the
 * tall screen, over a blurred, zoomed copy of itself, with the video's title
 * above. (Layouts made for tall screens are for later.)
 */
import { isRound, newOutro, readyCards, type Block, type QuizProject, type RoundBlock } from './model';
import { templateOf } from './templates';
import { drawFrame, type Assets } from './render';
import type { QuizTimeline } from './timeline';

/** YouTube counts a Short as up to a minute. */
export const SHORT_MAX = 60;

/** The cards of a round that go into the video. */
export function readyOf(b: RoundBlock) {
  if (b.template === 'gk4') return readyCards(b);
  const spec = templateOf(b.template).game!;
  return b.cards.filter((c) => !spec.problem(c));
}

/** The rounds a Short can be made from (those with ready questions). */
export const shortRounds = (p: QuizProject) => p.blocks.filter((b): b is RoundBlock => isRound(b) && readyOf(b).length > 0);

/** The project of a Short: one round with its first `n` ready questions, then a short ending. */
/** A "Your video / picture" block put at the start or the end of a Short (an ad, a promo). */
export interface ShortExtra {
  id: string;
  where: 'start' | 'end';
}

export function shortsProject(p: QuizProject, blockId: string, n: number, extra?: ShortExtra | null): QuizProject {
  const b = p.blocks.find((x) => x.id === blockId);
  if (!b || !isRound(b)) return { ...p, blocks: [] };
  const cards = readyOf(b).slice(0, Math.max(1, n));
  const round = { ...b, cards } as Block;
  const end = p.blocks.find((x) => x.template === 'outro');
  const outro = end && end.template === 'outro' ? { ...end, lines: end.lines.slice(0, 1) } : { ...newOutro(), lines: newOutro().lines.slice(0, 1) };
  const blocks: Block[] = [round, { ...outro, look: b.look ?? outro.look }];
  const own = extra ? p.blocks.find((x) => x.id === extra.id && x.template === 'media') : null;
  if (own) {
    if (extra!.where === 'start') blocks.unshift(own);
    else blocks.splice(1, 0, own);
  }
  return { ...p, blocks };
}

/** Sizes of a Short, best first (4K at 60 fps is the default, as for long videos). */
export const SHORT_QUALITIES = [
  { id: 's2160p60', label: '4K tall (2160 × 3840), 60 fps', width: 2160, height: 3840, fps: 60, bitrate: 40_000_000 },
  { id: 's1080p60', label: '1080 × 1920, 60 fps', width: 1080, height: 1920, fps: 60, bitrate: 12_000_000 },
  { id: 's720p30', label: '720 × 1280, 30 fps', width: 720, height: 1280, fps: 30, bitrate: 5_000_000 },
] as const;

/** Spare canvases a Short needs: the wide frame and two for its slides. */
export interface ShortScratch {
  wide: HTMLCanvasElement;
  slides: [HTMLCanvasElement, HTMLCanvasElement];
}

/**
 * Draws one tall frame onto `c` (width × height): the wide frame in the
 * middle, a blurred zoomed copy behind it, the title above.
 */
export function drawShortFrame(c: CanvasRenderingContext2D, width: number, height: number, p: QuizProject, tl: QuizTimeline, a: Assets, t: number, s: ShortScratch, title: string) {
  const ws = width / 1920;
  const wh = Math.round(1080 * ws);
  const wc = s.wide.getContext('2d')!;
  drawFrame(wc, p, tl, a, t, ws, () => s.slides);
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.fillStyle = '#111';
  c.fillRect(0, 0, width, height);
  // Behind: the same frame zoomed to fill the screen, blurred and darker.
  const zw = (height / 1080) * 1920;
  c.save();
  if ('filter' in c) c.filter = `blur(${Math.round(width / 40)}px)`;
  c.drawImage(s.wide, (width - zw) / 2, 0, zw, height);
  c.restore();
  c.fillStyle = 'rgba(0,0,0,0.38)';
  c.fillRect(0, 0, width, height);
  // The frame itself, a little bigger than the width (its edges are only background).
  const k = 1.12;
  const fw = width * k;
  const fh = wh * k;
  const y = (height - fh) / 2;
  c.drawImage(s.wide, (width - fw) / 2, y, fw, fh);
  // The title above.
  const size = Math.round(width / 11);
  c.font = `900 ${size}px "Baloo 2","Nunito",sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  c.lineWidth = size / 6;
  c.strokeStyle = '#1d2b53';
  c.fillStyle = '#ffffff';
  const words = title.toUpperCase().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  for (const w of words) {
    const last = lines[lines.length - 1];
    if (last && c.measureText(`${last} ${w}`).width < width * 0.86) lines[lines.length - 1] = `${last} ${w}`;
    else lines.push(w);
  }
  const shown = lines.slice(0, 3);
  const lh = size * 1.1;
  const top = y / 2 - ((shown.length - 1) * lh) / 2;
  shown.forEach((l, i) => {
    c.strokeText(l, width / 2, top + i * lh);
    c.fillText(l, width / 2, top + i * lh);
  });
}
