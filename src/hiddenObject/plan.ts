/**
 * Hidden Object engine: turns a recipe into a plan (when each part of a round
 * happens, where every thing in the busy picture sits, where the targets hide,
 * and how the camera moves at the answer). Pure maths, no drawing, so the
 * preview, the export and the tests all see the same video.
 * Same recipe + same seed = same video.
 */
import { rng } from '@/cupShuffle/plan';
import { LOOKALIKES, SHAPE_COLORS, SHAPES, splitThings, firstThing, type HiddenRecipe, type ItemKind, type Round, type ShapeName } from './recipe';

/** The video is designed at 1080 × 1920 (9:16) and scaled for export. */
export const W = 1080;
export const H = 1920;
/** Room for the row letters and column numbers, left of and above the picture. */
export const LABEL_ROOM = 40;
/** The busy picture (kept clear of the title, the timer and the Reels buttons). */
export const SCENE = { x: 40 + LABEL_ROOM, y: 470 + LABEL_ROOM, w: 960, h: 930 };

/** How long each part lasts, in seconds. */
export const TIME = { intro: 2.4, card: 1.1, sceneIn: 0.6, focus: 1.7, zoom: 0.5, back: 0.5, all: 1.4, sceneOut: 0.45, outro: 3.2 };

export interface Pt {
  x: number;
  y: number;
}

export interface Cue {
  at: number;
  sound: string;
  volume: number;
}

/** One kind of thing. For `picture`, `pic` is which of your pictures (0, 1, 2…). */
export interface Thing {
  kind: ItemKind;
  text: string;
  shape: ShapeName;
  color: string;
  pic: number;
}

/** One thing placed in the picture. */
export interface Placed {
  /** Which thing (index into the round's things; the target is always thing 0). */
  thing: number;
  x: number;
  y: number;
  /** Size of its box. */
  s: number;
  /** Turn, in radians. */
  rot: number;
  /** For the gentle sway. */
  phase: number;
  target: boolean;
}

export interface Hiding {
  /** Index into `items`. */
  item: number;
  /** Its place on the grid, e.g. "C4". */
  where: string;
}

export interface RoundPlan {
  index: number;
  round: Round;
  /** Thing 0 is the target; the rest fill the picture. */
  things: Thing[];
  /** Everything in the picture, in drawing order (later ones on top). */
  items: Placed[];
  /** Where the targets are, in the order the camera visits them. */
  hidden: Hiding[];
  /** Normal size of a thing's box in this round. */
  base: number;
  /** Times: round card, target shown, picture pops in, timer starts, answer, round ends. */
  start: number;
  show: number;
  sceneIn: number;
  find: number;
  reveal: number;
  /** When the camera has come back out and every target is circled. */
  allAt: number;
  end: number;
}

export interface Plan {
  recipe: HiddenRecipe;
  rounds: RoundPlan[];
  /** When the ending starts. */
  outro: number;
  duration: number;
  cues: Cue[];
}

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const ease = (u: number) => {
  const x = clamp01(u);
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
};

/** "A", "B" … for row names. */
export const rowName = (i: number) => String.fromCharCode(65 + i);

/** The grid place ("C4") of a point in the picture: rows are letters, columns are numbers. */
export function placeName(p: Pt, cols: number, rows: number): string {
  const c = Math.min(cols - 1, Math.max(0, Math.floor(((p.x - SCENE.x) / SCENE.w) * cols)));
  const r = Math.min(rows - 1, Math.max(0, Math.floor(((p.y - SCENE.y) / SCENE.h) * rows)));
  return `${rowName(r)}${c + 1}`;
}

const thing = (kind: ItemKind, o: Partial<Thing> = {}): Thing => ({ kind, text: '', shape: 'circle', color: '#ffffff', pic: -1, ...o });
const same = (a: Thing, b: Thing) => a.kind === b.kind && (a.kind === 'emoji' ? a.text === b.text : a.kind === 'shape' ? a.shape === b.shape && a.color === b.color : a.pic === b.pic);

/** The target of a round as a thing. */
export function targetOf(round: Round): Thing {
  const t = round.target;
  if (t.kind === 'emoji') return thing('emoji', { text: firstThing(t.text) || '?', color: t.color });
  if (t.kind === 'shape') return thing('shape', { shape: t.shape, color: t.color });
  return thing('picture', { pic: t.pic });
}

/**
 * The things that fill the picture around the target, and which of them are
 * look-alikes. Never the target itself. With camouflage on, shapes share the
 * target's colour or its shape.
 */
export function crowdOf(round: Round, pictures: number): { list: Thing[]; lookalikes: Thing[] } {
  const target = targetOf(round);
  const c = round.crowd;
  const not = (list: Thing[]) => list.filter((x) => !same(x, target));
  if (c.kind === 'emoji') {
    const list = not(splitThings(c.text).map((text) => thing('emoji', { text, color: c.color })));
    const typed = splitThings(c.lookalikes);
    const suggested = target.kind === 'emoji' ? splitThings(LOOKALIKES[target.text] ?? '') : [];
    const looks = not((typed.length ? typed : suggested).map((text) => thing('emoji', { text, color: c.color })));
    return { list: list.length ? list : [thing('emoji', { text: target.text === '•' ? '◦' : '•', color: c.color })], lookalikes: looks };
  }
  if (c.kind === 'shape') {
    const all: Thing[] = [];
    SHAPES.forEach((shape) => SHAPE_COLORS.forEach((color) => all.push(thing('shape', { shape, color }))));
    const list = not(all);
    const looks = target.kind === 'shape' ? list.filter((x) => x.color === target.color || x.shape === target.shape) : [];
    return { list, lookalikes: looks };
  }
  // Your pictures (all but the target's). With none added yet, numbered stand-ins so the round still plays.
  const n = Math.max(pictures || 8, 2);
  const list = not(Array.from({ length: n }, (_, pic) => thing('picture', { pic })));
  return { list: list.length ? list : [thing('picture', { pic: target.pic === 0 ? 1 : 0 })], lookalikes: [] };
}

/** Normal box size of a thing so `count` things fill the picture (they overlap a little, like a busy drawing). */
export function baseSize(count: number, itemSize: number): number {
  const s = Math.sqrt((SCENE.w * SCENE.h) / Math.max(1, count)) * 1.18;
  return Math.max(26, Math.min(240, s)) * itemSize;
}

/**
 * Fills the picture: things on a jittered grid in a random order, of slightly
 * different sizes and turns, then the targets in spots away from the edges and
 * from each other. Anything that would cover a target's middle is left out,
 * so the target is always findable.
 */
export function fillScene(round: Round, recipe: Pick<HiddenRecipe, 'itemSize' | 'grid'>, pictures: number, seed: number): { things: Thing[]; items: Placed[]; hidden: Hiding[]; base: number } {
  const rand = rng(seed);
  const target = targetOf(round);
  const { list, lookalikes } = crowdOf(round, pictures);
  const things = [target, ...list, ...lookalikes];
  const lookStart = 1 + list.length;
  const base = baseSize(round.count, recipe.itemSize);
  const spin = (round.spin * Math.PI) / 180;
  const n = round.count;
  const cols = Math.max(1, Math.round(Math.sqrt((n * SCENE.w) / SCENE.h)));
  const rows = Math.ceil(n / cols);
  const cw = SCENE.w / cols;
  const ch = SCENE.h / rows;
  const spots: Pt[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) spots.push({ x: SCENE.x + (c + 0.5) * cw, y: SCENE.y + (r + 0.5) * ch });
  // Shuffle, then keep `n` spots.
  for (let i = spots.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [spots[i], spots[j]] = [spots[j], spots[i]];
  }
  const crowd: Placed[] = spots.slice(0, n).map((p) => {
    const useLook = round.camo && lookalikes.length > 0 && rand() < 0.5;
    const idx = useLook ? lookStart + Math.floor(rand() * lookalikes.length) : 1 + Math.floor(rand() * list.length);
    const s = base * (0.82 + rand() * 0.4);
    const inset = s * 0.36;
    return {
      thing: idx,
      x: Math.min(SCENE.x + SCENE.w - inset, Math.max(SCENE.x + inset, p.x + (rand() - 0.5) * cw * 0.8)),
      y: Math.min(SCENE.y + SCENE.h - inset, Math.max(SCENE.y + inset, p.y + (rand() - 0.5) * ch * 0.8)),
      s,
      rot: (rand() * 2 - 1) * spin,
      phase: rand() * Math.PI * 2,
      target: false,
    };
  });

  // The targets: away from the edges, apart from each other, spread over the picture.
  const ts = base * round.size;
  const margin = Math.max(ts * 0.6, 24);
  const minGap = Math.min(SCENE.w, SCENE.h) / (round.find + 1.2);
  const targets: Placed[] = [];
  for (let k = 0; k < round.find; k++) {
    let best: Pt | null = null;
    let bestGap = -1;
    for (let tries = 0; tries < 40; tries++) {
      const p = { x: SCENE.x + margin + rand() * (SCENE.w - 2 * margin), y: SCENE.y + margin + rand() * (SCENE.h - 2 * margin) };
      const gap = Math.min(Infinity, ...targets.map((q) => Math.hypot(q.x - p.x, q.y - p.y)));
      if (gap >= minGap) {
        best = p;
        break;
      }
      if (gap > bestGap) {
        bestGap = gap;
        best = p;
      }
    }
    targets.push({ thing: 0, x: best!.x, y: best!.y, s: ts, rot: (rand() * 2 - 1) * spin, phase: rand() * Math.PI * 2, target: true });
  }

  // Nothing covers a target's middle.
  const kept = crowd.filter((it) => targets.every((tg) => Math.hypot(it.x - tg.x, it.y - tg.y) > (it.s + tg.s) * 0.36));
  // Each target goes in somewhere in the middle of the drawing order, among the others.
  const items = kept.slice();
  for (const tg of targets) items.splice(Math.floor(items.length * (0.35 + rand() * 0.5)), 0, tg);
  // In reading order of their places (A1 before A3 before B2), so the answer reads well.
  const order = (p: Pt) => Math.floor(((p.y - SCENE.y) / SCENE.h) * recipe.grid.rows) * 100 + Math.floor(((p.x - SCENE.x) / SCENE.w) * recipe.grid.cols);
  const hidden: Hiding[] = items
    .map((it, i) => ({ it, i }))
    .filter((x) => x.it.target)
    .sort((a, b) => order(a.it) - order(b.it) || a.it.x - b.it.x)
    .map(({ it, i }) => ({ item: i, where: placeName(it, recipe.grid.cols, recipe.grid.rows) }));
  return { things, items, hidden, base };
}

export function makePlan(recipe: HiddenRecipe, pictures = 0): Plan {
  const cues: Cue[] = [];
  const rounds: RoundPlan[] = [];
  let t = TIME.intro;
  recipe.rounds.forEach((round, index) => {
    const { things, items, hidden, base } = fillScene(round, recipe, pictures, recipe.seed * 7919 + index * 104729 + 11);
    const start = t;
    const show = start + TIME.card - 0.3;
    const sceneIn = show + round.show;
    const find = sceneIn + TIME.sceneIn;
    const reveal = find + round.seconds;
    const allAt = reveal + hidden.length * TIME.focus + TIME.back;
    const end = allAt + TIME.all + TIME.sceneOut;
    rounds.push({ index, round, things, items, hidden, base, start, show, sceneIn, find, reveal, allAt, end });
    cues.push({ at: start + 0.05, sound: 'sfx:pop', volume: 0.6 });
    cues.push({ at: show + 0.1, sound: 'sfx:chime', volume: 0.5 });
    cues.push({ at: sceneIn, sound: 'sfx:whoosh', volume: 0.5 });
    const ticks = Math.ceil(round.seconds);
    for (let k = 0; k < ticks; k++) {
      const at = reveal - ticks + k;
      if (at >= find - 0.01) cues.push({ at, sound: 'sfx:tick', volume: ticks - k <= 3 ? 0.75 : 0.45 });
    }
    hidden.forEach((_, k) => {
      const at = reveal + k * TIME.focus;
      cues.push({ at, sound: 'sfx:whoosh', volume: 0.35 });
      cues.push({ at: at + TIME.zoom, sound: 'sfx:ding', volume: 0.65 });
      cues.push({ at: at + TIME.zoom + 0.1, sound: 'sfx:sparkle', volume: 0.45 });
    });
    cues.push({ at: allAt, sound: 'sfx:tada', volume: 0.7 });
    t = end;
  });
  cues.unshift({ at: 0.15, sound: 'sfx:pop', volume: 0.6 });
  cues.push({ at: t + 0.1, sound: 'sfx:pop', volume: 0.5 });
  return { recipe, rounds, outro: t, duration: t + TIME.outro, cues };
}

/** The round on screen at time t (null in the intro and the ending). */
export function roundAt(plan: Plan, t: number): RoundPlan | null {
  return plan.rounds.find((r) => t >= r.start && t < r.end) ?? null;
}

/** Which part of a round is on screen. */
export type Phase = 'card' | 'show' | 'find' | 'answer';
export function phaseOf(rp: RoundPlan, t: number): Phase {
  if (t < rp.show) return 'card';
  if (t < rp.find) return 'show';
  if (t < rp.reveal) return 'find';
  return 'answer';
}

export interface Camera {
  /** The point of the picture shown in the middle of the picture's frame. */
  x: number;
  y: number;
  zoom: number;
  /** Which target the camera is on (-1 = none), and how far in (0..1). */
  focus: number;
  k: number;
}

/** Keeps the zoomed view inside the picture. */
function clampView(p: Pt, z: number): Pt {
  const hw = SCENE.w / (2 * z);
  const hh = SCENE.h / (2 * z);
  return {
    x: Math.min(SCENE.x + SCENE.w - hw, Math.max(SCENE.x + hw, p.x)),
    y: Math.min(SCENE.y + SCENE.h - hh, Math.max(SCENE.y + hh, p.y)),
  };
}

/** Where the camera is at time t: still while viewers look, then it visits each target in turn and comes back out. */
export function cameraAt(plan: Plan, rp: RoundPlan, t: number): Camera {
  const mid = { x: SCENE.x + SCENE.w / 2, y: SCENE.y + SCENE.h / 2 };
  const still: Camera = { ...mid, zoom: 1, focus: -1, k: 0 };
  if (t < rp.reveal || t >= rp.allAt) return still;
  const Z = plan.recipe.zoom;
  const n = rp.hidden.length;
  const at = (k: number) => {
    const it = rp.items[rp.hidden[k].item];
    return clampView(it, Z);
  };
  const tourEnd = rp.reveal + n * TIME.focus;
  if (t >= tourEnd) {
    // Back out to the whole picture.
    const u = ease((t - tourEnd) / TIME.back);
    const from = at(n - 1);
    const z = Z + (1 - Z) * u;
    return { x: from.x + (mid.x - from.x) * u, y: from.y + (mid.y - from.y) * u, zoom: z, focus: n - 1, k: 1 - u };
  }
  const k = Math.min(n - 1, Math.floor((t - rp.reveal) / TIME.focus));
  const u = ease((t - rp.reveal - k * TIME.focus) / TIME.zoom);
  const to = at(k);
  if (k === 0) {
    const z = 1 + (Z - 1) * u;
    // Move toward the target as the zoom grows, staying inside the picture.
    const p = clampView({ x: mid.x + (to.x - mid.x) * u, y: mid.y + (to.y - mid.y) * u }, z);
    return { ...p, zoom: z, focus: 0, k: u };
  }
  const from = at(k - 1);
  // Between targets: pull out a little on the way.
  const z = Z - (Z - 1) * 0.45 * Math.sin(Math.PI * u);
  const p = clampView({ x: from.x + (to.x - from.x) * u, y: from.y + (to.y - from.y) * u }, z);
  return { ...p, zoom: z, focus: k, k: u };
}

/** A point of the picture as it shows on screen through the camera. */
export function toScreen(cam: Camera, p: Pt): Pt {
  const cx = SCENE.x + SCENE.w / 2;
  const cy = SCENE.y + SCENE.h / 2;
  return { x: cx + (p.x - cam.x) * cam.zoom, y: cy + (p.y - cam.y) * cam.zoom };
}
