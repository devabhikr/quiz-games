/**
 * The quiz video's sound: voice lines, sound effects and music, mixed the
 * same way for the preview (AudioContext) and the exported video
 * (OfflineAudioContext). Also makes the voice lines with the free voices (from ProDraw Studio).
 */
import { loadSource } from '@/services/audio/audioSources';
import { SAMPLE_RATE } from '@/services/audio/builtinSounds';
import { type Progress } from '@/services/story/piper';
import { speakOffPage } from './voiceOff';
import { ENV_RATE, voiceKey, type QuizProject, type VoiceClip } from './model';
import { buildTimeline, type SoundClip, type VoiceLine } from './timeline';

/** How much quieter music gets while the voice talks. */
const DUCK = 0.35;
/** How much quieter music gets under your own sounds (when they ask for it). */
const OWN_DUCK = 0.25;

async function buffers(clips: SoundClip[]) {
  const map = new Map<string, AudioBuffer>();
  const failed: string[] = [];
  await Promise.all(
    [...new Set(clips.map((c) => c.src))].map(async (src) => {
      try {
        map.set(src, await loadSource(src));
      } catch {
        failed.push(src.startsWith('data:') ? 'a voice line' : src.startsWith('media:') ? 'the sound of one of your own files (it may have no sound, or be missing)' : src.replace(/^.*\//, ''));
      }
    }),
  );
  return { map, failed };
}

/** How loud a clip is at timeline time `t`, with its fades (0..volume). */
export function clipLevel(c: Pick<SoundClip, 'start' | 'volume' | 'fadeIn' | 'fadeOut'>, until: number, t: number): number {
  let k = 1;
  if (c.fadeIn && c.fadeIn > 0) k = Math.min(k, (t - c.start) / c.fadeIn);
  if (c.fadeOut && c.fadeOut > 0) k = Math.min(k, (until - t) / c.fadeOut);
  return c.volume * Math.max(0, Math.min(1, k));
}

/** When a clip stops on the timeline. */
export function clipUntil(c: SoundClip, bufferLength: number, end: number): number {
  if (c.loop) return Math.min(end, c.until ?? end);
  const natural = c.start + Math.max(0, bufferLength - (c.offset ?? 0));
  return Math.min(end, c.until !== undefined ? Math.min(c.until, natural) : natural);
}

/** Puts every clip on the context from timeline time `from` (now = `at` on the context). */
function schedule(ctx: BaseAudioContext, clips: SoundClip[], map: Map<string, AudioBuffer>, from: number, at: number, end: number): AudioBufferSourceNode[] {
  const out: AudioBufferSourceNode[] = [];
  const voices = clips.filter((c) => c.voice).map((c) => [c.start, c.start + (c.length ?? 0)] as const);
  const when = (tt: number) => at + Math.max(0, tt - from);
  for (const c of clips) {
    const buf = map.get(c.src);
    if (!buf) continue;
    const until = clipUntil(c, buf.duration, end);
    if (until <= from || until <= c.start) continue;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = !!c.loop;
    // Two steps of loudness: the clip's own (volume and fades), then getting quieter under the voice.
    const gain = ctx.createGain();
    const duck = ctx.createGain();
    if (c.fadeIn || c.fadeOut) {
      const points = [c.start + (c.fadeIn ?? 0), until - (c.fadeOut ?? 0), until].filter((x) => x > from).sort((a, b) => a - b);
      gain.gain.setValueAtTime(clipLevel(c, until, Math.max(from, c.start)), when(Math.max(from, c.start)));
      for (const x of points) gain.gain.linearRampToValueAtTime(clipLevel(c, until, x), when(x));
    } else gain.gain.value = c.volume;
    const dips: (readonly [number, number, number])[] = [];
    if (c.loop || c.bed) for (const [a, b] of voices) dips.push([a, b, DUCK]);
    if (c.loop) for (const [a, b] of c.dips ?? []) dips.push([a, b, OWN_DUCK]);
    dips.sort((x, y) => x[0] - y[0]);
    for (const [a, b, k] of dips) {
      if (b <= from) continue;
      duck.gain.setTargetAtTime(k, when(a), 0.08);
      duck.gain.setTargetAtTime(1, when(b), 0.25);
    }
    // Music fades out at the end of its stretch.
    if (c.loop) gain.gain.setTargetAtTime(0, when(Math.max(from, until - 1.2)), 0.4);
    src.connect(gain).connect(duck).connect(ctx.destination);
    const startAt = when(c.start);
    const into = Math.max(0, from - c.start);
    if (c.loop) {
      src.start(startAt, ((c.offset ?? 0) + into) % buf.duration);
      src.stop(when(until));
    } else src.start(startAt, (c.offset ?? 0) + into, until - c.start - into);
    out.push(src);
  }
  return out;
}

/** The whole mixed sound of the video (for export). */
export async function mixQuiz(clips: SoundClip[], duration: number): Promise<{ buffer: AudioBuffer | null; failed: string[] }> {
  if (!clips.length) return { buffer: null, failed: [] };
  const { map, failed } = await buffers(clips);
  if (!map.size) return { buffer: null, failed };
  const ctx = new OfflineAudioContext(2, Math.max(1, Math.ceil(duration * SAMPLE_RATE)), SAMPLE_RATE);
  schedule(ctx, clips, map, 0, 0, duration);
  return { buffer: await ctx.startRendering(), failed };
}

const wait = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));
const clock = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;

/** Live preview sound: plays from `from` and gives a stop function. */
export class QuizPlayer {
  private ctx: AudioContext | null = null;
  private nodes: AudioBufferSourceNode[] = [];

  /**
   * Wakes the sound up inside a tap. Phones (Android Chrome, iPhone Safari)
   * keep sound off until the page is tapped, and only wake it during the tap
   * itself, so this runs on the first tap anywhere and on every Play.
   */
  unlock() {
    try {
      this.ctx ??= new AudioContext();
      if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => undefined);
      // A tiny silent sound started inside the tap is what some phones need.
      const b = this.ctx.createBuffer(1, 1, this.ctx.sampleRate);
      const n = this.ctx.createBufferSource();
      n.buffer = b;
      n.connect(this.ctx.destination);
      n.start();
    } catch {
      /* no sound on this browser */
    }
  }

  /**
   * Plays from `from`. `now()` gives the seconds played so far. When the
   * browser keeps the sound off, `heard` is false and the picture still plays
   * on its own clock (it never waits for sound that won't come).
   */
  async play(clips: SoundClip[], from: number, end: number): Promise<{ now: () => number; heard: boolean }> {
    this.stop();
    this.unlock();
    const ctx = this.ctx;
    if (ctx && ctx.state !== 'running') await Promise.race([ctx.resume().catch(() => undefined), wait(700)]);
    const { map } = ctx ? await buffers(clips) : { map: new Map<string, AudioBuffer>() };
    if (ctx && ctx.state === 'running') {
      const at = ctx.currentTime + 0.05;
      this.nodes = schedule(ctx, clips, map, from, at, end);
      return { now: () => Math.max(0, ctx.currentTime - at), heard: true };
    }
    const t0 = clock() + 0.05;
    return { now: () => Math.max(0, clock() - t0), heard: false };
  }

  stop() {
    for (const n of this.nodes)
      try {
        n.stop();
      } catch {
        /* already stopped */
      }
    this.nodes = [];
  }
}

// ------------------------------------------------------------- making the voice

function blobToDataUrl(b: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = () => rej(r.error);
    r.readAsDataURL(b);
  });
}

/** Loudness over time (0..1), ENV_RATE values a second, for the mascot's mouth. */
export function loudness(buf: AudioBuffer): number[] {
  const data = buf.getChannelData(0);
  const step = Math.max(1, Math.round(buf.sampleRate / ENV_RATE));
  const out: number[] = [];
  let peak = 1e-6;
  for (let i = 0; i < data.length; i += step) {
    let sum = 0;
    const end = Math.min(data.length, i + step);
    for (let j = i; j < end; j++) sum += data[j] * data[j];
    const rms = Math.sqrt(sum / Math.max(1, end - i));
    out.push(rms);
    peak = Math.max(peak, rms);
  }
  return out.map((v) => Math.round(Math.min(1, v / (peak * 0.7)) * 100) / 100);
}

/** Every line the hosts say in the video (each host with its own voice). */
export const voiceLines = (p: QuizProject): VoiceLine[] => buildTimeline(p).lines;

/** Lines whose voice is not made yet. */
export function missingLines(p: QuizProject, lines = voiceLines(p)) {
  return lines.filter((l) => !p.voice.lines[voiceKey(l.voice, l.text)]);
}

/**
 * Makes every missing voice line, one by one. Lines that are no longer in the
 * video are dropped. `onLine` reports each finished line (so it can be saved
 * as it goes).
 */
export async function makeVoices(
  p: QuizProject,
  onStep: (done: number, total: number, note: string) => void,
  onLine: (lines: QuizProject['voice']['lines']) => void,
  signal?: AbortSignal,
): Promise<{ lines: QuizProject['voice']['lines']; failed: VoiceLine[]; error: string }> {
  const wanted = voiceLines(p);
  const keys = new Set(wanted.map((l) => voiceKey(l.voice, l.text)));
  const lines: QuizProject['voice']['lines'] = {};
  for (const [k, v] of Object.entries(p.voice.lines)) if (keys.has(k)) lines[k] = v;
  const todo = wanted.filter((l) => !lines[voiceKey(l.voice, l.text)]);
  const download: Progress = (loaded, total) => onStep(0, todo.length, total ? `Downloading the voice once: ${Math.round((loaded / total) * 100)}%` : 'Downloading the voice once…');
  // One line that fails (a word the voice can't say, a hiccup) must not stop
  // the rest: it is skipped and reported, and "Make voices" tries it again.
  const failed: VoiceLine[] = [];
  let error = '';
  for (let i = 0; i < todo.length; i++) {
    if (signal?.aborted) break;
    const l = todo[i];
    onStep(i, todo.length, `Making line ${i + 1} of ${todo.length} (${l.who === 'zubo' ? 'Zubo' : 'Dinko'})`);
    try {
      const blob = await speakOffPage(l.voice, l.text, download);
      const src = await blobToDataUrl(blob);
      const buf = await loadSource(src);
      const clip: VoiceClip = { src, length: Math.round(buf.duration * 1000) / 1000, env: loudness(buf) };
      lines[voiceKey(l.voice, l.text)] = clip;
      onLine({ ...lines });
    } catch (e) {
      failed.push(l);
      error ||= e instanceof Error ? e.message : String(e);
      // The voice itself could not load: every other line would fail the same way.
      if (!Object.keys(lines).length && failed.length >= 3) break;
    }
  }
  onStep(todo.length, todo.length, failed.length ? `${failed.length} lines could not be made` : 'Voices ready');
  return { lines, failed, error };
}

/** Your own recording or file for one line (instead of the made voice). */
export async function clipFromFile(file: Blob): Promise<VoiceClip> {
  const src = await blobToDataUrl(file);
  const buf = await loadSource(src);
  return { src, length: Math.round(buf.duration * 1000) / 1000, env: loudness(buf) };
}
