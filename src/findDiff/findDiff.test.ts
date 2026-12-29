import { describe, expect, it } from 'vitest';
import { detailAt, foundAt, freeSpot, kindsFor, LAYOUT, makePlan, makeRound, phaseOf, roundAt, showsOriginal, TIME, type Grid } from './plan';
import { rng } from '@/cupShuffle/plan';
import { KINDS, nextRound, normalizeRecipe, PICTURE_KINDS, presetRecipe, PRESETS, splitThings, type Round } from './recipe';

const base = (o: Partial<Round> = {}): Round => ({ ...presetRecipe('easy').rounds[0], ...o });
const noPics = { items: 0, scenes: [] };

describe('find the difference recipes', () => {
  it('fixes broken or missing settings', () => {
    const r = normalizeRecipe({ rounds: [{ scene: 'nope', theme: 'mars', items: 99, changes: 0, subtle: 40, kinds: ['color', 'zzz'], seconds: -1, picture: 12 }], layout: 'diagonal', frame: 'red' });
    expect(r.rounds[0].scene).toBe('emoji');
    expect(r.rounds[0].theme).toBe('jungle');
    expect(r.rounds[0].items).toBe(24);
    expect(r.rounds[0].changes).toBe(1);
    expect(r.rounds[0].subtle).toBe(10);
    expect(r.rounds[0].kinds).toEqual(['color']);
    expect(r.rounds[0].seconds).toBe(3);
    expect(r.rounds[0].picture).toBe(5);
    expect(r.layout).toBe('stack');
    expect(r.frame).toBe('#ffffff');
    expect(normalizeRecipe(null).rounds.length).toBe(1);
    expect(normalizeRecipe({ rounds: Array.from({ length: 40 }, () => ({})) }).rounds.length).toBe(12);
  });
  it('keeps a preset the same after normalizing', () => {
    for (const p of PRESETS) expect(normalizeRecipe(JSON.parse(JSON.stringify(p.recipe)))).toEqual(p.recipe);
  });
  it('takes backgrounds from the studio library and nothing else', () => {
    expect(normalizeRecipe({ background: { style: 'space' } }).background.style).toBe('space');
    expect(normalizeRecipe({ background: { style: 'not-a-style' } }).background.style).toBe('');
  });
  it('splits emojis, letters or words', () => {
    expect(splitThings('🐵🐶✈️')).toEqual(['🐵', '🐶', '✈️']);
    expect(splitThings(' cat  dog ')).toEqual(['cat', 'dog']);
  });
  it('an added round is a bit harder', () => {
    const r = presetRecipe('easy');
    const last = r.rounds[r.rounds.length - 1];
    const next = nextRound(r);
    expect(next.items > last.items || next.subtle > last.subtle).toBe(true);
  });
});

describe('find the difference rounds', () => {
  it('makes the asked number of changes, inside the picture, never overlapping', () => {
    for (const layout of ['stack', 'side'] as const)
      for (let seed = 1; seed < 60; seed++)
        for (const o of [{}, { scene: 'shapes' as const }, { items: 22, changes: 5, subtle: 9 }, { changes: 7, items: 16 }, { theme: 'space' as const, changes: 4 }]) {
          const round = base(o);
          const m = makeRound(round, layout, seed, noPics);
          expect(m.changes.length).toBe(round.changes);
          const { w, h } = LAYOUT[layout].a;
          for (const c of m.changes) {
            expect(c.x - c.r).toBeGreaterThanOrEqual(-12);
            expect(c.x + c.r).toBeLessThanOrEqual(w + 12);
            expect(c.y - c.r).toBeGreaterThanOrEqual(-12);
            expect(c.y + c.r).toBeLessThanOrEqual(h + 12);
          }
          for (let i = 0; i < m.changes.length; i++)
            for (let j = i + 1; j < m.changes.length; j++) {
              const a = m.changes[i];
              const b = m.changes[j];
              expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(a.r + b.r);
            }
          // Each thing changes at most once, and every change of a thing shows in its look.
          const changed = m.changes.filter((c) => c.item >= 0).map((c) => c.item);
          expect(new Set(changed).size).toBe(changed.length);
          for (const i of changed) expect(m.looks[i]).not.toBeNull();
          expect(m.looks.filter(Boolean).length).toBe(changed.length);
        }
  });
  it('things never touch each other', () => {
    for (let seed = 1; seed < 30; seed++) {
      const m = makeRound(base({ items: 20 }), 'stack', seed, noPics);
      for (let i = 0; i < m.items.length; i++)
        for (let j = i + 1; j < m.items.length; j++) {
          const a = m.items[i];
          const b = m.items[j];
          expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual((a.s + b.s) / 2);
        }
    }
  });
  it('uses only the ticked kinds when it can', () => {
    for (let seed = 1; seed < 20; seed++) {
      const m = makeRound(base({ kinds: ['missing', 'color'], changes: 3, items: 12 }), 'stack', seed, noPics);
      for (const c of m.changes) expect(['missing', 'color']).toContain(c.kind);
    }
    expect(kindsFor(rng(3), base({ kinds: [], changes: 7 }), 'emoji').sort()).toEqual([...KINDS].sort());
  });
  it('same seed, same round; new seed, new round', () => {
    const a = makeRound(base(), 'stack', 5, noPics);
    expect(makeRound(base(), 'stack', 5, noPics)).toEqual(a);
    expect(makeRound(base(), 'stack', 6, noPics)).not.toEqual(a);
  });
  it('a "My picture" round without its picture shows an emoji scene', () => {
    const m = makeRound(base({ scene: 'picture', picture: 2 }), 'stack', 4, noPics);
    expect(m.scene).toBe('emoji');
    expect(m.items.length).toBeGreaterThan(0);
  });
  it('changes on your picture go where it has detail, with kinds it can make', () => {
    const { w, h } = LAYOUT.stack.a;
    // Busy only in the left third.
    const grid: Grid = { cols: 24, rows: 12, v: Array.from({ length: 24 * 12 }, (_, i) => ((i % 24) < 8 ? 1 : 0)) };
    for (let seed = 1; seed < 15; seed++) {
      const m = makeRound(base({ scene: 'picture', changes: 3, kinds: ['flip', 'missing', 'size'] }), 'stack', seed, { items: 0, scenes: [grid] });
      expect(m.scene).toBe('picture');
      expect(m.changes.length).toBe(3);
      for (const c of m.changes) {
        expect(PICTURE_KINDS).toContain(c.kind);
        expect(c.x).toBeLessThan(w * 0.5);
        expect(c.y).toBeGreaterThan(0);
        expect(c.y).toBeLessThan(h);
      }
      const miss = m.changes.find((c) => c.kind === 'missing');
      if (miss) expect(miss.sx).toBeDefined();
    }
    expect(detailAt(null, w, h, 10, 10)).toBe(0.5);
  });
  it('finds a free spot away from what is there', () => {
    const taken = [{ x: 100, y: 100, r: 80 }];
    const s = freeSpot(rng(2), 600, 400, 60, taken)!;
    expect(Math.hypot(s.x - 100, s.y - 100)).toBeGreaterThan(80 + 30);
  });
});

describe('find the difference timing', () => {
  it('every preset runs in order: card, pictures, timer, circles, flicking, next round', () => {
    for (const p of PRESETS) {
      const plan = makePlan(p.recipe, noPics);
      let t = TIME.intro;
      for (const rp of plan.rounds) {
        expect(rp.start).toBeCloseTo(t);
        expect(rp.reveal - rp.find).toBeCloseTo(rp.round.seconds);
        expect(rp.circles.length).toBe(rp.changes.length);
        expect(rp.circles[0]).toBeGreaterThan(rp.reveal);
        for (let i = 1; i < rp.circles.length; i++) expect(rp.circles[i]).toBeGreaterThan(rp.circles[i - 1]);
        expect(rp.done).toBeLessThan(rp.end);
        expect(phaseOf(rp, rp.start + 0.1)).toBe('card');
        expect(phaseOf(rp, rp.find + 0.1)).toBe('find');
        expect(foundAt(rp, rp.reveal)).toBe(0);
        expect(foundAt(rp, rp.done)).toBe(rp.changes.length);
        expect(roundAt(plan, rp.start + 0.5)).toBe(rp);
        t = rp.end;
      }
      expect(plan.duration).toBeCloseTo(t + TIME.outro);
      for (let i = 1; i < plan.cues.length; i++) expect(plan.cues[i].at).toBeGreaterThanOrEqual(plan.cues[i - 1].at);
    }
  });
  it('flicks back to the first picture only during the flicking, and not at all when it is off', () => {
    const plan = makePlan(presetRecipe('easy'), noPics);
    const rp = plan.rounds[0];
    expect(showsOriginal(rp, rp.find + 1)).toBe(false);
    expect(showsOriginal(rp, rp.blinkAt + 0.05)).toBe(true);
    expect(showsOriginal(rp, rp.blinkAt + TIME.blinkFlip + 0.05)).toBe(false);
    expect(phaseOf(rp, rp.blinkAt + 0.05)).toBe('blink');
    const off = makePlan(normalizeRecipe({ ...presetRecipe('easy'), blink: false }), noPics);
    expect(showsOriginal(off.rounds[0], off.rounds[0].done - 0.1)).toBe(false);
    expect(Number.isFinite(off.rounds[0].blinkAt)).toBe(false);
  });
});
