import { describe, expect, it } from 'vitest';
import { blankProject, voiceKey, cardProblem, fixProject, looksLikeList, newCard, newGk4, newProject, parseQuestionList, parseSheet, pictureKey, readyCards, type Gk4Block } from './model';
import { buildTimeline, sceneAt, voiceLevel } from './timeline';
import { optionBoxes, transitionKind } from './render';
import { questionTimes, type QuestionData } from './templates/gk4';
import { questionCount, TEMPLATES, templateOf } from './templates';
import { dropIndex, stripLayout } from './editor/layout';
import { move } from './editor/util';

const kinds = (p: Parameters<typeof buildTimeline>[0]) => buildTimeline(p).scenes.map((s) => s.kind);

describe('question cards', () => {
  it('says what a card still needs', () => {
    expect(cardProblem(newCard())).toBe('Type the question.');
    expect(cardProblem(newCard({ question: 'Q', options: ['a', '', '', ''] }))).toBe('Fill in at least 2 options.');
    expect(cardProblem(newCard({ question: 'Q', options: ['a', '', 'c', ''] }))).toBe('An option in the middle is empty.');
    expect(cardProblem(newCard({ question: 'Q', options: ['a', 'b', '', ''], answer: 3 }))).toBe('Tap the right answer.');
    expect(cardProblem(newCard({ question: 'Q', options: ['a', 'b', '', ''], answer: 1 }))).toBe('');
  });

  it('leaves unfinished cards out of the video', () => {
    const b = newGk4('easy', [newCard({ question: 'Q', options: ['a', 'b', '', ''] }), newCard()]);
    expect(readyCards(b)).toHaveLength(1);
    expect(questionCount({ blocks: [b] })).toBe(1);
  });
});

describe('pasting a list', () => {
  it('reads rows from a sheet, with or without a round column and heading', () => {
    const { cards, problems } = parseQuestionList(
      ['Round\tQuestion\tA\tB\tC\tD\tAnswer', 'easy\tKing of the jungle?\tLion\tTiger\tBear\tFox\tA', 'Red planet?\tEarth\tMars\t\t\tMars\tIt looks red because of rust.'].join('\n'),
    );
    expect(problems).toEqual([]);
    expect(cards.map((c) => [c.question, c.answer])).toEqual([
      ['King of the jungle?', 0],
      ['Red planet?', 1],
    ]);
    expect(cards[1].explanation).toBe('It looks red because of rust.');
  });

  it('reads plain text with a star, a tick or an Answer line', () => {
    const text = `1. Which animal says moo?
A) Dog
B) Cow *
C) Cat

Q2: Biggest ocean?
- Atlantic
- Pacific
Answer: B
Explanation: It covers a third of the Earth.

What colour is the sky?
✓ Blue
Green`;
    expect(looksLikeList(text)).toBe(true);
    const { cards, problems } = parseQuestionList(text);
    expect(problems).toEqual([]);
    expect(cards.map((c) => c.question)).toEqual(['Which animal says moo?', 'Biggest ocean?', 'What colour is the sky?']);
    expect(cards.map((c) => c.answer)).toEqual([1, 1, 0]);
    expect(cards[0].options).toEqual(['Dog', 'Cow', 'Cat', '']);
    expect(cards[1].explanation).toBe('It covers a third of the Earth.');
  });

  it('marks A and says so when no answer is marked', () => {
    const { cards, problems } = parseQuestionList('Q one?\nx\ny');
    expect(cards[0].answer).toBe(0);
    expect(problems[0]).toContain('no right answer');
  });

  it('does not treat one plain question as a list', () => {
    expect(looksLikeList('What is 2 + 2?')).toBe(false);
  });
});

describe('older sheet saves', () => {
  it('turn into blocks: intro, one round per difficulty, ending', () => {
    const p = fixProject({
      id: 'x',
      title: 'Old',
      sheet: 'hard\tH?\ta\tb\t\t\tB\neasy\tE?\tLion\tTiger\t\t\tA',
      pictures: { lion: 'data:lion' },
      thinkTime: 7,
      voice: { lang: 'en', voice: 'kokoro-af_heart', on: true, lines: {} },
    } as never);
    expect(p.title).toBe('Old');
    expect(p.blocks.map((b) => b.template)).toEqual(['intro', 'gk4', 'gk4', 'outro']);
    const [easy, hard] = p.blocks.slice(1, 3) as Gk4Block[];
    expect(easy.difficulty).toBe('easy');
    expect(easy.cards[0].picture).toBe('data:lion');
    expect(easy.time).toBe(7);
    expect(hard.cards[0]).toMatchObject({ question: 'H?', answer: 1 });
    expect(p.hosts.zubo.shoulder).toBeTruthy();
  });

  it('fill in what new saves lack', () => {
    const p = fixProject({ id: 'y', blocks: [{ ...newGk4('medium'), cards: [{ id: 'c', question: 'Q', options: ['a', 'b'], answer: 0 }] }] } as never);
    const b = p.blocks[0] as Gk4Block;
    expect(b.cards[0].options).toEqual(['a', 'b', '', '']);
    expect(b.cards[0].optionPictures).toEqual([null, null, null, null]);
  });
});

describe('timeline', () => {
  it('shows a question in order: picture, options, question, guess, timer, pause, answer, explanation', () => {
    const t = questionTimes(4, { question: 2, guess: 1.5, answer: 1, explain: 3 }, 5, 1);
    expect(t.picture).toBeGreaterThan(t.card);
    expect(t.options[3]).toBeGreaterThan(t.options[0]);
    expect(t.guess!).toBeGreaterThanOrEqual(t.voice + 2);
    expect(t.think).toBeGreaterThanOrEqual(t.guess! + 1.5);
    expect(t.timerEnd).toBeCloseTo(t.think + 5);
    expect(t.reveal).toBeCloseTo(t.timerEnd + 1);
    expect(t.explain!).toBeGreaterThan(t.answerVoice + 1);
    expect(t.end).toBeGreaterThan(t.explain! + 3);
    const plain = questionTimes(2, { question: 2, guess: null, answer: 1, explain: null }, 5, 0);
    expect(plain.guess).toBeNull();
    expect(plain.explain).toBeNull();
    expect(plain.reveal).toBeCloseTo(plain.timerEnd);
  });

  it('builds intro, 3 rounds of 3 questions and the ending, back to back', () => {
    const p = newProject('t');
    const tl = buildTimeline(p);
    expect(tl.scenes.map((s) => s.kind)).toEqual([
      'intro', 'round', 'question', 'question', 'question', 'round', 'question', 'question', 'question', 'round', 'question', 'question', 'question', 'outro',
    ]);
    for (let i = 1; i < tl.scenes.length; i++) expect(tl.scenes[i].start).toBeCloseTo(tl.scenes[i - 1].end);
    expect(tl.duration).toBeCloseTo(tl.scenes[tl.scenes.length - 1].end, 1);
    expect(tl.spans).toHaveLength(p.blocks.length);
    expect(tl.count).toBe(9);
    // One tick a second of each timer (easy 5 s, medium 6 s, hard 8 s).
    expect(tl.sounds.filter((s) => s.src === 'sfx:tick')).toHaveLength(3 * 5 + 3 * 6 + 3 * 8);
    expect(sceneAt(tl, 0)).toBe(0);
    expect(sceneAt(tl, tl.duration + 5)).toBe(tl.scenes.length - 1);
  });

  it('follows the block settings', () => {
    const p = newProject('t');
    const round = p.blocks[1] as Gk4Block;
    const base = buildTimeline(p);
    const longer = buildTimeline({ ...p, blocks: p.blocks.map((b) => (b.id === round.id ? { ...round, time: round.time + 4, pause: round.pause + 1 } : b)) });
    // 3 questions, each 4 s longer timer and 1 s longer pause.
    expect(longer.duration - base.duration).toBeCloseTo(3 * 5, 1);
    const ticks = (tl: typeof base) => tl.sounds.filter((s) => s.src === 'sfx:tick').length;
    expect(ticks(longer) - ticks(base)).toBe(3 * 4);
  });

  it('moves the scenes when blocks move, and skips rounds with no ready card', () => {
    const p = newProject('t');
    expect(kinds({ ...p, blocks: [p.blocks[4], p.blocks[1], p.blocks[0]] })).toEqual(['outro', 'round', 'question', 'question', 'question', 'intro']);
    expect(kinds({ ...p, blocks: [p.blocks[0], newGk4('easy'), p.blocks[4]] })).toEqual(['intro', 'outro']);
  });

  it('gives each host their own voice and leaves silent blocks out', () => {
    const p = newProject('t');
    const tl = buildTimeline(p);
    expect(new Set(tl.lines.map((l) => l.who))).toEqual(new Set(['zubo', 'dinko']));
    for (const l of tl.lines) expect(l.voice).toBe(p.voice[l.who]);
    const quiet = buildTimeline({ ...p, blocks: p.blocks.map((b) => ({ ...b, voice: false })) });
    expect(quiet.lines).toEqual([]);
    expect(quiet.talk).toEqual([]);
  });

  it('has Zubo read every question aloud once the voices are made', () => {
    const p = newProject('t');
    const lines = buildTimeline(p).lines;
    for (const l of lines) p.voice.lines[voiceKey(l.voice, l.text)] = { src: `voice:${l.who}:${l.text}`, length: 2, env: [0.5] };
    const tl = buildTimeline(p);
    const questions = tl.scenes.filter((s) => s.kind === 'question');
    expect(questions).toHaveLength(9);
    for (const s of questions) {
      const d = s.data as QuestionData;
      const clip = tl.sounds.find((x) => x.src === `voice:zubo:${d.card.question}`);
      expect(clip?.start).toBeCloseTo(s.start + d.times.voice);
      expect(tl.talk.some((t) => t.who === 'zubo' && t.start === clip?.start)).toBe(true);
    }
    // Each line knows its block (to show which blocks still need voices).
    const q1 = lines.find((l) => l.text === (questions[0].data as QuestionData).card.question)!;
    expect(p.blocks[q1.block].template).toBe('gk4');
  });

  it('plays music only over blocks that have it on', () => {
    const p = { ...newProject('t'), music: 'music:x' };
    const all = buildTimeline(p).sounds.filter((s) => s.src === 'music:x');
    expect(all).toHaveLength(1);
    const off = buildTimeline({ ...p, blocks: p.blocks.map((b, i) => (i === 2 ? { ...b, music: false } : b)) });
    const parts = off.sounds.filter((s) => s.src === 'music:x').sort((a, b) => a.start - b.start);
    expect(parts).toHaveLength(2);
    expect(parts[0].until).toBeCloseTo(off.spans[1].end);
    expect(parts[1].start).toBeCloseTo(off.spans[3].start);
  });

  it('uses a slide between questions and a splash between blocks', () => {
    const tl = buildTimeline(newProject('t'));
    expect(transitionKind(tl, 0)).toBeNull();
    expect(transitionKind(tl, 1)).toBe('splash');
    expect(transitionKind(tl, 3)).toBe('slide');
    expect(transitionKind(tl, 5)).toBe('splash');
  });

  it('moves the mouth with the voice, or mimes when there is none', () => {
    const tl = { talk: [{ who: 'zubo' as const, start: 1, end: 2, env: [0, 0.5, 1] }, { who: 'dinko' as const, start: 3, end: 4 }] };
    expect(voiceLevel(tl, 0.5)).toBe(0);
    expect(voiceLevel(tl, 1 + 1 / 30, 'zubo')).toBeCloseTo(0.5);
    expect(voiceLevel(tl, 1 + 1 / 30, 'dinko')).toBe(0);
    const mime = [3.05, 3.1, 3.2, 3.3].map((t) => voiceLevel(tl, t, 'dinko'));
    expect(Math.max(...mime)).toBeGreaterThan(0.2);
  });

  it('starts empty videos without breaking', () => {
    const tl = buildTimeline(blankProject('b'));
    expect(tl.duration).toBeGreaterThan(0);
    expect(buildTimeline({ ...blankProject('b'), blocks: [] }).duration).toBe(0);
  });
});

describe('templates', () => {
  it('each make a block of their own kind with a name and colour', () => {
    for (const t of TEMPLATES) {
      const b = t.create();
      expect(b.template).toBe(t.id);
      expect(templateOf(t.id)).toBe(t);
      expect(t.name).toBeTruthy();
      expect(t.summary(b as never)).toBeTypeOf('string');
    }
  });

  it('gives one box per option', () => {
    expect(optionBoxes(4, true)).toHaveLength(4);
    expect(optionBoxes(2, false)).toHaveLength(2);
  });
});

describe('timeline strip', () => {
  const spans = [
    { start: 0, end: 10 },
    { start: 10, end: 11 },
    { start: 11, end: 41 },
  ];
  it('keeps short blocks wide enough to click, and maps time both ways', () => {
    const s = stripLayout(spans, 4, 84, 4);
    expect(s.blocks.map((b) => b.w)).toEqual([84, 84, 120]);
    expect(s.blocks[2].x).toBe(84 + 4 + 84 + 4);
    expect(s.width).toBe(84 + 4 + 84 + 4 + 120);
    for (const t of [0, 5, 10.5, 20, 40]) expect(s.toTime(s.toX(t))).toBeCloseTo(t, 5);
  });

  it('finds where a dragged block lands', () => {
    const s = stripLayout(spans, 4, 84, 4);
    expect(dropIndex(s.blocks, 0, 10)).toBe(0);
    expect(dropIndex(s.blocks, 0, 300)).toBe(2);
    expect(dropIndex(s.blocks, 2, 0)).toBe(0);
    expect(move(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
  });
});

describe('sheet rows (still read for old saves)', () => {
  it('takes the answer as a letter, a number or the option text', () => {
    const { questions, problems } = parseSheet(['hard,"Capital of India, the country?",Delhi,Mumbai,,,a', 'medium\tQ two\tx\ty\tz\t\t3', 'easy\tQ three\tcat\tdog\t\t\tDog'].join('\n'));
    expect(problems).toEqual([]);
    expect(questions.map((q) => q.answer)).toEqual([0, 2, 1]);
  });

  it('matches picture names loosely', () => {
    expect(pictureKey('Mona Lisa.JPG')).toBe('monalisa');
  });
});
