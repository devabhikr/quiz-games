import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fillPictures, fromJson, missingPictures, nameKey, pictureList, pictureListText, readJsonText, ruleName, toJson } from './jsonVideo';
import { fixProject, isRound, type Gk4Block, type GameBlock } from './model';
import { buildTimeline } from './timeline';

const prompt = readFileSync(new URL('../../docs/master-prompt.md', import.meta.url), 'utf8');
const samples = [...prompt.matchAll(/```json\n([\s\S]*?)```/g)].map((m) => m[1]);

describe('JSON video: master prompt samples', () => {
  it('has a sample for every one of the 12 games, plus a Short', () => {
    const games = samples.flatMap((s) => (JSON.parse(s).blocks as { game: string }[]).map((b) => b.game));
    expect(new Set(games)).toEqual(new Set(['gk4', 'tf', 'animal', 'emoji', 'avb', 'odd', 'letter', 'country', 'shadow', 'count', 'pattern', 'mix']));
    expect(samples.some((s) => JSON.parse(s).mode === 'shorts')).toBe(true);
  });
  it.each(samples.map((s, i) => [i, s]))('sample %i imports with no problems and makes a timeline', (_, s) => {
    const r = fromJson(s, 'x');
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
    const tl = buildTimeline(r.project!);
    expect(tl.duration).toBeGreaterThan(3);
    for (const b of r.project!.blocks.filter(isRound)) expect(b.cards.length).toBeGreaterThan(0);
  });
});

describe('JSON video: building', () => {
  const json = {
    title: 'Animals',
    mode: 'long',
    style: 'jungle',
    music: 'calm harp',
    hosts: { zubo: 'all', dinko: 'intro' },
    background: 'bg.png',
    intro: { game: 'Animal Fun', lines: [{ who: 'zubo', text: 'Hello!' }, 'Dinko: Rawr!'] },
    blocks: [
      { game: 'gk4', level: 'easy', questions: [{ question: 'Which one moos?', options: ['Cow', { text: 'Cat', picture: '1-q1-b.png' }], answer: 'A', picture: 'cow.jpg', explanation: 'Cows moo.' }] },
      { game: 'avb', level: 'medium', time: 9, questions: [{ question: 'Fastest?', options: [{ text: 'Cheetah', picture: true }, { text: 'Turtle', picture: 'https://example.com/t.png' }], answer: 'Cheetah' }] },
      { game: 'emoji', level: 'hard', questions: [{ clues: ['🧊', { text: '', picture: '3-q1-b.png' }], answer: 'Ice cream' }] },
    ],
    ending: { title: 'Bye', lines: [{ who: 'dinko', text: 'Bye!' }] },
    pictureNotes: ['1-q1-b.png: a cat on white', '3-q1-b.png - an ice cream cone'],
  };

  it('builds the timeline in order with channel intro, hello, rounds and ending', () => {
    const r = fromJson(json, 'v1');
    expect(r.errors).toEqual([]);
    const p = r.project!;
    expect(p.blocks.map((b) => b.template)).toEqual(['sting', 'intro', 'gk4', 'avb', 'emoji', 'outro']);
    expect(p.music).toContain('calm-harp');
    expect(p.look).not.toEqual({});
    expect(p.hosts.dinko.show).toBe('intro');
    expect(p.hosts.zubo.show).toBeUndefined();
    const intro = p.blocks[1];
    expect(intro.template === 'intro' && intro.lines.map((l) => l.who)).toEqual(['zubo', 'dinko']);
    const gk = p.blocks[2] as Gk4Block;
    expect(gk.cards[0].answer).toBe(0);
    expect(gk.explain).toBe(true);
    const avb = p.blocks[3] as GameBlock;
    expect(avb.time).toBe(9);
    expect(avb.cards[0].pick).toBe(0);
  });

  it('names every picture by the rule, keeps other names as a second match, and reads notes', () => {
    const r = fromJson(json, 'v1');
    const names = r.wanted.map((w) => w.name);
    expect(names).toEqual(['bg.png', '1-q1-b.png', '1-q1.png', '2-q1-a.png', '2-q1-b.png', '3-q1-b.png']);
    expect(r.wanted.find((w) => w.name === '1-q1.png')!.also).toBe('cow.jpg');
    expect(r.wanted.find((w) => w.name === '2-q1-b.png')!.url).toBe('https://example.com/t.png');
    expect(r.wanted.find((w) => w.name === '1-q1-b.png')!.note).toBe('a cat on white');
    expect(r.wanted.find((w) => w.name === '3-q1-b.png')!.note).toBe('an ice cream cone');
    expect(r.wanted.find((w) => w.name === '2-q1-a.png')!.what).toContain('Cheetah');
    expect(new Set(names).size).toBe(names.length);
  });

  it('fills pictures from files by name (any case or picture type) and lists what is missing', () => {
    const p = fromJson(json, 'v1').project!;
    expect(missingPictures(p)).toHaveLength(6);
    const files = new Map([
      [nameKey('BG.JPG'), 'data:bg'],
      [nameKey('folder/1-Q1-B.webp'), 'data:cat'],
      [nameKey('cow.png'), 'data:cow'],
    ]);
    const { project, filled } = fillPictures(p, files, new Map([['https://example.com/t.png', 'data:turtle']]));
    expect(filled.sort()).toEqual(['1-q1-b.png', '1-q1.png', '2-q1-b.png', 'bg.png']);
    expect(project.background).toBe('data:bg');
    const gk = project.blocks[2] as Gk4Block;
    expect(gk.cards[0].picture).toBe('data:cow');
    expect(gk.cards[0].optionPictures[1]).toBe('data:cat');
    expect((project.blocks[3] as GameBlock).cards[0].items[1].picture).toBe('data:turtle');
    expect(missingPictures(project).map((w) => w.name)).toEqual(['2-q1-a.png', '3-q1-b.png']);
    const text = pictureListText(project);
    expect(text).toContain('Round 2: A vs B');
    expect(text).toMatch(/2-q1-a\.png .*\(missing\)/);
    expect(pictureListText(project, 'missing')).not.toContain('bg.png');
  });

  it('drops pictures whose card was deleted from the list', () => {
    const p = fromJson(json, 'v1').project!;
    const q = { ...p, blocks: p.blocks.filter((b) => b.template !== 'avb') };
    expect(pictureList(q).map((x) => x.w.name)).not.toContain('2-q1-a.png');
  });

  it('keeps the wanted list when saved and loaded again', () => {
    const p = fromJson(json, 'v1').project!;
    const back = fixProject(JSON.parse(JSON.stringify(p)));
    expect(back.wanted?.length).toBe(6);
  });

  it('flags a file named twice, and a rule name in the wrong place', () => {
    const r = fromJson({
      blocks: [
        { game: 'country', level: 'easy', questions: [{ answer: 'Brazil', picture: 'flag.png' }, { answer: 'Peru', picture: 'flag.png' }, { answer: 'Chile', picture: '1-q1.png' }] },
      ],
    });
    expect(r.warnings.some((w) => w.includes('"flag.png" is named 2 times'))).toBe(true);
    expect(r.warnings.some((w) => w.includes('"1-q1.png" is in the wrong place') && w.includes('1-q3.png'))).toBe(true);
    expect(r.wanted.map((w) => w.name)).toEqual(['1-q1.png', '1-q2.png', '1-q3.png']);
  });

  it('says what is wrong in a question, with its round and number', () => {
    const r = fromJson({ blocks: [{ game: 'avb', level: 'easy', questions: [{ question: 'Which?', options: ['A thing', 'B thing'], answer: 'C thing' }] }, { game: 'animal', level: 'easy', questions: [{ clues: ['I roar'] }] }] });
    expect(r.errors).toEqual([]);
    expect(r.warnings.join('\n')).toMatch(/Round 1: .*question 1: the answer is not one of the options/);
    expect(r.warnings.join('\n')).toMatch(/Round 2: .*question 1: Type the animal's name/);
  });

  it('stops on an unknown game or no blocks', () => {
    expect(fromJson({ blocks: [{ game: 'chess', questions: [] }] }).errors[0]).toMatch(/Block 1: "game" should be one of/);
    expect(fromJson({ title: 'x' }).errors[0]).toMatch(/no "blocks"/);
  });

  it('makes a Short: tall, no channel intro or hello, one-line ending', () => {
    const r = fromJson({ mode: 'shorts', blocks: [{ game: 'tf', level: 'easy', questions: [{ statement: 'Fish swim.', answer: true }] }] });
    const p = r.project!;
    expect(p.format).toBe('short');
    expect(p.blocks.map((b) => b.template)).toEqual(['tf', 'outro']);
    const end = p.blocks[1];
    expect(end.template === 'outro' && end.lines.length).toBe(1);
  });

  it('shows hosts only in blocks that list them', () => {
    const r = fromJson({
      blocks: [
        { game: 'tf', level: 'easy', questions: [{ statement: 'A', answer: true }] },
        { game: 'tf', level: 'easy', hosts: ['zubo'], questions: [{ statement: 'B', answer: false }] },
      ],
    });
    const p = r.project!;
    const rounds = p.blocks.filter(isRound).map((b) => b.id);
    expect(p.hosts.dinko.show).toBe('some');
    expect(p.hosts.dinko.blocks).toContain(rounds[0]);
    expect(p.hosts.dinko.blocks).not.toContain(rounds[1]);
    expect(p.hosts.zubo.blocks).toContain(rounds[1]);
  });
});

describe('JSON video: notes', () => {
  it('keeps the "notes" text and still builds the video', () => {
    const r = fromJson({ notes: 'Question 2 looked wrong, so I fixed the answer.', blocks: [{ game: 'tf', level: 'easy', questions: [{ statement: 'Fish swim.', answer: true }] }] });
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
    expect(r.notes).toBe('Question 2 looked wrong, so I fixed the answer.');
    expect(r.project).not.toBeNull();
  });
  it('asks for the user\'s own questions in the master prompt', () => {
    expect(prompt).toMatch(/My own questions/);
    expect(prompt).toMatch(/"notes" field/);
  });
});

describe('JSON video: reading text', () => {
  it('reads JSON inside ``` fences with words around it and curly quotes', () => {
    const r = readJsonText('Here you go!\n```json\n{ “title”: "A", "blocks": [] }\n```\nEnjoy');
    expect(r.error).toBe('');
    expect((r.value as { title: string }).title).toBe('A');
  });
  it('says the line of a mistake', () => {
    const r = readJsonText('{\n  "title": "A"\n  "blocks": []\n}');
    expect(r.error).toMatch(/line 3/);
  });
  it('matches names the same way', () => {
    expect(nameKey('Photos/2-Q3-A.JPG')).toBe('2-q3-a');
    expect(nameKey('2 q3 a.png')).toBe('2-q3-a');
    expect(ruleName(2, 3, 'item:1')).toBe('2-q3-b.png');
    expect(ruleName(1, 10, 'picture')).toBe('1-q10.png');
  });
});

describe('JSON video: export', () => {
  it('writes every sample back and imports it again the same', () => {
    for (const s of samples) {
      const p = fromJson(s, 'a').project!;
      const { text } = toJson(p);
      const again = fromJson(text, 'b');
      expect(again.errors).toEqual([]);
      expect(again.warnings).toEqual([]);
      const strip = (x: typeof p) => x.blocks.filter(isRound).map((b) => (b.cards as { id: string }[]).map(({ id: _id, ...rest }) => rest));
      expect(strip(again.project!)).toEqual(strip(p));
      expect(again.project!.blocks.map((b) => b.template)).toEqual(p.blocks.map((b) => b.template));
      expect(again.wanted.map((w) => w.name)).toEqual(fromJson(s).wanted.map((w) => w.name));
    }
  });
  it('can put the pictures inside the file', () => {
    const p = fromJson({ blocks: [{ game: 'country', level: 'easy', questions: [{ answer: 'Brazil', picture: 'x.png' }] }] }).project!;
    const filled = fillPictures(p, new Map([['x', 'data:image/png;base64,AAAA']])).project;
    expect(toJson(filled).text).toContain('"picture": "1-q1.png"');
    const inside = toJson(filled, { pictures: true }).text;
    expect(inside).toContain('data:image/png;base64,AAAA');
    const back = fromJson(inside).project!;
    expect((back.blocks.find(isRound) as GameBlock).cards[0].picture).toBe('data:image/png;base64,AAAA');
    expect(back.wanted?.[0].url).toBe('data:image/png;base64,AAAA');
  });
});
