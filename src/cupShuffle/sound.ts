/**
 * Cup Shuffle sounds: the game's own sound effects (made in code, free to
 * use) at the moments the plan gives, plus optional music. Mixed the same way
 * for the preview and the exported video.
 */
import { loadSource } from '@/services/audio/audioSources';
import { SAMPLE_RATE } from '@/services/audio/builtinSounds';
/** Anything with sound settings, timed effects and a length (Cup Shuffle and Spot the Odd One both fit). */
export interface SoundPlan {
  recipe: { sound: { effects: boolean; music: string; volume: number } };
  cues: { at: number; sound: string; volume: number }[];
  duration: number;
}
type Plan = SoundPlan;

interface Clip {
  src: string;
  at: number;
  volume: number;
  loop?: boolean;
}

export function clipsOf(plan: Plan): Clip[] {
  const s = plan.recipe.sound;
  const out: Clip[] = [];
  if (s.effects) for (const c of plan.cues) out.push({ src: c.sound, at: c.at, volume: c.volume * s.volume });
  if (s.music) out.push({ src: s.music, at: 0, volume: 0.35 * s.volume, loop: true });
  return out;
}

async function buffers(clips: Clip[]) {
  const map = new Map<string, AudioBuffer>();
  await Promise.all(
    [...new Set(clips.map((c) => c.src))].map(async (src) => {
      try {
        map.set(src, await loadSource(src));
      } catch {
        /* a sound that can't be read is left out */
      }
    }),
  );
  return map;
}

function schedule(ctx: BaseAudioContext, clips: Clip[], map: Map<string, AudioBuffer>, from: number, at: number, end: number) {
  const nodes: AudioBufferSourceNode[] = [];
  for (const c of clips) {
    const buf = map.get(c.src);
    if (!buf) continue;
    const stop = c.loop ? end : c.at + buf.duration;
    if (stop <= from) continue;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = !!c.loop;
    const gain = ctx.createGain();
    gain.gain.value = c.volume;
    if (c.loop) {
      // Music fades out at the end.
      const fadeAt = Math.max(from, end - 1.2);
      gain.gain.setValueAtTime(c.volume, at + (fadeAt - from));
      gain.gain.linearRampToValueAtTime(0, at + (end - from));
    }
    src.connect(gain).connect(ctx.destination);
    const into = Math.max(0, from - c.at);
    const when = at + Math.max(0, c.at - from);
    if (c.loop) src.start(when, into % buf.duration);
    else src.start(when, into);
    src.stop(at + (stop - from));
    nodes.push(src);
  }
  return nodes;
}

/** The whole sound of the video, for export (null = silent). */
export async function mixSound(plan: Plan): Promise<{ buffer: AudioBuffer | null; failed: string[] }> {
  const clips = clipsOf(plan);
  if (!clips.length) return { buffer: null, failed: [] };
  const map = await buffers(clips);
  const failed = [...new Set(clips.map((c) => c.src))].filter((s) => !map.has(s)).map((s) => s.replace(/^.*\//, ''));
  if (!map.size) return { buffer: null, failed };
  const ctx = new OfflineAudioContext(2, Math.max(1, Math.ceil(plan.duration * SAMPLE_RATE)), SAMPLE_RATE);
  schedule(ctx, clips, map, 0, 0, plan.duration);
  return { buffer: await ctx.startRendering(), failed };
}

/** Sound for the live preview. */
export class Player {
  private ctx: AudioContext | null = null;
  private nodes: AudioBufferSourceNode[] = [];

  async play(plan: Plan, from: number): Promise<() => number> {
    this.stop();
    const t0 = performance.now() / 1000;
    const clock = () => performance.now() / 1000 - t0;
    try {
      this.ctx ??= new AudioContext();
      if (this.ctx.state !== 'running') await Promise.race([this.ctx.resume(), new Promise((r) => setTimeout(r, 600))]);
      if (this.ctx.state !== 'running') return clock;
      const ctx = this.ctx;
      const map = await buffers(clipsOf(plan));
      const at = ctx.currentTime + 0.05;
      this.nodes = schedule(ctx, clipsOf(plan), map, from, at, plan.duration);
      return () => Math.max(0, ctx.currentTime - at);
    } catch {
      return clock;
    }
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
