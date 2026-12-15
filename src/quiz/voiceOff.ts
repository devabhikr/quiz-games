/**
 * Speaks a line in a background worker, so the page keeps working while the
 * voice is made. If the worker can't start on this browser, the line is made on
 * the page as before (slower to respond, but it still works).
 */
import { speak, type Progress } from '@/services/story/piper';

type Reply = { id: number; progress?: [number, number]; blob?: Blob; error?: string };

let worker: Worker | null = null;
let broken = typeof Worker === 'undefined';
let next = 0;
/** Set once the worker has made a line, so a later error is a real one and not this browser. */
let worked = false;
const waiting = new Map<number, { ok: (b: Blob) => void; fail: (e: Error) => void; progress?: Progress }>();

function getWorker(): Worker | null {
  if (broken) return null;
  if (worker) return worker;
  try {
    worker = new Worker(new URL('./voiceWorker.ts', import.meta.url), { type: 'module' });
  } catch {
    broken = true;
    return null;
  }
  worker.onmessage = (e: MessageEvent<Reply>) => {
    const w = waiting.get(e.data.id);
    if (!w) return;
    if (e.data.progress) return w.progress?.(...e.data.progress);
    waiting.delete(e.data.id);
    if (e.data.blob) w.ok(e.data.blob);
    else w.fail(new Error(e.data.error || 'The voice could not be made.'));
  };
  // The worker itself failed to load: use the page from now on, and redo what was waiting.
  worker.onerror = () => {
    broken = true;
    worker?.terminate();
    worker = null;
    const left = [...waiting.values()];
    waiting.clear();
    for (const w of left) w.fail(new WorkerGone());
  };
  return worker;
}

class WorkerGone extends Error {}

function inWorker(w: Worker, voice: string, text: string, progress?: Progress): Promise<Blob> {
  return new Promise((ok, fail) => {
    const id = ++next;
    waiting.set(id, { ok, fail, progress });
    w.postMessage({ id, voice, text });
  });
}

/** Like `speak`, but off the page when the browser allows it. */
export async function speakOffPage(voice: string, text: string, progress?: Progress): Promise<Blob> {
  const w = getWorker();
  if (w) {
    try {
      const blob = await inWorker(w, voice, text, progress);
      worked = true;
      return blob;
    } catch (e) {
      // Before the worker has ever worked, an error may mean the voice can't run
      // in a worker on this browser: make lines on the page from now on.
      if (worked && !(e instanceof WorkerGone)) throw e;
      broken = true;
      worker?.terminate();
      worker = null;
    }
  }
  return speak(voice, text, progress);
}
