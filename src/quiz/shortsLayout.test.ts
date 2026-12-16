import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// The Shorts editor must fit a phone: the tall preview scales to the stage's
// width, and the Play row and voice note sit under it, never beside it.
const css = readFileSync(fileURLToPath(new URL('./quiz.css', import.meta.url)), 'utf8');

/** Every rule whose selector list names `.qz.ed.short`, as [selector, body]. */
function shortRules(): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  for (let m = re.exec(css); m; m = re.exec(css)) {
    const sel = m[1].replace(/\/\*[\s\S]*?\*\//g, '').trim();
    if (sel.includes('.qz.ed.short')) out.push([sel, m[2]]);
  }
  return out;
}

describe('Shorts layout', () => {
  const rules = shortRules();

  it('stacks the preview, its controls and the voice note in a column', () => {
    for (const [sel, body] of rules) {
      if (!sel.includes('.qz-preview') || sel.includes('canvas') || sel.includes('.qz-controls')) continue;
      if (/display:\s*flex/.test(body)) expect(body).toMatch(/flex-direction:\s*column/);
    }
  });

  it('sizes the tall canvas by width so it never runs past the stage', () => {
    const canvas = rules.filter(([sel]) => sel.includes('canvas'));
    expect(canvas.length).toBeGreaterThan(0);
    for (const [, body] of canvas) {
      expect(body).not.toMatch(/height:\s*min\(/);
      expect(body).not.toMatch(/width:\s*auto/);
    }
    expect(canvas.some(([, body]) => /aspect-ratio:\s*9\s*\/\s*16/.test(body))).toBe(true);
  });

  it('keeps the stage inside its grid column', () => {
    const stage = rules.find(([sel]) => /\.ed-stage$/.test(sel));
    expect(stage?.[1]).toMatch(/min-width:\s*0/);
  });
});

describe('Shorts on an upright screen', () => {
  const portrait = css.slice(css.indexOf('/* -------------------------------------------- Shorts on a tall screen */'));
  it('stacks the editor in one column: preview, timeline, then the block editor', () => {
    expect(portrait).toMatch(/@media \(orientation: portrait\)/);
    expect(portrait).toMatch(/\.qz\.ed\.short \{[^}]*display: flex;[^}]*flex-direction: column/);
    expect(portrait).toMatch(/\.qz\.ed\.short > \.ed-main \{[^}]*display: contents/);
    const order = (sel: string) => Number(new RegExp(`${sel.replace(/[.>]/g, (m) => `\\${m}`)} \\{[^}]*order: (\\d)`).exec(portrait)?.[1]);
    expect(order('.qz.ed.short .ed-stage')).toBeLessThan(order('.qz.ed.short > .tl'));
    expect(order('.qz.ed.short > .tl')).toBeLessThan(order('.qz.ed.short .ed-side'));
  });
  it('comes last in the file, so it wins over the side-by-side layout', () => {
    expect(css.lastIndexOf('@media (min-width: 901px)')).toBeLessThan(css.indexOf('Shorts on a tall screen'));
  });
});
