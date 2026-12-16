/**
 * Who is talking at a moment, and how loud: for the hosts' mouths. A line with
 * a made voice uses its real loudness; a line with no voice yet flaps the
 * mouth at its guessed time, so the preview looks alive before voices are made.
 */
import { ENV_RATE, type Speaker } from './model';

/** A stretch of time when a host talks. */
export interface TalkSpan {
  who: Speaker;
  start: number;
  end: number;
  /** Loudness of the made voice (none: guessed). */
  env?: number[];
  /** The words, for a line with no made voice yet (the preview reads it with the device's own voice). */
  text?: string;
}

/** How loud a host's voice is at time t (0..1). Without `who`, any host. */
export function voiceLevel(tl: { talk: TalkSpan[] }, t: number, who?: Speaker): number {
  for (const s of tl.talk) {
    if ((who && s.who !== who) || t < s.start || t >= s.end) continue;
    if (s.env) return s.env[Math.floor((t - s.start) * ENV_RATE)] ?? 0;
    // No voice yet: a made-up chatter (syllables about 6 a second).
    const k = (t - s.start) * 6.3;
    return Math.max(0, Math.sin(k * Math.PI)) * (0.55 + 0.35 * Math.sin(k * 1.7));
  }
  return 0;
}

/** Is the host talking at time t? Without `who`, any host. */
export function talking(tl: { talk: TalkSpan[] }, t: number, who?: Speaker): boolean {
  return tl.talk.some((s) => (!who || s.who === who) && t >= s.start && t < s.end);
}
