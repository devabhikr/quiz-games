/**
 * Lines with no made voice yet are read in the preview with the phone's or
 * computer's own voice (the browser's speech), so you hear Zubo and Dinko
 * straight away. It is only for the preview: the exported video uses the made
 * voices, so "Make voices" is still needed before export.
 */
import type { QuizLang, Speaker } from './model';
import type { TalkSpan } from './talk';

type Synth = Pick<SpeechSynthesis, 'speak' | 'cancel' | 'getVoices'>;
const synth = (): Synth | null => (typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined' ? speechSynthesis : null);

export const canStandIn = () => !!synth();

/** How each host sounds when read by the device's voice. */
export const STAND_IN: Record<Speaker, { pitch: number; rate: number }> = {
  zubo: { pitch: 1.05, rate: 1 },
  dinko: { pitch: 1.6, rate: 1.1 },
};

function pickVoice(s: Synth, lang: QuizLang): SpeechSynthesisVoice | null {
  const want = lang === 'hi' ? 'hi' : 'en';
  const all = s.getVoices().filter((v) => v.lang.toLowerCase().startsWith(want));
  return all.find((v) => /en[-_]us/i.test(v.lang) && v.localService) ?? all.find((v) => v.localService) ?? all[0] ?? null;
}

/** Lines to start reading when the play clock moves from `a` to `b` (a line that already started is skipped). */
export function dueLines(talk: TalkSpan[], a: number, b: number): TalkSpan[] {
  return talk.filter((x) => x.text && x.start > a && x.start <= b);
}

export function sayLine(span: TalkSpan, lang: QuizLang) {
  const s = synth();
  if (!s || !span.text) return;
  const u = new SpeechSynthesisUtterance(span.text);
  const v = pickVoice(s, lang);
  if (v) u.voice = v;
  u.lang = v?.lang ?? (lang === 'hi' ? 'hi-IN' : 'en-US');
  u.pitch = STAND_IN[span.who].pitch;
  u.rate = STAND_IN[span.who].rate;
  s.speak(u);
}

export function hush() {
  synth()?.cancel();
}
