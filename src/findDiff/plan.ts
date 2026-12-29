/**
 * Find the Difference engine: turns a recipe into a plan (where each thing
 * sits in the picture, what the changes are, and when each part happens).
 * Pure maths, no drawing, so the preview, the export and the tests all see
 * the same video. Same recipe + same seed = same video.
 *
 * How a round is made: things are scattered over the picture so none touch;
 * then the changes are picked one by one (each on a different thing, and far
 * enough from the others that their circles never overlap). For your own
 * picture the plan picks spots with detail in them (the page measures the
 * picture and passes a small "detail map"), so a flipped or missing bit is
 * something you can actually spot.
 */
import { rng } from '@/cupShuffle/plan';
import { KIND_INFO, KINDS, PICTURE_KINDS, SHAPE_COLORS, SHAPES, splitThings, THEME_INFO, type ChangeKind, type DiffRecipe, type Layout, type Round, type SceneKind, type Shape } from './recipe';

/** The video is designed at 1080 × 1920 (9:16) and scaled for export. */
export const W = 1080;
export const H = 1920;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Where the two pictures and the timer sit, for each layout. */
export const LAYOUT: Record<Layout, { a: Rect; b: Rect; timerY: number }> = {
  stack: { a: { x: 60, y: 468, w: 960, h: 500 }, b: { x: 60, y: 990, w: 960, h: 500 }, timerY: 1572 },
  side: { a: { x: 34, y: 488, w: 497, h: 820 }, b: { x: 549, y: 488, w: 497, h: 820 }, timerY: 1400 },
};

/** How long each part lasts, in seconds. */
export const TIME = { intro: 2.4, card: 1.1, panelIn: 0.7, circleWait: 0.35, circle: 0.85, blinkWait: 0.5, blinkFlip: 0.4, blinkFlips: 4, cheer: 1.8, out: 0.45, outro: 3.2 };

export interface Cue {
  at: number;
  sound: string;
  volume: number;
}

/** One thing in a scene, in the picture's own units (0,0 = its top left corner). */
export interface Item {
  /** Emoji, letter or word ('' for a shape or a picture). */
  text: string;
  /** Which of your pictures: 'item-0' … 'item-7' ('' = the text or shape). */
  pic: string;
  /** A coloured shape ('' = text or picture). */
  shape: Shape | '';
  color: string;
  x: number;
  y: number;
  /** Size (the box the thing fits in). */
  s: number;
}

/** How a thing looks in the changed picture. */
export interface Look {
  hidden?: boolean;
  scale?: number;
  dx?: number;
  dy?: number;
  /** Turn the colours round the colour wheel by this many degrees. */
  hue?: number;
  /** New colour (shapes). */
  color?: string;
  turn?: 'upside' | 'mirror';
  /** Something else in its place. */
  swap?: { text: string; pic: string; shape: Shape | '' };
}

export interface Change {
  kind: ChangeKind;
  /** Centre and radius of the circle. */
  x: number;
  y: number;
  r: number;
  /** The thing that changed (-1 = an extra thing, or a spot in your picture). */
  item: number;
  /** Your picture: where a missing bit is covered from. */
  sx?: number;
  sy?: number;
  /** Your picture: colour turn, zoom and flip of the spot. */
  hue?: number;
  zoom?: number;
  turn?: 'upside' | 'mirror';
  /** The extra thing (emoji scene or your picture). */
  extra?: Item;
  /** Words for the list under the preview, e.g. "🐷 missing". */
  label: string;
}

/** How much detail each part of your picture has (0 to 1), on a small grid over the picture. */
export interface Grid {
  cols: number;
  rows: number;
  v: number[];
}

export interface RoundPlan {
  index: number;
  round: Round;
  /** What is drawn (a "My picture" round without its picture shows an emoji scene). */
  scene: SceneKind;
  /** Size of each picture. */
  w: number;
  h: number;
  items: Item[];
  /** How each thing looks in the changed picture (null = the same). */
  looks: (Look | null)[];
  changes: Change[];
  /** For the scene's background details (stars, bubbles…). */
  seed: number;
  /** Times: round card, pictures in, timer starts, answer starts, each circle, flicking starts, done, round ends. */
  start: number;
  panelsIn: number;
  find: number;
  reveal: number;
  circles: number[];
  blinkAt: number;
  done: number;
  end: number;
}

export interface Plan {
  recipe: DiffRecipe;
  rounds: RoundPlan[];
  outro: number;
  duration: number;
  cues: Cue[];
}

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const ease = (u: number) => {
  const x = clamp01(u);
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
};

type Rand = () => number;
const pick = <T>(rand: Rand, list: readonly T[]): T => list[Math.floor(rand() * list.length) % list.length];
function shuffle<T>(rand: Rand, list: T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const dist = (ax: number, ay: number, bx: number, by: number) => Math.hypot(ax - bx, ay - by);

/** 0 (very clear) to 1 (tiny) from the round's 1 to 10. */
export const hardness = (round: Round) => (round.subtle - 1) / 9;

/** Size of the things for a picture of w × h with n things. */
export const itemSize = (w: number, h: number, n: number) => Math.max(54, Math.min(170, Math.sqrt((w * h) / Math.max(1, n)) * 0.62));

export interface PictureCounts {
  /** How many item pictures you added. */
  items: number;
  /** Detail maps of your scene pictures (null where none was added), for this layout. */
  scenes: (Grid | null)[];
}

// ------------------------------------------------------------------ things

type Proto = Pick<Item, 'text' | 'pic' | 'shape' | 'color'>;

/** The things a scene is made of. */
export function poolOf(round: Round, scene: SceneKind, pictures: PictureCounts): { pool: Proto[]; extras: Proto[] } {
  const asText = (t: string): Proto => ({ text: t, pic: '', shape: '', color: '' });
  if (scene === 'shapes') {
    const pool = SHAPES.flatMap((shape) => SHAPE_COLORS.map((color) => ({ text: '', pic: '', shape, color })));
    return { pool, extras: pool };
  }
  const theme = THEME_INFO[round.theme];
  const own = splitThings(round.things);
  const words = (own.length ? own : splitThings(theme.things)).map(asText);
  const extras = splitThings(theme.extras).map(asText);
  if (round.myPictures && pictures.items > 0) {
    const pics = Array.from({ length: pictures.items }, (_, i) => ({ text: '', pic: `item-${i}`, shape: '' as const, color: '' }));
    return { pool: pics.length >= 4 ? pics : [...pics, ...words.slice(0, 6 - pics.length)], extras: own.length ? words : extras };
  }
  return { pool: words, extras: own.length ? words : extras };
}

/** Scatters n things over a w × h picture so none touch (fewer if they do not fit). */
export function scatter(rand: Rand, w: number, h: number, n: number, pool: Proto[]): Item[] {
  const base = itemSize(w, h, n);
  const items: Item[] = [];
  const order = shuffle(rand, pool);
  const margin = 12;
  for (let tries = 0; items.length < n && tries < n * 160; tries++) {
    const s = base * (0.82 + rand() * 0.36) * (tries > n * 80 ? 0.85 : 1);
    const x = margin + s / 2 + rand() * (w - s - margin * 2);
    const y = margin + s / 2 + rand() * (h - s - margin * 2);
    if (items.some((o) => dist(x, y, o.x, o.y) < ((s + o.s) / 2) * 1.08)) continue;
    const proto = order[items.length % order.length];
    items.push({ ...proto, x, y, s });
  }
  // Repeated things are spread out: no two the same side by side where the pool has enough.
  return items;
}

/** A free spot for one more thing of size s (null when there is none). */
export function freeSpot(rand: Rand, w: number, h: number, s: number, taken: { x: number; y: number; r: number }[]): { x: number; y: number } | null {
  let best: { x: number; y: number; gap: number } | null = null;
  for (let k = 0; k < 400; k++) {
    const x = 12 + s / 2 + rand() * (w - s - 24);
    const y = 12 + s / 2 + rand() * (h - s - 24);
    const gap = Math.min(...taken.map((o) => dist(x, y, o.x, o.y) - o.r - s / 2), 1e9);
    if (gap > 6) return { x, y };
    if (!best || gap > best.gap) best = { x, y, gap };
  }
  return best && best.gap > -s * 0.15 ? { x: best.x, y: best.y } : null;
}

/** Shapes that look different upside down. */
const TURNS: readonly Shape[] = ['triangle', 'heart', 'star'];
/** Emojis that look almost the same turned or flipped (round flowers, balls…), so they are never the flipped one. */
const SAME_TURNED = new Set(splitThings('🌼🌻⚽🍩🌸🏀🌞⭐🌟🎲🧀🍪🪐🌍🌎🌏🫧💎🌕🍊🟢🔵🍪🥥🍉🧿'));

const nameOf = (p: Proto) => (p.pic ? `picture ${Number(p.pic.replace('item-', '')) + 1}` : p.shape ? p.shape : p.text);

/** The kinds a round can use, in a shuffled order (repeats when it wants more changes than kinds). */
export function kindsFor(rand: Rand, round: Round, scene: SceneKind): ChangeKind[] {
  const allowed = scene === 'picture' ? PICTURE_KINDS : KINDS;
  let list = round.kinds.filter((k) => allowed.includes(k));
  if (!list.length) list = [...allowed];
  const out: ChangeKind[] = [];
  while (out.length < round.changes) out.push(...shuffle(rand, list));
  return out.slice(0, round.changes);
}

// ------------------------------------------------------------------ changes in a scene of things

function sceneChanges(rand: Rand, round: Round, scene: SceneKind, items: Item[], extras: Proto[], pool: Proto[], w: number, h: number) {
  const q = hardness(round);
  const looks: (Look | null)[] = items.map(() => null);
  const changes: Change[] = [];
  const kinds = kindsFor(rand, round, scene);
  const circles = () => changes.map((c) => ({ x: c.x, y: c.y, r: c.r }));
  const pad = 14;
  // Circles stay inside the picture (a little over the edge is fine) and never overlap.
  const clear = (x: number, y: number, r: number) => x - r >= -10 && x + r <= w + 10 && y - r >= -10 && y + r <= h + 10 && circles().every((c) => dist(x, y, c.x, c.y) >= c.r + r + 10);
  const inside = (x: number, y: number, s: number) => x - s / 2 >= 6 && x + s / 2 <= w - 6 && y - s / 2 >= 6 && y + s / 2 <= h - 6;

  for (const want of kinds) {
    // Try the wanted kind first, then any other, so a round always gets its number of changes.
    const order: ChangeKind[] = [want, ...shuffle(rand, KINDS.filter((k) => k !== want && (round.kinds.length ? round.kinds.includes(k) : true))), ...shuffle(rand, KINDS.filter((k) => k !== want))];
    let done = false;
    for (const kind of order) {
      if (done) break;
      if (kind === 'extra') {
        const s = itemSize(w, h, Math.max(items.length, 4)) * (1 - q * 0.35);
        const taken = [...items.map((o) => ({ x: o.x, y: o.y, r: o.s / 2 })), ...circles()];
        for (let k = 0; k < 6 && !done; k++) {
          const spot = freeSpot(rand, w, h, s, taken);
          if (!spot || !clear(spot.x, spot.y, s / 2 + pad)) continue;
          const proto = scene === 'shapes' ? pick(rand, pool) : pick(rand, extras.length ? extras : pool);
          const extra: Item = { ...proto, x: spot.x, y: spot.y, s };
          changes.push({ kind, x: spot.x, y: spot.y, r: s / 2 + pad, item: -1, extra, label: `${nameOf(proto)} extra` });
          done = true;
        }
        continue;
      }
      // A thing not changed yet, far enough from the other circles (smaller things first on hard rounds).
      const free = shuffle(
        rand,
        items.map((_, i) => i).filter((i) => !looks[i]),
      ).sort((a, b) => (q > 0.6 ? items[a].s - items[b].s : 0));
      for (const i of free) {
        const it = items[i];
        let look: Look | null = null;
        let cx = it.x;
        let cy = it.y;
        let r = it.s / 2 + pad;
        if (kind === 'missing') look = { hidden: true };
        else if (kind === 'color') {
          if (it.shape) look = { color: pick(rand, SHAPE_COLORS.filter((c) => c !== it.color)) };
          else look = { hue: (rand() < 0.5 ? 1 : -1) * Math.round(180 - q * 120) };
        } else if (kind === 'size') {
          const grow = rand() < 0.55;
          const scale = grow ? 1.6 - q * 0.32 : 0.55 + q * 0.2;
          if (grow && !inside(it.x, it.y, it.s * scale)) continue;
          look = { scale };
          r = (it.s * Math.max(1, scale)) / 2 + pad;
        } else if (kind === 'moved') {
          const len = it.s * (1.3 - q * 0.7);
          const others = items.filter((_, j) => j !== i);
          const a0 = rand() * Math.PI * 2;
          for (let k = 0; k < 16 && !look; k++) {
            const a = a0 + (k * Math.PI * 2) / 16;
            const dx = Math.cos(a) * len;
            const dy = Math.sin(a) * len;
            const nx = it.x + dx;
            const ny = it.y + dy;
            if (!inside(nx, ny, it.s)) continue;
            if (others.some((o) => dist(nx, ny, o.x, o.y) < ((o.s + it.s) / 2) * 0.98)) continue;
            if (!clear(it.x + dx / 2, it.y + dy / 2, len / 2 + it.s / 2 + pad)) continue;
            look = { dx, dy };
            cx = it.x + dx / 2;
            cy = it.y + dy / 2;
            r = len / 2 + it.s / 2 + pad;
          }
          if (!look) continue;
        } else if (kind === 'flip') {
          if (it.shape ? !TURNS.includes(it.shape) : SAME_TURNED.has(it.text)) continue;
          look = { turn: it.shape || q < 0.5 ? 'upside' : 'mirror' };
        } else if (kind === 'swap') {
          const others = (scene === 'shapes' ? pool.filter((p) => p.color === it.color && p.shape !== it.shape) : [...pool, ...extras].filter((p) => p.text !== it.text || p.pic !== it.pic)).filter((p) => p.text || p.pic || p.shape);
          if (!others.length) continue;
          const o = pick(rand, others);
          look = { swap: { text: o.text, pic: o.pic, shape: o.shape } };
        }
        if (!look || !clear(cx, cy, r)) continue;
        looks[i] = look;
        const what = nameOf(it);
        const label = kind === 'swap' && look.swap ? `${what} → ${nameOf({ ...look.swap, color: '' })}` : kind === 'size' ? `${what} ${look.scale! > 1 ? 'bigger' : 'smaller'}` : `${what} ${KIND_INFO[kind].short}`;
        changes.push({ kind, x: cx, y: cy, r, item: i, label });
        done = true;
        break;
      }
    }
  }
  return { looks, changes };
}

// ------------------------------------------------------------------ changes in your own picture

/** Detail at (x, y) of a w × h picture (0.5 when there is no map). */
export function detailAt(grid: Grid | null, w: number, h: number, x: number, y: number): number {
  if (!grid || !grid.v.length) return 0.5;
  const c = Math.min(grid.cols - 1, Math.max(0, Math.floor((x / w) * grid.cols)));
  const r = Math.min(grid.rows - 1, Math.max(0, Math.floor((y / h) * grid.rows)));
  return grid.v[r * grid.cols + c] ?? 0.5;
}

function pictureChanges(rand: Rand, round: Round, grid: Grid | null, extras: Proto[], w: number, h: number): Change[] {
  const q = hardness(round);
  const r = Math.min(w, h) * (0.14 - q * 0.05);
  const changes: Change[] = [];
  const kinds = kindsFor(rand, round, 'picture');
  // Spots on a loose grid, each with how much detail it has around it.
  const spots: { x: number; y: number; d: number }[] = [];
  const step = r * 0.9;
  for (let y = r + 10; y <= h - r - 10; y += step)
    for (let x = r + 10; x <= w - r - 10; x += step) {
      // A thing in the middle and calm all round it (an object, not the long edge of a horizon).
      const at = (k: number, a: number) => detailAt(grid, w, h, x + Math.cos(a) * r * k, y + Math.sin(a) * r * k);
      let inner = detailAt(grid, w, h, x, y) * 2;
      let ring = 0;
      for (let k = 0; k < 8; k++) {
        if (k % 2 === 0) inner += at(0.45, (k * Math.PI) / 4);
        ring += at(1.15, (k * Math.PI) / 4);
      }
      const d = clamp01(inner / 6 - (ring / 8) * 0.6 + 0.2);
      spots.push({ x, y, d });
    }
  const clear = (x: number, y: number) => changes.every((c) => dist(x, y, c.x, c.y) >= c.r + r + 14);
  for (const kind of kinds) {
    // Most changes want detail (a flipped plain sky is invisible); an extra sticker shows best on a plain part.
    const wantDetail = kind !== 'extra';
    const ranked = spots
      .filter((s) => clear(s.x, s.y))
      .map((s) => ({ ...s, score: (wantDetail ? s.d : 1 - s.d) + rand() * 0.35 }))
      .sort((a, b) => b.score - a.score);
    const spot = ranked[0];
    if (!spot) break;
    const c: Change = { kind, x: spot.x, y: spot.y, r: r + 8, item: -1, label: '' };
    if (kind === 'color') {
      c.hue = (rand() < 0.5 ? 1 : -1) * Math.round(180 - q * 100);
      c.label = 'colour changed';
    } else if (kind === 'size') {
      c.zoom = 1.45 - q * 0.2;
      c.label = 'made bigger';
    } else if (kind === 'flip') {
      c.turn = q < 0.5 ? 'upside' : 'mirror';
      c.label = c.turn === 'upside' ? 'turned upside down' : 'flipped';
    } else if (kind === 'missing') {
      // Cover it with the plainest nearby patch of the same picture.
      const opts = [
        [2.3, 0],
        [-2.3, 0],
        [0, 2.3],
        [0, -2.3],
        [1.7, 1.7],
        [-1.7, 1.7],
        [1.7, -1.7],
        [-1.7, -1.7],
      ]
        .map(([kx, ky]) => ({ x: spot.x + kx * r, y: spot.y + ky * r }))
        .filter((p) => p.x >= r && p.x <= w - r && p.y >= r && p.y <= h - r)
        // Beside it first: the same height usually has the same background (grass next to grass, not sky).
        .map((p) => ({ ...p, d: detailAt(grid, w, h, p.x, p.y) + Math.abs(p.y - spot.y) / r / 4 }))
        .sort((a, b) => a.d - b.d);
      const src = opts[0] ?? { x: spot.x < w / 2 ? spot.x + 2.3 * r : spot.x - 2.3 * r, y: spot.y };
      c.sx = src.x;
      c.sy = src.y;
      c.label = 'something missing';
    } else if (kind === 'extra') {
      const proto = pick(rand, extras.length ? extras : [{ text: '⭐', pic: '', shape: '' as const, color: '' }]);
      c.extra = { ...proto, x: spot.x, y: spot.y, s: r * 1.5 };
      c.label = `${nameOf(proto)} added`;
    }
    changes.push(c);
  }
  return changes;
}

// ------------------------------------------------------------------ the whole video

/** One round's pictures and changes (no times). */
export function makeRound(round: Round, layout: Layout, seed: number, pictures: PictureCounts) {
  const { w, h } = LAYOUT[layout].a;
  const grid = round.scene === 'picture' ? (pictures.scenes[round.picture] ?? null) : null;
  const scene: SceneKind = round.scene === 'picture' && !grid ? 'emoji' : round.scene;
  const { pool, extras } = poolOf(round, scene, pictures);
  if (scene === 'picture') return { scene, w, h, items: [] as Item[], looks: [] as (Look | null)[], changes: pictureChanges(rng(seed), round, grid, extras, w, h) };
  // Now and then the things fall so that not every change fits: try another scatter (still the same for the same seed).
  let best: { items: Item[]; looks: (Look | null)[]; changes: Change[] } | null = null;
  for (let k = 0; k < 8 && (!best || best.changes.length < round.changes); k++) {
    const rand = rng(seed + k * 977);
    const items = scatter(rand, w, h, round.items, pool);
    const made = { items, ...sceneChanges(rand, round, scene, items, extras, pool, w, h) };
    if (!best || made.changes.length > best.changes.length) best = made;
  }
  return { scene, w, h, ...best! };
}

const noPictures: PictureCounts = { items: 0, scenes: [] };

export function makePlan(recipe: DiffRecipe, pictures: PictureCounts = noPictures): Plan {
  const cues: Cue[] = [];
  const rounds: RoundPlan[] = [];
  let t = TIME.intro;
  recipe.rounds.forEach((round, index) => {
    const seed = recipe.seed * 7919 + index * 104729 + 13;
    const made = makeRound(round, recipe.layout, seed, pictures);
    const start = t;
    const panelsIn = start + TIME.card - 0.35;
    const find = panelsIn + TIME.panelIn;
    const reveal = find + round.seconds;
    const circles = made.changes.map((_, i) => reveal + TIME.circleWait + i * TIME.circle);
    const last = circles.length ? circles[circles.length - 1] : reveal;
    const blinkAt = recipe.blink ? last + TIME.blinkWait + 0.35 : Infinity;
    const done = recipe.blink ? blinkAt + TIME.blinkFlip * TIME.blinkFlips : last + 0.6;
    const end = done + TIME.cheer + TIME.out;
    rounds.push({ index, round, ...made, seed, start, panelsIn, find, reveal, circles, blinkAt, done, end });
    cues.push({ at: start + 0.05, sound: 'sfx:pop', volume: 0.6 });
    cues.push({ at: panelsIn, sound: 'sfx:whoosh', volume: 0.5 });
    const ticks = Math.ceil(round.seconds);
    for (let k = 0; k < ticks; k++) {
      const at = reveal - ticks + k;
      if (at >= find - 0.01) cues.push({ at, sound: 'sfx:tick', volume: ticks - k <= 3 ? 0.75 : 0.5 });
    }
    cues.push({ at: reveal, sound: 'sfx:bell', volume: 0.55 });
    for (const at of circles) cues.push({ at, sound: 'sfx:ding', volume: 0.6 });
    cues.push({ at: last + 0.45, sound: 'sfx:tada', volume: 0.7 });
    cues.push({ at: last + 0.6, sound: 'sfx:sparkle', volume: 0.5 });
    if (recipe.blink) for (let k = 0; k < TIME.blinkFlips; k++) cues.push({ at: blinkAt + k * TIME.blinkFlip, sound: 'sfx:click', volume: 0.35 });
    t = end;
  });
  cues.unshift({ at: 0.15, sound: 'sfx:pop', volume: 0.6 });
  cues.push({ at: t + 0.1, sound: 'sfx:pop', volume: 0.5 });
  cues.sort((a, b) => a.at - b.at);
  return { recipe, rounds, outro: t, duration: t + TIME.outro, cues };
}

/** The round on screen at time t (null in the intro and the ending). */
export function roundAt(plan: Plan, t: number): RoundPlan | null {
  return plan.rounds.find((r) => t >= r.start && t < r.end) ?? null;
}

/** Which part of a round is on screen. */
export type Phase = 'card' | 'in' | 'find' | 'circles' | 'blink' | 'cheer';
export function phaseOf(rp: RoundPlan, t: number): Phase {
  if (t < rp.panelsIn) return 'card';
  if (t < rp.find) return 'in';
  if (t < rp.reveal) return 'find';
  const last = rp.circles.length ? rp.circles[rp.circles.length - 1] + 0.4 : rp.reveal;
  if (t < Math.min(last, rp.blinkAt)) return 'circles';
  if (t < rp.done && t >= rp.blinkAt) return 'blink';
  return t < rp.blinkAt && t < rp.done ? 'circles' : 'cheer';
}

/** How many circles are showing at time t. */
export const foundAt = (rp: RoundPlan, t: number) => rp.circles.filter((c) => t >= c).length;

/** True while the changed picture shows the first picture (the flicking at the end of a round). */
export function showsOriginal(rp: RoundPlan, t: number): boolean {
  if (!Number.isFinite(rp.blinkAt) || t < rp.blinkAt || t >= rp.done) return false;
  return Math.floor((t - rp.blinkAt) / TIME.blinkFlip) % 2 === 0;
}
