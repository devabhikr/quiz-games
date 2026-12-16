import { describe, expect, it } from 'vitest';
import { builtinHosts } from './draw/hosts';
import { drawEffects, FX_SLOTS, FX_SUGGESTED, fxSlotOf, PIXEL_EFFECTS, type FxCue } from './look/effects';
import { mergeLooks } from './look/types';
import { drawFrame } from './render';
import { GAME_KINDS, startProject, startShort } from './starters';
import { buildTimeline } from './timeline';
import { fakeCanvas, fakeCtx } from './testing/fakeCanvas';
import { MODULES } from './vendor/pixelfx/all.js';

/** A canvas whose pixels can be read back (the effect's own small picture). */
function pixelCanvas(shots: string[]) {
  return (w: number, h: number) =>
    ({
      width: w,
      height: h,
      getContext: () => ({
        createImageData: (a: number, b: number) => ({ data: new Uint8ClampedArray(a * b * 4), width: a, height: b }),
        putImageData: (img: { data: Uint8ClampedArray }) => {
          let sum = 0;
          for (let i = 0; i < img.data.length; i++) sum = (sum * 31 + img.data[i]) >>> 0;
          shots.push(`${sum}`);
        },
      }),
    }) as unknown as HTMLCanvasElement;
}

describe('pixel effects', () => {
  it('has six effects, each from the copied pixelfx code', () => {
    expect(PIXEL_EFFECTS.map((e) => e.id)).toEqual(['confetti', 'firework', 'sparkle', 'starfall', 'poof', 'pow']);
    for (const e of PIXEL_EFFECTS) expect(MODULES[e.id].meta.duration).toBeGreaterThan(0.5);
    expect(FX_SLOTS.map((s) => s.id)).toEqual(['intro', 'round', 'right', 'wrong', 'end']);
  });

  it('plays on the moments the games already mark with a sound', () => {
    expect(fxSlotOf('sfx:yes', 'tf')).toBe('right');
    expect(fxSlotOf('sfx:wrong', 'gk4')).toBe('wrong');
    expect(fxSlotOf('sfx:tada', 'emoji')).toBe('round');
    expect(fxSlotOf('sfx:whoosh', 'intro')).toBe('intro');
    expect(fxSlotOf('sfx:clap', 'outro')).toBe('end');
    expect(fxSlotOf('sfx:tick', 'gk4')).toBe(null);
  });

  it('is off until picked', () => {
    for (const kind of GAME_KINDS) expect(buildTimeline(startProject('x', kind, true)).effects).toEqual([]);
  });

  it('plays nothing while the switch is off, even with effects picked', () => {
    for (const kind of GAME_KINDS) {
      const p0 = startProject('x', kind, true);
      const p = { ...p0, look: { ...p0.look, effects: { ...FX_SUGGESTED } } };
      expect(buildTimeline(p).effects).toEqual([]);
      // A block can turn it on for itself only.
      const i = p.blocks.findIndex((b) => b.template === kind);
      const one = { ...p, blocks: p.blocks.map((b, j) => (j === i ? { ...b, look: { ...b.look, fxOn: true } } : b)) };
      const tl = buildTimeline(one);
      expect(tl.effects!.length, kind).toBeGreaterThan(0);
      for (const e of tl.effects!) expect(e.start >= tl.spans[i].start && e.start < tl.spans[i].end, kind).toBe(true);
    }
  });

  it("with the switch off, every game draws exactly as before", () => {
    const assets = { images: new Map(), hosts: builtinHosts(fakeCanvas, 0.5), makeCanvas: fakeCanvas } as never;
    for (const kind of GAME_KINDS) {
      const p0 = startProject('x', kind, true);
      const picked = { ...p0, look: { ...p0.look, effects: { ...FX_SUGGESTED } } };
      const a = fakeCtx();
      const b = fakeCtx();
      const tl = buildTimeline(p0);
      for (const t of [1, tl.duration * 0.3, tl.duration * 0.6, tl.duration - 1]) {
        drawFrame(a.c, p0, tl, assets, t, 0.5, () => [fakeCanvas(960, 540), fakeCanvas(960, 540)]);
        drawFrame(b.c, picked, buildTimeline(picked), assets, t, 0.5, () => [fakeCanvas(960, 540), fakeCanvas(960, 540)]);
      }
      expect(b.calls.n, kind).toBe(a.calls.n);
    }
  });

  it("an effect on the right answer takes the place of the game's own confetti", () => {
    const assets = { images: new Map(), hosts: builtinHosts(fakeCanvas, 0.5), makeCanvas: fakeCanvas } as never;
    for (const kind of GAME_KINDS) {
      const p0 = startProject('x', kind, true);
      const on = { ...p0, look: { ...p0.look, fxOn: true, effects: { right: 'confetti' } } };
      const tl = buildTimeline(on);
      const cue = tl.effects!.find((e) => e.id === 'confetti')!;
      expect(cue, kind).toBeTruthy();
      // The game's own confetti is 46 small rectangles; with the effect on they are left out.
      const rects = (x: { log: { name: string }[] }) => x.log.filter((c) => c.name === 'fillRect').length;
      let most = 0;
      for (let dt = 0.2; dt < 2.5; dt += 0.3) {
        const plain = fakeCtx();
        const fx = fakeCtx();
        drawFrame(plain.c, p0, buildTimeline(p0), assets, cue.start + dt, 0.5, () => [fakeCanvas(960, 540), fakeCanvas(960, 540)]);
        drawFrame(fx.c, on, { ...tl, effects: [] }, assets, cue.start + dt, 0.5, () => [fakeCanvas(960, 540), fakeCanvas(960, 540)]);
        most = Math.max(most, rects(plain) - rects(fx));
      }
      expect(most, kind).toBeGreaterThanOrEqual(40);
    }
  });

  it.each(GAME_KINDS)('%s: picked effects play in long videos and Shorts', (kind) => {
    for (const p0 of [startProject('x', kind, true), startShort('s', kind, true)]) {
      const p = { ...p0, look: { ...p0.look, fxOn: true, effects: { ...FX_SUGGESTED } } };
      const tl = buildTimeline(p);
      const ids = new Set(tl.effects!.map((e) => e.id));
      expect(ids.has('confetti'), kind).toBe(true);
      expect(ids.has('poof'), kind).toBe(true);
      for (const e of tl.effects!) expect(e.until).toBeGreaterThan(e.start);
      const assets = { images: new Map(), hosts: builtinHosts(fakeCanvas, 0.5), makeCanvas: fakeCanvas } as never;
      const right = tl.effects!.find((e) => e.id === 'confetti')!;
      drawFrame(fakeCtx().c, p, tl, assets, right.start + 0.5, 0.5, () => [fakeCanvas(960, 540), fakeCanvas(960, 540)]);
    }
  });

  it("a block's own None turns off the video's effect", () => {
    const look = mergeLooks({ effects: { right: 'confetti' } }, { effects: { right: '' } });
    expect(look.effects?.right).toBe('');
    const p0 = startProject('x', 'tf', true);
    const rounds = p0.blocks.filter((b) => b.template === 'tf');
    const p = { ...p0, look: { fxOn: true, effects: { right: 'confetti' } }, blocks: p0.blocks.map((b) => (b.id === rounds[0].id ? { ...b, look: { effects: { right: '' } } } : b)) };
    const tl = buildTimeline(p);
    const first = tl.spans[p.blocks.findIndex((b) => b.id === rounds[0].id)];
    expect(tl.effects!.some((e) => e.start >= first.start && e.start < first.end)).toBe(false);
    expect(tl.effects!.length).toBeGreaterThan(0);
  });

  it('gives the same picture for the same moment, also after scrubbing back', () => {
    const shots: string[] = [];
    const make = pixelCanvas(shots);
    const cue: FxCue[] = [{ id: 'confetti', start: 10, until: 20 }];
    const c = fakeCtx().c;
    drawEffects(c, cue, 11.2, make);
    drawEffects(c, cue, 12.5, make);
    drawEffects(c, cue, 11.2, make);
    expect(shots).toHaveLength(3);
    expect(shots[2]).toBe(shots[0]);
    expect(shots[1]).not.toBe(shots[0]);
    // Nothing before it starts or after it ends.
    drawEffects(c, cue, 9.9, make);
    drawEffects(c, cue, 14, make);
    expect(shots).toHaveLength(3);
  });

  it('is gone by the end of its scene, so it never runs into the next one', () => {
    const shots: string[] = [];
    const cue: FxCue[] = [{ id: 'confetti', start: 0, until: 1 }];
    const c = fakeCtx().c;
    drawEffects(c, cue, 0.9, pixelCanvas(shots));
    drawEffects(c, cue, 1, pixelCanvas(shots));
    drawEffects(c, cue, 1.2, pixelCanvas(shots));
    expect(shots).toHaveLength(1);
  });

  it('can be changed: size, speed, a later start, place and colour', () => {
    const p0 = startProject('x', 'tf', true);
    const p = { ...p0, look: { ...p0.look, fxOn: true, effects: { right: 'confetti' }, fxTune: { right: { delay: 0.5, speed: 2 } } } };
    const plain = buildTimeline({ ...p, look: { ...p.look, fxTune: undefined } });
    const tl = buildTimeline(p);
    expect(tl.effects![0].start).toBeCloseTo(plain.effects![0].start + 0.5, 3);
    expect(tl.effects![0].until).toBe(plain.effects![0].until);
    // Twice as fast: half a second in looks like a second in.
    const a: string[] = [];
    const b: string[] = [];
    const c = fakeCtx().c;
    drawEffects(c, [{ id: 'sparkle', start: 0, until: 9 }], 1, pixelCanvas(a));
    drawEffects(c, [{ id: 'sparkle', start: 50, until: 59, tune: { speed: 2 } }], 50.5, pixelCanvas(b));
    expect(b[0]).toBe(a[0]);
    // A colour paints every pixel the same hue.
    const own: string[] = [];
    const red: string[] = [];
    drawEffects(c, [{ id: 'sparkle', start: 60, until: 69 }], 60.4, pixelCanvas(own));
    drawEffects(c, [{ id: 'sparkle', start: 70, until: 79, tune: { colour: '#ff0000' } }], 70.4, pixelCanvas(red));
    expect(red[0]).not.toBe(own[0]);
    // Bigger and moved: drawn larger, somewhere else.
    const draws = (start: number, tune?: object) => {
      const f = fakeCtx();
      drawEffects(f.c, [{ id: 'sparkle', start, until: start + 9, tune }], start + 0.4, pixelCanvas([]));
      return f.log.find((x) => x.name === 'drawImage')!.args as number[];
    };
    const plainAt = draws(90);
    const big = draws(100, { size: 2, x: 100, y: -50 });
    expect(big[3]).toBeCloseTo(plainAt[3] * 2, 3);
    // Its anchor point (the effect's own origin) moved 100 right and 50 up.
    const [ox, oy] = MODULES.sparkle.meta.origin;
    const [fw, fh] = MODULES.sparkle.meta.size;
    const anchorOf = (d: number[]) => [d[1] + (d[3] * ox) / fw, d[2] + (d[4] * oy) / fh];
    expect(anchorOf(big)[0]).toBeCloseTo(anchorOf(plainAt)[0] + 100, 3);
    expect(anchorOf(big)[1]).toBeCloseTo(anchorOf(plainAt)[1] - 50, 3);
  });

  it("a block's own switch and changes sit on top of the video's", () => {
    const look = mergeLooks({ fxOn: true, fxTune: { right: { size: 2, speed: 1.5 } } }, { fxOn: false, fxTune: { right: { size: 0.5 } } });
    expect(look.fxOn).toBe(false);
    expect(look.fxTune?.right).toEqual({ size: 0.5, speed: 1.5 });
    expect(mergeLooks({ fxOn: true }, {}).fxOn).toBe(true);
  });
});
