import { describe, expect, it } from 'vitest';
import { questionCount } from './templates';
import { buildTimeline } from './timeline';
import { GAME_KINDS, GAME_TITLES, gamesIn, savedLabel, startProject } from './starters';

describe('starting a video from a game', () => {
  it('offers all 8 games', () => {
    expect(GAME_KINDS).toEqual(['gk4', 'tf', 'animal', 'emoji', 'avb', 'odd', 'letter', 'country', 'shadow', 'count', 'pattern', 'mix']);
  });

  it.each(GAME_KINDS)('%s: intro, Easy, Medium and Hard rounds, ending', (kind) => {
    const p = startProject('x', kind, true);
    expect(p.title).toBe(GAME_TITLES[kind]);
    expect(p.blocks[0].template).toBe('sting');
    expect(p.blocks[1].template).toBe('intro');
    expect(p.blocks.at(-1)!.template).toBe('outro');
    const rounds = p.blocks.filter((b) => b.template === kind);
    expect(rounds.length).toBe(3);
    if (kind !== 'gk4') expect(rounds.map((b) => (b as { difficulty: string }).difficulty)).toEqual(['easy', 'medium', 'hard']);
    expect(questionCount(p)).toBeGreaterThan(0);
    expect(buildTimeline(p).duration).toBeGreaterThan(30);
    expect(gamesIn(p)).toHaveLength(1);
  });

  it('starts with empty cards when asked', () => {
    const p = startProject('x', 'country', false);
    const rounds = p.blocks.filter((b) => b.template === 'country') as { cards: { answer: string }[] }[];
    expect(rounds).toHaveLength(3);
    for (const r of rounds) expect(r.cards.map((c) => c.answer)).toEqual(['', '', '']);
  });
});

describe('telling saved videos apart', () => {
  it('shows the title, the games and the date', () => {
    const label = savedLabel({ title: 'General Knowledge Quiz', games: ['4-option GK', 'True or False'], updated: new Date(2026, 11, 16, 4, 41).getTime() });
    expect(label).toMatch(/^General Knowledge Quiz · 4-option GK, True or False · /);
    expect(label).toMatch(/16/);
  });

  it('shortens a long list of games', () => {
    expect(savedLabel({ title: 'Mix', games: ['A', 'B', 'C', 'D'], updated: 0 })).toMatch(/^Mix · A, B \+2 · /);
  });

  it('lists a mixed video’s games once each, in order', () => {
    const p = startProject('x', 'tf', true);
    p.blocks.splice(3, 0, startProject('y', 'gk4', true).blocks[2]);
    expect(gamesIn(p)).toEqual(['True or False', '4-option GK']);
  });
});
