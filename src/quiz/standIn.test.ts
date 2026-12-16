import { afterEach, describe, expect, it } from 'vitest';
import { dueLines, hush, sayLine, STAND_IN } from './standIn';
import { buildTimeline } from './timeline';
import { startShort } from './starters';
import { voiceNote } from './QuizApp';
import { QuizPlayer } from './sound';

describe('lines with no made voice yet', () => {
  const said: { text: string; pitch: number }[] = [];
  afterEach(() => {
    said.length = 0;
    delete (globalThis as Record<string, unknown>).speechSynthesis;
    delete (globalThis as Record<string, unknown>).SpeechSynthesisUtterance;
  });
  const fakeSpeech = () => {
    (globalThis as Record<string, unknown>).SpeechSynthesisUtterance = class {
      text: string;
      pitch = 1;
      rate = 1;
      lang = '';
      voice: unknown = null;
      constructor(t: string) {
        this.text = t;
      }
    };
    (globalThis as Record<string, unknown>).speechSynthesis = {
      speak: (u: { text: string; pitch: number }) => said.push({ text: u.text, pitch: u.pitch }),
      cancel: () => (said.length = 0),
      getVoices: () => [{ lang: 'en-US', localService: true, name: 'x' }],
    };
  };

  it('keeps the words of every line that has no voice, for both hosts', () => {
    const tl = buildTimeline(startShort('s', 'animal', true));
    const open = tl.talk.filter((x) => x.text);
    expect(open.some((x) => x.who === 'dinko')).toBe(true);
    expect(open.some((x) => x.who === 'zubo')).toBe(true);
  });

  it('reads each line once, as the play clock passes its start', () => {
    const tl = buildTimeline(startShort('s', 'animal', true));
    const first = tl.talk.find((x) => x.text)!;
    expect(dueLines(tl.talk, first.start - 0.5, first.start).map((x) => x.text)).toContain(first.text);
    expect(dueLines(tl.talk, first.start, first.start + 0.1)).not.toContainEqual(first);
  });

  it("reads with the device's voice, Dinko higher than Zubo, and stops on pause", () => {
    fakeSpeech();
    sayLine({ who: 'dinko', start: 0, end: 1, text: 'Rawr!' }, 'en');
    sayLine({ who: 'zubo', start: 0, end: 1, text: 'Hello' }, 'en');
    expect(said.map((x) => x.text)).toEqual(['Rawr!', 'Hello']);
    expect(said[0].pitch).toBe(STAND_IN.dinko.pitch);
    expect(STAND_IN.dinko.pitch).toBeGreaterThan(STAND_IN.zubo.pitch);
    hush();
    expect(said).toHaveLength(0);
  });

  it('the note names who has lines without a voice and says what to do', () => {
    const text = voiceNote({ missing: 3, missingBy: { zubo: 1, dinko: 2 } });
    expect(text).toContain('Zubo 1, Dinko 2');
    expect(text).toContain('Make voices');
  });
});

describe('preview sound', () => {
  it('never waits for sound that cannot start: the picture keeps its own clock', async () => {
    const run = await new QuizPlayer().play([], 0, 10);
    expect(run.heard).toBe(false);
    const a = run.now();
    await new Promise((ok) => setTimeout(ok, 80));
    expect(run.now()).toBeGreaterThan(a);
  });
});
