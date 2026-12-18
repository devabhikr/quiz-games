/**
 * The Cup Shuffle page: pick a preset, change the words, colours and
 * pictures, press Export. Its own page (cup-shuffle.html), so the quiz
 * editor is untouched; it shares only the video export and the sounds.
 */
import { canExportMp4, ExportCancelled, exportFrames, type ExportProgress } from '@/services/video/videoExport';
import { drawCupFrame, FONT, type Pictures } from './draw';
import { H, makePlan, W, type Plan } from './plan';
import { CUP_SHAPES, ITEM_SHAPES, MOVE_INFO, MOVES, normalizeRecipe, presetRecipe, PRESETS, type CupRecipe, type MoveName } from './recipe';
import { loadPic, readPicture, savePicture, SLOTS, type Slot } from './pictures';
import { mixSound, Player } from './sound';
import { BACKGROUNDS } from '@/quiz/look/backgrounds';
import './cupShuffle.css';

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

const SAVED = 'cup-shuffle-recipes';
const LAST = 'cup-shuffle-last';
const SHAPE_NAMES: Record<string, string> = { cup: 'Cup', box: 'Gift box', hat: 'Top hat', dome: 'Food dome', chest: 'Treasure chest', picture: 'My picture', ball: 'Ball', coin: 'Coin', star: 'Star', gem: 'Gem', heart: 'Heart' };
const SLOT_NAMES: Record<Slot, string> = { cup: 'Cup picture', target1: 'Hidden thing 1 picture', target2: 'Hidden thing 2 picture', background: 'Your picture or GIF' };

// ------------------------------------------------------------------ state

function savedList(): CupRecipe[] {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVED) ?? '[]') as unknown[];
    return Array.isArray(raw) ? raw.map(normalizeRecipe) : [];
  } catch {
    return [];
  }
}
function lastRecipe(): CupRecipe {
  try {
    const raw = localStorage.getItem(LAST);
    if (raw) return normalizeRecipe(JSON.parse(raw));
  } catch {
    /* start fresh */
  }
  return presetRecipe('hard');
}

let recipe = lastRecipe();
let plan: Plan = makePlan(recipe);
const pics: Pictures = {};
const picNames: Partial<Record<Slot, string>> = {};
/** The files behind the pictures, kept as they are (so a GIF stays animated when saved). */
const picFiles: Partial<Record<Slot, Blob>> = {};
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
function slider(get: () => number, set: (v: number) => void, min: number, max: number, step: number, show = (v: number) => String(v)) {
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
  plan = makePlan(normalizeRecipe(recipe));
  time = Math.min(time, plan.duration);
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => localStorage.setItem(LAST, JSON.stringify(plan.recipe)), 300);
  if (playing) void startPlay(time);
  if (rebuild) buildPanel();
  else if (jsonArea && document.activeElement !== jsonArea) jsonArea.value = JSON.stringify(plan.recipe, null, 2);
  updateInfo();
  draw();
}

async function loadSlot(slot: Slot, blob: Blob | null, name?: string) {
  if (!blob) {
    pics[slot] = null;
    delete picNames[slot];
    delete picFiles[slot];
    return;
  }
  try {
    pics[slot] = await loadPic(blob);
    picNames[slot] = name ?? 'saved picture';
    picFiles[slot] = blob;
  } catch (e) {
    alert(e instanceof Error ? e.message : String(e));
  }
}

async function loadSavedPictures() {
  await Promise.all(SLOTS.map(async (s) => loadSlot(s, await readPicture(recipe.name, s))));
}

async function setPicture(slot: Slot, file: File | null) {
  await loadSlot(slot, file, file?.name);
  await savePicture(recipe.name, slot, file);
  change(() => {
    if (!file) return;
    // Picking a picture switches that part to "My picture".
    if (slot === 'cup') recipe.cup.shape = 'picture';
    if (slot === 'target1') recipe.targets[0].shape = 'picture';
    if (slot === 'target2' && recipe.targets[1]) recipe.targets[1].shape = 'picture';
    if (slot === 'background') recipe.background.picture = true;
  }, true);
}

function pictureSlot(slot: Slot) {
  const input = el('input', {
    type: 'file',
    accept: 'image/png,image/jpeg,image/webp,image/gif,image/svg+xml',
    onchange: (e: Event) => {
      const f = (e.target as HTMLInputElement).files?.[0] ?? null;
      if (f) void setPicture(slot, f);
    },
  });
  const name = picNames[slot];
  return el(
    'div',
    { class: 'cs-pic' },
    el('span', {}, SLOT_NAMES[slot]),
    el('button', { type: 'button', class: 'btn', onclick: () => input.click() }, name ? 'Change' : 'Add PNG / GIF'),
    name ? el('em', {}, name) : null,
    name ? el('button', { type: 'button', class: 'btn', onclick: () => void setPicture(slot, null) }, 'Remove') : null,
    input,
  );
}

// ------------------------------------------------------------------ the panel

const panel = el('div', { class: 'cs-panel' });

function movesEditor() {
  const box = el('div', { class: 'cs-moves' });
  const random = recipe.mix === 'random';
  box.append(
    el('p', { class: 'cs-note' }, random ? 'Random mix: tap moves to use only those (none picked = all moves).' : 'Your list: tap a move to add it at the end, tap × to take it out.'),
  );
  const lib = el('div', { class: 'cs-chips' });
  for (const m of MOVES) {
    const on = random && recipe.moves.includes(m);
    lib.append(
      el(
        'button',
        {
          type: 'button',
          class: `chip${on ? ' on' : ''}`,
          title: MOVE_INFO[m].about,
          onclick: () =>
            change(() => {
              if (!random) recipe.moves.push(m);
              else recipe.moves = on ? recipe.moves.filter((x) => x !== m) : [...recipe.moves, m];
            }, true),
        },
        MOVE_INFO[m].label,
      ),
    );
  }
  box.append(lib);
  if (!random) {
    const list = el('ol', { class: 'cs-list' });
    recipe.moves.forEach((m: MoveName, i) =>
      list.append(
        el(
          'li',
          {},
          MOVE_INFO[m].label,
          el('button', { type: 'button', class: 'x', title: 'Take out', onclick: () => change(() => recipe.moves.splice(i, 1), true) }, '×'),
        ),
      ),
    );
    box.append(list, el('button', { type: 'button', class: 'btn', onclick: () => change(() => (recipe.moves = []), true) }, 'Clear list'));
  } else box.append(row('How many moves', slider(() => recipe.moveCount, (v) => (recipe.moveCount = v), 3, 40, 1)));
  return box;
}

function buildPanel() {
  const openFolds = new Set([...panel.querySelectorAll('details[open] > summary')].map((s) => s.textContent));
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
      el('button', { type: 'button', class: 'btn', title: 'Same settings, a new random shuffle', onclick: () => change(() => (r.seed = 1 + Math.floor(Math.random() * 1e6)), true) }, '🎲 New shuffle (new seed)'),
    ),
    fold(
      'Words',
      isOpen('Words'),
      row('Badge', text(() => r.badge, (v) => (r.badge = v))),
      row('Title', text(() => r.title, (v) => (r.title = v))),
      row('Line under it', text(() => r.subtitle, (v) => (r.subtitle = v))),
      el('p', { class: 'cs-note' }, 'Put *stars* around words for the accent colour, ^hats^ for the second accent.'),
      row('Your handle', text(() => r.handle, (v) => (r.handle = v), { placeholder: '@yourname' })),
      row('While shuffling', text(() => r.texts.focus, (v) => (r.texts.focus = v))),
      row('Speed-up word', text(() => r.texts.turbo, (v) => (r.texts.turbo = v))),
      row('Guess time', text(() => r.texts.guess, (v) => (r.texts.guess = v))),
      row('Answer', text(() => r.texts.answer, (v) => (r.texts.answer = v))),
      row('Ending', text(() => r.texts.outro, (v) => (r.texts.outro = v))),
    ),
    fold(
      'Cups',
      isOpen('Cups', true),
      row('How many', slider(() => r.cups, (v) => (r.cups = v), 2, 30, 1)),
      row('In a row', select([{ value: '0', label: 'Auto' }, ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ value: String(n), label: String(n) }))], () => String(r.columns), (v) => (r.columns = Number(v)))),
      row('Shape', select(CUP_SHAPES.map((s) => ({ value: s, label: SHAPE_NAMES[s] })), () => r.cup.shape, (v) => (r.cup.shape = v as CupRecipe['cup']['shape']), true)),
      row('Colour', color(() => r.cup.color, (v) => (r.cup.color = v))),
      row('Size', slider(() => r.cup.size, (v) => (r.cup.size = v), 0.6, 1.4, 0.05, (v) => `${Math.round(v * 100)}%`)),
      pictureSlot('cup'),
    ),
    backgroundFold(isOpen('Background', true)),
    fold(
      'Hidden thing',
      isOpen('Hidden thing'),
      check('Two hidden things', () => r.targets.length > 1, (v) => (r.targets = v ? [r.targets[0], r.targets[1] ?? { shape: 'ball', color: r.colors.accent2 }] : [r.targets[0]]), true),
      ...r.targets.flatMap((tg, i) => [
        el('h4', {}, r.targets.length > 1 ? `Thing ${i + 1}` : 'Thing'),
        row('Shape', select(ITEM_SHAPES.map((s) => ({ value: s, label: SHAPE_NAMES[s] })), () => tg.shape, (v) => (tg.shape = v as typeof tg.shape), true)),
        row('Colour', color(() => tg.color, (v) => (tg.color = v))),
        pictureSlot(i ? 'target2' : 'target1'),
      ]),
    ),
    fold(
      'Shuffle',
      isOpen('Shuffle', true),
      row('Speed', slider(() => r.speed, (v) => (r.speed = v), 0.5, 3, 0.05, (v) => `${v.toFixed(2)}×`)),
      row(
        'Moves',
        select(
          [
            { value: 'list', label: 'My list, in order' },
            { value: 'random', label: 'Random mix' },
          ],
          () => r.mix,
          (v) => (r.mix = v as CupRecipe['mix']),
          true,
        ),
      ),
      movesEditor(),
      row('Blackouts', slider(() => r.twists.blackouts, (v) => (r.twists.blackouts = v), 0, 6, 1)),
      row('Fake lifts', slider(() => r.twists.fakeLifts, (v) => (r.twists.fakeLifts = v), 0, 6, 1)),
      check('Speed up after every move', () => r.twists.rampUp, (v) => (r.twists.rampUp = v), true),
      r.twists.rampUp ? row('Last move is', slider(() => r.twists.rampTo, (v) => (r.twists.rampTo = v), 1.2, 4, 0.1, (v) => `${v.toFixed(1)}× faster`)) : null,
      check('Big speed-up at the end ("SPEED UP!")', () => r.twists.speedUpEnd, (v) => (r.twists.speedUpEnd = v)),
      check('3, 2, 1 before the shuffle', () => r.twists.countdown, (v) => (r.twists.countdown = v)),
      check('Numbers on the cups while guessing', () => r.twists.numbers, (v) => (r.twists.numbers = v)),
      row('Seconds to guess', slider(() => r.guessSeconds, (v) => (r.guessSeconds = v), 1, 15, 1)),
    ),
    fold(
      'Text colours',
      isOpen('Text colours'),
      row('Text', color(() => r.colors.text, (v) => (r.colors.text = v))),
      row('Accent', color(() => r.colors.accent, (v) => (r.colors.accent = v))),
      row('Second accent', color(() => r.colors.accent2, (v) => (r.colors.accent2 = v))),
      row('Badge', color(() => r.colors.badge, (v) => (r.colors.badge = v))),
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
  const usePic = b.picture && !!pics.background;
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
  return fold(
    'Background',
    open,
    el('p', { class: 'cs-note' }, 'Pick a background from the studio library, or add your own picture or GIF.'),
    styles,
    row(usePic || !b.style ? 'Top colour' : 'Colour 1', color(() => b.top, (v) => (b.top = v))),
    row(usePic || !b.style ? 'Bottom colour' : 'Colour 2', color(() => b.bottom, (v) => (b.bottom = v))),
    !b.style || usePic ? row('Glow behind cups', color(() => b.glow, (v) => (b.glow = v))) : null,
    pictureSlot('background'),
    pics.background ? check('Use my picture', () => b.picture, (v) => (b.picture = v), true) : null,
    usePic ? row('Darken picture', slider(() => b.dim, (v) => (b.dim = v), 0, 0.8, 0.05, (v) => `${Math.round(v * 100)}%`)) : null,
  );
}

function jsonBox() {
  const area = el('textarea', { rows: 12, spellcheck: false, value: JSON.stringify(plan.recipe, null, 2) });
  jsonArea = area;
  const note = el('p', { class: 'cs-note' }, 'One recipe = one video. Copy it to keep it, or paste a recipe and press Use.');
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
  const next = presetRecipe(id);
  recipe = next;
  await loadSavedPictures();
  change(() => undefined, true);
}
async function openRecipe(r: CupRecipe) {
  recipe = normalizeRecipe(r);
  await loadSavedPictures();
  change(() => undefined, true);
}
function saveRecipe() {
  const list = savedList().filter((s) => s.name !== recipe.name);
  list.unshift(normalizeRecipe(recipe));
  localStorage.setItem(SAVED, JSON.stringify(list));
  // The pictures in use are saved under this recipe's name.
  for (const s of SLOTS) void savePicture(recipe.name, s, picFiles[s] ?? null);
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
  drawCupFrame(ctx, plan, time, pics);
  scrub.value = String(plan.duration ? time / plan.duration : 0);
  timeLabel.textContent = `${time.toFixed(1)} / ${plan.duration.toFixed(1)} s`;
}

function updateInfo() {
  const names = plan.steps.map((s) => MOVE_INFO[s.name].label);
  info.textContent = `${plan.recipe.cups} cups, ${plan.steps.length} moves, ${plan.duration.toFixed(1)} s long. Moves: ${names.join(', ')}.`;
}

async function startPlay(from: number) {
  playFrom = from >= plan.duration - 0.05 ? 0 : from;
  clock = null;
  clock = await player.play(plan, playFrom);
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

const fileName = (s: string) => s.replace(/[^\p{L}\p{N}\- ]+/gu, '').trim().replace(/\s+/g, '-') || 'cup-shuffle';

async function doExport() {
  if (exporting) return;
  if (playing) togglePlay();
  const q = QUALITIES.find((x) => x.id === quality.value) ?? QUALITIES[0];
  const mp4 = await canExportMp4(q.w, q.h, q.fps, q.bitrate);
  const job = plan;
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
          drawCupFrame(x, job, t, pics);
        },
        sound: () => mixSound(job),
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
  el('header', { class: 'cs-top' }, el('a', { class: 'btn', href: './index.html' }, '← Quiz studio'), el('strong', {}, 'Cup Shuffle'), el('span', { class: 'cs-sub' }, 'Find-the-ball Reels, 9:16')),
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
void loadSavedPictures().then(() => {
  buildPanel();
  draw();
});
