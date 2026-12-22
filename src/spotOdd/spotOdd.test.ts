import { describe, expect, it } from 'vitest';
import { AREA, H, layout, makePlan, roundAt, TIME, W } from './plan';
import { CHANGES, nextRound, normalizeRecipe, presetRecipe, PRESETS } from './recipe';

describe('spot the odd one recipes', () => {
  it('fixes broken or missing settings', () => {
    const r = normalizeRecipe({ rounds: [{ cols: 99, rows: 0, change: 'nope', amount: 7, seconds: -1, item: { kind: 'x', text: 5 } }], itemSize: 9 });
    expect(r.rounds[0].cols).toBe(12);
    expect(r.rounds[0].rows).toBe(2);
    expect(r.rounds[0].change).toBe('other');
    expect(r.rounds[0].amount).toBe(1);
    expect(r.rounds[0].seconds).toBe(2);
    expect(r.rounds[0].item.kind).toBe('emoji');
    expect(r.itemSize).toBe(1.3);
    expect(normalizeRecipe(null).rounds.length).toBe(1);
    expect(normalizeRecipe({ rounds: [] }).rounds.length).toBe(1);
    expect(normalizeRecipe({ rounds: Array.from({ length: 40 }, () => ({})) }).rounds.length).toBe(12);
  });
  it('keeps a preset the same after normalizing', () => {
    for (const p of PRESETS) expect(normalizeRecipe(JSON.parse(JSON.stringify(p.recipe)))).toEqual(p.recipe);
  });
  it('takes backgrounds from the studio library and nothing else', () => {
    expect(normalizeRecipe({ background: { style: 'space' } }).background.style).toBe('space');
    expect(normalizeRecipe({ background: { style: 'not-a-style' } }).background.style).toBe('');
  });
  it('an added round is a bit harder', () => {
    const r = presetRecipe('easy');
    const last = r.rounds[r.rounds.length - 1];
    const next = nextRound(r);
    expect(next.cols * next.rows > last.cols * last.rows).toBe(true);
    expect(next.amount <= last.amount).toBe(true);
  });
});

describe('spot the odd one plans', () => {
  for (const p of PRESETS) {
    it(`${p.id}: every round has its odd one in the grid, on screen, in order`, () => {
      const plan = makePlan(presetRecipe(p.id));
      expect(plan.rounds.length).toBe(p.recipe.rounds.length);
      let t = TIME.intro;
      let prev = -1;
      for (const rp of plan.rounds) {
        expect(rp.cells.length).toBe(rp.cols * rp.rows);
        expect(rp.odd >= 0 && rp.odd < rp.cells.length).toBe(true);
        expect(rp.odd).not.toBe(prev);
        prev = rp.odd;
        expect(rp.start).toBe(t);
        expect(rp.start < rp.gridIn && rp.gridIn < rp.find && rp.find < rp.reveal && rp.reveal < rp.end).toBe(true);
        expect(Math.abs(rp.reveal - rp.find - rp.round.seconds) < 1e-9).toBe(true);
        for (const c of rp.cells) {
          expect(c.x - rp.cell / 2 >= AREA.x - 0.5 && c.x + rp.cell / 2 <= AREA.x + AREA.w + 0.5).toBe(true);
          expect(c.y - rp.cell / 2 >= AREA.y - 0.5 && c.y + rp.cell / 2 <= AREA.y + AREA.h + 0.5).toBe(true);
        }
        expect(/^[A-P]\d{1,2}$/.test(rp.where)).toBe(true);
        expect(roundAt(plan, (rp.find + rp.reveal) / 2)).toBe(rp);
        t = rp.end;
      }
      expect(plan.outro).toBe(t);
      expect(plan.duration > 15 && plan.duration < 120).toBe(true);
      expect(roundAt(plan, 0.5)).toBe(null);
      expect(roundAt(plan, plan.outro + 0.5)).toBe(null);
      // A tick for each second of looking, and the sound cues stay inside the video.
      for (const c of plan.cues) expect(c.at >= 0 && c.at <= plan.duration).toBe(true);
    });
  }

  it('the answer name matches the box (row letter, column number)', () => {
    const plan = makePlan(normalizeRecipe({ rounds: [{ cols: 4, rows: 3 }] }));
    const rp = plan.rounds[0];
    const row = Math.floor(rp.odd / 4);
    const col = rp.odd % 4;
    expect(rp.where).toBe(`${'ABC'[row]}${col + 1}`);
  });

  it('the same seed gives the same places, a new seed new ones', () => {
    const a = makePlan(presetRecipe('hard'));
    const b = makePlan(presetRecipe('hard'));
    expect(a.rounds.map((r) => r.odd)).toEqual(b.rounds.map((r) => r.odd));
    const c = makePlan({ ...presetRecipe('hard'), seed: 999 });
    expect(c.rounds.map((r) => r.odd).join()).not.toBe(a.rounds.map((r) => r.odd).join());
  });

  it('big grids still fit on the 9:16 page', () => {
    for (const labels of [true, false]) {
      const { cells, cell } = layout(12, 16, labels);
      expect(cell > 40).toBe(true);
      for (const c of cells) expect(c.x > 0 && c.x < W && c.y > 0 && c.y < H).toBe(true);
    }
  });

  it('every kind of change makes a plan', () => {
    for (const change of CHANGES) {
      const plan = makePlan(normalizeRecipe({ rounds: [{ change, amount: 0.3 }] }));
      expect(plan.rounds[0].round.change).toBe(change);
    }
  });
});
