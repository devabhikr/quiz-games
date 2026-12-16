import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { builtinHosts } from './draw/hosts';
import { fixProject, isShort, newGameCard, pageOf } from './model';
import { drawFrame, H, W } from './render';
import { SHORT_MAX } from './shorts';
import { GAME_KINDS, SHORT_QUESTIONS, shortFrom, startProject, startShort } from './starters';
import { animalSpec } from './templates/animal';
import { buildTimeline } from './timeline';
import { fakeCanvas, fakeCtx } from './testing/fakeCanvas';
import { GamePicker } from './editor/GamePicker';

const assets = { images: new Map(), hosts: builtinHosts(fakeCanvas, 0.5), makeCanvas: fakeCanvas } as never;
const scratch = () => [fakeCanvas(540, 960), fakeCanvas(540, 960)] as [HTMLCanvasElement, HTMLCanvasElement];

describe('Shorts mode', () => {
  it.each(GAME_KINDS)('%s: a new Short is tall, has 2 questions and stays under a minute', (kind) => {
    const p = startShort('s', kind, true);
    expect(isShort(p)).toBe(true);
    expect(pageOf(p)).toEqual({ w: 1080, h: 1920 });
    const tl = buildTimeline(p);
    expect(tl.duration).toBeLessThanOrEqual(SHORT_MAX);
    expect(tl.scenes.filter((s) => s.kind === 'question')).toHaveLength(SHORT_QUESTIONS);
    expect(p.blocks.some((b) => b.template === 'sting')).toBe(false);
  });

  it.each(GAME_KINDS)('%s: every moment of a Short draws on the tall page', (kind) => {
    const p = startShort('s', kind, true);
    const tl = buildTimeline(p);
    for (let t = 0; t < tl.duration; t += 0.7) {
      const { c, calls } = fakeCtx();
      drawFrame(c, p, tl, assets, t, 0.5, scratch);
      expect(calls.n, `${kind} at ${t.toFixed(1)}s`).toBeGreaterThan(0);
      expect([W, H]).toEqual([1080, 1920]);
    }
  });

  it('goes back to the wide page for a long video', () => {
    const short = startShort('s', 'gk4', true);
    drawFrame(fakeCtx().c, short, buildTimeline(short), assets, 1, 0.5, scratch);
    const long = startProject('l', 'gk4', true);
    drawFrame(fakeCtx().c, long, buildTimeline(long), assets, 1, 0.5, () => [fakeCanvas(960, 540), fakeCanvas(960, 540)]);
    expect([W, H]).toEqual([1920, 1080]);
  });

  it('makes a Short from a long video as a new tall video', () => {
    const long = startProject('l', 'tf', true);
    const round = long.blocks.find((b) => b.template === 'tf')!;
    const s = shortFrom(long, round.id, 2, 'new');
    expect(s.id).toBe('new');
    expect(isShort(s)).toBe(true);
    expect(isShort(long)).toBe(false);
    expect(buildTimeline(s).scenes.filter((x) => x.kind === 'question')).toHaveLength(2);
  });

  it('keeps the Short setting when a saved video is opened again', () => {
    const s = startShort('s', 'emoji', true);
    expect(isShort(fixProject(JSON.parse(JSON.stringify(s))))).toBe(true);
    const long = startProject('l', 'emoji', true);
    expect(isShort(fixProject(JSON.parse(JSON.stringify(long))))).toBe(false);
  });

  it('the game picker says Short when in Shorts mode', () => {
    const html = renderToStaticMarkup(createElement(GamePicker, { onPick: () => {}, onClose: () => {}, short: true } as never));
    expect(html).toMatch(/Short/);
  });
});

describe('pictures for clues', () => {
  it('guess the animal takes a picture as a clue, alone or with words', () => {
    const pic = 'data:image/png;base64,AAAA';
    const c = newGameCard({ answer: 'Lion', items: [{ text: '', picture: pic }, { text: 'I roar', picture: pic }, { text: 'I have a mane', picture: null }] });
    expect(animalSpec.problem(c)).toBe('');
    expect(animalSpec.fields.find((f) => f.key === 'items')).toMatchObject({ pictures: true });
  });
});
