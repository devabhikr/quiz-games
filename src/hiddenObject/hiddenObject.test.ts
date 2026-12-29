import { describe, expect, it } from 'vitest';
import { baseSize, cameraAt, crowdOf, fillScene, H, makePlan, phaseOf, placeName, roundAt, SCENE, targetOf, TIME, toScreen, W } from './plan';
import { nextRound, normalizeRecipe, presetRecipe, PRESETS, splitThings, type Round } from './recipe';

const banana = (): Round => presetRecipe('easy').rounds[0];

describe('hidden object recipes', () => {
  it('fixes broken or missing settings', () => {
    const r = normalizeRecipe({ rounds: [{ count: 9999, find: 0, size: 9, spin: -5, seconds: 0, target: { kind: 'x', pic: 99 }, crowd: { kind: 7 } }], grid: { cols: 1, rows: 99 }, zoom: 0 });
    const rd = r.rounds[0];
    expect(rd.count).toBe(400);
    expect(rd.find).toBe(1);
    expect(rd.size).toBe(1.4);
    expect(rd.spin).toBe(0);
    expect(rd.seconds).toBe(3);
    expect(rd.target.kind).toBe('emoji');
    expect(rd.target.pic).toBe(15);
    expect(rd.crowd.kind).toBe('emoji');
    expect(r.grid).toEqual({ cols: 2, rows: 8 });
    expect(r.zoom).toBe(1.5);
    expect(r.texts.find).toBe('FIND THE {name}!');
    expect(normalizeRecipe(null).rounds.length).toBe(1);
    expect(normalizeRecipe({ rounds: [] }).rounds.length).toBe(1);
    expect(normalizeRecipe({ rounds: Array.from({ length: 40 }, () => ({})) }).rounds.length).toBe(10);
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
    expect(splitThings(' cat  dog sun ')).toEqual(['cat', 'dog', 'sun']);
  });
  it('an added round is a bit harder', () => {
    const r = presetRecipe('easy');
    const last = r.rounds[r.rounds.length - 1];
    const next = nextRound(r);
    expect(next.count).toBeGreaterThan(last.count);
    expect(next.size).toBeLessThan(last.size);
  });
});

describe('hidden object pictures', () => {
  it('never puts the target in the crowd', () => {
    for (const p of PRESETS)
      for (const rd of p.recipe.rounds) {
        const t = targetOf(rd);
        const { list, lookalikes } = crowdOf(rd, 0);
        expect(list.length, `${p.id}`).toBeGreaterThan(0);
        for (const x of [...list, ...lookalikes]) expect(x.kind === t.kind && x.text === t.text && x.shape === t.shape && x.color === t.color && x.pic === t.pic).toBe(false);
      }
  });
  it('camouflage shapes share the target colour or shape', () => {
    const rd = presetRecipe('camo').rounds[1];
    const t = targetOf(rd);
    const { lookalikes } = crowdOf(rd, 0);
    expect(lookalikes.length).toBeGreaterThan(5);
    expect(lookalikes.every((x) => x.color === t.color || x.shape === t.shape)).toBe(true);
  });
  it('your pictures: the crowd uses all but the target picture', () => {
    const rd: Round = { ...banana(), target: { ...banana().target, kind: 'picture', pic: 2 }, crowd: { ...banana().crowd, kind: 'picture' } };
    expect(crowdOf(rd, 5).list.map((x) => x.pic)).toEqual([0, 1, 3, 4]);
    expect(crowdOf(rd, 0).list.length).toBeGreaterThan(1);
  });
  for (const find of [1, 3, 5])
    it(`hides ${find} target(s) inside the board, uncovered, and names their places`, () => {
      for (let seed = 1; seed <= 30; seed++) {
        const rd: Round = { ...banana(), count: 200, find, size: 0.6, spin: 90, camo: true };
        const { items, hidden, things } = fillScene(rd, { itemSize: 1, grid: { cols: 4, rows: 5 } }, 0, seed);
        expect(hidden.length).toBe(find);
        expect(items.filter((i) => i.target).length).toBe(find);
        expect(things[0]).toEqual(targetOf(rd));
        for (const h of hidden) {
          const tg = items[h.item];
          expect(tg.target).toBe(true);
          expect(tg.thing).toBe(0);
          expect(tg.x - tg.s / 2).toBeGreaterThanOrEqual(SCENE.x - 0.01);
          expect(tg.x + tg.s / 2).toBeLessThanOrEqual(SCENE.x + SCENE.w + 0.01);
          expect(tg.y - tg.s / 2).toBeGreaterThanOrEqual(SCENE.y - 0.01);
          expect(tg.y + tg.s / 2).toBeLessThanOrEqual(SCENE.y + SCENE.h + 0.01);
          expect(h.where).toBe(placeName(tg, 4, 5));
          expect(h.where).toMatch(/^[A-E][1-4]$/);
          // Nothing else sits on its middle.
          for (const it of items) if (!it.target) expect(Math.hypot(it.x - tg.x, it.y - tg.y)).toBeGreaterThan((it.s + tg.s) * 0.36 - 1e-9);
        }
        // Only the targets are the target thing.
        expect(items.filter((i) => i.thing === 0).length).toBe(find);
      }
    });
  it('keeps several targets apart', () => {
    const rd: Round = { ...banana(), count: 120, find: 3 };
    for (let seed = 1; seed <= 20; seed++) {
      const { items, hidden } = fillScene(rd, { itemSize: 1, grid: { cols: 4, rows: 4 } }, 0, seed);
      const pts = hidden.map((h) => items[h.item]);
      for (let a = 0; a < pts.length; a++) for (let b = a + 1; b < pts.length; b++) expect(Math.hypot(pts[a].x - pts[b].x, pts[a].y - pts[b].y)).toBeGreaterThan(150);
    }
  });
  it('more things means smaller things', () => {
    expect(baseSize(200, 1)).toBeLessThan(baseSize(40, 1));
    expect(placeName({ x: SCENE.x + 1, y: SCENE.y + 1 }, 4, 4)).toBe('A1');
    expect(placeName({ x: SCENE.x + SCENE.w - 1, y: SCENE.y + SCENE.h - 1 }, 4, 4)).toBe('D4');
  });
});

describe('hidden object plans', () => {
  for (const p of PRESETS) {
    it(`${p.id}: rounds follow each other in order`, () => {
      const plan = makePlan(p.recipe);
      expect(plan.rounds.length).toBe(p.recipe.rounds.length);
      let t = TIME.intro;
      for (const rp of plan.rounds) {
        expect(rp.start).toBeCloseTo(t, 6);
        expect(rp.start < rp.show && rp.show < rp.sceneIn && rp.sceneIn < rp.find && rp.find < rp.reveal && rp.reveal < rp.allAt && rp.allAt < rp.end).toBe(true);
        expect(rp.sceneIn - rp.show).toBeCloseTo(rp.round.show, 6);
        expect(rp.reveal - rp.find).toBeCloseTo(rp.round.seconds, 6);
        expect(rp.hidden.length).toBe(rp.round.find);
        t = rp.end;
      }
      expect(plan.outro).toBeCloseTo(t, 6);
      expect(plan.duration).toBeGreaterThan(plan.outro);
      expect(plan.cues.every((c) => c.at >= 0 && c.at <= plan.duration)).toBe(true);
    });
  }
  it('is the same video for the same seed, and new hiding places for a new seed', () => {
    const r = presetRecipe('medium');
    const spots = (x: ReturnType<typeof makePlan>) => x.rounds.map((rp) => rp.hidden.map((h) => rp.items[h.item]));
    expect(spots(makePlan(r))).toEqual(spots(makePlan(r)));
    expect(spots(makePlan({ ...r, seed: 999 }))).not.toEqual(spots(makePlan(r)));
  });
  it('knows which part of a round is on screen', () => {
    const plan = makePlan(presetRecipe('easy'));
    const rp = plan.rounds[0];
    expect(roundAt(plan, 0.5)).toBeNull();
    expect(phaseOf(rp, rp.start + 0.1)).toBe('card');
    expect(phaseOf(rp, rp.show + 0.1)).toBe('show');
    expect(phaseOf(rp, rp.find + 0.1)).toBe('find');
    expect(phaseOf(rp, rp.reveal + 0.1)).toBe('answer');
    expect(roundAt(plan, plan.outro + 0.1)).toBeNull();
  });
  it('the camera stays still while viewers look, then zooms onto each target and back out', () => {
    const plan = makePlan(presetRecipe('three'));
    for (const rp of plan.rounds) {
      expect(cameraAt(plan, rp, rp.find + 1).zoom).toBe(1);
      rp.hidden.forEach((h, k) => {
        const cam = cameraAt(plan, rp, rp.reveal + k * TIME.focus + TIME.zoom + 0.3);
        expect(cam.zoom).toBeCloseTo(plan.recipe.zoom, 6);
        expect(cam.focus).toBe(k);
        // The target is on screen, inside the board.
        const p = toScreen(cam, rp.items[h.item]);
        expect(p.x).toBeGreaterThan(SCENE.x);
        expect(p.x).toBeLessThan(SCENE.x + SCENE.w);
        expect(p.y).toBeGreaterThan(SCENE.y);
        expect(p.y).toBeLessThan(SCENE.y + SCENE.h);
        // The zoomed view never shows past the board's edge.
        const half = SCENE.w / (2 * cam.zoom);
        expect(cam.x - half).toBeGreaterThanOrEqual(SCENE.x - 1e-6);
        expect(cam.x + half).toBeLessThanOrEqual(SCENE.x + SCENE.w + 1e-6);
      });
      expect(cameraAt(plan, rp, rp.allAt + 0.1).zoom).toBe(1);
    }
    expect(W).toBe(1080);
    expect(H).toBe(1920);
  });
});
