/**
 * Getting sounds ready to play: decoding files and making built-in sounds.
 * Copied from ProDraw Studio and trimmed.
 */
import { builtinSound, SAMPLE_RATE } from './builtinSounds';

const cache = new Map<string, Promise<AudioBuffer>>();
let decoder: OfflineAudioContext | null = null;

function makeBuiltin(src: string): AudioBuffer {
  const s = builtinSound(src);
  if (!s) throw new Error(`Unknown built-in sound "${src}".`);
  const [l, r] = s.make(SAMPLE_RATE);
  const buf = new AudioBuffer({ length: l.length, sampleRate: SAMPLE_RATE, numberOfChannels: 2 });
  buf.copyToChannel(l as Float32Array<ArrayBuffer>, 0);
  buf.copyToChannel(r as Float32Array<ArrayBuffer>, 1);
  return buf;
}

async function decodeBytes(bytes: ArrayBuffer): Promise<AudioBuffer> {
  decoder ??= new OfflineAudioContext(2, 1, SAMPLE_RATE);
  try {
    return await decoder.decodeAudioData(bytes);
  } catch {
    throw new Error('This browser cannot read that sound file. Try MP3, M4A or WAV.');
  }
}

/** The decoded sound for a clip source (cached). */
export function loadSource(src: string): Promise<AudioBuffer> {
  let p = cache.get(src);
  if (!p) {
    p = src.startsWith('sfx:') ? Promise.resolve().then(() => makeBuiltin(src)) : fetch(src).then((r) => r.arrayBuffer()).then(decodeBytes);
    p.catch(() => cache.delete(src));
    cache.set(src, p);
  }
  return p;
}
