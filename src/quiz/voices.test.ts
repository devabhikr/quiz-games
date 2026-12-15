import { describe, expect, it, vi } from 'vitest';

// The real voices run in the browser; here each line becomes a short sound,
// and one chosen line fails.
vi.mock('@/services/story/piper', () => ({
  speak: vi.fn(async (_voice: string, text: string) => {
    if (text.includes('King of the Jungle')) throw new Error('voice hiccup');
    return new Blob([text]);
  }),
}));
vi.mock('@/services/audio/audioSources', () => ({
  loadSource: vi.fn(async () => ({ duration: 1.5, numberOfChannels: 1, length: 10, sampleRate: 10, getChannelData: () => new Float32Array(10) })),
}));
class FakeReader {
  result: string | null = null;
  onload: (() => void) | null = null;
  readAsDataURL(b: Blob) {
    void b.text().then((t) => {
      this.result = `data:audio/wav,${t}`;
      this.onload?.();
    });
  }
}
vi.stubGlobal('FileReader', FakeReader);

describe('making voices', () => {
  it('keeps going past a line that fails, and says which', async () => {
    const { makeVoices, missingLines } = await import('./sound');
    const { newProject } = await import('./model');
    const p = newProject('v');
    const res = await makeVoices(p, () => undefined, () => undefined);
    expect(res.failed.map((l) => l.text)).toEqual(['Which animal is called the King of the Jungle?']);
    expect(res.error).toBe('voice hiccup');
    // Every other line, the questions after the failed one included, got its voice.
    const after = { ...p, voice: { ...p.voice, lines: res.lines } };
    expect(missingLines(after).map((l) => l.text)).toEqual(['Which animal is called the King of the Jungle?']);
    expect(Object.keys(res.lines).some((k) => k.endsWith('|What is the capital of France?'))).toBe(true);
  });
});
