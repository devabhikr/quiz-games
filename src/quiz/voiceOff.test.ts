import { describe, expect, it, vi } from 'vitest';

vi.mock('@/services/story/piper', () => ({ speak: vi.fn(async (_v: string, text: string) => new Blob([`page:${text}`])) }));

describe('making a voice line off the page', () => {
  it('makes the line on the page when this browser has no workers', async () => {
    const { speakOffPage } = await import('./voiceOff');
    const blob = await speakOffPage('kokoro-am_puck', 'Hello');
    expect(await blob.text()).toBe('page:Hello');
  });
});
