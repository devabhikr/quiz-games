import { describe, expect, it } from 'vitest';
import { fixProject, newGame, newGameCard, newProject, truthWord, type GameBlock } from './model';
import { buildTimeline } from './timeline';
import { questionCount, TEMPLATES, templateOf } from './templates';
import { parseGameList, type GameQuestion } from './templates/roundKit';
import { tfSpec } from './templates/tf';

const projectWith = (b: GameBlock) => {
  const p = newProject('t');
  p.blocks = [b];
  return p;
};
const questions = (b: GameBlock) => buildTimeline(projectWith(b)).scenes.filter((s) => s.kind === 'question').map((s) => s.data as GameQuestion);

describe('True or False', () => {
  it('reads True and False words, English and Hindi', () => {
    expect(['true', 'T', 'yes', 'सच', 'सही'].map(truthWord)).toEqual([true, true, true, true, true]);
    expect(['False', 'f', 'no', 'झूठ', 'गलत'].map(truthWord)).toEqual([false, false, false, false, false]);
    expect(truthWord('maybe')).toBeNull();
  });

  it('pastes plain lines and sheet rows', () => {
    const { cards, problems } = parseGameList(['Penguins can fly - False', 'A cow says moo | T | Cows talk with moo.', 'Statement\tTrue/False', 'Bats are birds\tfalse'].join('\n'), tfSpec);
    expect(problems).toEqual([]);
    expect(cards.map((c) => [c.prompt, c.truth])).toEqual([
      ['Penguins can fly', false],
      ['A cow says moo', true],
      ['Bats are birds', false],
    ]);
    expect(cards[1].explanation).toBe('Cows talk with moo.');
  });

  it('says when a line has no True or False', () => {
    const { problems } = parseGameList('The sky is blue - maybe', tfSpec);
    expect(problems.length).toBe(1);
  });

  it('builds a round: level card, then one scene per ready card', () => {
    const b = newGame('tf', 'easy', [newGameCard({ prompt: 'A cow says moo.', truth: true }), newGameCard(), newGameCard({ prompt: 'Fish can walk.', truth: false })], 4);
    const p = projectWith(b);
    expect(questionCount(p)).toBe(2);
    const tl = buildTimeline(p);
    expect(tl.scenes.map((s) => s.kind)).toEqual(['round', 'question', 'question']);
    const lines = tl.lines.map((l) => `${l.who}: ${l.text}`);
    expect(lines).toContain('zubo: A cow says moo. True or false?');
    expect(lines).toContain("zubo: It's true!");
    // Dinko always shouts the wrong answer.
    expect(lines).toContain('dinko: False! So false!');
    expect(lines).toContain('dinko: True! Totally true!');
  });

  it('keeps Dinko quiet when his switch is off', () => {
    const b = newGame('tf', 'easy', [newGameCard({ prompt: 'A cow says moo.', truth: true })], 4);
    b.dinkoGuess = false;
    expect(questions(b)[0].guess).toBeNull();
  });

  it('survives a saved project with a broken game block', () => {
    const p = projectWith(newGame('tf', 'easy', [newGameCard({ prompt: 'Hi', truth: true })], 4));
    const raw = JSON.parse(JSON.stringify(p));
    raw.blocks[0].cards[0].items = 'oops';
    delete raw.blocks[0].cards[0].truth;
    const fixed = fixProject(raw);
    const card = (fixed.blocks[0] as GameBlock).cards[0];
    expect(Array.isArray(card.items)).toBe(true);
    expect(typeof card.truth).toBe('boolean');
  });
});

describe('every game template', () => {
  const games = TEMPLATES.filter((t) => t.game);
  it.each(games.map((t) => [t.id, t] as const))('%s: its sample cards are ready and build', (id) => {
    const t = templateOf(id);
    for (const r of ['easy', 'medium', 'hard'] as const) {
      const cards = t.game!.sample(r);
      expect(cards.every((c) => !t.game!.problem(c) || t.game!.fields.some((f) => f.kind === 'picture' && f.required))).toBe(true);
    }
    const b = t.create() as GameBlock;
    expect(() => buildTimeline(projectWith(b))).not.toThrow();
  });
});
