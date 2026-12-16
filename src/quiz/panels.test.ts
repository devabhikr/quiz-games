import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { StylePanel } from './editor/StylePanel';
import { BlockPanel } from './editor/BlockPanel';
import { startProject } from './starters';
import { newMedia } from './model';

/** The side panel folds into sections, one open at a time, so the timeline stays in reach. */
const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  (globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) };
});
afterEach(() => {
  delete (globalThis as { localStorage?: unknown }).localStorage;
});

const noop = () => {};
const opened = (html: string) => [...html.matchAll(/aria-expanded="true"/g)].length;
const sections = (html: string) => [...html.matchAll(/class="fold-head"/g)].length;

function style(role: 'background' | 'question' = 'background', look: Record<string, unknown> = {}) {
  const p0 = startProject('x', 'gk4', true);
  const p = { ...p0, look: { ...p0.look, ...look } };
  const block = p.blocks.find((b) => b.template === 'gk4')!;
  return renderToStaticMarkup(createElement(StylePanel, { p, block, role, setRole: noop, scope: 'block', setScope: noop, setLook: noop, copyToRounds: noop }));
}

describe('side panel sections', () => {
  it('Style: everything folded but the chosen part, and one of its option groups', () => {
    const html = style();
    for (const t of ['Presets', 'Scene templates', 'Part', 'Whole block: font and boxes', 'Sounds']) expect(html).toContain(`<span class="fold-title">${t}</span>`);
    // The part section and one group inside it are open; the rest show only a header.
    expect(opened(html)).toBe(2);
    expect(html).not.toContain('Timer tick');
    expect(html).not.toContain('Save as my template');
    expect(html).toContain('Bubbles');
  });

  it('remembers which section was open', () => {
    store.set('quiz-games-open-style', 'sounds');
    const html = style();
    expect(opened(html)).toBe(1);
    expect(html).toContain('Timer tick');
    expect(html).not.toContain('Bubbles');
  });

  it('has a Pixel effects section, off by default, with a way to try them', () => {
    expect(style()).toMatch(/Pixel effects<\/span><span class="fold-sum">Off/);
    store.set('quiz-games-open-style', 'effects');
    const html = style();
    expect(html).toContain('Try pixel effects');
    expect(html).toContain('data-testid="fx-switch-on"');
    // Off: the effect pickers stay out of the way.
    expect(html).not.toContain('Dinko was wrong');
  });

  it('with the switch on, each moment has its effect and a way to change it', () => {
    store.set('quiz-games-open-style', 'effects');
    const html = style('background', { fxOn: true, effects: { right: 'confetti' } });
    expect(html).toMatch(/fold-sum">On · 1 picked/);
    expect(html).toContain('Same as the video (On)');
    expect(html).toContain('Dinko was wrong');
    expect(html).toContain('Puff of smoke');
    expect(html).toContain('data-testid="fx-tune-right"');
  });

  it('a closed section still says what is picked', () => {
    const html = style();
    expect(html).toMatch(/Sounds<\/span><span class="fold-sum">Game&#x27;s own/);
  });

  it('opens the right option group for a part that has no background gallery', () => {
    store.set('quiz-games-open-style-part', 'look');
    const html = style('question');
    expect(opened(html)).toBe(2);
    expect(html).toContain('Box and colours');
  });

  it('Content: the questions are open, the settings folded', () => {
    const p = startProject('x', 'gk4', true);
    const i = p.blocks.findIndex((b) => b.template === 'gk4');
    const html = renderToStaticMarkup(createElement(BlockPanel, { p, update: noop, block: p.blocks[i], index: i, before: 0, missing: new Set<string>(), setBlock: noop, onMove: noop, onCopy: noop, onDelete: noop, onFocusCard: noop }));
    expect(sections(html)).toBe(3);
    expect(opened(html)).toBe(1);
    expect(html).toContain('<span class="fold-title">Questions</span>');
    expect(html).toContain('On top: your picture or video');
    expect(html).toMatch(/Settings<\/span><span class="fold-sum">Easy/);
  });

  it('Your video / picture: its file, fit and length show; a missing file says so', () => {
    const p = startProject('x', 'gk4', true);
    const m = { ...newMedia(), src: 'media:gone', kind: 'video' as const, name: 'ad.mp4', length: 30 };
    const blocks = [...p.blocks, m];
    const html = renderToStaticMarkup(createElement(BlockPanel, { p: { ...p, blocks }, update: noop, block: m, index: blocks.length - 1, before: 0, missing: new Set(['media:gone']), setBlock: noop, onMove: noop, onCopy: noop, onDelete: noop, onFocusCard: noop }));
    // Its file is open where a round's questions would be.
    expect(sections(html)).toBe(3);
    expect(html).toContain('<span class="fold-title">Your video or picture</span><span class="fold-sum">ad.mp4</span>');
    expect(html).toContain('Change file');
    expect(html).toContain('Fill the screen');
    expect(html).toContain('is not in this browser any more');
    expect(html).toContain('Plays 0:30 of 0:30');
  });
});
