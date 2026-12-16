/**
 * Template "Channel intro": the short (about 5 seconds) opening every video
 * has, before the game. Three styles to pick from: the channel's name pops up
 * with the hosts, a paint splash wipes it in, or shooting stars write it.
 * It has no voice; a whoosh and a "ta-da" play under it.
 */
import { newSting, type StingBlock } from '../model';
import { drawHosts } from '../draw/hosts';
import { element } from '../look/active';
import { background, bump, clamp01, easeOutBack, easeOutCubic, fitText, INK, prog, rand, textBlock, W, H, withScale } from '../draw/kit';
import { star } from '../mascot';
import type { Frame, Template } from './types';

interface StingData {
  style: StingBlock['style'];
  channel: string;
}

export const STING_LENGTH = 5;

const BLOBS = ['#ff6b8b', '#ffd23f', '#4cc9f0', '#22c55e', '#9b5de5'];

function channelName(f: Frame, d: StingData, k: number, y = 470) {
  const { c, lt } = f;
  const ft = fitText(c, d.channel.toUpperCase() || 'MY CHANNEL', 1500, 2, 150, 70, 900);
  element(c, 'title', 260, y - 160, 1400, 320, () => {
    withScale(c, W / 2, y, k, () => textBlock(c, ft.lines, ft.size, W / 2, y + Math.sin(lt * 2.4) * 6, '#ffffff', INK, 900));
  });
}

function draw(f: Frame) {
  const { c, lt, p } = f;
  const d = f.s.data as StingData;
  background(c, p, f.a, f.t);
  const out = 1 - prog(lt, STING_LENGTH - 0.35, 0.35);
  c.save();
  c.globalAlpha = clamp01(out);
  if (d.style === 'splash') {
    // Paint blobs splash in, the name lands on them.
    const r = rand(7);
    for (let i = 0; i < 9; i++) {
      const k = easeOutCubic(prog(lt, 0.1 + i * 0.08, 0.5));
      if (k <= 0) continue;
      c.fillStyle = BLOBS[i % BLOBS.length];
      c.beginPath();
      c.arc(200 + r() * 1520, 200 + r() * 680, k * (180 + r() * 160), 0, Math.PI * 2);
      c.fill();
    }
    channelName(f, d, easeOutBack(prog(lt, 0.9, 0.5)));
  } else if (d.style === 'stars') {
    // Stars fly in from the corners, then the name.
    const r = rand(3);
    for (let i = 0; i < 14; i++) {
      const k = easeOutCubic(prog(lt, i * 0.06, 0.9));
      const tx = 200 + r() * 1520;
      const ty = 160 + r() * 760;
      const fx = i % 2 ? -200 : W + 200;
      const fy = r() * H;
      star(c, fx + (tx - fx) * k, fy + (ty - fy) * k, 24 + r() * 26, '#ffd23f', INK, 5);
    }
    channelName(f, d, easeOutBack(prog(lt, 1, 0.5)));
  } else {
    channelName(f, d, easeOutBack(prog(lt, 0.3, 0.55)), 400);
    const tk = easeOutBack(prog(lt, 1.2, 0.4));
    withScale(c, W / 2, 640, tk, () => textBlock(c, ['QUIZ TIME!'], 90, W / 2, 640, '#ffd23f', INK, 900));
  }
  c.restore();
  const hk = easeOutBack(prog(lt, 0.6, 0.6));
  drawHosts(f, {
    zubo: { x: 120, y: 620 + (1 - hk) * 500, size: 400, jump: bump(prog(lt, 1.5, 0.6)) * 0.2, thumbs: lt > 1.6 && lt < 3.5 },
    dinko: { x: 1450, y: 680 + (1 - hk) * 500, size: 320, flip: true, jump: bump(prog(lt, 1.8, 0.6)) * 0.25 },
  });
}

export const sting: Template<StingBlock> = {
  id: 'sting',
  name: 'Channel intro',
  about: 'The short channel opening (about 5 seconds) before the game.',
  kind: 'intro',
  colour: '#ff6b8b',
  create: newSting,
  build(b, x) {
    const start = x.t;
    x.sfx('sfx:whoosh', start + 0.15, 0.6);
    x.sfx('sfx:pop', start + 0.5, 0.6);
    x.sfx('sfx:tada', start + 1.2, 0.7);
    x.scene('intro', STING_LENGTH, { style: b.style, channel: b.channel.trim() } satisfies StingData, { splash: '#ff6b8b' });
  },
  draw,
  sceneLabel: () => 'Channel',
  summary: (b) => `${b.channel || 'Channel'} · 5 s`,
};
