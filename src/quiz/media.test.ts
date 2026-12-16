import { describe, expect, it } from 'vitest';
import { audioLength, fixProject, mediaLength, mediaRefs, newAudio, newMedia, newOverlay, newProject, type QuizProject } from './model';
import { audioStart, buildTimeline, overlayWindow, videosAt } from './timeline';
import { clipLevel, clipUntil } from './sound';
import { drawFrame } from './render';
import { drawShortFrame, shortsProject } from './shorts';
import { kindOf } from './media';
import { missingNote } from './draw/media';
import { builtinHosts } from './draw/hosts';
import { fakeCanvas, fakeCtx } from './testing/fakeCanvas';

const assets = { images: new Map(), hosts: builtinHosts(fakeCanvas, 0.5), makeCanvas: fakeCanvas } as never;

function withVideo(over: Partial<ReturnType<typeof newMedia>> = {}): QuizProject {
  const p = newProject('m');
  const m = { ...newMedia(), src: 'media:abc', kind: 'video' as const, name: 'ad.mp4', length: 20, ...over };
  return { ...p, blocks: [p.blocks[0], m, ...p.blocks.slice(1)] };
}

describe('your own video / picture block', () => {
  it('lasts as long as the video less the trimmed parts, or the picture seconds', () => {
    expect(mediaLength({ ...newMedia(), src: 'media:a', kind: 'video', length: 20, trimStart: 2, trimEnd: 3 })).toBe(15);
    expect(mediaLength({ ...newMedia(), src: 'media:a', kind: 'image', seconds: 7, length: 20 })).toBe(7);
    // No file yet: a short placeholder, so the timeline still works.
    expect(mediaLength(newMedia())).toBe(5);
  });

  it('puts the video and its own sound on the timeline where the block is', () => {
    const p = withVideo({ trimStart: 4, trimEnd: 1, volume: 0.6 });
    const tl = buildTimeline(p);
    const span = tl.spans[1];
    expect(span.end - span.start).toBeCloseTo(15, 3);
    const s = tl.sounds.find((x) => x.src === 'media:abc')!;
    expect(s).toMatchObject({ start: span.start, offset: 4, volume: 0.6, until: span.end });
    // At 2 s into the block the video shows second 6 of the file.
    expect(videosAt(p, tl, span.start + 2)).toEqual([{ src: 'media:abc', time: 6 }]);
  });

  it('keeps the sound out when muted, and pictures never have sound', () => {
    expect(buildTimeline(withVideo({ mute: true })).sounds.some((x) => x.src === 'media:abc')).toBe(false);
    expect(buildTimeline(withVideo({ kind: 'image' })).sounds.some((x) => x.src === 'media:abc')).toBe(false);
  });

  it('turns the music off under it unless asked', () => {
    const p = withVideo();
    const tl = buildTimeline(p);
    const music = tl.sounds.filter((x) => x.loop);
    expect(music.length).toBe(2);
    expect(music.every((m) => m.until! <= tl.spans[1].start || m.start >= tl.spans[1].end)).toBe(true);
  });

  it('draws, missing or not, in the wide video and in a Short', () => {
    const p = withVideo({ hosts: true });
    const tl = buildTimeline(p);
    const { c, calls } = fakeCtx();
    drawFrame(c, p, tl, assets, tl.spans[1].start + 3, 1);
    expect(calls.n).toBeGreaterThan(5);
    expect(missingNote('media:abc', 'video')).toMatch(/missing/);
    expect(missingNote('', 'video')).toMatch(/Pick/);
    const round = p.blocks.find((b) => b.template === 'gk4')!;
    const sp = shortsProject(p, round.id, 2, { id: p.blocks[1].id, where: 'start' });
    expect(sp.blocks[0].template).toBe('media');
    const stl = buildTimeline(sp);
    expect(stl.sounds.some((x) => x.src === 'media:abc')).toBe(true);
    const scratch = { wide: fakeCanvas(1080, 608), slides: [fakeCanvas(1080, 608), fakeCanvas(1080, 608)] as [HTMLCanvasElement, HTMLCanvasElement] };
    drawShortFrame(fakeCtx().c, 1080, 1920, sp, stl, assets, 2, scratch, 'Quiz');
  });

  it('survives an older save and a saved block with odd values', () => {
    const p = withVideo();
    const raw = JSON.parse(JSON.stringify({ ...p, audio: undefined }));
    raw.blocks[1] = { id: 'x', template: 'media', src: 'media:q' };
    const q = fixProject(raw);
    expect(q.audio).toEqual([]);
    expect(q.blocks[1]).toMatchObject({ template: 'media', src: 'media:q', fit: 'fit', volume: 1, seconds: 5 });
  });

  it('knows video, picture and sound files', () => {
    expect(kindOf({ type: 'video/mp4', name: 'a.mp4' })).toBe('video');
    expect(kindOf({ type: '', name: 'promo.MOV' })).toBe('video');
    expect(kindOf({ type: 'image/png', name: 'a' })).toBe('image');
    expect(kindOf({ type: '', name: 'voice.m4a' })).toBe('audio');
    expect(kindOf({ type: 'text/plain', name: 'a.txt' })).toBe(null);
  });
});

describe('overlays on any block', () => {
  it('shows between its start and end inside the block', () => {
    expect(overlayWindow({ start: 2, end: 6 }, 10, 30)).toEqual({ start: 12, end: 16 });
    expect(overlayWindow({ start: 2, end: 0 }, 10, 30)).toEqual({ start: 12, end: 30 });
    expect(overlayWindow({ start: 2, end: 99 }, 10, 30)).toEqual({ start: 12, end: 30 });
    expect(overlayWindow({ start: 40, end: 0 }, 10, 30)).toBe(null);
  });

  it('plays an overlay video from its start, with its sound in the mix', () => {
    const p = newProject('o');
    const o = { ...newOverlay('media:vid', 'video', 'promo.mp4', 4), start: 1 };
    p.blocks[1] = { ...p.blocks[1], overlays: [o, newOverlay('media:pic', 'image', 'logo.png')] };
    const tl = buildTimeline(p);
    const span = tl.spans[1];
    const snd = tl.sounds.find((x) => x.src === 'media:vid')!;
    expect(snd.start).toBeCloseTo(span.start + 1, 3);
    expect(snd.until).toBeCloseTo(span.start + 5, 3);
    expect(videosAt(p, tl, span.start + 2.5)).toEqual([{ src: 'media:vid', time: 1.5 }]);
    expect(videosAt(p, tl, span.start + 0.5)).toEqual([]);
    expect(mediaRefs(p).sort()).toEqual(['media:pic', 'media:vid']);
    const { c, calls } = fakeCtx();
    drawFrame(c, p, tl, assets, span.start + 2, 1);
    expect(calls.n).toBeGreaterThan(5);
  });
});

describe('your own sounds', () => {
  it('start inside their block and move with it', () => {
    const p = newProject('a');
    const a = newAudio('media:voice', 'voice.mp3', 10, p.blocks[2].id, 3);
    p.audio = [a];
    const tl = buildTimeline(p);
    expect(audioStart(p, tl.spans, a)).toBeCloseTo(tl.spans[2].start + 3, 3);
    const moved = { ...p, blocks: [p.blocks[2], ...p.blocks.filter((_, i) => i !== 2)] };
    const tl2 = buildTimeline(moved);
    expect(audioStart(moved, tl2.spans, a)).toBeCloseTo(3, 3);
    // Its block deleted: it is left out.
    expect(audioStart({ blocks: p.blocks.slice(0, 2) }, tl.spans, a)).toBe(null);
  });

  it('trims, fades, lowers the music under it, and can run under the whole video', () => {
    const p = newProject('a');
    p.audio = [{ ...newAudio('media:bed', 'bed.mp3', 9999, p.blocks[0].id), whole: true, volume: 0.4, underVoices: true, duckMusic: false }, { ...newAudio('media:ad', 'ad.mp3', 12, p.blocks[1].id, 1), trimStart: 2, trimEnd: 4, fadeIn: 1, fadeOut: 2 }];
    expect(audioLength(p.audio[1])).toBe(6);
    const tl = buildTimeline(p);
    const bed = tl.sounds.find((x) => x.src === 'media:bed')!;
    expect(bed).toMatchObject({ start: 0, until: tl.duration, bed: true, volume: 0.4 });
    const ad = tl.sounds.find((x) => x.src === 'media:ad')!;
    expect(ad.offset).toBe(2);
    expect(ad.until! - ad.start).toBeCloseTo(6, 3);
    const music = tl.sounds.find((x) => x.loop)!;
    expect(music.dips).toEqual([[ad.start, ad.until]]);
    // Fades: silent at the very start and end, full in the middle.
    expect(clipLevel(ad, ad.until!, ad.start)).toBe(0);
    expect(clipLevel(ad, ad.until!, ad.start + 0.5)).toBeCloseTo(0.5, 5);
    expect(clipLevel(ad, ad.until!, ad.start + 3)).toBe(1);
    expect(clipLevel(ad, ad.until!, ad.until! - 1)).toBeCloseTo(0.5, 5);
  });

  it('stop at their end, the trim, or the end of the video', () => {
    expect(clipUntil({ src: 'x', start: 10, volume: 1, offset: 2 }, 8, 100)).toBe(16);
    expect(clipUntil({ src: 'x', start: 10, volume: 1, until: 12 }, 8, 100)).toBe(12);
    expect(clipUntil({ src: 'x', start: 10, volume: 1 }, 8, 15)).toBe(15);
  });
});
