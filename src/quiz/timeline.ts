/**
 * The quiz video's timeline: each block on the timeline asks its template for
 * its scenes, voice lines and sounds, one after the other. Worked out from the
 * project only, so the preview, scrubbing and the exported video always match.
 */
import { fxLive, fxSlotOf, pixelEffect, type FxCue } from './look/effects';
import { audioLength, voiceKey, type AudioItem, type Overlay, type QuizProject, type Speaker, type VoiceClip } from './model';
import { questionCount, templateOf } from './templates';
import type { Builder, QuizTimeline, Scene, SoundClip, VoiceLine } from './templates/types';
import type { TalkSpan } from './talk';
import { mergeLooks, SOUND_SLOTS, type Look } from './look/types';

export type { QuizTimeline, Scene, SoundClip, VoiceLine } from './templates/types';
export { talking, voiceLevel } from './talk';

/** Length of a transition (the first part of each scene after the first). */
export const TRANS = 0.5;

/** A guess of how long reading a line takes, when it has no voice yet. */
export const readGuess = (text: string) => Math.max(1.4, Math.min(6, text.split(/\s+/).filter(Boolean).length * 0.34));

/** The voice a host speaks with. */
export const hostVoice = (p: QuizProject, who: Speaker) => p.voice[who];

/** The made clip for a line (null when it is not made yet). */
export function clipFor(p: QuizProject, who: Speaker, text: string): VoiceClip | null {
  return p.voice.lines[voiceKey(hostVoice(p, who), text)] ?? null;
}

const s3 = (v: number) => Math.round(v * 1000) / 1000;

/** The style a block is drawn with: the video's style, then the block's own. */
export const blockLook = (p: QuizProject, i: number): Look => mergeLooks(p.look, p.blocks[i]?.look);

/** The sound that plays for a template's sound effect, after the style's sound choices ('' = none). */
export function soundFor(look: Look, src: string): string {
  const slot = SOUND_SLOTS.find((s) => s.src === src);
  if (!slot || !look.sounds || look.sounds[slot.id] === undefined) return src;
  return look.sounds[slot.id] ?? src;
}

export function buildTimeline(p: QuizProject): QuizTimeline {
  const scenes: Scene[] = [];
  const sounds: SoundClip[] = [];
  const talk: TalkSpan[] = [];
  const lines: VoiceLine[] = [];
  const effects: FxCue[] = [];
  const spans: { start: number; end: number }[] = [];
  const count = questionCount(p);
  let level = 0;
  let before = 0;
  const x: Builder = {
    p,
    blockIndex: 0,
    level: 0,
    count,
    questionsBefore: 0,
    t: 0,
    say(who, text, at) {
      const block = p.blocks[x.blockIndex];
      const clean = text.trim();
      if (!clean) return 0;
      if (!block.voice) return readGuess(clean);
      const voice = hostVoice(p, who);
      if (!lines.some((l) => l.voice === voice && l.text === clean)) lines.push({ who, text: clean, voice, block: x.blockIndex });
      const c = clipFor(p, who, clean);
      const len = c?.length ?? readGuess(clean);
      talk.push({ who, start: s3(at), end: s3(at + len), env: c?.env, ...(c ? {} : { text: clean }) });
      if (c) sounds.push({ src: c.src, start: s3(at), volume: 1, voice: true, length: c.length });
      return len;
    },
    measure(who, text) {
      const clean = text.trim();
      if (!clean) return 0;
      return (p.blocks[x.blockIndex].voice ? clipFor(p, who, clean)?.length : null) ?? readGuess(clean);
    },
    sfx(src, at, volume = 0.8) {
      const look = blockLook(p, x.blockIndex);
      const use = soundFor(look, src);
      if (use) sounds.push({ src: use, start: s3(at), volume });
      // A pixel effect on the same cue, when the switch is on and one is picked for that moment.
      const slot = look.effects && fxLive(look) ? fxSlotOf(src, p.blocks[x.blockIndex].template) : null;
      const fx = slot ? look.effects?.[slot] : '';
      if (slot && fx && pixelEffect(fx)) {
        const tune = look.fxTune?.[slot];
        const start = s3(at + Math.min(3, Math.max(0, tune?.delay ?? 0)));
        effects.push({ id: fx, start, until: start, ...(tune && Object.keys(tune).length ? { tune } : {}) });
      }
    },
    clip(c) {
      sounds.push({ ...c, start: s3(c.start) });
    },
    scene(kind, length, data, opts = {}) {
      const block = p.blocks[x.blockIndex];
      const s: Scene = { start: s3(x.t), end: s3(x.t + length), block: x.blockIndex, template: block.template, kind, data, ...opts };
      scenes.push(s);
      x.t = s.end;
      return s;
    },
  };
  p.blocks.forEach((b, i) => {
    const tpl = templateOf(b.template);
    if (tpl.kind === 'round') level++;
    x.blockIndex = i;
    x.level = level;
    x.questionsBefore = before;
    const start = x.t;
    tpl.build(b as never, x);
    if (tpl.kind === 'round') before += scenes.filter((s) => s.block === i && s.kind === 'question').length;
    spans.push({ start, end: x.t });
    // The sound of your own videos on top of the block.
    for (const o of b.overlays ?? []) {
      const w = overlayWindow(o, start, x.t);
      if (o.kind === 'video' && !o.mute && o.volume > 0 && w && o.length > 0) sounds.push({ src: o.src, start: s3(w.start), volume: o.volume, until: s3(Math.min(w.end, w.start + o.length)) });
    }
  });
  const duration = s3(x.t);
  // Your own sounds on the voice row.
  const own: [number, number][] = [];
  for (const a of p.audio ?? []) {
    const at = audioStart(p, spans, a);
    if (at === null || at >= duration || audioLength(a) <= 0) continue;
    const until = s3(Math.min(duration, at + audioLength(a)));
    sounds.push({ src: a.src, start: s3(at), volume: a.volume, offset: a.trimStart, until, fadeIn: a.fadeIn, fadeOut: a.fadeOut, bed: a.underVoices || undefined });
    if (a.duckMusic) own.push([s3(at), until]);
  }
  // Music under the blocks that have it on (neighbouring blocks share one stretch).
  if (p.music) {
    const n = p.blocks.length;
    for (let i = 0; i < n; ) {
      if (!p.blocks[i].music) {
        i++;
        continue;
      }
      let j = i;
      while (j + 1 < n && p.blocks[j + 1].music) j++;
      if (spans[j].end > spans[i].start) sounds.unshift({ src: p.music, start: spans[i].start, volume: 0.22, loop: true, until: spans[j].end, dips: own.length ? own : undefined });
      i = j + 1;
    }
  }
  // Each effect fades out where its scene ends.
  for (const e of effects) {
    // The scene of the moment itself (a later start stays in that scene).
    const at = e.start - Math.min(3, Math.max(0, e.tune?.delay ?? 0));
    e.until = scenes.find((s) => at >= s.start - 1e-6 && at < s.end)?.end ?? duration;
  }
  return { scenes, duration, sounds, talk, lines, spans, count, effects };
}

/** Which scene is on at time t (the last one after the end). */
export function sceneAt(tl: QuizTimeline, t: number): number {
  const { scenes } = tl;
  for (let i = 0; i < scenes.length; i++) if (t < scenes[i].end) return i;
  return scenes.length - 1;
}

/** Which block is on at time t (-1 when there are none). */
export function blockAt(tl: QuizTimeline, t: number): number {
  const i = sceneAt(tl, t);
  return i < 0 ? -1 : tl.scenes[i].block;
}

/** When a sound of your own starts on the video (null when its block is gone). */
export function audioStart(p: Pick<QuizProject, 'blocks'>, spans: { start: number }[], a: AudioItem): number | null {
  if (a.whole) return 0;
  const i = p.blocks.findIndex((b) => b.id === a.block);
  if (i < 0 || !spans[i]) return null;
  return Math.max(0, spans[i].start + a.at);
}

/** When an overlay shows on the video, for a block from `start` to `end` (null = never). */
export function overlayWindow(o: Pick<Overlay, 'start' | 'end'>, start: number, end: number): { start: number; end: number } | null {
  const a = start + Math.max(0, o.start);
  const b = o.end > 0 ? Math.min(end, start + o.end) : end;
  return b - a > 0.05 ? { start: a, end: b } : null;
}

/** A video that should show at time t, and where in the video file it should be. */
export interface VideoAt {
  src: string;
  time: number;
}

/**
 * Every video of your own on screen at time t (a "Your video" block and the
 * videos on top of the block that is on), each with its time in the file, so
 * the preview and the export can show the right frame.
 */
export function videosAt(p: QuizProject, tl: QuizTimeline, t: number): VideoAt[] {
  if (!tl.scenes.length) return [];
  const s = tl.scenes[sceneAt(tl, t)];
  const out: VideoAt[] = [];
  const b = p.blocks[s.block];
  if (!b) return out;
  if (b.template === 'media' && b.kind === 'video' && b.src) out.push({ src: b.src, time: Math.max(0, b.trimStart + (t - s.start)) });
  const span = tl.spans[s.block];
  for (const o of b.overlays ?? []) {
    if (o.kind !== 'video' || !span) continue;
    const w = overlayWindow(o, span.start, span.end);
    if (w && t >= w.start && t < w.end) out.push({ src: o.src, time: o.length > 0 ? Math.min(t - w.start, o.length - 0.04) : t - w.start });
  }
  return out;
}
