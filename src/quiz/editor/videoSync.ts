/**
 * Keeps your own videos on the right frame: while the preview plays (they play
 * along, muted: their sound is in the mix), on a still preview, and for each
 * frame of an export (wait until the video is on that exact frame).
 */
import type { MediaEl } from '../draw/kit';
import type { VideoAt } from '../timeline';

/** While an export runs it owns the videos: the preview leaves them alone. */
let exports = 0;
export const exporting = () => exports > 0;
export async function whileExporting<T>(f: () => Promise<T>): Promise<T> {
  exports++;
  try {
    return await f();
  } finally {
    exports--;
  }
}

const videosOf = (media: Map<string, MediaEl> | undefined) => [...(media?.values() ?? [])].flatMap((m) => (m.kind === 'video' ? [m.video] : []));

export function pauseAll(media: Map<string, MediaEl> | undefined) {
  for (const v of videosOf(media)) if (!v.paused) v.pause();
}

/** A still preview: each video on screen goes to its frame (the "seeked" event draws again). */
export function showStill(media: Map<string, MediaEl> | undefined, needs: VideoAt[]) {
  if (exporting()) return;
  pauseAll(media);
  for (const n of needs) {
    const el = media?.get(n.src);
    if (el?.kind === 'video' && Math.abs(el.video.currentTime - n.time) > 0.02) el.video.currentTime = n.time;
  }
}

/** While the preview plays: videos on screen play along, the others wait. */
export function keepPlaying(media: Map<string, MediaEl> | undefined, needs: VideoAt[]) {
  if (exporting()) return;
  const on = new Set<HTMLVideoElement>();
  for (const n of needs) {
    const el = media?.get(n.src);
    if (el?.kind !== 'video') continue;
    const v = el.video;
    on.add(v);
    v.muted = true;
    if (v.paused) {
      v.currentTime = n.time;
      void v.play().catch(() => undefined);
    } else if (Math.abs(v.currentTime - n.time) > 0.35) v.currentTime = n.time;
  }
  for (const v of videosOf(media)) if (!on.has(v) && !v.paused) v.pause();
}

/** For an export: waits until every video on screen shows its exact frame. */
export async function seekExact(media: Map<string, MediaEl> | undefined, needs: VideoAt[]): Promise<void> {
  await Promise.all(
    needs.map(async (n) => {
      const el = media?.get(n.src);
      if (el?.kind !== 'video') return;
      const v = el.video;
      if (!v.paused) v.pause();
      const want = Math.max(0, Math.min(n.time, (v.duration || n.time) - 0.001));
      if (Math.abs(v.currentTime - want) < 0.0005 && v.readyState >= 2) return;
      await new Promise<void>((res) => {
        const done = () => {
          clearTimeout(timer);
          v.removeEventListener('seeked', done);
          res();
        };
        const timer = setTimeout(done, 5000);
        v.addEventListener('seeked', done);
        v.currentTime = want;
      });
    }),
  );
}
