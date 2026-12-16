/**
 * The quiz video's timeline: each block on the timeline asks its template for
 * its scenes, voice lines and sounds, one after the other. Worked out from the
 * project only, so the preview, scrubbing and the exported video always match.
 */
import { voiceKey, type QuizProject, type Speaker, type VoiceClip } from './model';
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
      talk.push({ who, start: s3(at), end: s3(at + len), env: c?.env });
      if (c) sounds.push({ src: c.src, start: s3(at), volume: 1, voice: true, length: c.length });
      return len;
    },
    measure(who, text) {
      const clean = text.trim();
      if (!clean) return 0;
      return (p.blocks[x.blockIndex].voice ? clipFor(p, who, clean)?.length : null) ?? readGuess(clean);
    },
    sfx(src, at, volume = 0.8) {
      const use = soundFor(blockLook(p, x.blockIndex), src);
      if (use) sounds.push({ src: use, start: s3(at), volume });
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
  });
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
      if (spans[j].end > spans[i].start) sounds.unshift({ src: p.music, start: spans[i].start, volume: 0.22, loop: true, until: spans[j].end });
      i = j + 1;
    }
  }
  return { scenes, duration: s3(x.t), sounds, talk, lines, spans, count };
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
