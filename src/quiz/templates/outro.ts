/**
 * Template "Ending": a big question ("How many did you get right?"), stars
 * and balloons floating up, and Zubo and Dinko saying goodbye in speech
 * bubbles. (No comment wall: videos made for kids have comments turned off on
 * YouTube.)
 */
import { fillLine, newOutro, type OutroBlock } from '../model';
import { bubble, drawHosts, hostShown } from '../draw/hosts';
import { background, bump, clamp01, easeOutBack, easeOutCubic, fitText, H, INK, isTall, prog, rand, textBlock, W, withScale } from '../draw/kit';
import { star } from '../mascot';
import { sayLines, stage, talkAt, type Talk } from './intro';
import type { Frame, Template } from './types';

interface OutroData {
  title: string;
  talks: Talk[];
}

const BALLOONS = ['#ff6b8b', '#4cc9f0', '#ffd23f', '#22c55e', '#9b5de5', '#ff9f1c'];

function draw(f: Frame) {
  const { c, lt, p } = f;
  const d = f.s.data as OutroData;
  background(c, p, f.a, f.t, [p.colours[1], p.colours[0]]);
  // Balloons and stars floating up.
  const r = rand(11);
  for (let i = 0; i < 18; i++) {
    const at = 0.2 + i * 0.3;
    const k = lt - at;
    if (k < 0) continue;
    const x = 120 + r() * (W - 240);
    const speed = 120 + r() * 90;
    const y = H + 100 - k * speed * (H / 1080);
    if (y < -200) continue;
    const sway = Math.sin(lt * 1.6 + i) * 18;
    if (i % 3 === 2) {
      star(c, x + sway, y, 34, '#ffd23f', INK, 6);
      continue;
    }
    c.strokeStyle = 'rgba(255,255,255,0.8)';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(x + sway, y + 62);
    c.quadraticCurveTo(x + sway - 14, y + 110, x + sway, y + 150);
    c.stroke();
    c.beginPath();
    c.ellipse(x + sway, y, 46, 58, 0, 0, Math.PI * 2);
    c.fillStyle = BALLOONS[i % BALLOONS.length];
    c.fill();
    c.lineWidth = 5;
    c.strokeStyle = INK;
    c.stroke();
    c.beginPath();
    c.ellipse(x + sway - 14, y - 20, 9, 16, -0.4, 0, Math.PI * 2);
    c.fillStyle = 'rgba(255,255,255,0.55)';
    c.fill();
  }
  const tk = easeOutBack(prog(lt, 0.3, 0.5));
  const tall = isTall();
  const ty = tall ? 420 : 230;
  const title = fitText(c, d.title, tall ? 960 : 1500, tall ? 3 : 2, 110, 56, 900);
  withScale(c, W / 2, ty, tk, () => textBlock(c, title.lines, title.size, W / 2, ty + Math.sin(lt * 2) * 6, '#ffffff', INK, 900));
  const S = stage();
  const now = talkAt(d.talks, lt);
  const wave = bump(prog(lt, 0.4, 0.6)) * 0.12;
  drawHosts(f, {
    zubo: { ...S.zubo, y: S.zubo.y + (1 - easeOutCubic(prog(lt, 0, 0.6))) * 500, jump: wave },
    dinko: { ...S.dinko, y: S.dinko.y + (1 - easeOutCubic(prog(lt, 0.2, 0.6))) * 500, jump: wave },
  });
  if (now && hostShown(f, now.talk.who)) {
    const [tx, ty] = S.mouth[now.talk.who];
    bubble(c, now.talk.text, S.bubble.x, S.bubble.y, S.bubble.w, tx, ty, now.k, { size: 50, fill: now.talk.who === 'zubo' ? '#e6f0ff' : '#e9fbe0' });
  }
  // Fade to black at the very end.
  const end = f.s.end - f.s.start;
  const fade = clamp01((lt - (end - 0.6)) / 0.6);
  if (fade > 0) {
    c.fillStyle = `rgba(0,0,0,${fade})`;
    c.fillRect(0, 0, W, H);
  }
}

export const outro: Template<OutroBlock> = {
  id: 'outro',
  name: 'Ending',
  about: 'Ask the score, Zubo and Dinko say goodbye.',
  kind: 'outro',
  colour: '#f0b44c',
  create: newOutro,
  build(b, x) {
    const start = x.t;
    const game = x.p.title.trim() || 'Quiz';
    const { talks, end } = sayLines(x, b.lines, start, 1.0, (t) => fillLine(t, game, x.count));
    x.sfx('sfx:whoosh', start, 0.7);
    x.sfx('sfx:clap', start + 0.6, 0.6);
    x.scene('outro', Math.max(5, end + 1.6), { title: fillLine(b.title, game, x.count), talks } satisfies OutroData, { splash: '#ffd23f' });
  },
  draw,
  sceneLabel: () => 'Ending',
  summary: (b) => `${b.lines.length} lines`,
};
