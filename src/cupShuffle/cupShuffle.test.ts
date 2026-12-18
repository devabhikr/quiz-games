import { describe, expect, it } from 'vitest';
import { autoColumns, frameAt, H, makeGrid, makePlan, moveFits, W } from './plan';
import { MOVES, normalizeRecipe, presetRecipe, PRESETS, type MoveName } from './recipe';

const isPerm = (a: number[]) => [...a].sort((x, y) => x - y).every((v, i) => v === i);

describe('cup shuffle recipes', () => {
  it('fixes broken or missing settings', () => {
    const r = normalizeRecipe({ cups: 500, speed: -3, moves: ['swap', 'nope'], targets: [] });
    expect(r.cups).toBe(30);
    expect(r.speed).toBe(0.5);
    expect(r.moves).toEqual(['swap']);
    expect(r.targets.length).toBe(1);
    expect(normalizeRecipe(null).version).toBe(1);
  });
  it('keeps a preset the same after normalizing', () => {
    for (const p of PRESETS) expect(normalizeRecipe(JSON.parse(JSON.stringify(p.recipe)))).toEqual(p.recipe);
  });
  it('lays out cups in tidy rows', () => {
    expect(autoColumns(3)).toBe(3);
    expect(autoColumns(9)).toBe(3);
    expect(autoColumns(25)).toBe(5);
    const g = makeGrid({ cups: 25, columns: 0, cup: { shape: 'cup', color: '#fff', size: 1 } });
    expect(g.rows * g.cols >= 25).toBe(true);
  });
});

describe('cup shuffle plans', () => {
  for (const p of PRESETS) {
    it(`${p.id}: every move keeps one cup per slot and ends where the answer shows`, () => {
      const plan = makePlan(presetRecipe(p.id));
      expect(plan.steps.length > 0).toBe(true);
      let slots = plan.first;
      for (const s of plan.steps) {
        expect(s.from).toEqual(slots);
        expect(isPerm(s.to)).toBe(true);
        slots = s.to;
      }
      expect(slots).toEqual(plan.last);
      expect(plan.duration > 10 && plan.duration < 90).toBe(true);
      // At the answer, the hidden thing is under the cup at its last slot.
      const f = frameAt(plan, plan.t.answer + 0.5);
      expect(f.slots).toEqual(plan.last);
    });
  }

  it('every move keeps cups on screen and finishes in its new slot', () => {
    for (const name of MOVES as readonly MoveName[]) {
      const base = presetRecipe('hard');
      const r = normalizeRecipe({ ...base, mix: 'list', moves: [name, name, name], twists: { ...base.twists, blackouts: 0, fakeLifts: 0, speedUpEnd: false } });
      const plan = makePlan(r);
      if (!moveFits(name, plan.grid)) continue;
      for (const s of plan.steps) {
        for (let c = 0; c < r.cups; c++) {
          for (let u = 0; u <= 1; u += 0.05) {
            const q = s.pose(c, u);
            expect(Number.isFinite(q.x) && Number.isFinite(q.y)).toBe(true);
            expect(q.x > -60 && q.x < W + 60 && q.y > 0 && q.y < H).toBe(true);
          }
          const end = s.pose(c, 1);
          const slot = plan.grid.slots[s.to[c]];
          expect(Math.abs(end.x - slot.x) < 0.5 && Math.abs(end.y - slot.y) < 0.5).toBe(true);
        }
      }
    }
  });

  it('the same seed gives the same shuffle, a new seed a new one', () => {
    const a = makePlan(presetRecipe('hard'));
    const b = makePlan(presetRecipe('hard'));
    expect(a.last).toEqual(b.last);
    const c = makePlan({ ...presetRecipe('hard'), seed: 999 });
    expect(c.steps.map((s) => s.name).join() === a.steps.map((s) => s.name).join() && c.last.join() === a.last.join()).toBe(false);
  });
});
