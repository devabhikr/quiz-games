/**
 * Draws one frame of the quiz video at any time: asks the scene's template to
 * draw it, and draws the change between scenes (a quick slide between scenes
 * of the same group, like the questions of a round, else a paint splash).
 *
 * Everything moves by the time alone, so play, scrub and export match. The
 * page is 1920 × 1080; `scale` sets the real size. It uses only the canvas 2D
 * drawing calls, so it also runs outside the browser (for test pictures).
 * A Short (p.format 'short') is drawn on a 1080 × 1920 page instead, with each
 * template's tall layout.
 */
import { forgetHostSpots } from './draw/hosts';
import { drawEffects } from './look/effects';
import { isShort, type QuizProject } from './model';
import { easeInOut, H, setPage, W, type Assets, type Ctx } from './draw/kit';
import { drawCover, drawMove, transitionOf } from './look/transitions';
import { templateOf } from './templates';
import type { Frame, Scene } from './templates/types';
import { blockLook, sceneAt, TRANS, type QuizTimeline } from './timeline';
import { setActive, type Hit } from './look/active';
import { drawOverlays } from './draw/media';

export { H, W, isTall, setPage, type Assets } from './draw/kit';
export { optionBoxes } from './templates/gk4';

function drawScene(c: Ctx, p: QuizProject, tl: QuizTimeline, a: Assets, s: Scene, t: number, hits: Hit[] | null = null) {
  c.save();
  const f: Frame = { c, p, tl, a, t, lt: t - s.start, s };
  setActive(blockLook(p, s.block), hits, f.lt);
  try {
    templateOf(s.template).draw(f);
    setActive({});
    drawOverlays(f);
  } finally {
    setActive({});
    c.restore();
  }
}

/** The kind of change into scene i: a quick slide inside a group (questions of a round), else a paint splash. */
export const transitionKind = (tl: QuizTimeline, i: number): 'slide' | 'splash' | null =>
  i <= 0 ? null : tl.scenes[i].group && tl.scenes[i - 1].group === tl.scenes[i].group ? 'slide' : 'splash';

/**
 * Draws the video at time t onto `c`, whose canvas is `scale` × the page (1920 × 1080, or 1080 × 1920 for a Short).
 * `scratch` gives two spare canvases of the same size (for slides).
 * `hits`, when given, collects where each element (box, timer, text…) was
 * drawn, in canvas pixels, so a tap on the preview can find it.
 */
export function drawFrame(c: Ctx, p: QuizProject, tl: QuizTimeline, a: Assets, t: number, scale: number, scratch?: () => [HTMLCanvasElement, HTMLCanvasElement], hits?: Hit[]) {
  // A Short is drawn on the tall page, with each template's tall layout.
  setPage(isShort(p));
  forgetHostSpots();
  drawPicture(c, p, tl, a, t, scale, scratch, hits);
  // Pixel effects go on top of everything (also over a change of scene).
  if (tl.effects?.length) {
    c.setTransform(scale, 0, 0, scale, 0, 0);
    drawEffects(c, tl.effects, t, a.makeCanvas);
  }
}

function drawPicture(c: Ctx, p: QuizProject, tl: QuizTimeline, a: Assets, t: number, scale: number, scratch?: () => [HTMLCanvasElement, HTMLCanvasElement], hits?: Hit[]) {
  c.setTransform(scale, 0, 0, scale, 0, 0);
  if (!tl.scenes.length) {
    c.fillStyle = '#222';
    c.fillRect(0, 0, W, H);
    return;
  }
  const i = sceneAt(tl, t);
  const s = tl.scenes[i];
  const lt = t - s.start;
  const kind = lt < TRANS ? transitionKind(tl, i) : null;
  if (!kind) {
    drawScene(c, p, tl, a, s, t, hits ?? null);
    return;
  }
  const prev = tl.scenes[i - 1];
  const k = lt / TRANS;
  // The scene coming in picks the change: one for a new block, one between questions.
  const change = blockLook(p, s.block).change;
  const picked = transitionOf(kind === 'slide' ? change?.question : change?.block) ?? transitionOf(kind)!;
  if (picked.kind === 'cut') {
    drawScene(c, p, tl, a, s, t, hits ?? null);
    return;
  }
  if (picked.kind === 'move' && scratch) {
    const [ca, cb] = scratch();
    const xa = ca.getContext('2d')!;
    const xb = cb.getContext('2d')!;
    xa.setTransform(scale, 0, 0, scale, 0, 0);
    xb.setTransform(scale, 0, 0, scale, 0, 0);
    drawScene(xa, p, tl, a, prev, prev.end - 1e-3);
    drawScene(xb, p, tl, a, s, t);
    drawMove(c, picked.id, k, ca, cb, scale);
    c.setTransform(scale, 0, 0, scale, 0, 0);
    return;
  }
  // Cover: hide the old scene, then show the new one.
  if (k < 0.5) drawScene(c, p, tl, a, prev, prev.end - 1e-3);
  else drawScene(c, p, tl, a, s, t, hits ?? null);
  const cover = k < 0.5 ? easeInOut(k / 0.5) : 1 - easeInOut((k - 0.5) / 0.5);
  c.setTransform(scale, 0, 0, scale, 0, 0);
  drawCover(c, picked.kind === 'cover' ? picked.id : 'splash', cover, k >= 0.5, s.splash ?? p.colours[0], i * 31 + 5);
}
