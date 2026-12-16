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

describe('Guess the animal', () => {
  it('pastes a name with clues, and an explanation line', async () => {
    const { animalSpec } = await import('./templates/animal');
    const { cards, problems } = parseGameList(['Zebra - I have stripes - I look like a horse', 'Explanation: No two zebras are the same.', 'Owl\tI hoot\tI fly at night\tI have big eyes'].join('\n'), animalSpec);
    expect(problems).toEqual([]);
    expect(cards.map((c) => [c.answer, c.items.map((i) => i.text)])).toEqual([
      ['Zebra', ['I have stripes', 'I look like a horse']],
      ['Owl', ['I hoot', 'I fly at night', 'I have big eyes']],
    ]);
    expect(cards[0].explanation).toBe('No two zebras are the same.');
  });

  it('needs a name, and a clue or a picture', async () => {
    const { animalSpec } = await import('./templates/animal');
    expect(animalSpec.problem(newGameCard({ items: [{ text: 'I hoot', picture: null }] }))).toBe("Type the animal's name.");
    expect(animalSpec.problem(newGameCard({ answer: 'Owl' }))).toBe('Add a clue or a picture.');
    expect(animalSpec.problem(newGameCard({ answer: 'Owl', picture: 'x' }))).toBe('');
  });

  it('reads the clues, and Dinko never guesses the right animal', async () => {
    const { sillyGuess } = await import('./templates/animal');
    const b = newGame('animal', 'easy', [newGameCard({ answer: 'Elephant', items: [{ text: 'I have a trunk', picture: null }] })], 6);
    const lines = buildTimeline(projectWith(b)).lines.map((l) => l.text);
    expect(lines).toContain('Guess the animal! I have a trunk.');
    expect(lines).toContain("It's an elephant!");
    for (let n = 0; n < 6; n++) expect(sillyGuess('Cat', 'en', n).toLowerCase()).not.toContain('cat!');
  });
});

describe('Emoji word', () => {
  it('splits emojis, skipping spaces and plus signs', async () => {
    const { emojisOf, lettersOf } = await import('./templates/emoji');
    expect(emojisOf('🧊 + 🍦')).toEqual(['🧊', '🍦']);
    expect(emojisOf('🌧️🎀')).toEqual(['🌧️', '🎀']);
    expect(emojisOf('👨‍👩‍👧 🏠')).toEqual(['👨‍👩‍👧', '🏠']);
    expect(lettersOf(' ice  cream ')).toEqual(['I', 'C', 'E', ' ', 'C', 'R', 'E', 'A', 'M']);
  });

  it('pastes emojis and the word', async () => {
    const { emojiSpec } = await import('./templates/emoji');
    const { cards, problems } = parseGameList('🧊 🍦 - Ice cream\n⭐ 🐟 | Starfish | It can grow back an arm.', emojiSpec);
    expect(problems).toEqual([]);
    expect(cards.map((c) => [c.items.map((i) => i.text).join(' '), c.answer, c.explanation])).toEqual([
      ['🧊 🍦', 'Ice cream', ''],
      ['⭐ 🐟', 'Starfish', 'It can grow back an arm.'],
    ]);
  });

  it('lets any emoji be a picture, with 2 to 5 clues mixed', async () => {
    const { cluesOf, tidyEmojiCard, emojiSpec } = await import('./templates/emoji');
    const pic = 'data:image/png;base64,AAAA';
    const old = newGameCard({ prompt: '🧊 🍦', answer: 'Ice cream' });
    const tidy = tidyEmojiCard(old);
    expect(tidy.items.map((i) => i.text)).toEqual(['🧊', '🍦']);
    expect(tidyEmojiCard(tidy)).toBe(tidy);
    const mixed = { ...tidy, items: [tidy.items[0], { text: '', picture: pic }, { text: '🍓', picture: null }, { text: '🍫', picture: null }] };
    expect(cluesOf(mixed).map((c) => (c.picture ? 'pic' : c.text))).toEqual(['🧊', 'pic', '🍓', '🍫']);
    expect(emojiSpec.problem(mixed)).toBe('');
    const b = newGame('emoji', 'easy', [mixed], 6);
    expect(questions(b)[0].times.options).toHaveLength(4);
    expect(emojiSpec.blank().items).toHaveLength(2);
  });

  it('pops one part per emoji', () => {
    const b = newGame('emoji', 'easy', [newGameCard({ prompt: '🧊 🍦 🍓', answer: 'Ice cream' })], 6);
    expect(questions(b)[0].times.options).toHaveLength(3);
  });
});

describe('A vs B pictures', () => {
  it('pastes a question with two names, * marks the right one', async () => {
    const { avbSpec } = await import('./templates/avb');
    const { cards } = parseGameList('Which is fastest? - Cheetah - Gazelle\nWhich one can fly? | Penguin | Bat*', avbSpec);
    expect(cards.map((c) => [c.prompt, c.items.map((i) => i.text), c.pick])).toEqual([
      ['Which is fastest?', ['Cheetah', 'Gazelle'], 0],
      ['Which one can fly?', ['Penguin', 'Bat'], 1],
    ]);
  });

  it('reads both names, and Dinko shouts the wrong one', () => {
    const b = newGame('avb', 'easy', [newGameCard({ prompt: 'Which one can fly?', items: [{ text: 'Penguin', picture: null }, { text: 'Bat', picture: null }], pick: 1 })], 5);
    const lines = buildTimeline(projectWith(b)).lines.map((l) => `${l.who}: ${l.text}`);
    expect(lines).toContain('zubo: Which one can fly? A, Penguin, or B, Bat?');
    expect(lines).toContain('dinko: A! Penguin! Easy peasy!');
    expect(lines).toContain("zubo: It's B, Bat!");
  });
});

describe('Spot the odd one', () => {
  it('puts the odd one in the same place every time, and Dinko elsewhere', async () => {
    const { oddSpot } = await import('./templates/odd');
    const card = newGameCard({ items: [{ text: '🐻', picture: null }, { text: '🐼', picture: null }] });
    const a = oddSpot(card, 'hard');
    expect(oddSpot(card, 'hard')).toEqual(a);
    expect([a.cols, a.rows]).toEqual([8, 5]);
    expect(a.at).toBeLessThan(40);
    expect(a.dinko).not.toBe(a.at);
  });

  it('says the row and number of the odd one', async () => {
    const { oddSpot } = await import('./templates/odd');
    const card = newGameCard({ items: [{ text: '🍎', picture: null }, { text: '🍏', picture: null }] });
    const b = newGame('odd', 'medium', [card], 8);
    const { cols, at } = oddSpot(card, 'medium');
    const lines = buildTimeline(projectWith(b)).lines.map((l) => l.text);
    expect(lines).toContain(`Found it! Row ${Math.floor(at / cols) + 1}, number ${(at % cols) + 1}!`);
  });

  it('needs two different things', async () => {
    const { oddSpec } = await import('./templates/odd');
    expect(oddSpec.problem(newGameCard({ items: [{ text: '🐻', picture: null }, { text: '🐻', picture: null }] }))).toBe('The two must be different.');
    expect(oddSpec.problem(newGameCard({ items: [{ text: '🐻', picture: null }, { text: '', picture: null }] }))).toBe('Add the one that repeats and the different one.');
  });
});

describe('Name from a letter', () => {
  it('asks for the letter, and Dinko picks a wrong letter', async () => {
    const { wrongLetterGuess } = await import('./templates/letter');
    const b = newGame('letter', 'easy', [newGameCard({ prompt: 'l', answer: 'Name a wild animal', items: [{ text: 'Lion', picture: null }, { text: 'Leopard', picture: null }] })], 5);
    const lines = buildTimeline(projectWith(b)).lines.map((l) => `${l.who}: ${l.text}`);
    expect(lines).toContain('zubo: Name a wild animal that starts with L!');
    expect(lines).toContain('zubo: Lion! Or Leopard!');
    for (let n = 0; n < 6; n++) expect(wrongLetterGuess('C', 'en', n)).not.toMatch(/^(A )?C/i);
  });

  it('lays out one to four answers side by side', async () => {
    const { answerSlots } = await import('./templates/letter');
    for (let n = 1; n <= 4; n++) {
      const s = answerSlots(n);
      expect(s).toHaveLength(n);
      expect(s[0].x).toBeGreaterThan(0);
      expect(s[n - 1].x + s[n - 1].w).toBeLessThan(1920);
    }
  });

  it('pastes a letter with answers', async () => {
    const { letterSpec } = await import('./templates/letter');
    const { cards } = parseGameList('L - Lion - Leopard\nP - Penguin, Panda, Parrot', letterSpec);
    expect(cards.map((c) => [c.prompt, c.items.map((i) => i.text)])).toEqual([
      ['L', ['Lion', 'Leopard']],
      ['P', ['Penguin', 'Panda', 'Parrot']],
    ]);
  });
});

describe('Country without vowels', () => {
  it('hides the vowels in a different way each round', async () => {
    const { puzzleText, countryTiles } = await import('./templates/country');
    expect(puzzleText('Brazil', 'easy')).toBe('BR_Z_L');
    expect(puzzleText('Brazil', 'medium')).toBe('BR?Z?L');
    expect(puzzleText('Brazil', 'hard')).toBe('BRZL');
    expect(puzzleText('New Zealand', 'easy')).toBe('N_W Z__L_ND');
    expect(countryTiles('Peru').filter((t) => t.vowel).map((t) => t.ch)).toEqual(['E', 'U']);
  });

  it('flags a missing name or a name with no vowels', async () => {
    const { countrySpec } = await import('./templates/country');
    expect(countrySpec.problem(newGameCard({ answer: '' }))).not.toBe('');
    expect(countrySpec.problem(newGameCard({ answer: 'XYZ' }))).not.toBe('');
    expect(countrySpec.problem(newGameCard({ answer: 'Chile' }))).toBe('');
  });

  it('pastes countries with facts and says the answer', async () => {
    const { countrySpec } = await import('./templates/country');
    const { cards } = parseGameList('Brazil\nCanada - It has more lakes than any other country.', countrySpec);
    expect(cards.map((c) => [c.answer, c.explanation])).toEqual([
      ['Brazil', ''],
      ['Canada', 'It has more lakes than any other country.'],
    ]);
    const b = newGame('country', 'easy', cards, 5);
    const lines = buildTimeline(projectWith(b)).lines.map((l) => `${l.who}: ${l.text}`);
    expect(lines).toContain("zubo: It's Brazil!");
    expect(lines).toContain("zubo: It's Canada!");
  });
});
