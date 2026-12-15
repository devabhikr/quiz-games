/**
 * Makes voice lines away from the page, so the editor never freezes while the
 * voice model thinks (each line can take a few seconds).
 */
import { speak } from '@/services/story/piper';

interface Ask {
  id: number;
  voice: string;
  text: string;
}

const ctx = self as unknown as {
  onmessage: ((e: MessageEvent<Ask>) => void) | null;
  postMessage: (m: unknown) => void;
};

ctx.onmessage = async (e) => {
  const { id, voice, text } = e.data;
  try {
    const blob = await speak(voice, text, (loaded, total) => ctx.postMessage({ id, progress: [loaded, total] }));
    ctx.postMessage({ id, blob });
  } catch (err) {
    ctx.postMessage({ id, error: err instanceof Error ? err.message : String(err) });
  }
};
