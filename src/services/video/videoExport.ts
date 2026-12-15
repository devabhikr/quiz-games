/**
 * Animation → video export.
 *
 * Frames are drawn offline, one by one at exact times, by the job's own
 * painter, so the video matches the preview and never depends on how fast
 * the computer renders. (Copied from ProDraw Studio and trimmed.)
 *
 * Encoders are pluggable (`VideoEncoderBackend`):
 *  - WebCodecs (VP9/VP8) + the built-in WebM muxer: frame-accurate, default.
 *  - WebCodecs (H.264) + the built-in MP4 muxer: frame-accurate MP4 that
 *    plays everywhere (phones, YouTube, editors). No FFmpeg download needed.
 *  - MediaRecorder fallback for browsers without WebCodecs (WebM only, paced
 *    in real time).
 */
import { WebmMuxer } from './webmMuxer';
import { Mp4Muxer } from './mp4Muxer';
import { encodeAudio, pickAudioCodec, type AudioCodec, type EncodedAudio } from './audioTrack';

export type VideoContainer = 'webm' | 'mp4';

export interface VideoEncoderBackend {
  readonly name: string;
  start(width: number, height: number, fps: number, bitrate: number): Promise<void>;
  addFrame(canvas: HTMLCanvasElement, timeUs: number, durationUs: number, keyFrame: boolean): Promise<void>;
  finish(durationMs: number): Promise<Blob>;
  cancel(): void;
  /** Sound codecs this file type can hold, best first (empty = no sound). */
  readonly audioCodecs: AudioCodec[];
  /** Adds the sound track (before `finish`). */
  setAudio?(a: EncodedAudio): void;
}

// ---------------------------------------------------------------- WebCodecs

class WebCodecsBackend implements VideoEncoderBackend {
  readonly name = 'WebCodecs';
  readonly audioCodecs: AudioCodec[] = ['opus'];
  private encoder: VideoEncoder | null = null;
  private muxer: WebmMuxer | null = null;
  private error: Error | null = null;

  static async pickCodec(width: number, height: number, fps: number, bitrate: number) {
    if (typeof VideoEncoder === 'undefined') return null;
    for (const [codec, mux] of [
      ['vp09.00.40.08', 'V_VP9'],
      ['vp09.00.10.08', 'V_VP9'],
      ['vp8', 'V_VP8'],
    ] as const) {
      try {
        const cfg: VideoEncoderConfig = { codec, width, height, framerate: fps, bitrate, latencyMode: 'quality' };
        const r = await VideoEncoder.isConfigSupported(cfg);
        if (r.supported) return { cfg, mux };
      } catch {
        /* try the next codec */
      }
    }
    return null;
  }

  async start(width: number, height: number, fps: number, bitrate: number) {
    const pick = await WebCodecsBackend.pickCodec(width, height, fps, bitrate);
    if (!pick) throw new Error('This browser cannot encode WebM video (VP8/VP9) at this size.');
    this.muxer = new WebmMuxer({ codec: pick.mux, width, height, fps });
    this.encoder = new VideoEncoder({
      output: (chunk) => {
        const data = new Uint8Array(chunk.byteLength);
        chunk.copyTo(data);
        this.muxer!.addFrame(data, chunk.timestamp, chunk.type === 'key');
      },
      error: (e) => {
        this.error = e instanceof Error ? e : new Error(String(e));
      },
    });
    this.encoder.configure(pick.cfg);
  }

  setAudio(a: EncodedAudio) {
    this.muxer!.setAudio(a);
  }

  async addFrame(canvas: HTMLCanvasElement, timeUs: number, durationUs: number, keyFrame: boolean) {
    if (this.error) throw this.error;
    const enc = this.encoder!;
    // Back-pressure: let the encoder catch up so memory stays bounded.
    while (enc.encodeQueueSize > 6) await new Promise((r) => setTimeout(r, 4));
    const frame = new VideoFrame(canvas, { timestamp: Math.round(timeUs), duration: Math.round(durationUs) });
    try {
      enc.encode(frame, { keyFrame });
    } finally {
      frame.close();
    }
  }

  async finish(durationMs: number) {
    await this.encoder!.flush();
    if (this.error) throw this.error;
    this.encoder!.close();
    if (!this.muxer!.frameCount) throw new Error('The encoder produced no frames.');
    return this.muxer!.finalize(durationMs);
  }

  cancel() {
    try {
      this.encoder?.close();
    } catch {
      /* already closed */
    }
  }
}

// ---------------------------------------------------------------- WebCodecs H.264 → MP4

/** H.264 profiles/levels to try, most capable first (level 5.2 covers 4K at 60 fps, 5.1 4K at 30). */
const AVC_CODECS = ['avc1.640034', 'avc1.4d0034', 'avc1.640033', 'avc1.640028', 'avc1.4d0033', 'avc1.4d0028', 'avc1.42e033', 'avc1.42e028', 'avc1.42e01f'];

class Mp4Backend implements VideoEncoderBackend {
  readonly name = 'WebCodecs H.264';
  readonly audioCodecs: AudioCodec[] = ['aac', 'opus'];
  private encoder: VideoEncoder | null = null;
  private muxer: Mp4Muxer | null = null;
  private error: Error | null = null;

  static async pickCodec(width: number, height: number, fps: number, bitrate: number) {
    if (typeof VideoEncoder === 'undefined') return null;
    for (const codec of AVC_CODECS) {
      try {
        const cfg: VideoEncoderConfig = { codec, width, height, framerate: fps, bitrate, latencyMode: 'quality', avc: { format: 'avc' } };
        const r = await VideoEncoder.isConfigSupported(cfg);
        if (r.supported) return cfg;
      } catch {
        /* try the next profile */
      }
    }
    return null;
  }

  async start(width: number, height: number, fps: number, bitrate: number) {
    const cfg = await Mp4Backend.pickCodec(width, height, fps, bitrate);
    if (!cfg) throw new Error('This browser cannot encode MP4 (H.264) video at this size. Try a smaller size or WebM.');
    this.muxer = new Mp4Muxer({ width, height });
    this.encoder = new VideoEncoder({
      output: (chunk, meta) => {
        if (meta?.decoderConfig?.description) this.muxer!.setDecoderConfig(meta.decoderConfig.description);
        const data = new Uint8Array(chunk.byteLength);
        chunk.copyTo(data);
        this.muxer!.addFrame(data, chunk.timestamp, chunk.type === 'key');
      },
      error: (e) => {
        this.error = e instanceof Error ? e : new Error(String(e));
      },
    });
    this.encoder.configure(cfg);
  }

  setAudio(a: EncodedAudio) {
    this.muxer!.setAudio(a);
  }

  async addFrame(canvas: HTMLCanvasElement, timeUs: number, durationUs: number, keyFrame: boolean) {
    if (this.error) throw this.error;
    const enc = this.encoder!;
    while (enc.encodeQueueSize > 6) await new Promise((r) => setTimeout(r, 4));
    const frame = new VideoFrame(canvas, { timestamp: Math.round(timeUs), duration: Math.round(durationUs) });
    try {
      enc.encode(frame, { keyFrame });
    } finally {
      frame.close();
    }
  }

  async finish(durationMs: number) {
    await this.encoder!.flush();
    if (this.error) throw this.error;
    this.encoder!.close();
    if (!this.muxer!.frameCount) throw new Error('The encoder produced no frames.');
    return this.muxer!.finalize(durationMs);
  }

  cancel() {
    try {
      this.encoder?.close();
    } catch {
      /* already closed */
    }
  }
}

/** Whether this browser can make MP4 files at this size. */
export const canExportMp4 = async (width: number, height: number, fps: number, bitrate: number) => !!(await Mp4Backend.pickCodec(width, height, fps, bitrate));

// ---------------------------------------------------------------- MediaRecorder fallback

class MediaRecorderBackend implements VideoEncoderBackend {
  readonly name = 'MediaRecorder';
  readonly audioCodecs: AudioCodec[] = [];
  private rec: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private out: HTMLCanvasElement | null = null;
  private track: CanvasCaptureMediaStreamTrack | null = null;
  private startWall = 0;

  async start(width: number, height: number, fps: number, bitrate: number) {
    if (typeof MediaRecorder === 'undefined') throw new Error('This browser cannot record video.');
    this.out = document.createElement('canvas');
    this.out.width = width;
    this.out.height = height;
    const stream = this.out.captureStream(0);
    this.track = stream.getVideoTracks()[0] as CanvasCaptureMediaStreamTrack;
    const mime = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find((m) => MediaRecorder.isTypeSupported(m));
    if (!mime) throw new Error('This browser cannot record WebM video.');
    this.rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: bitrate });
    this.rec.ondataavailable = (e) => e.data.size && this.chunks.push(e.data);
    this.rec.start();
    this.startWall = performance.now();
    void fps;
  }

  async addFrame(canvas: HTMLCanvasElement, timeUs: number) {
    // MediaRecorder stamps frames with wall-clock time, so pace them in real time.
    const due = this.startWall + timeUs / 1000;
    const wait = due - performance.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    this.out!.getContext('2d')!.drawImage(canvas, 0, 0);
    this.track!.requestFrame();
  }

  async finish() {
    const rec = this.rec!;
    await new Promise<void>((res) => {
      rec.onstop = () => res();
      rec.stop();
    });
    const blob = new Blob(this.chunks, { type: 'video/webm' });
    if (!blob.size) throw new Error('The recording is empty.');
    return blob;
  }

  cancel() {
    if (this.rec && this.rec.state !== 'inactive') this.rec.stop();
  }
}

export async function createBackend(width: number, height: number, fps: number, bitrate: number, container: VideoContainer = 'webm'): Promise<VideoEncoderBackend> {
  if (container === 'mp4') return new Mp4Backend();
  if (await WebCodecsBackend.pickCodec(width, height, fps, bitrate)) return new WebCodecsBackend();
  return new MediaRecorderBackend();
}

// ---------------------------------------------------------------- export loop

export interface ExportProgress {
  frame: number;
  frames: number;
  phase: 'sound' | 'rendering' | 'finishing';
}

export class ExportCancelled extends Error {
  constructor() {
    super('Export cancelled');
  }
}

export interface VideoResult {
  blob: Blob;
  backend: string;
  width: number;
  height: number;
  /** Sound codec in the file (null = silent video). */
  audio: AudioCodec | null;
  /** Why some or all sound is missing, for the person to read. */
  audioWarning?: string;
}

/** A video made from any frame painter (used by the drawing editor and the quiz maker). */
export interface FrameJob {
  width: number;
  height: number;
  fps: number;
  /** Seconds. */
  duration: number;
  bitrate: number;
  container?: VideoContainer;
  /** Draws the frame at time t (seconds) onto the canvas (width × height). */
  drawFrame: (canvas: HTMLCanvasElement, t: number) => Promise<void> | void;
  /** The whole sound, mixed (null or missing = silent). `failed` lists sounds that could not be read. */
  sound?: () => Promise<{ buffer: AudioBuffer | null; failed: string[] }>;
  /** Runs after the sound and before the first frame (for slow preparation). */
  prepare?: () => Promise<void>;
}

/** Encodes the job's sound for this backend. */
async function jobSound(job: FrameJob, backend: VideoEncoderBackend, signal?: AbortSignal): Promise<{ audio: EncodedAudio | null; warning?: string }> {
  if (!job.sound) return { audio: null };
  const codec = backend.setAudio ? await pickAudioCodec(backend.audioCodecs) : null;
  if (!codec) return { audio: null, warning: 'This browser cannot add sound to this video type, so the video has no sound. Try MP4 in Chrome.' };
  const { buffer, failed } = await job.sound();
  const warning = failed.length ? `Some sounds could not be read and were left out: ${failed.join(', ')}.` : undefined;
  if (!buffer) return { audio: null, warning };
  return { audio: await encodeAudio(buffer, codec, signal), warning };
}

/** Renders every frame at its exact time (and the sound) into a WebM or MP4 blob. Abort with the signal. */
/** Gives the page one turn (clicks, drawing) without the 4 ms wait of setTimeout. */
const breathe = () =>
  new Promise<void>((res) => {
    const ch = new MessageChannel();
    ch.port1.onmessage = () => res();
    ch.port2.postMessage(0);
  });

export async function exportFrames(job: FrameJob, onProgress: (p: ExportProgress) => void, signal?: AbortSignal): Promise<VideoResult> {
  const { width, height, fps } = job;
  const frames = Math.max(1, Math.round(job.duration * fps));
  const backend = await createBackend(width, height, fps, job.bitrate, job.container);
  onProgress({ frame: 0, frames, phase: 'sound' });
  const sound = await jobSound(job, backend, signal);
  if (signal?.aborted) throw new ExportCancelled();
  if (job.prepare) await job.prepare();
  if (signal?.aborted) throw new ExportCancelled();
  await backend.start(width, height, fps, job.bitrate);
  if (sound.audio) backend.setAudio!(sound.audio);
  const out = document.createElement('canvas');
  out.width = width;
  out.height = height;
  const frameUs = 1e6 / fps;
  let lastBreath = performance.now();
  try {
    for (let i = 0; i < frames; i++) {
      if (signal?.aborted) throw new ExportCancelled();
      await job.drawFrame(out, i / fps);
      await backend.addFrame(out, i * frameUs, frameUs, i % (fps * 2) === 0);
      // Let the page answer clicks and draw now and then, so a long (4K) export never freezes it.
      if (performance.now() - lastBreath > 30) {
        await breathe();
        lastBreath = performance.now();
        onProgress({ frame: i + 1, frames, phase: 'rendering' });
      }
    }
    onProgress({ frame: frames, frames, phase: 'finishing' });
    const blob = await backend.finish(frames * (1000 / fps));
    return { blob, backend: backend.name, width, height, audio: sound.audio?.codec ?? null, audioWarning: sound.warning };
  } catch (e) {
    backend.cancel();
    throw e;
  }
}
