import { describe, expect, it } from 'vitest';
import { AREA, countOf, fillRound, H, layout, makePlan, phaseOf, roundAt, thingsOf, TIME, W } from './plan';
import { CHANGES, nextRound, normalizeRecipe, presetRecipe, PRESETS, splitThings, type Round } from './recipe';

const base = (): Round => ({ ...presetRecipe('easy').rounds[0], pool: { kind: 'emoji', text: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', color: '#fff' } });

describe('memory flash recipes', () => {
  it('fixes broken or missing settings', () => {
    const r = normalizeRecipe({ rounds: [{ cols: 99, rows: 0, change: 'nope', look: 0, seconds: -1, pool: { kind: 'x', text: 5 } }], itemSize: 9, hide: 'zzz' });
    expect(r.rounds[0].cols).toBe(8);
    expect(r.rounds[0].rows).toBe(2);
    expect(r.rounds[0].change).toBe('missing');
    expect(r.rounds[0].look).toBe(1);
    expect(r.rounds[0].seconds).toBe(2);
    expect(r.rounds[0].pool.kind).toBe('emoji');
    expect(r.itemSize).toBe(1.3);
    expect(r.hide).toBe('flip');
    expect(r.texts.ask.swap).toBe('WHICH TWO SWAPPED?');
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
  it('splits a list of things into emojis, letters or words', () => {
    expect(splitThings('🍎🍌✈️🍎')).toEqual(['🍎', '🍌', '✈️']);
    expect(splitThings('ABC')).toEqual(['A', 'B', 'C']);
    expect(splitThings(' cat  dog sun ')).toEqual(['cat', 'dog', 'sun']);
    expect(splitThings('')).toEqual([]);
  });
  it('an added round is a bit harder', () => {
    const r = presetRecipe('easy');
    const last = r.rounds[r.rounds.length - 1];
    const next = nextRound(r);
    expect(next.cols * next.rows > last.cols * last.rows).toBe(true);
    expect(next.look <= last.look).toBe(true);
  });
  it('every preset has enough different things for its grids', () => {
    for (const p of PRESETS)
      for (const rd of p.recipe.rounds) {
        const need = countOf(rd) + (rd.change === 'changed' || rd.change === 'added' ? 1 : 0);
        expect(thingsOf(rd, 0).length, `${p.id} round`).toBeGreaterThanOrEqual(need);
      }
  });
});

describe('memory flash changes', () => {
  const filled = (b: (number | null)[]) => b.filter((x) => x !== null).length;
  for (const change of CHANGES)
    it(`${change}: makes exactly its change`, () => {
      for (let seed = 1; seed <= 40; seed++) {
        const rd: Round = { ...base(), cols: 4, rows: 4, count: change === 'added' || change === 'moved' ? 12 : 0, change };
        const things = thingsOf(rd, 0);
        const { before, after, answer } = fillRound(rd, things, seed);
        const diff = before.map((b, i) => (b !== after[i] ? i : -1)).filter((i) => i >= 0);
        if (change === 'missing') {
          expect(diff).toEqual(answer.cells);
          expect(after[answer.cells[0]]).toBeNull();
          expect(before[answer.cells[0]]).toBe(answer.thing);
        } else if (change === 'changed') {
          expect(diff).toEqual(answer.cells);
          expect(after[answer.cells[0]]).not.toBe(before[answer.cells[0]]);
          expect(after[answer.cells[0]]).toBe(answer.other);
        } else if (change === 'swap') {
          expect(diff).toEqual(answer.cells);
          const [a, b] = answer.cells;
          expect(after[a]).toBe(before[b]);
          expect(after[b]).toBe(before[a]);
          expect(before[a]).not.toBe(before[b]);
        } else if (change === 'added') {
          expect(diff).toEqual(answer.cells);
          expect(before[answer.cells[0]]).toBeNull();
          expect(filled(after)).toBe(filled(before) + 1);
          // The new thing is not already in the grid.
          expect(before.includes(after[answer.cells[0]])).toBe(false);
        } else if (change === 'moved') {
          expect(diff.sort()).toEqual([answer.from, answer.cells[0]].sort());
          expect(after[answer.cells[0]]).toBe(before[answer.from]);
          expect(after[answer.from]).toBeNull();
        } else {
          expect(diff).toEqual([]);
          expect(before[answer.cells[0]]).toBe(answer.thing);
        }
        // Each thing at most once in the grid (the list has more things than boxes).
        const used = before.filter((x) => x !== null);
        expect(new Set(used).size).toBe(used.length);
      }
    });
  it('leaves an empty box for a new or moved thing even when asked to fill every box', () => {
    const rd: Round = { ...base(), cols: 3, rows: 3, count: 0, change: 'added' };
    expect(countOf(rd)).toBe(8);
    const { before } = fillRound(rd, thingsOf(rd, 0), 5);
    expect(before.filter((x) => x === null).length).toBe(1);
  });
  it('uses your pictures, or numbered stand-ins when there are none', () => {
    const rd: Round = { ...base(), pool: { kind: 'picture', text: '', color: '#fff' } };
    expect(thingsOf(rd, 5).map((t) => t.pic)).toEqual([0, 1, 2, 3, 4]);
    expect(thingsOf(rd, 0).length).toBe(12);
  });
});

describe('memory flash plans', () => {
  for (const p of PRESETS) {
    it(`${p.id}: rounds follow each other in order, inside the grid area`, () => {
      const plan = makePlan(p.recipe);
      expect(plan.rounds.length).toBe(p.recipe.rounds.length);
      let t = TIME.intro;
      for (const rp of plan.rounds) {
        expect(rp.start).toBeCloseTo(t, 6);
        expect(rp.gridIn < rp.memo && rp.memo < rp.hideAt && rp.hideAt < rp.find && rp.find < rp.reveal && rp.reveal < rp.end).toBe(true);
        expect(rp.hideAt - rp.memo).toBeCloseTo(rp.round.look, 6);
        expect(rp.reveal - rp.find).toBeCloseTo(rp.round.seconds, 6);
        expect(rp.answer.where).toMatch(/^[A-J]\d+( \+ [A-J]\d+)?$/);
        for (const c of rp.cells) {
          expect(c.x - rp.cell / 2).toBeGreaterThanOrEqual(AREA.x - 0.01);
          expect(c.x + rp.cell / 2).toBeLessThanOrEqual(AREA.x + AREA.w + 0.01);
          expect(c.y + rp.cell / 2).toBeLessThanOrEqual(AREA.y + AREA.h + 0.01);
        }
        if (rp.round.change === 'which') expect(rp.hide).toBe('flip');
        t = rp.end;
      }
      expect(plan.outro).toBeCloseTo(t, 6);
      expect(plan.duration).toBeGreaterThan(plan.outro);
      expect(plan.cues.every((c) => c.at >= 0 && c.at <= plan.duration)).toBe(true);
    });
  }
  it('is the same video for the same seed, and a new grid for a new seed', () => {
    const r = presetRecipe('medium');
    expect(makePlan(r).rounds.map((x) => x.before)).toEqual(makePlan(r).rounds.map((x) => x.before));
    expect(makePlan({ ...r, seed: 999 }).rounds.map((x) => x.before)).not.toEqual(makePlan(r).rounds.map((x) => x.before));
  });
  it('knows which part of a round is on screen', () => {
    const plan = makePlan(presetRecipe('easy'));
    const rp = plan.rounds[0];
    expect(roundAt(plan, 0.5)).toBeNull();
    expect(roundAt(plan, rp.memo + 0.1)).toBe(rp);
    expect(phaseOf(rp, rp.memo + 0.1)).toBe('memorize');
    expect(phaseOf(rp, rp.hideAt + 0.1)).toBe('hidden');
    expect(phaseOf(rp, rp.find + 0.1)).toBe('find');
    expect(phaseOf(rp, rp.reveal + 0.1)).toBe('answer');
    expect(roundAt(plan, plan.outro + 0.1)).toBeNull();
  });
  it('big grids still fit the 9:16 frame', () => {
    const { cells, cell } = layout(8, 10, true);
    expect(cells.length).toBe(80);
    expect(cell).toBeGreaterThan(80);
    expect(W).toBe(1080);
    expect(H).toBe(1920);
  });
});
