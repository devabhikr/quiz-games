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

  it.each(GAME_KINDS)('%s: picked effects play in long videos and Shorts', (kind) => {
    for (const p0 of [startProject('x', kind, true), startShort('s', kind, true)]) {
      const p = { ...p0, look: { ...p0.look, effects: { ...FX_SUGGESTED } } };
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
    const p = { ...p0, look: { effects: { right: 'confetti' } }, blocks: p0.blocks.map((b) => (b.id === rounds[0].id ? { ...b, look: { effects: { right: '' } } } : b)) };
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

  it('fades out where its scene ends', () => {
    const shots: string[] = [];
    const cue: FxCue[] = [{ id: 'confetti', start: 0, until: 1 }];
    const c = fakeCtx().c;
    drawEffects(c, cue, 1.2, pixelCanvas(shots));
    drawEffects(c, cue, 1.31, pixelCanvas(shots));
    expect(shots).toHaveLength(1);
  });
});
