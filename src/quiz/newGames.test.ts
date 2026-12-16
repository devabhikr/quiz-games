import { describe, expect, it } from 'vitest';
import { builtinHosts } from './draw/hosts';
import { setPage } from './draw/kit';
import { newGameCard, ROUNDS, type GameCard } from './model';
import { drawFrame } from './render';
import { GAME_KINDS, startProject, startShort } from './starters';
import { templateOf } from './templates';
import { countChoices, countOf, countSpots, countSpec } from './templates/count';
import { mixChoices, mixSpec, paintOf } from './templates/mix';
import { patternChoices, patternOf, patternSpec } from './templates/pattern';
import { parseGameList } from './templates/roundKit';
import { shadowSpec } from './templates/shadow';
import { buildTimeline } from './timeline';
import { fakeCanvas, fakeCtx } from './testing/fakeCanvas';

const assets = { images: new Map(), hosts: builtinHosts(fakeCanvas, 0.5), makeCanvas: fakeCanvas } as never;
const NEW = ['shadow', 'count', 'pattern', 'mix'] as const;

describe('The four new games', () => {
  it('are on the New menu with their own names', () => {
    for (const id of NEW) {
      expect(GAME_KINDS).toContain(id);
      expect(templateOf(id).name).toBeTruthy();
    }
  });

  it.each(NEW)('%s: every sample card is ready, and every moment draws, long and Short', (id) => {
    const spec = templateOf(id).game!;
    for (const r of ROUNDS) for (const c of spec.sample(r)) expect(spec.problem(c)).toBe('');
    for (const p of [startProject('x', id, true), startShort('y', id, true)]) {
      const tl = buildTimeline(p);
      expect(tl.count).toBeGreaterThan(0);
      for (let t = 0; t < tl.duration; t += 0.37) {
        const { c } = fakeCtx();
        drawFrame(c, p, tl, assets, t, 0.5);
      }
    }
    setPage(false);
  });

  it('Guess the shadow: needs a thing and three names, and pastes with * on the right name', () => {
    expect(shadowSpec.problem(shadowSpec.blank())).not.toBe('');
    const { cards } = parseGameList('🐘 - Elephant - Mouse* - Lion', shadowSpec);
    expect(cards[0].prompt).toBe('🐘');
    expect(cards[0].items.map((i) => i.text)).toEqual(['Elephant', 'Mouse', 'Lion']);
    expect(cards[0].pick).toBe(1);
    expect(shadowSpec.problem(cards[0])).toBe('');
  });

  it('Count them: three different numbers with the right one, and the things stay on the board', () => {
    for (let n = 1; n <= 20; n++) {
      const c = newGameCard({ prompt: '🍎', answer: String(n) });
      expect(countOf(c)).toBe(n);
      const { numbers, pick } = countChoices(c);
      expect(new Set(numbers).size).toBe(3);
      expect(numbers[pick]).toBe(n);
      expect(numbers.every((x) => x >= 1)).toBe(true);
      const box = { x: 300, y: 215, w: 1320, h: 520 };
      const spots = countSpots(c, box);
      expect(spots.length).toBe(n);
      for (const s of spots) {
        expect(s.x - s.s / 2).toBeGreaterThanOrEqual(box.x - 1);
        expect(s.x + s.s / 2).toBeLessThanOrEqual(box.x + box.w + 1);
        expect(s.y - s.s / 2).toBeGreaterThanOrEqual(box.y - 1);
        expect(s.y + s.s / 2).toBeLessThanOrEqual(box.y + box.h + 1);
      }
      // No two things sit on top of each other.
      for (let i = 0; i < spots.length; i++) for (let j = i + 1; j < spots.length; j++) expect(Math.hypot(spots[i].x - spots[j].x, spots[i].y - spots[j].y)).toBeGreaterThan(spots[i].s * 0.5);
    }
    expect(countSpec.problem(newGameCard({ prompt: '🍎', answer: '0' }))).not.toBe('');
    expect(countSpec.problem(newGameCard({ prompt: '🍎', answer: '2.5' }))).not.toBe('');
    expect(countSpec.problem(newGameCard({ prompt: '🍎', answer: '21' }))).not.toBe('');
    expect(parseGameList('🐞 - 7 - Ladybugs have spots.', countSpec).cards[0]).toMatchObject({ prompt: '🐞', answer: '7', explanation: 'Ladybugs have spots.' });
  });

  it('What comes next: the last thing is hidden and is one of three different choices', () => {
    const { cards } = parseGameList('🍎, 🍌, 🍎, 🍌, 🍎, 🍌', patternSpec);
    const c = cards[0];
    expect(patternSpec.problem(c)).toBe('');
    const { shown, next } = patternOf(c);
    expect(shown.map((i) => i.text)).toEqual(['🍎', '🍌', '🍎', '🍌', '🍎']);
    expect(next?.text).toBe('🍌');
    const { items, pick } = patternChoices(c);
    expect(items.length).toBe(3);
    expect(items[pick].text).toBe('🍌');
    expect(new Set(items.map((i) => i.text)).size).toBe(3);
    expect(patternSpec.problem(newGameCard({ items: [{ text: '🍎', picture: null }, { text: '🍌', picture: null }] }))).not.toBe('');
  });

  it('Mix the colours: knows colour names, pastes "a, b - makes", and offers three paints', () => {
    expect(paintOf('Red')?.hex).toBeTruthy();
    expect(paintOf('gray')?.en).toBe('grey');
    expect(paintOf('लाल')?.en).toBe('red');
    expect(paintOf('sparkly')).toBeNull();
    const { cards } = parseGameList('red, yellow - orange', mixSpec);
    const c: GameCard = cards[0];
    expect(c.items.map((i) => i.text)).toEqual(['red', 'yellow']);
    expect(c.answer).toBe('orange');
    expect(mixSpec.problem(c)).toBe('');
    expect(parseGameList('blue + yellow = green', mixSpec).cards[0]).toMatchObject({ answer: 'green', items: [{ text: 'blue' }, { text: 'yellow' }] });
    const { paints, pick } = mixChoices(c);
    expect(paints.length).toBe(3);
    expect(paints[pick].en).toBe('orange');
    expect(paints.map((p) => p.en)).not.toContain('red');
    expect(mixSpec.problem(newGameCard({ items: [{ text: 'red', picture: null }, { text: 'sparkly', picture: null }], answer: 'pink' }))).toMatch(/sparkly/);
  });

  it('keeps Dinko on a wrong answer and Zubo on the right one', () => {
    for (const id of NEW) {
      const tl = buildTimeline(startProject('x', id, true));
      const zubo = tl.lines.filter((l) => l.who === 'zubo').map((l) => l.text);
      const dinko = tl.lines.filter((l) => l.who === 'dinko').map((l) => l.text);
      expect(dinko.length).toBeGreaterThan(0);
      for (const d of dinko) expect(zubo).not.toContain(d);
    }
  });
});
