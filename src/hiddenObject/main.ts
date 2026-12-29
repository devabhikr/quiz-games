/**
 * The Hidden Object page: pick a preset, change the rounds, words, colours and
 * pictures, press Export. Its own page (hidden-object.html), so the quiz
 * studio and the other Reel makers are untouched; it shares the video export,
 * the sounds, the backgrounds and Cup Shuffle's page styles.
 */
import { canExportMp4, ExportCancelled, exportFrames, type ExportProgress } from '@/services/video/videoExport';
import { BACKGROUNDS } from '@/quiz/look/backgrounds';
import { loadPic } from '@/cupShuffle/pictures';
import type { Pic } from '@/cupShuffle/draw';
import type { Plan as CupPlan } from '@/cupShuffle/plan';
import { mixSound, Player } from '@/cupShuffle/sound';
import { drawHiddenFrame, FONT, type Pictures } from './draw';
import { H, makePlan, W, type Plan } from './plan';
import { firstThing, ITEM_KINDS, LOOKALIKES, MAX_PICTURES, nextRound, normalizeRecipe, presetRecipe, PRESETS, SHAPE_COLORS, SHAPES, splitThings, THEMES, type HiddenRecipe, type ItemKind, type Round, type ShapeName } from './recipe';
import { readPicture, savePicture } from './store';
import '../cupShuffle/cupShuffle.css';

const MUSIC = [
  { src: '', name: 'No music' },
  { src: './sounds/music/sunny-marimba.mp3', name: 'Sunny marimba' },
  { src: './sounds/music/cartoon-march.mp3', name: 'Cartoon march' },
  { src: './sounds/music/playful-pizzicato.mp3', name: 'Playful pizzicato' },
  { src: './sounds/music/calm-harp.mp3', name: 'Calm harp' },
  { src: './sounds/music/sleepy-music-box.mp3', name: 'Music box' },
];

const QUALITIES = [
  { id: '4k60', label: '4K · 60 fps', w: 2160, h: 3840, fps: 60, bitrate: 40_000_000 },
  { id: '1080p60', label: '1080p · 60 fps', w: 1080, h: 1920, fps: 60, bitrate: 16_000_000 },
  { id: '720p30', label: '720p · 30 fps (small)', w: 720, h: 1280, fps: 30, bitrate: 6_000_000 },
];

const SAVED = 'hidden-object-recipes';
const LAST = 'hidden-object-last';
const TARGET_KINDS: Record<ItemKind, string> = { emoji: 'An emoji, letter or word', shape: 'A shape in a colour', picture: 'One of my pictures' };
const CROWD_KINDS: Record<ItemKind, string> = { emoji: 'Emojis, letters or words', shape: 'Shapes in colours', picture: 'My pictures (PNG / GIF)' };
const QUICK_TARGETS: { text: string; name: string }[] = [
  { text: '🍌', name: 'BANANA' },
  { text: '🐵', name: 'MONKEY' },
  { text: '⭐', name: 'STAR' },
  { text: '🐸', name: 'FROG' },
  { text: '🚗', name: 'CAR' },
  { text: '🐱', name: 'CAT' },
  { text: '🐶', name: 'DOG' },
  { text: '🐠', name: 'FISH' },
  { text: '🎈', name: 'BALLOON' },
  { text: '🦄', name: 'UNICORN' },
  { text: '🍓', name: 'STRAWBERRY' },
  { text: '🍕', name: 'PIZZA' },
];

/** The sound mixer only reads the sound settings, the cues and the length, which this plan has too. */
const soundPlan = (p: Plan) => p as unknown as CupPlan;

// ------------------------------------------------------------------ state

function savedList(): HiddenRecipe[] {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVED) ?? '[]') as unknown[];
    return Array.isArray(raw) ? raw.map(normalizeRecipe) : [];
  } catch {
    return [];
  }
}
function lastRecipe(): HiddenRecipe {
  try {
    const raw = localStorage.getItem(LAST);
    if (raw) return normalizeRecipe(JSON.parse(raw));
  } catch {
    /* start fresh */
  }
  return presetRecipe('easy');
}

interface PicSlot {
  pic: Pic | null;
  name: string;
  /** The file as it is (so a GIF stays animated when saved). */
  file: Blob | null;
}
const empty = (): PicSlot => ({ pic: null, name: '', file: null });

let recipe = lastRecipe();
/** Your pictures for things and targets, in order, the background and your own busy picture. */
let gridPics: PicSlot[] = [];
let bgPic: PicSlot = empty();
let scenePic: PicSlot = empty();
const picCount = () => gridPics.filter((p) => p.pic).length;
const pics = (): Pictures => ({ list: gridPics.filter((p) => p.pic).map((p) => p.pic), background: bgPic.pic, scene: scenePic.pic });
let plan: Plan = makePlan(recipe, picCount());
let time = 0;
let playing = false;
let clock: (() => number) | null = null;
let playFrom = 0;
const player = new Player();
let exporting: AbortController | null = null;

// ------------------------------------------------------------------ small DOM helpers

type Attrs = Record<string, string | number | boolean | ((e: Event) => void) | undefined>;
function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...kids: (Node | string | null | false)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || (v === false && !(k in e))) continue;
    if (typeof v === 'function') e.addEventListener(k.replace(/^on/, ''), v as EventListener);
    else if (k === 'class') e.className = String(v);
    else if (k in e && k !== 'list') (e as unknown as Record<string, unknown>)[k] = v;
    else e.setAttribute(k, String(v));
  }
  for (const k of kids) if (k !== null && k !== false) e.append(k);
  return e;
}
const row = (label: string, ...kids: (Node | string)[]) => el('label', { class: 'cs-row' }, el('span', {}, label), ...kids);

function text(get: () => string, set: (v: string) => void, attrs: Attrs = {}) {
  return el('input', { type: 'text', value: get(), oninput: (e: Event) => change(() => set((e.target as HTMLInputElement).value)), ...attrs });
}
function color(get: () => string, set: (v: string) => void) {
  return el('input', { type: 'color', value: get().slice(0, 7), oninput: (e: Event) => change(() => set((e.target as HTMLInputElement).value)) });
}
function slider(get: () => number, set: (v: number) => void, min: number, max: number, step: number, show = (v: number) => String(v), rebuild = false) {
  const out = el('output', {}, show(get()));
  const input = el('input', {
    type: 'range',
    min,
    max,
    step,
    value: get(),
    oninput: (e: Event) => {
      const v = Number((e.target as HTMLInputElement).value);
      out.textContent = show(v);
      change(() => set(v));
    },
    onchange: () => {
      if (rebuild) buildPanel();
    },
  });
  return el('span', { class: 'cs-slider' }, input, out);
}
function check(label: string, get: () => boolean, set: (v: boolean) => void, rebuild = false) {
  return el('label', { class: 'cs-check' }, el('input', { type: 'checkbox', checked: get(), onchange: (e: Event) => change(() => set((e.target as HTMLInputElement).checked), rebuild) }), label);
}
function select(options: { value: string; label: string }[], get: () => string, set: (v: string) => void, rebuild = false) {
  const s = el('select', { onchange: (e: Event) => change(() => set((e.target as HTMLSelectElement).value), rebuild) });
  for (const o of options) s.append(el('option', { value: o.value, selected: o.value === get() }, o.label));
  return s;
}
function fold(title: string, open: boolean, ...kids: (Node | null)[]) {
  return el('details', { class: 'cs-fold', open }, el('summary', {}, title), ...kids);
}

// ------------------------------------------------------------------ changes

let saveTimer = 0;
let jsonArea: HTMLTextAreaElement | null = null;
/** Applies a change, makes the plan again and redraws (and rebuilds the panel when asked). */
function change(f: () => void, rebuild = false) {
  f();
  // The panel keeps editing this same recipe object; the plan gets a checked copy.
  plan = makePlan(normalizeRecipe(recipe), picCount());
  time = Math.min(time, plan.duration);
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => localStorage.setItem(LAST, JSON.stringify(plan.recipe)), 300);
  if (playing) void startPlay(time);
  if (rebuild) buildPanel();
  else if (jsonArea && document.activeElement !== jsonArea) jsonArea.value = JSON.stringify(plan.recipe, null, 2);
  updateInfo();
  draw();
}

async function toSlot(blob: Blob | null, name: string): Promise<PicSlot> {
  if (!blob) return empty();
  try {
    return { pic: await loadPic(blob), name, file: blob };
  } catch (e) {
    alert(e instanceof Error ? e.message : String(e));
    return empty();
  }
}

async function loadSavedPictures() {
  const list = await Promise.all(Array.from({ length: MAX_PICTURES }, async (_, i) => toSlot(await readPicture(recipe.name, `pic-${i}`), 'saved picture')));
  gridPics = list.filter((p) => p.pic);
  bgPic = await toSlot(await readPicture(recipe.name, 'background'), 'saved picture');
  scenePic = await toSlot(await readPicture(recipe.name, 'scene'), 'saved picture');
}

/** Writes every picture slot under this recipe's name (after pictures were added or removed, or on Save). */
async function savePicturesNow() {
  for (let i = 0; i < MAX_PICTURES; i++) await savePicture(recipe.name, `pic-${i}`, gridPics[i]?.file ?? null);
  await savePicture(recipe.name, 'background', bgPic.file);
  await savePicture(recipe.name, 'scene', scenePic.file);
}

async function addGridPictures(files: File[]) {
  const room = MAX_PICTURES - gridPics.length;
  const slots = (await Promise.all(files.slice(0, room).map((f) => toSlot(f, f.name)))).filter((s) => s.pic);
  if (!slots.length) return;
  change(() => {
    gridPics = [...gridPics, ...slots];
    // The first time: picture 1 becomes the thing to find, and with three or more the others fill the picture.
    const used = recipe.rounds.some((r) => r.target.kind === 'picture' || r.crowd.kind === 'picture');
    if (!used)
      for (const r of recipe.rounds) {
        r.target.kind = 'picture';
        r.target.pic = 0;
        if (gridPics.length >= 3) r.crowd.kind = 'picture';
      }
  }, true);
  await savePicturesNow();
}
async function removeGridPicture(i: number) {
  change(() => {
    gridPics.splice(i, 1);
    for (const r of recipe.rounds) if (r.target.pic >= gridPics.length) r.target.pic = Math.max(0, gridPics.length - 1);
  }, true);
  await savePicturesNow();
}
async function setBackground(file: File | null) {
  const s = await toSlot(file, file?.name ?? '');
  if (file && !s.pic) return;
  await savePicture(recipe.name, 'background', file);
  change(() => {
    bgPic = s;
    if (file) recipe.background.picture = true;
  }, true);
}
async function setScenePicture(file: File | null) {
  const s = await toSlot(file, file?.name ?? '');
  if (file && !s.pic) return;
  await savePicture(recipe.name, 'scene', file);
  change(() => {
    scenePic = s;
    if (file) recipe.background.scenePicture = true;
  }, true);
}

const accept = 'image/png,image/jpeg,image/webp,image/gif,image/svg+xml';

// ------------------------------------------------------------------ the panel

const panel = el('div', { class: 'cs-panel' });

function targetFields(rd: Round): Node[] {
  const tg = rd.target;
  const parts: (Node | null)[] = [row('Thing to find', select(ITEM_KINDS.map((k) => ({ value: k, label: TARGET_KINDS[k] })), () => tg.kind, (v) => (tg.kind = v as ItemKind), true))];
  if (tg.kind === 'emoji') {
    parts.push(
      el(
        'div',
        { class: 'cs-chips' },
        ...QUICK_TARGETS.map((q) =>
          el(
            'button',
            {
              type: 'button',
              class: `chip${firstThing(tg.text) === q.text ? ' on' : ''}`,
              title: q.name,
              onclick: () =>
                change(() => {
                  tg.text = q.text;
                  tg.name = rd.find > 1 ? `${q.name}S` : q.name;
                }, true),
            },
            q.text,
          ),
        ),
      ),
      row('Emoji, letter or word', text(() => tg.text, (v) => (tg.text = v), { placeholder: '🍌' })),
      row('Letter colour', color(() => tg.color, (v) => (tg.color = v))),
    );
  } else if (tg.kind === 'shape') {
    parts.push(
      row('Shape', select(SHAPES.map((s) => ({ value: s, label: s })), () => tg.shape, (v) => (tg.shape = v as ShapeName))),
      el(
        'div',
        { class: 'cs-chips' },
        ...SHAPE_COLORS.map((c) =>
          el('button', { type: 'button', class: `chip${tg.color === c ? ' on' : ''}`, style: `background:${c};min-width:34px`, title: c, onclick: () => change(() => (tg.color = c), true) }, ' '),
        ),
      ),
    );
  } else {
    const n = Math.max(1, picCount());
    parts.push(
      row('Which picture', select(Array.from({ length: n }, (_, i) => ({ value: String(i), label: `Picture ${i + 1}${gridPics[i] ? ` · ${gridPics[i].name}` : ''}` })), () => String(tg.pic), (v) => (tg.pic = Number(v)))),
      picCount() ? null : el('p', { class: 'cs-note' }, 'Add your pictures in "My pictures" below. Until then, a numbered circle stands in.'),
    );
  }
  parts.push(row('Its name', text(() => tg.name, (v) => (tg.name = v), { placeholder: 'BANANA' })));
  return parts.filter((x): x is Node => x !== null);
}

function crowdFields(rd: Round): Node[] {
  const c = rd.crowd;
  const parts: (Node | null)[] = [row('Picture is full of', select(ITEM_KINDS.map((k) => ({ value: k, label: CROWD_KINDS[k] })), () => c.kind, (v) => (c.kind = v as ItemKind), true))];
  if (c.kind === 'emoji') {
    const suggestion = rd.target.kind === 'emoji' ? LOOKALIKES[firstThing(rd.target.text)] : undefined;
    parts.push(
      el(
        'div',
        { class: 'cs-chips' },
        ...THEMES.map((th) =>
          el(
            'button',
            {
              type: 'button',
              class: `chip${c.text === th.text ? ' on' : ''}`,
              onclick: () =>
                change(() => {
                  c.text = th.text;
                  if (th.id === 'letters' || th.id === 'numbers') c.color = '#1d2b53';
                }, true),
            },
            th.name,
          ),
        ),
      ),
      row('Things', text(() => c.text, (v) => (c.text = v), { placeholder: '🍎🍇🍓  or  cat dog sun' })),
      el('p', { class: 'cs-note' }, 'Type emojis or letters together (🍎🍇🍓), or words with spaces (cat dog sun). The thing to find is never used here.'),
      row('Letter colour', color(() => c.color, (v) => (c.color = v))),
      row('Look-alikes', text(() => c.lookalikes, (v) => (c.lookalikes = v), { placeholder: suggestion ?? '🌙🧀🌽' })),
      el(
        'p',
        { class: 'cs-note' },
        'Things that look a bit like the thing to find. They are mixed in when Camouflage is on.',
        suggestion ? ' ' : '',
        suggestion ? el('button', { type: 'button', class: 'btn', onclick: () => change(() => (c.lookalikes = suggestion), true) }, `Use ${suggestion}`) : '',
      ),
    );
  } else if (c.kind === 'picture') {
    parts.push(el('p', { class: 'cs-note' }, picCount() ? `Uses your ${picCount()} pictures (but not the one to find).` : 'Add your pictures in "My pictures" below. Until then, numbered circles stand in.'));
  } else parts.push(el('p', { class: 'cs-note' }, 'Ten shapes in eight colours, drawn in code. With Camouflage on, many share the colour or the shape of the thing to find.'));
  return parts.filter((x): x is Node => x !== null);
}

function moveRound(i: number, to: number) {
  if (to < 0 || to >= recipe.rounds.length) return;
  change(() => {
    [recipe.rounds[i], recipe.rounds[to]] = [recipe.rounds[to], recipe.rounds[i]];
  }, true);
}

function roundFold(rd: Round, i: number, open: boolean) {
  const n = recipe.rounds.length;
  const what = rd.target.kind === 'emoji' ? firstThing(rd.target.text) || '?' : rd.target.kind === 'shape' ? rd.target.shape : `picture ${rd.target.pic + 1}`;
  const among = rd.crowd.kind === 'emoji' ? splitThings(rd.crowd.text).slice(0, 3).join('') || '?' : rd.crowd.kind === 'shape' ? 'shapes' : 'pictures';
  const summary = `Round ${i + 1} · find ${rd.find > 1 ? `${rd.find} ` : ''}${what} in ${rd.count} ${among} · ${rd.seconds}s`;
  return fold(
    summary,
    open,
    ...targetFields(rd),
    row('How many hide', slider(() => rd.find, (v) => (rd.find = v), 1, 5, 1, String, true)),
    row('Its size', slider(() => rd.size, (v) => (rd.size = v), 0.4, 1.4, 0.05, (v) => `${Math.round(v * 100)}%`)),
    el('p', { class: 'cs-note' }, 'Smaller than the other things is harder to find.'),
    ...crowdFields(rd),
    row('Things in the picture', slider(() => rd.count, (v) => (rd.count = v), 10, 400, 5)),
    row('Turn things up to', slider(() => rd.spin, (v) => (rd.spin = v), 0, 180, 5, (v) => `${v}°`)),
    check('Camouflage (look-alikes and the same colours)', () => rd.camo, (v) => (rd.camo = v)),
    row('Seconds it is shown first', slider(() => rd.show, (v) => (rd.show = v), 1, 5, 0.5)),
    row('Seconds to find', slider(() => rd.seconds, (v) => (rd.seconds = v), 3, 40, 1)),
    row('Round label', text(() => rd.label, (v) => (rd.label = v), { placeholder: 'EASY' })),
    el(
      'div',
      { class: 'cs-btns' },
      el('button', { type: 'button', class: 'btn', disabled: i === 0, onclick: () => moveRound(i, i - 1) }, '↑ Up'),
      el('button', { type: 'button', class: 'btn', disabled: i === n - 1, onclick: () => moveRound(i, i + 1) }, '↓ Down'),
      el('button', { type: 'button', class: 'btn', disabled: n >= 10, onclick: () => change(() => recipe.rounds.splice(i + 1, 0, JSON.parse(JSON.stringify(rd)) as Round), true) }, 'Copy'),
      el('button', { type: 'button', class: 'btn', disabled: n <= 1, onclick: () => change(() => recipe.rounds.splice(i, 1), true) }, 'Delete'),
    ),
  );
}

function picturesFold(open: boolean) {
  const input = el('input', {
    type: 'file',
    accept,
    multiple: true,
    onchange: (e: Event) => {
      const files = [...((e.target as HTMLInputElement).files ?? [])];
      if (files.length) void addGridPictures(files);
    },
  });
  return fold(
    'My pictures',
    open,
    el('p', { class: 'cs-note' }, `Up to ${MAX_PICTURES} PNG, JPG, WebP, SVG or GIF pictures. A round can hide one of them ("Thing to find"), and fill the picture with the rest ("Picture is full of").`),
    ...gridPics.map((p, i) =>
      el('div', { class: 'cs-pic' }, el('span', {}, `Picture ${i + 1}`), el('em', {}, p.name), el('button', { type: 'button', class: 'btn', onclick: () => void removeGridPicture(i) }, 'Remove')),
    ),
    el('div', { class: 'cs-btns' }, el('button', { type: 'button', class: 'btn primary', disabled: gridPics.length >= MAX_PICTURES, onclick: () => input.click() }, '+ Add pictures'), input),
  );
}

function boardFold(open: boolean) {
  const b = recipe.background;
  const input = el('input', {
    type: 'file',
    accept,
    onchange: (e: Event) => {
      const f = (e.target as HTMLInputElement).files?.[0] ?? null;
      if (f) void setScenePicture(f);
    },
  });
  return fold(
    'Board',
    open,
    el('p', { class: 'cs-note' }, 'The board is the picture the things sit on. Use a plain colour, or your own busy picture (a drawing or a photo) and hide the thing in it. With your own picture, set "Things in the picture" low (or 10) to hide just the target.'),
    row('Board colour', color(() => b.scene, (v) => (b.scene = v))),
    el(
      'div',
      { class: 'cs-pic' },
      el('span', {}, 'My busy picture'),
      el('button', { type: 'button', class: 'btn', onclick: () => input.click() }, scenePic.name ? 'Change' : 'Add PNG / JPG / GIF'),
      scenePic.name ? el('em', {}, scenePic.name) : null,
      scenePic.name ? el('button', { type: 'button', class: 'btn', onclick: () => void setScenePicture(null) }, 'Remove') : null,
      input,
    ),
    scenePic.pic ? check('Use my busy picture as the board', () => b.scenePicture, (v) => (b.scenePicture = v)) : null,
    row('Columns (numbers)', slider(() => recipe.grid.cols, (v) => (recipe.grid.cols = v), 2, 8, 1)),
    row('Rows (letters)', slider(() => recipe.grid.rows, (v) => (recipe.grid.rows = v), 2, 8, 1)),
    check('Letters and numbers round the board (viewers comment "C4")', () => recipe.labels, (v) => (recipe.labels = v)),
    check('Faint grid lines while viewers look', () => recipe.gridLines, (v) => (recipe.gridLines = v)),
  );
}

function buildPanel() {
  const openFolds = new Set([...panel.querySelectorAll('details[open] > summary')].map((s) => s.textContent?.replace(/ ·.*$/, '')));
  const isOpen = (t: string, d = false) => (openFolds.size ? openFolds.has(t) : d);
  panel.replaceChildren();
  const r = recipe;
  const saved = savedList();

  panel.append(
    fold(
      'Presets and saved recipes',
      isOpen('Presets and saved recipes', true),
      el('div', { class: 'cs-chips' }, ...PRESETS.map((p) => el('button', { type: 'button', class: 'chip', onclick: () => void usePreset(p.id) }, p.label))),
      row('Recipe name', text(() => r.name, (v) => (r.name = v))),
      el(
        'div',
        { class: 'cs-btns' },
        el('button', { type: 'button', class: 'btn primary', onclick: saveRecipe }, 'Save recipe'),
        saved.length
          ? select(
              [{ value: '', label: 'Open a saved recipe…' }, ...saved.map((s, i) => ({ value: String(i), label: s.name }))],
              () => '',
              (v) => {
                if (v !== '') void openRecipe(saved[Number(v)]);
              },
            )
          : null,
        saved.some((s) => s.name === r.name) ? el('button', { type: 'button', class: 'btn', onclick: deleteRecipe }, 'Delete') : null,
      ),
      el('button', { type: 'button', class: 'btn', title: 'Same rounds, new busy pictures and new hiding places', onclick: () => change(() => (r.seed = 1 + Math.floor(Math.random() * 1e6)), true) }, '🎲 New hiding places (new seed)'),
    ),
    fold(
      'Rounds',
      isOpen('Rounds', true),
      el('p', { class: 'cs-note' }, 'Each round: the thing to find shows first, then the busy picture and the timer, then the camera zooms in on it. Open a round to change it.'),
      ...r.rounds.map((rd, i) => roundFold(rd, i, isOpen(`Round ${i + 1}`))),
      el('button', { type: 'button', class: 'btn primary', disabled: r.rounds.length >= 10, onclick: () => change(() => r.rounds.push(nextRound(r)), true) }, '+ Add a round (a bit harder)'),
    ),
    picturesFold(isOpen('My pictures')),
    boardFold(isOpen('Board')),
    fold(
      'Words',
      isOpen('Words'),
      row('Badge', text(() => r.badge, (v) => (r.badge = v))),
      row('Title', text(() => r.title, (v) => (r.title = v))),
      row('Line under it', text(() => r.subtitle, (v) => (r.subtitle = v))),
      el('p', { class: 'cs-note' }, 'Put *stars* around words for the accent colour, ^hats^ for the second accent.'),
      row('Your handle', text(() => r.handle, (v) => (r.handle = v), { placeholder: '@yourname' })),
      row('Start', text(() => r.texts.intro, (v) => (r.texts.intro = v))),
      el('p', { class: 'cs-note' }, '{n} becomes the number of rounds.'),
      row('Round word', text(() => r.texts.round, (v) => (r.texts.round = v))),
      row('Above the thing to find', text(() => r.texts.show, (v) => (r.texts.show = v))),
      row('Question', text(() => r.texts.find, (v) => (r.texts.find = v))),
      row('Question (more than one)', text(() => r.texts.findMany, (v) => (r.texts.findMany = v))),
      el('p', { class: 'cs-note' }, '{name} becomes the name of the thing to find, {n} how many are hidden.'),
      row('Last 3 seconds', text(() => r.texts.hurry, (v) => (r.texts.hurry = v))),
      row('Answer', text(() => r.texts.answer, (v) => (r.texts.answer = v))),
      row('Ending', text(() => r.texts.outro, (v) => (r.texts.outro = v))),
    ),
    fold(
      'Look',
      isOpen('Look'),
      row('Size of things', slider(() => r.itemSize, (v) => (r.itemSize = v), 0.6, 1.4, 0.05, (v) => `${Math.round(v * 100)}%`)),
      check('Things sway gently (harder)', () => r.wiggle, (v) => (r.wiggle = v)),
      check('"HURRY!" in the last 3 seconds', () => r.hurry, (v) => (r.hurry = v)),
      row('Zoom at the answer', slider(() => r.zoom, (v) => (r.zoom = v), 1.5, 4, 0.1, (v) => `${v.toFixed(1)}×`)),
    ),
    backgroundFold(isOpen('Background')),
    fold(
      'Text colours',
      isOpen('Text colours'),
      row('Text', color(() => r.colors.text, (v) => (r.colors.text = v))),
      row('Accent', color(() => r.colors.accent, (v) => (r.colors.accent = v))),
      row('Second accent', color(() => r.colors.accent2, (v) => (r.colors.accent2 = v))),
      row('Badge and timer end', color(() => r.colors.badge, (v) => (r.colors.badge = v))),
      row('Answer circle', color(() => r.colors.ring, (v) => (r.colors.ring = v))),
    ),
    fold(
      'Sound',
      isOpen('Sound'),
      check('Sound effects', () => r.sound.effects, (v) => (r.sound.effects = v)),
      row('Music', select(MUSIC.map((m) => ({ value: m.src, label: m.name })), () => r.sound.music, (v) => (r.sound.music = v))),
      row('Volume', slider(() => r.sound.volume, (v) => (r.sound.volume = v), 0, 1, 0.05, (v) => `${Math.round(v * 100)}%`)),
    ),
    fold('Recipe as JSON', isOpen('Recipe as JSON'), jsonBox()),
  );
}

function backgroundFold(open: boolean) {
  const b = recipe.background;
  const usePic = b.picture && !!bgPic.pic;
  const styles = el(
    'div',
    { class: 'cs-chips' },
    ...[{ id: '', name: 'Plain', colours: [b.top, b.bottom] as [string, string] }, ...BACKGROUNDS].map((st) =>
      el(
        'button',
        {
          type: 'button',
          class: `chip${!usePic && b.style === st.id ? ' on' : ''}`,
          onclick: () =>
            change(() => {
              b.style = st.id;
              b.picture = false;
              if (st.id) [b.top, b.bottom] = st.colours;
            }, true),
        },
        st.name,
      ),
    ),
  );
  const input = el('input', {
    type: 'file',
    accept,
    onchange: (e: Event) => {
      const f = (e.target as HTMLInputElement).files?.[0] ?? null;
      if (f) void setBackground(f);
    },
  });
  return fold(
    'Background',
    open,
    el('p', { class: 'cs-note' }, 'Pick a background from the studio library, or add your own picture or GIF.'),
    styles,
    row(usePic || !b.style ? 'Top colour' : 'Colour 1', color(() => b.top, (v) => (b.top = v))),
    row(usePic || !b.style ? 'Bottom colour' : 'Colour 2', color(() => b.bottom, (v) => (b.bottom = v))),
    !b.style && !usePic ? row('Glow', color(() => b.glow, (v) => (b.glow = v))) : null,
    el(
      'div',
      { class: 'cs-pic' },
      el('span', {}, 'Your picture or GIF'),
      el('button', { type: 'button', class: 'btn', onclick: () => input.click() }, bgPic.name ? 'Change' : 'Add PNG / GIF'),
      bgPic.name ? el('em', {}, bgPic.name) : null,
      bgPic.name ? el('button', { type: 'button', class: 'btn', onclick: () => void setBackground(null) }, 'Remove') : null,
      input,
    ),
    bgPic.pic ? check('Use my picture', () => b.picture, (v) => (b.picture = v), true) : null,
    usePic ? row('Darken picture', slider(() => b.dim, (v) => (b.dim = v), 0, 0.8, 0.05, (v) => `${Math.round(v * 100)}%`)) : null,
  );
}

function jsonBox() {
  const area = el('textarea', { rows: 12, spellcheck: false, value: JSON.stringify(plan.recipe, null, 2) });
  jsonArea = area;
  const note = el('p', { class: 'cs-note' }, 'One recipe = one Reel. Copy it to keep it, or paste a recipe and press Use.');
  return el(
    'div',
    {},
    note,
    area,
    el(
      'div',
      { class: 'cs-btns' },
      el('button', { type: 'button', class: 'btn', onclick: () => void navigator.clipboard?.writeText(JSON.stringify(plan.recipe, null, 2)).then(() => (note.textContent = 'Copied.')) }, 'Copy'),
      el(
        'button',
        {
          type: 'button',
          class: 'btn primary',
          onclick: () => {
            try {
              const next = normalizeRecipe(JSON.parse(area.value));
              change(() => (recipe = next), true);
            } catch {
              note.textContent = 'That is not a recipe (the JSON could not be read).';
            }
          },
        },
        'Use this recipe',
      ),
    ),
  );
}

async function usePreset(id: string) {
  recipe = presetRecipe(id);
  await loadSavedPictures();
  change(() => undefined, true);
}
async function openRecipe(r: HiddenRecipe) {
  recipe = normalizeRecipe(r);
  await loadSavedPictures();
  change(() => undefined, true);
}
function saveRecipe() {
  const list = savedList().filter((s) => s.name !== recipe.name);
  list.unshift(normalizeRecipe(recipe));
  localStorage.setItem(SAVED, JSON.stringify(list));
  void savePicturesNow();
  buildPanel();
}
function deleteRecipe() {
  localStorage.setItem(SAVED, JSON.stringify(savedList().filter((s) => s.name !== recipe.name)));
  buildPanel();
}

// ------------------------------------------------------------------ preview

const canvas = el('canvas', { class: 'cs-canvas', width: 540, height: 960 });
const ctx = canvas.getContext('2d')!;
const playBtn = el('button', { type: 'button', class: 'btn primary', onclick: () => togglePlay() }, 'Play');
const scrub = el('input', {
  type: 'range',
  min: 0,
  max: 1,
  step: 0.001,
  value: 0,
  oninput: (e: Event) => {
    time = Number((e.target as HTMLInputElement).value) * plan.duration;
    if (playing) void startPlay(time);
    draw();
  },
});
const timeLabel = el('span', { class: 'cs-time' });
const info = el('p', { class: 'cs-note' });

function fitCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.round(canvas.clientWidth * dpr) || 540;
  if (canvas.width !== w) {
    canvas.width = w;
    canvas.height = Math.round((w * H) / W);
  }
}

function draw() {
  fitCanvas();
  const k = canvas.width / W;
  ctx.setTransform(k, 0, 0, k, 0, 0);
  drawHiddenFrame(ctx, plan, time, pics());
  scrub.value = String(plan.duration ? time / plan.duration : 0);
  timeLabel.textContent = `${time.toFixed(1)} / ${plan.duration.toFixed(1)} s`;
}

/** Where each round's targets are, in words, for the list under the preview. */
function answerWords(p: Plan) {
  return p.rounds.map((rp) => {
    const th = rp.things[0];
    const name = rp.round.target.name || (th.kind === 'emoji' ? th.text : th.kind === 'shape' ? th.shape : `picture ${th.pic + 1}`);
    return `round ${rp.index + 1}: ${name} at ${rp.hidden.map((h) => h.where).join(', ')}`;
  });
}

function updateInfo() {
  info.textContent = `${plan.rounds.length} rounds, ${plan.duration.toFixed(1)} s long. Answers: ${answerWords(plan).join('; ')}.`;
}

async function startPlay(from: number) {
  playFrom = from >= plan.duration - 0.05 ? 0 : from;
  clock = null;
  clock = await player.play(soundPlan(plan), playFrom);
}
function togglePlay() {
  playing = !playing;
  playBtn.textContent = playing ? 'Pause' : 'Play';
  if (playing) {
    void startPlay(time);
    requestAnimationFrame(tick);
  } else player.stop();
}
function tick() {
  if (!playing) return;
  if (clock) {
    time = playFrom + clock();
    if (time >= plan.duration) {
      time = plan.duration;
      playing = false;
      playBtn.textContent = 'Play';
      player.stop();
    }
    draw();
  }
  requestAnimationFrame(tick);
}

// ------------------------------------------------------------------ export

const quality = el('select', {}, ...QUALITIES.map((q, i) => el('option', { value: q.id, selected: i === 0 }, q.label)));
const progress = el('progress', { max: 1, value: 0, hidden: true });
const exportNote = el('p', { class: 'cs-note' });
const exportBtn = el('button', { type: 'button', class: 'btn primary', onclick: () => void doExport() }, 'Export video');
const cancelBtn = el('button', { type: 'button', class: 'btn', hidden: true, onclick: () => exporting?.abort() }, 'Cancel');

const fileName = (s: string) => s.replace(/[^\p{L}\p{N}\- ]+/gu, '').trim().replace(/\s+/g, '-') || 'hidden-object';

async function doExport() {
  if (exporting) return;
  if (playing) togglePlay();
  const q = QUALITIES.find((x) => x.id === quality.value) ?? QUALITIES[0];
  const mp4 = await canExportMp4(q.w, q.h, q.fps, q.bitrate);
  const job = plan;
  const jobPics = pics();
  exporting = new AbortController();
  exportBtn.disabled = true;
  cancelBtn.hidden = false;
  progress.hidden = false;
  progress.value = 0;
  exportNote.textContent = 'Getting ready…';
  const k = q.w / W;
  try {
    await document.fonts.load(`900 40px ${FONT}`).catch(() => undefined);
    const res = await exportFrames(
      {
        width: q.w,
        height: q.h,
        fps: q.fps,
        duration: job.duration,
        bitrate: q.bitrate,
        container: mp4 ? 'mp4' : 'webm',
        drawFrame: (c, t) => {
          const x = c.getContext('2d')!;
          x.setTransform(k, 0, 0, k, 0, 0);
          drawHiddenFrame(x, job, t, jobPics);
        },
        sound: () => mixSound(soundPlan(job)),
      },
      (p: ExportProgress) => {
        progress.value = p.frames ? p.frame / p.frames : 0;
        exportNote.textContent = p.phase === 'sound' ? 'Mixing the sound…' : p.phase === 'finishing' ? 'Finishing the file…' : `Making frame ${p.frame} of ${p.frames}…`;
      },
      exporting.signal,
    );
    const name = `${fileName(recipe.title)}-${q.id}.${mp4 ? 'mp4' : 'webm'}`;
    const a = el('a', { href: URL.createObjectURL(res.blob), download: name });
    document.body.append(a);
    a.click();
    a.remove();
    exportNote.textContent = `Done: ${name} (${(res.blob.size / 1e6).toFixed(1)} MB).${res.audioWarning ? ' ' + res.audioWarning : ''}${mp4 ? '' : ' This browser cannot make MP4, so it is WebM.'}`;
  } catch (e) {
    exportNote.textContent = e instanceof ExportCancelled ? 'Export cancelled.' : `Export failed: ${e instanceof Error ? e.message : String(e)}`;
  } finally {
    exporting = null;
    exportBtn.disabled = false;
    cancelBtn.hidden = true;
    progress.hidden = true;
  }
}

// ------------------------------------------------------------------ page

const page = el(
  'div',
  { class: 'cs' },
  el(
    'header',
    { class: 'cs-top' },
    el('a', { class: 'btn', href: './index.html' }, '← Quiz studio'),
    el('a', { class: 'btn', href: './cup-shuffle.html' }, 'Cup Shuffle'),
    el('strong', {}, 'Hidden Object'),
    el('span', { class: 'cs-sub' }, 'Find-the-hidden-thing Reels, 9:16'),
  ),
  el(
    'main',
    { class: 'cs-main' },
    panel,
    el(
      'section',
      { class: 'cs-stage' },
      canvas,
      el('div', { class: 'cs-bar' }, playBtn, scrub, timeLabel),
      info,
      el('div', { class: 'cs-export' }, quality, exportBtn, cancelBtn, progress),
      exportNote,
    ),
  ),
);
document.getElementById('root')!.append(page);
window.addEventListener('resize', draw);
window.addEventListener('keydown', (e) => {
  const tag = (e.target as HTMLElement)?.tagName;
  if (e.code === 'Space' && tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
    e.preventDefault();
    togglePlay();
  }
});

buildPanel();
updateInfo();
draw();
void document.fonts?.ready.then(draw);
void loadSavedPictures().then(() => change(() => undefined, true));
