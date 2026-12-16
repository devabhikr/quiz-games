import { describe, expect, it } from 'vitest';
import { BACKGROUNDS } from './look/backgrounds';
import { BOXES } from './look/boxes';
import { CARDS, drawTitleCard } from './look/cards';
import { FONTS } from './look/fonts';
import { ENTRANCES, TEXT_ANIMS, animatedLines, enter } from './look/motion';
import { LOOK_PRESETS } from './look/presets';
import { SOUND_GALLERY } from './look/sounds';
import { TIMERS, timerState } from './look/timers';
import { cleanStyle, mergeLooks, SOUND_SLOTS } from './look/types';
import { hitAt, setActive, element, type Hit } from './look/active';
import { fixProject, newProject, newSting, rememberSting, type QuizProject } from './model';
import { drawFrame } from './render';
import { shortsProject, shortRounds, SHORT_MAX, SHORT_QUALITIES, drawShortFrame } from './shorts';
import { startProject } from './starters';
import { GK_LAYOUTS, optionBoxes } from './templates/gk4';
import { buildTimeline, soundFor } from './timeline';
import { stretchTime } from './editor/Timeline';
import type { TemplateId } from './model';
import { builtinHosts } from './draw/hosts';

/** A pretend canvas: every drawing call is counted and does nothing. */
function fakeCtx() {
  const calls = { n: 0 };
  const grad = { addColorStop: () => {} };
  // Tracks translate and scale, so hit boxes come out where the part is drawn.
  let m = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
  const stack: (typeof m)[] = [];
  const props: Record<string | symbol, unknown> = {
    globalAlpha: 1,
    canvas: { width: 1920, height: 1080 },
    save: () => stack.push({ ...m }),
    restore: () => {
      m = stack.pop() ?? m;
    },
    translate: (x: number, y: number) => {
      m = { ...m, e: m.e + m.a * x + m.c * y, f: m.f + m.b * x + m.d * y };
    },
    scale: (x: number, y: number) => {
      m = { ...m, a: m.a * x, b: m.b * x, c: m.c * y, d: m.d * y };
    },
    setTransform: (a: number, b: number, c: number, d: number, e: number, f: number) => {
      m = { a, b, c, d, e, f };
    },
    resetTransform: () => {
      m = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
    },
    getTransform: () => ({ ...m }),
  };
  const ctx: unknown = new Proxy(props, {
    get(o, k) {
      if (k in o) return o[k];
      if (k === 'measureText') return (s: string) => ({ width: String(s).length * 20, actualBoundingBoxAscent: 20, actualBoundingBoxDescent: 5 });
      if (k === 'getImageData') return (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h });
      if (k === 'getLineDash') return () => [];
      if (typeof k === 'string' && /^create/.test(k)) return () => grad;
      return () => {
        calls.n++;
      };
    },
    set(o, k, v) {
      o[k] = v;
      return true;
    },
  });
  return { c: ctx as CanvasRenderingContext2D, calls };
}
const fakeCanvas = (w: number, h: number) => ({ width: w, height: h, getContext: () => fakeCtx().c }) as unknown as HTMLCanvasElement;
const assets = { images: new Map(), hosts: builtinHosts(fakeCanvas, 0.5), makeCanvas: fakeCanvas } as never;

const GAMES: TemplateId[] = ['gk4', 'tf', 'animal', 'emoji', 'avb', 'odd', 'letter', 'country'];

describe('style library', () => {
  it('has several real choices in every section, each with a unique id', () => {
    const sections = { BOXES, BACKGROUNDS, TIMERS, FONTS, ENTRANCES, TEXT_ANIMS, CARDS, LOOK_PRESETS, SOUND_GALLERY };
    for (const [name, list] of Object.entries(sections)) {
      expect(list.length, name).toBeGreaterThanOrEqual(4);
      const ids = list.map((x: { id: string }) => x.id);
      expect(new Set(ids).size, name).toBe(ids.length);
    }
  });

  it('says where every sound came from', () => {
    for (const s of SOUND_GALLERY) expect(s.source, s.id).toMatch(/\w/);
  });

  it('draws every box, background, timer and title card without errors', () => {
    const { c, calls } = fakeCtx();
    for (const b of BOXES) b.draw(c, 100, 100, 400, 120, { fill: '#ff0000', radius: 20 } as never);
    for (const b of BACKGROUNDS) b.draw(c, 3.2, ['#123456', '#abcdef']);
    const st = timerState({ think: 1, timerEnd: 6, reveal: 7 }, 3);
    expect(st.left).toBeGreaterThan(0);
    expect(st.left).toBeLessThan(1);
    for (const t of TIMERS) t.draw(c, 1500, 60, 360, 90, st);
    for (const card of CARDS) drawTitleCard(c, card.id, { lt: 1, colours: ['#ff6b8b', '#ffd166'], level: 'Level 1', title: 'Easy round', filled: 1, game: 'Quiz' });
    expect(calls.n).toBeGreaterThan(100);
  });

  it('runs every entrance and text animation from start to end', () => {
    const { c } = fakeCtx();
    for (const m of ENTRANCES) {
      for (const k of [0, 0.3, 1]) {
        const a = enter(c, m.id, k, 0, 0, 200, 100);
        expect(a, m.id).toBeGreaterThanOrEqual(0);
        expect(a, m.id).toBeLessThanOrEqual(1);
      }
      expect(enter(c, m.id, 1, 0, 0, 200, 100), m.id).toBe(1);
    }
    for (const m of TEXT_ANIMS) for (const lt of [0, 0.4, 3]) animatedLines(c, m.id, ['Which animal', 'says moo?'], 60, 960, 300, '#fff', '#000', lt);
  });
});

describe('looks', () => {
  it('a block look sits on top of the video look, part by part', () => {
    const video = { font: 'baloo', el: { question: { fill: '#111', ink: '#fff' } }, sounds: { tick: '' } };
    const block = { box: 'bubble', el: { question: { fill: '#222' } }, sounds: { right: 'sfx:chime' } };
    const m = mergeLooks(video, block);
    expect(m.font).toBe('baloo');
    expect(m.box).toBe('bubble');
    expect(m.el?.question).toEqual({ fill: '#222', ink: '#fff' });
    expect(m.sounds).toEqual({ tick: '', right: 'sfx:chime' });
    expect(mergeLooks(undefined, undefined)).toEqual({});
  });

  it('a reset part drops its empty values', () => {
    expect(cleanStyle({ dx: 0, dy: 0, scale: 1, fill: '' })).toBeUndefined();
    expect(cleanStyle({ dx: 12, scale: 1.2, fill: '' })).toEqual({ dx: 12, scale: 1.2 });
  });

  it('sound slots swap or silence a game sound, and leave the rest', () => {
    expect(soundFor({}, 'sfx:tick')).toBe('sfx:tick');
    const tick = SOUND_SLOTS.find((s) => s.id === 'tick')!;
    expect(soundFor({ sounds: { tick: '' } }, tick.src)).toBe('');
    expect(soundFor({ sounds: { tick: 'sfx:pop' } }, tick.src)).toBe('sfx:pop');
    expect(soundFor({ sounds: { tick: '' } }, 'sfx:something-else')).toBe('sfx:something-else');
  });

  it('a silenced slot puts no sound on the timeline', () => {
    const p = startProject('x', 'gk4', true);
    const tick = SOUND_SLOTS.find((s) => s.id === 'tick')!;
    const before = buildTimeline(p).sounds.filter((s) => s.src === tick.src).length;
    expect(before).toBeGreaterThan(0);
    p.look = { sounds: { tick: '' } };
    expect(buildTimeline(p).sounds.filter((s) => s.src === tick.src).length).toBe(0);
  });

  it('old saved videos open unchanged, with an empty look', () => {
    const old = newProject('old') as Partial<QuizProject>;
    delete old.look;
    const p = fixProject(JSON.parse(JSON.stringify(old)));
    expect(p.look).toEqual({});
    expect(p.blocks.length).toBe(old.blocks!.length);
  });

  it('a moved and scaled part is drawn and found where it now is', () => {
    const { c } = fakeCtx();
    const hits: Hit[] = [];
    setActive({ el: { question: { dx: 100, dy: 50, scale: 1.5 } } }, hits);
    element(c, 'question', 200, 200, 400, 100, () => {});
    element(c, 'option', 0, 0, 100, 100, () => {});
    setActive({});
    expect(hits.length).toBe(2);
    const q = hits[0];
    expect(q.role).toBe('question');
    expect(q.w).toBe(600);
    expect(hitAt(hits, q.x + q.w / 2, q.y + q.h / 2)?.role).toBe('question');
    expect(hitAt(hits, 50, 50)?.role).toBe('option');
    expect(hitAt(hits, 1900, 1000)).toBeNull();
  });
});

describe('every game with every preset', () => {
  it('draws a question and a round card, and reports the parts you can tap', () => {
    for (const pre of LOOK_PRESETS) {
      for (const g of GAMES) {
        const p = startProject('x', g, true);
        p.look = pre.look;
        const tl = buildTimeline(p);
        const q = tl.scenes.find((s) => s.kind === 'question')!;
        const r = tl.scenes.find((s) => s.kind === 'round')!;
        const { c } = fakeCtx();
        const hits: Hit[] = [];
        drawFrame(c, p, tl, assets, q.start + (q.end - q.start) * 0.55, 0.5, () => [fakeCanvas(960, 540), fakeCanvas(960, 540)], hits);
        expect(hits.map((h) => h.role), `${pre.id} ${g}`).toContain("timer");
        drawFrame(c, p, tl, assets, r.start + 1.5, 0.5, () => [fakeCanvas(960, 540), fakeCanvas(960, 540)]);
      }
    }
  });
});

describe('general knowledge layouts', () => {
  it('every layout gives one box per answer, inside the frame', () => {
    for (const lay of GK_LAYOUTS) {
      for (const n of [2, 3, 4]) {
        for (const pic of [true, false]) {
          const boxes = lay.options(n, pic);
          expect(boxes.length, `${lay.id} ${n}`).toBe(n);
          for (const b of boxes) {
            expect(b.x).toBeGreaterThanOrEqual(0);
            expect(b.y).toBeGreaterThanOrEqual(0);
            expect(b.x + b.w).toBeLessThanOrEqual(1920);
            expect(b.y + b.h).toBeLessThanOrEqual(1080);
          }
        }
      }
    }
    expect(optionBoxes(4, true).length).toBe(4);
  });
});

describe('channel intro', () => {
  it('starts every new video, and remembers the last channel name and style', () => {
    const store = new Map<string, string>();
    (globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) };
    try {
      expect(newSting().style).toBe('pop');
      rememberSting({ style: 'stars', channel: 'My Quiz Club' });
      const s = newSting();
      expect([s.style, s.channel]).toEqual(['stars', 'My Quiz Club']);
      const p = startProject('x', 'tf', true);
      expect(p.blocks[0].template).toBe('sting');
      const tl = buildTimeline(p);
      expect(tl.scenes[0].template).toBe('sting');
      expect(tl.scenes[0].end - tl.scenes[0].start).toBeCloseTo(5, 0);
    } finally {
      delete (globalThis as { localStorage?: unknown }).localStorage;
    }
  });
});

describe('Shorts', () => {
  it('makes a vertical video of one round, a minute or less, 4K 60 by default', () => {
    for (const g of GAMES) {
      const p = startProject('x', g, true);
      const round = shortRounds(p)[0];
      expect(round, g).toBeTruthy();
      const short = shortsProject(p, round.id, 3);
      const tl = buildTimeline(short);
      expect(tl.duration, g).toBeLessThanOrEqual(SHORT_MAX);
      expect(tl.scenes.filter((s) => s.kind === 'question').length, g).toBeLessThanOrEqual(3);
      expect(short.blocks.some((b) => b.template === 'sting')).toBe(false);
    }
    expect(SHORT_QUALITIES[0]).toMatchObject({ width: 2160, height: 3840, fps: 60 });
  });

  it('draws a vertical frame', () => {
    const p = startProject('x', 'gk4', true);
    const short = shortsProject(p, shortRounds(p)[0].id, 2);
    const tl = buildTimeline(short);
    const { c, calls } = fakeCtx();
    drawShortFrame(c, 1080, 1920, short, tl, assets, 3, { wide: fakeCanvas(960, 540), slides: [fakeCanvas(960, 540), fakeCanvas(960, 540)] } as never, 'Quiz time!');
    expect(calls.n).toBeGreaterThan(3);
  });
});

describe('scene track', () => {
  it('stretching a question keeps its time between 2 and 30 seconds, in half seconds', () => {
    expect(stretchTime(8, 1.3)).toBe(9.5);
    expect(stretchTime(8, -20)).toBe(2);
    expect(stretchTime(8, 40)).toBe(30);
  });
});
