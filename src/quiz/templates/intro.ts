/**
 * Template "Intro": Zubo and Dinko welcome the viewers and say today's game.
 * The game's name zooms in, each line shows in a speech bubble while it is
 * said, and a hand clicks Subscribe.
 */
import { fillLine, newIntro, wordsFor, type IntroBlock, type Speaker } from '../model';
import { bubble, drawHosts, hostShown } from '../draw/hosts';
import { background, bump, chunkyBox, clamp01, easeInOut, easeOutBack, easeOutCubic, fitText, INK, isTall, prog, textBlock, W, withScale, type Ctx } from '../draw/kit';
import type { Frame, Template } from './types';

/** A line in a scene: who, what, when (scene time) and how long. */
export interface Talk {
  who: Speaker;
  text: string;
  at: number;
  len: number;
}

interface IntroData {
  game: string;
  talks: Talk[];
  subscribe: boolean;
  /** When the hand clicks Subscribe (scene time). */
  click: number;
}

/** The hosts say their lines one after the other from `from` (scene time). Gives the lines and when they end. */
export function sayLines(x: Parameters<Template['build']>[1], lines: { who: Speaker; text: string }[], start: number, from: number, fill: (t: string) => string) {
  const talks: Talk[] = [];
  let at = from;
  for (const l of lines) {
    const text = fill(l.text).trim();
    if (!text) continue;
    const len = x.say(l.who, text, start + at);
    talks.push({ who: l.who, text, at, len });
    at += len + 0.3;
  }
  return { talks, end: at };
}

/** The line being said at scene time lt (kept a moment after it ends), and how far it has grown in. */
export function talkAt(talks: Talk[], lt: number): { talk: Talk; k: number } | null {
  for (let i = talks.length - 1; i >= 0; i--) {
    const tk = talks[i];
    if (lt >= tk.at - 0.1 && lt < tk.at + tk.len + 0.3) return { talk: tk, k: easeOutBack(prog(lt, tk.at - 0.1, 0.3)) };
  }
  return null;
}

function bell(c: Ctx, x: number, y: number, r: number, swing: number) {
  c.save();
  c.translate(x, y - r * 0.6);
  c.rotate(swing);
  c.translate(0, r * 0.6);
  c.beginPath();
  c.moveTo(-r * 0.7, r * 0.45);
  c.quadraticCurveTo(-r * 0.6, -r * 0.9, 0, -r * 0.9);
  c.quadraticCurveTo(r * 0.6, -r * 0.9, r * 0.7, r * 0.45);
  c.closePath();
  c.fillStyle = '#ffffff';
  c.fill();
  c.beginPath();
  c.arc(0, r * 0.62, r * 0.18, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

function hand(c: Ctx, x: number, y: number, press: number) {
  c.save();
  c.translate(x, y);
  c.scale(1 - press * 0.12, 1 - press * 0.12);
  c.rotate(-0.35);
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(0, 92);
  c.lineTo(24, 70);
  c.lineTo(42, 112);
  c.lineTo(60, 104);
  c.lineTo(42, 64);
  c.lineTo(74, 62);
  c.closePath();
  c.fillStyle = '#ffffff';
  c.fill();
  c.lineWidth = 7;
  c.lineJoin = 'round';
  c.strokeStyle = INK;
  c.stroke();
  c.restore();
}

/** The Subscribe button with a hand that clicks it at `click` (scene time). */
export function subscribeButton(c: Ctx, lt: number, cx: number, cy: number, appear: number, click: number) {
  const bk = easeOutBack(prog(lt, appear, 0.45));
  const clicked = lt >= click;
  const press = bump(prog(lt, click - 0.08, 0.25));
  withScale(c, cx, cy, bk * (1 - press * 0.08) * 0.8, () => {
    chunkyBox(c, cx - 290, cy - 60, 580, 120, 60, clicked ? '#606060' : '#ff0033', 'rgba(0,0,0,0.3)', 10);
    textBlock(c, [clicked ? 'SUBSCRIBED' : 'SUBSCRIBE'], 58, cx - 30, cy + 3, '#ffffff', undefined, 900);
    bell(c, cx + 230, cy, 34, clicked ? Math.sin((lt - click) * 22) * Math.exp(-(lt - click) * 2.5) * 0.6 : 0);
  });
  const hk = easeInOut(prog(lt, appear + 0.3, click - appear - 0.3));
  const out = prog(lt, click + 0.5, 0.6);
  if (hk > 0 && out < 1) hand(c, cx + 100 + (1 - hk) * 600 + out * 700, cy + 10 + (1 - hk) * 300 + out * 300, press);
}

/** Where the hosts stand in the intro and the ending, and where their bubbles point. */
export const STAGE = {
  zubo: { x: 40, y: 470, size: 540 },
  dinko: { x: 1360, y: 500, size: 520, flip: true },
  bubble: { x: 560, y: 470, w: 800 },
  mouth: { zubo: [318, 742], dinko: [1480, 720] } as Record<Speaker, [number, number]>,
};

/** The same, on the tall page of a Short: the hosts side by side at the bottom, the bubble above them. */
export const TALL_STAGE: typeof STAGE = {
  zubo: { x: -20, y: 1180, size: 520 },
  dinko: { x: 560, y: 1240, size: 500, flip: true },
  bubble: { x: 60, y: 740, w: 960 },
  mouth: { zubo: [248, 1442], dinko: [675, 1452] },
};

/** The stage for the page being drawn. */
export const stage = () => (isTall() ? TALL_STAGE : STAGE);

function draw(f: Frame) {
  const { c, lt, p } = f;
  const d = f.s.data as IntroData;
  const w = wordsFor(p.voice.lang);
  background(c, p, f.a, f.t);
  const tall = isTall();
  const S = stage();
  const cx = W / 2;
  const chipY = tall ? 190 : 110;
  const titleY = tall ? 470 : 300;
  // "Today's game" chip, then the game's name zooms in.
  const ck = easeOutBack(prog(lt, 0.2, 0.4));
  withScale(c, cx, chipY, ck, () => {
    chunkyBox(c, cx - 230, chipY - 40, 460, 80, 40, '#ffd23f', 'rgba(0,0,0,0.25)', 7);
    textBlock(c, [w.todaysGame.toUpperCase()], 44, cx, chipY + 2, INK, undefined, 900);
  });
  const tk = prog(lt, 0.4, 0.6);
  if (tk > 0) {
    const title = fitText(c, d.game.toUpperCase(), tall ? 960 : 1500, tall ? 3 : 2, tall ? 120 : 130, 60, 900);
    withScale(c, cx, titleY, 0.4 + easeOutBack(tk) * 0.6, () => {
      c.save();
      c.globalAlpha = clamp01(tk * 3);
      c.translate(0, Math.sin(lt * 2) * 6);
      textBlock(c, title.lines, title.size, cx, titleY - 10, '#ffffff', INK, 900);
      c.restore();
    });
  }
  if (d.subscribe) subscribeButton(c, lt, cx, tall ? 1060 : 940, 1.2, d.click);
  const now = talkAt(d.talks, lt);
  const jump = bump(prog(lt, d.click, 0.5)) * 0.12;
  drawHosts(f, {
    zubo: { ...S.zubo, y: S.zubo.y + (1 - easeOutCubic(prog(lt, 0, 0.6))) * 600, jump },
    dinko: { ...S.dinko, y: S.dinko.y + (1 - easeOutCubic(prog(lt, 0.25, 0.6))) * 600, jump },
  });
  if (now && hostShown(f, now.talk.who)) {
    const [tx, ty] = S.mouth[now.talk.who];
    bubble(c, now.talk.text, S.bubble.x, S.bubble.y, S.bubble.w, tx, ty, now.k, { size: 50, fill: now.talk.who === 'zubo' ? '#e6f0ff' : '#e9fbe0' });
  }
}

export const intro: Template<IntroBlock> = {
  id: 'intro',
  name: 'Intro',
  about: 'Zubo and Dinko say hello and tell today’s game.',
  kind: 'intro',
  colour: '#7c5cff',
  create: newIntro,
  build(b, x) {
    const game = b.game.trim() || x.p.title.trim() || 'Quiz';
    const start = x.t;
    const { talks, end } = sayLines(x, b.lines, start, 0.7, (t) => fillLine(t, game, x.count));
    const click = 2.3;
    const len = Math.max(b.subscribe ? click + 1.6 : 3.5, end + 0.8);
    x.sfx('sfx:whoosh', start + 0.1, 0.6);
    x.sfx('sfx:pop', start + 0.45, 0.6);
    if (b.subscribe) {
      x.sfx('sfx:pop', start + click, 0.9);
      x.sfx('sfx:ding', start + click + 0.15, 0.7);
    }
    x.scene('intro', len, { game, talks, subscribe: b.subscribe, click } satisfies IntroData, { splash: '#7c5cff' });
  },
  draw,
  sceneLabel: () => 'Intro',
  summary: (b) => `${b.lines.length} lines`,
};
