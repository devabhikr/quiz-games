import { describe, expect, it } from 'vitest';
import { builtinHosts } from './draw/hosts';
import { CARDS } from './look/cards';
import { mergeLooks } from './look/types';
import { TRANSITIONS, drawCover, drawMove } from './look/transitions';
import { drawFrame } from './render';
import { GK_LAYOUTS } from './templates/gk4';
import { startProject, startShort } from './starters';
import { buildTimeline, TRANS } from './timeline';
import { fakeCanvas, fakeCtx } from './testing/fakeCanvas';

const assets = { images: new Map(), hosts: builtinHosts(fakeCanvas, 0.5), makeCanvas: fakeCanvas } as never;

/** Draws the middle of every change in the video; counts the changes that moved whole scenes (asked for spare canvases). */
function changes(p: ReturnType<typeof startProject>, scratch = true) {
  const tl = buildTimeline(p);
  const [w, h] = p.format === 'short' ? [540, 960] : [960, 540];
  let moves = 0;
  let drawn = 0;
  for (const s of tl.scenes.slice(1, 8)) {
    const { c, calls } = fakeCtx();
    drawFrame(c, p, tl, assets, s.start + TRANS * 0.4, 0.5, scratch ? () => (moves++, [fakeCanvas(w, h), fakeCanvas(w, h)]) : undefined);
    if (calls.n > 0) drawn++;
  }
  return { moves, drawn };
}

describe('Changes between scenes', () => {
  it('has a dozen changes, each drawn without errors at every moment', () => {
    expect(TRANSITIONS.length).toBeGreaterThanOrEqual(12);
    for (const tr of TRANSITIONS) {
      for (const k of [0, 0.2, 0.5, 0.8, 1]) {
        if (tr.kind === 'cover') drawCover(fakeCtx().c, tr.id, k < 0.5 ? k * 2 : 2 - k * 2, k >= 0.5, '#ff0000', 3);
        if (tr.kind === 'move') drawMove(fakeCtx().c, tr.id, k, fakeCanvas(96, 54), fakeCanvas(96, 54), 0.05);
      }
    }
  });

  it('keeps the paint splash and the slide when nothing is picked', () => {
    const p = startProject('x', 'gk4', true);
    // The slide between questions moves the two scenes.
    expect(changes(p).moves).toBeGreaterThan(0);
  });

  it('a picked change is used, for new blocks and between questions, long and Short', () => {
    for (const p of [startProject('x', 'tf', true), startShort('s', 'tf', true)]) {
      p.look = { change: { block: 'cut', question: 'cut' } };
      expect(changes(p).moves).toBe(0);
      p.look = { change: { block: 'circle', question: 'circle' } };
      expect(changes(p).moves).toBe(0);
      p.look = { change: { block: 'zoom', question: 'push-up' } };
      const out = changes(p);
      expect(out.drawn).toBeGreaterThanOrEqual(3);
      expect(out.moves).toBe(out.drawn);
    }
  });

  it('a move change falls back to a cover when there are no spare canvases', () => {
    const p = startProject('x', 'gk4', true);
    p.look = { change: { block: 'zoom', question: 'flip' } };
    expect(changes(p, false).drawn).toBe(7);
  });

  it('a block keeps the video’s change unless it picks its own', () => {
    expect(mergeLooks({ change: { block: 'stars' } }, { change: { question: 'zoom' } }).change).toEqual({ block: 'stars', question: 'zoom' });
    expect(mergeLooks({}, {}).change).toBeUndefined();
  });

  it('every GK layout puts the answers on the page, with and without a picture', () => {
    for (const lay of GK_LAYOUTS) {
      for (const picture of [true, false]) {
        for (const n of [2, 3, 4]) {
          const boxes = lay.options(n, picture);
          expect(boxes).toHaveLength(n);
          for (const b of boxes) {
            expect(b.x >= 0 && b.y >= 300 && b.x + b.w <= 1920 && b.y + b.h <= 1080, `${lay.id} ${n} ${picture}`).toBe(true);
            // Answers never sit on the picture.
            if (picture) {
              const P = lay.pic;
              const overlap = b.x < P.x + P.w && b.x + b.w > P.x && b.y < P.y + P.h && b.y + b.h > P.y;
              expect(overlap, `${lay.id} ${n}`).toBe(false);
            }
          }
        }
      }
    }
  });

  it('the new round cards draw', () => {
    for (const id of ['clouds', 'stage']) expect(CARDS.some((c) => c.id === id)).toBe(true);
    for (const card of CARDS) {
      const p = startProject('x', 'emoji', true);
      p.look = { card: card.id };
      const tl = buildTimeline(p);
      const r = tl.scenes.find((s) => s.kind === 'round')!;
      const { c, calls } = fakeCtx();
      drawFrame(c, p, tl, assets, r.start + 1.2, 0.5, () => [fakeCanvas(960, 540), fakeCanvas(960, 540)]);
      expect(calls.n).toBeGreaterThan(0);
    }
  });
});
