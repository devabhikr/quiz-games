/**
 * Library: the sound gallery. Every effect is made by the app itself from
 * simple maths (`services/audio/builtinSounds.ts`), so it is free to use in
 * any video and needs no download. The music tracks were made for this app
 * from CC0 (public domain) instrument recordings. Add a sound here and it can
 * be picked for any moment of any game.
 */
import { BUILTIN_SOUNDS } from '@/services/audio/builtinSounds';
import { MUSIC } from '../model';

export interface GallerySound {
  id: string;
  name: string;
  kind: 'effect' | 'music';
  /** Where it came from. */
  source: string;
}

const MADE = 'Made by the app from maths (free to use)';
/** The drawing sounds belong to ProDraw and are left out of the quiz gallery. */
const SKIP = new Set(['sfx:pencil', 'sfx:marker', 'sfx:brush']);

export const SOUND_GALLERY: GallerySound[] = [
  ...BUILTIN_SOUNDS.filter((s) => s.kind === 'effect' && !SKIP.has(s.id)).map((s) => ({ id: s.id, name: s.name, kind: 'effect' as const, source: MADE })),
  ...MUSIC.filter((m) => m.src).map((m) => ({ id: m.src, name: m.name, kind: 'music' as const, source: 'Made for this app from CC0 (public domain) instrument recordings' })),
  ...BUILTIN_SOUNDS.filter((s) => s.kind === 'music').map((s) => ({ id: s.id, name: s.name, kind: 'music' as const, source: MADE })),
];

export const EFFECTS = SOUND_GALLERY.filter((s) => s.kind === 'effect');
export const soundName = (id: string) => (id === '' ? 'No sound' : (SOUND_GALLERY.find((s) => s.id === id)?.name ?? id));
