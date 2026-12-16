import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { StylePanel } from './editor/StylePanel';
import { BlockPanel } from './editor/BlockPanel';
import { startProject } from './starters';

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

function style(role: 'background' | 'question' = 'background') {
  const p = startProject('x', 'gk4', true);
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
    const html = renderToStaticMarkup(createElement(BlockPanel, { p, block: p.blocks[i], index: i, before: 0, setBlock: noop, onMove: noop, onCopy: noop, onDelete: noop, onFocusCard: noop }));
    expect(sections(html)).toBe(2);
    expect(opened(html)).toBe(1);
    expect(html).toContain('<span class="fold-title">Questions</span>');
    expect(html).toMatch(/Settings<\/span><span class="fold-sum">Easy/);
  });
});
