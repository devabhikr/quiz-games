import { describe, expect, it } from 'vitest';
import { builtinHosts } from './draw/hosts';
import { BOXES } from './look/boxes';
import { CHEERS, ENTRANCES, MOVES, enter } from './look/motion';
import { element, setActive } from './look/active';
import { drawFrame } from './render';
import { GAME_KINDS, startProject, startShort } from './starters';
import { buildTimeline } from './timeline';
import { fakeCanvas, fakeCtx } from './testing/fakeCanvas';

const assets = { images: new Map(), hosts: builtinHosts(fakeCanvas, 0.5), makeCanvas: fakeCanvas } as never;

/** Where (0, 0) ends up after the element's moves. */
function placed(look: Parameters<typeof setActive>[0], lt: number, right?: number) {
  const { c, log } = fakeCtx();
  setActive(look, null, lt);
  let m = { e: 0, f: 0, a: 1 };
  element(c, 'option', 100, 100, 400, 120, () => (m = c.getTransform() as never), undefined, right);
  return { m, rotates: log.filter((x) => x.name === 'rotate').length };
}

describe('Boxes and animations', () => {
  it('has the new box styles, and every box draws in any size', () => {
    for (const id of ['candy', 'wood', 'gummy', 'stitched', 'pixel', 'ticket']) expect(BOXES.some((b) => b.id === id), id).toBe(true);
    for (const b of BOXES) {
      for (const [w, h] of [[400, 120], [120, 120], [900, 300]]) {
        const { c, calls } = fakeCtx();
        b.draw(c, 10, 10, w, h, { fill: '#3fa9f5', r: 30, depth: 10, edge: 'rgba(0,0,0,0.2)' });
        expect(calls.n, b.id).toBeGreaterThan(0);
      }
    }
  });

  it('every entrance starts hidden or moved and ends in place', () => {
    for (const e of ENTRANCES) {
      for (const k of [0.01, 0.3, 0.6, 0.99]) {
        const { c } = fakeCtx();
        const a = enter(c, e.id, k, 0, 0, 400, 120);
        expect(Number.isFinite(a) && a >= 0 && a <= 1, `${e.id} ${k}`).toBe(true);
        const m = c.getTransform();
        expect([m.a, m.d, m.e, m.f].every(Number.isFinite), e.id).toBe(true);
      }
      expect(enter(fakeCtx().c, e.id, 1, 0, 0, 400, 120)).toBe(1);
    }
  });

  it('a part with "Keeps moving" moves over time; without it, it stays still', () => {
    expect(placed({}, 1).m.f).toBe(0);
    const a = placed({ el: { option: { move: 'float' } } }, 1).m.f;
    const b = placed({ el: { option: { move: 'float' } } }, 1.6).m.f;
    expect(a).not.toBeCloseTo(b, 3);
    expect(Math.abs(a)).toBeLessThan(20);
    for (const m of MOVES) placed({ el: { option: { move: m.id } } }, 2.3);
  });

  it('the right answer cheers at the reveal; other answers and other times do not', () => {
    const look = { el: { option: { cheer: 'wiggle' } } };
    expect(placed(look, 5, 0.2).rotates).toBeGreaterThan(0);
    expect(placed(look, 5).rotates).toBe(0);
    expect(placed(look, 5, -0.5).rotates).toBe(0);
    expect(placed(look, 5, 3).rotates).toBe(0);
    for (const ch of CHEERS) for (const t of [0, 0.4, 1.2]) placed({ el: { option: { cheer: ch.id } } }, 5, t);
  });

  it('every game draws its reveal with moving, cheering answers, long and Short', () => {
    for (const g of GAME_KINDS) {
      for (const p of [startProject('x', g, true), startShort('s', g, true)]) {
        p.look = { box: 'gummy', el: { option: { move: 'float', cheer: 'spin', enter: 'swing' }, question: { move: 'sway', box: 'wood' }, picture: { move: 'breathe' } } };
        const tl = buildTimeline(p);
        const q = tl.scenes.find((s) => s.kind === 'question')!;
        for (const t of [q.start + 1, q.start + (q.end - q.start) * 0.75, q.end - 0.2]) {
          const { c, calls } = fakeCtx();
          const [w, h] = p.format === 'short' ? [540, 960] : [960, 540];
          drawFrame(c, p, tl, assets, t, 0.5, () => [fakeCanvas(w, h), fakeCanvas(w, h)]);
          expect(calls.n, g).toBeGreaterThan(0);
        }
      }
    }
  });
});
