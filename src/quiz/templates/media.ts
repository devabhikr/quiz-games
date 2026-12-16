/**
 * Template "Your video / picture": a video or picture of your own, full
 * screen, anywhere on the timeline (an ad, a promo, a clip, or a whole video
 * of your own). A video plays for its own length (less what you trim off) with
 * its own sound; a picture stays for the seconds you set. Zubo and Dinko can
 * stand in the corners over it.
 */
import { mediaLength, newMedia, type MediaBlock } from '../model';
import { drawHosts } from '../draw/hosts';
import { drawMedia } from '../draw/media';
import { H, isTall, W } from '../draw/kit';
import { element } from '../look/active';
import type { Frame, Template } from './types';

function draw(f: Frame) {
  const { c } = f;
  const b = f.p.blocks[f.s.block];
  if (!b || b.template !== 'media') return;
  c.fillStyle = b.bg || '#000000';
  c.fillRect(0, 0, W, H);
  element(c, 'picture', 0, 0, W, H, () => {
    drawMedia(c, f.a, b.src, b.kind, 0, 0, W, H, b.fit);
  });
  if (b.hosts)
    drawHosts(f, {
      zubo: isTall() ? { x: 0, y: 1560, size: 300 } : { x: 30, y: 760, size: 300 },
      dinko: isTall() ? { x: 810, y: 1610, size: 250, flip: true } : { x: 1640, y: 790, size: 250, flip: true },
    });
}

export const media: Template<MediaBlock> = {
  id: 'media',
  name: 'Your video / picture',
  about: 'Your own video or picture, full screen: an ad, a promo or a whole video.',
  kind: 'media',
  colour: '#64748b',
  create: newMedia,
  build(b, x) {
    const start = x.t;
    const length = mediaLength(b);
    if (b.kind === 'video' && b.src && !b.mute && b.volume > 0) x.clip({ src: b.src, start, volume: b.volume, offset: b.trimStart, until: start + length });
    x.scene('media', length, null, { splash: b.bg && b.bg !== '#000000' ? b.bg : '#1d2b53' });
  },
  draw,
  sceneLabel: () => 'Your video',
  summary: (b) => `${b.name || (b.src ? 'Your file' : 'Pick a file')} · ${Math.round(mediaLength(b))} s`,
};
