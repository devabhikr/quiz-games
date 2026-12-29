import { describe, expect, it } from 'vitest';
import { countCrossings, H, LAYOUT, makeMaze, makePlan, measure, overlapScore, phaseOf, pointAt, roundAt, slots, smooth, thingsOf, tracesOf, W, widthOf } from './plan';
import { nextRound, normalizeRecipe, presetRecipe, PRESETS, REVEALS, splitThings, STYLES, type Round } from './recipe';

const base = (o: Partial<Round> = {}): Round => ({ ...presetRecipe('easy').rounds[0], ...o });

describe('which path recipes', () => {
  it('fixes broken or missing settings', () => {
    const r = normalizeRecipe({ rounds: [{ starts: 99, twist: 0, loops: 9, style: 'nope', thickness: 5, seconds: -1 }], itemSize: 9, reveal: 'zzz', lineColor: 'red' });
    expect(r.rounds[0].starts).toBe(6);
    expect(r.rounds[0].twist).toBe(1);
    expect(r.rounds[0].loops).toBe(3);
    expect(r.rounds[0].style).toBe('line');
    expect(r.rounds[0].thickness).toBe(1.6);
    expect(r.rounds[0].seconds).toBe(2);
    expect(r.itemSize).toBe(1.3);
    expect(r.reveal).toBe('together');
    expect(r.lineColor).toBe('#ffffff');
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
  it('splits characters into emojis, letters or words, keeping repeats', () => {
    expect(splitThings('🐵🐶✈️')).toEqual(['🐵', '🐶', '✈️']);
    expect(splitThings('💧💧')).toEqual(['💧', '💧']);
    expect(splitThings(' cat  dog ')).toEqual(['cat', 'dog']);
    expect(splitThings('')).toEqual([]);
  });
  it('an added round is a bit harder', () => {
    const r = presetRecipe('easy');
    const last = r.rounds[r.rounds.length - 1];
    const next = nextRound(r);
    expect(next.starts > last.starts || next.twist > last.twist).toBe(true);
    expect(next.seconds).toBeGreaterThanOrEqual(last.seconds);
  });
  it('uses every look and every way of showing the answer in some preset', () => {
    const styles = new Set(PRESETS.flatMap((p) => p.recipe.rounds.map((r) => r.style)));
    for (const s of STYLES) expect(styles.has(s), s).toBe(true);
    expect(new Set(PRESETS.map((p) => p.recipe.reveal)).size).toBeGreaterThan(1);
  });
});

describe('which path mazes', () => {
  it('a smooth curve passes through its points', () => {
    const pts = smooth([
      { x: 100, y: 100 },
      { x: 300, y: 300 },
      { x: 100, y: 500 },
    ]);
    expect(pts[0]).toEqual({ x: 100, y: 100 });
    expect(pts.some((p) => Math.hypot(p.x - 300, p.y - 300) < 1)).toBe(true);
    expect(pts[pts.length - 1].y).toBeCloseTo(500);
    const path = measure(pts);
    expect(pointAt(path, 0).x).toBeCloseTo(100);
    expect(pointAt(path, path.length).y).toBeCloseTo(500);
  });
  for (let starts = 2; starts <= 6; starts++)
    it(`${starts} paths: every path goes from its start to its own end, one reaches the prize`, () => {
      for (let seed = 1; seed <= 12; seed++) {
        const rd = base({ starts, twist: 2 + (seed % 6), loops: seed % 3 });
        const m = makeMaze(rd, seed);
        const xs = slots(starts);
        expect(m.paths.length).toBe(starts);
        expect([...m.ends].sort()).toEqual(xs.map((_, i) => i));
        m.paths.forEach((p, i) => {
          expect(p.pts[0].x).toBeCloseTo(xs[i]);
          expect(p.pts[0].y).toBeCloseTo(LAYOUT.top);
          const last = p.pts[p.pts.length - 1];
          expect(last.x).toBeCloseTo(xs[m.ends[i]]);
          expect(last.y).toBeCloseTo(LAYOUT.bottom);
          for (const q of p.pts) {
            expect(q.x).toBeGreaterThan(0);
            expect(q.x).toBeLessThan(W);
            expect(q.y).toBeGreaterThan(LAYOUT.letterY);
            expect(q.y).toBeLessThan(LAYOUT.endY);
          }
        });
        expect(m.ends[m.winner]).toBe(m.prizeEnd);
        // The prize is never straight below its winner.
        expect(m.prizeEnd).not.toBe(m.winner);
      }
    });
  it('is the same every time for the same seed, and changes with the seed', () => {
    const rd = base({ starts: 5, twist: 6, loops: 1 });
    expect(makeMaze(rd, 42)).toEqual(makeMaze(rd, 42));
    const a = makeMaze(rd, 42).paths[0].pts;
    const b = makeMaze(rd, 43).paths[0].pts;
    expect(a).not.toEqual(b);
  });
  it('paths cross, more when more tangled, and never run along each other for long', () => {
    let easy = 0;
    let hard = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const e = makeMaze(base({ starts: 4, twist: 2, loops: 0 }), seed);
      const h = makeMaze(base({ starts: 4, twist: 8, loops: 1 }), seed);
      easy += countCrossings(e.paths);
      hard += countCrossings(h.paths);
      expect(countCrossings(e.paths)).toBeGreaterThan(0);
      expect(overlapScore(h.paths, h.width)).toBeLessThan(h.width * 20);
    }
    expect(hard).toBeGreaterThan(easy);
  });
  it('thinner lines with more paths', () => {
    expect(widthOf(base({ starts: 6 }))).toBeLessThan(widthOf(base({ starts: 3 })));
  });
});

describe('which path plan', () => {
  it('puts the prize at its end and traps at the others', () => {
    const { starters, endThings } = thingsOf(base({ starts: 4, starters: '🐵🐶', prize: '🍌', traps: '💣' }), 4, 2, { starts: 0, prize: false, trap: false });
    expect(starters.map((s) => s.text)).toEqual(['🐵', '🐶', '🐵', '🐶']);
    expect(endThings.map((s) => s.text)).toEqual(['💣', '💣', '🍌', '💣']);
    const mine = thingsOf(base({ starts: 3, myPictures: true }), 3, 0, { starts: 2, prize: true, trap: false });
    expect(mine.starters.map((s) => s.pic)).toEqual(['start-0', 'start-1', 'start-0']);
    expect(mine.endThings[0].pic).toBe('prize');
    expect(mine.endThings[1].pic).toBe('');
  });
  for (const reveal of REVEALS)
    it(`${reveal}: the winner is traced last (or with the others), every trace ends before the round does`, () => {
      const { traces, done } = tracesOf(reveal, 5, 2, 10);
      expect(traces[2].to).toBe(done);
      for (const tr of traces) if (Number.isFinite(tr.to)) expect(tr.to).toBeLessThanOrEqual(done);
      if (reveal === 'answer') expect(traces.filter((t) => Number.isFinite(t.from)).length).toBe(1);
      if (reveal === 'oneByOne') for (let i = 0; i < 5; i++) if (i !== 2) expect(traces[i].to).toBeLessThan(traces[2].from);
    });
  it('every preset plays from start to end in order', () => {
    for (const p of PRESETS) {
      const plan = makePlan(p.recipe);
      expect(plan.rounds.length).toBe(p.recipe.rounds.length);
      let t = 0;
      for (const rp of plan.rounds) {
        expect(rp.start).toBeGreaterThanOrEqual(t);
        expect(rp.pathsIn).toBeLessThan(rp.find);
        expect(rp.find).toBeLessThan(rp.reveal);
        expect(rp.reveal).toBeLessThan(rp.traced);
        expect(rp.traced).toBeLessThan(rp.end);
        expect(roundAt(plan, (rp.find + rp.reveal) / 2)).toBe(rp);
        expect(phaseOf(rp, (rp.find + rp.reveal) / 2)).toBe('find');
        t = rp.end;
      }
      expect(plan.duration).toBeGreaterThan(plan.outro);
      expect(plan.cues.every((c) => c.at >= 0 && c.at <= plan.duration)).toBe(true);
    }
  });
  it('is designed at 1080 × 1920', () => {
    expect(W).toBe(1080);
    expect(H).toBe(1920);
  });
});
