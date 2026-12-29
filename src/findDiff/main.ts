/**
 * The Find the Difference page: pick a preset, change the rounds, words,
 * colours and pictures, press Export. Its own page (find-the-difference.html),
 * so the quiz studio and the other Reel makers are untouched; it shares the
 * video export, the sounds, the backgrounds and Cup Shuffle's page styles.
 */
import { canExportMp4, ExportCancelled, exportFrames, type ExportProgress } from '@/services/video/videoExport';
import { BACKGROUNDS } from '@/quiz/look/backgrounds';
import { loadPic } from '@/cupShuffle/pictures';
import type { Pic } from '@/cupShuffle/draw';
import type { Plan as CupPlan } from '@/cupShuffle/plan';
import { mixSound, Player } from '@/cupShuffle/sound';
import { detailGrid } from './detail';
import { drawDiffFrame, FONT, type Pictures } from './draw';
import { H, LAYOUT as BOXES, makePlan, W, type Grid, type Plan } from './plan';
import { KIND_INFO, KINDS, LAYOUT_INFO, LAYOUTS, MAX_ITEMS, MAX_SCENES, nextRound, normalizeRecipe, PICTURE_KINDS, PRESETS, presetRecipe, SCENE_INFO, SCENES, THEME_INFO, THEMES, type DiffRecipe, type Layout, type Round, type SceneKind, type Theme } from './recipe';
import { readPicture, savePicture, type Slot } from './store';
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

const SAVED = 'find-the-difference-recipes';
const LAST = 'find-the-difference-last';

/** The sound mixer only reads the sound settings, the cues and the length, which this plan has too. */
const soundPlan = (p: Plan) => p as unknown as CupPlan;

// ------------------------------------------------------------------ state

function savedList(): DiffRecipe[] {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVED) ?? '[]') as unknown[];
    return Array.isArray(raw) ? raw.map(normalizeRecipe) : [];
  } catch {
    return [];
  }
}
function lastRecipe(): DiffRecipe {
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
  /** How busy each part is, for scene pictures (per layout). */
  detail?: Record<Layout, Grid>;
}
const empty = (): PicSlot => ({ pic: null, name: '', file: null });

let recipe = lastRecipe();
/** Your pictures: things for scenes, whole scene pictures (kept in their slot number) and the background. */
let itemPics: PicSlot[] = [];
let scenePics: PicSlot[] = Array.from({ length: MAX_SCENES }, empty);
let bgPic: PicSlot = empty();
const counts = () => ({ items: itemPics.filter((p) => p.pic).length, scenes: scenePics.map((p) => p.detail?.[recipe.layout] ?? null) });
function pics(): Pictures {
  const slots: Pictures['slots'] = {};
  itemPics.filter((p) => p.pic).forEach((p, i) => (slots[`item-${i}`] = p.pic));
  scenePics.forEach((p, i) => (slots[`scene-${i}`] = p.pic));
  return { slots, background: bgPic.pic };
}
let plan: Plan = makePlan(recipe, counts());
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
  plan = makePlan(normalizeRecipe(recipe), counts());
  time = Math.min(time, plan.duration);
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => localStorage.setItem(LAST, JSON.stringify(plan.recipe)), 300);
  if (playing) void startPlay(time);
  if (rebuild) buildPanel();
  else if (jsonArea && document.activeElement !== jsonArea) jsonArea.value = JSON.stringify(plan.recipe, null, 2);
  updateInfo();
  draw();
}

const makeCanvas = (w: number, h: number) => Object.assign(document.createElement('canvas'), { width: w, height: h });

async function toSlot(blob: Blob | null, name: string, scene = false): Promise<PicSlot> {
  if (!blob) return empty();
  try {
    const pic = await loadPic(blob);
    const slot: PicSlot = { pic, name, file: blob };
    if (scene) slot.detail = { stack: detailGrid(pic, BOXES.stack.a.w, BOXES.stack.a.h, makeCanvas), side: detailGrid(pic, BOXES.side.a.w, BOXES.side.a.h, makeCanvas) };
    return slot;
  } catch (e) {
    alert(e instanceof Error ? e.message : String(e));
    return empty();
  }
}

async function loadSavedPictures() {
  const list = await Promise.all(Array.from({ length: MAX_ITEMS }, async (_, i) => toSlot(await readPicture(recipe.name, `item-${i}`), 'saved picture')));
  itemPics = list.filter((p) => p.pic);
  scenePics = await Promise.all(Array.from({ length: MAX_SCENES }, async (_, i) => toSlot(await readPicture(recipe.name, `scene-${i}`), 'saved picture', true)));
  bgPic = await toSlot(await readPicture(recipe.name, 'background'), 'saved picture');
}

/** Writes every picture slot under this recipe's name (after pictures were added or removed, or on Save). */
async function savePicturesNow() {
  for (let i = 0; i < MAX_ITEMS; i++) await savePicture(recipe.name, `item-${i}` as Slot, itemPics[i]?.file ?? null);
  for (let i = 0; i < MAX_SCENES; i++) await savePicture(recipe.name, `scene-${i}` as Slot, scenePics[i]?.file ?? null);
  await savePicture(recipe.name, 'background', bgPic.file);
}

async function addItemPictures(files: File[]) {
  const room = MAX_ITEMS - itemPics.length;
  const slots = (await Promise.all(files.slice(0, room).map((f) => toSlot(f, f.name)))).filter((s) => s.pic);
  if (!slots.length) return;
  change(() => {
    itemPics = [...itemPics, ...slots];
    // Emoji rounds start using your pictures straight away if none do yet.
    if (!recipe.rounds.some((r) => r.myPictures)) for (const r of recipe.rounds) if (r.scene === 'emoji') r.myPictures = true;
  }, true);
  await savePicturesNow();
}
async function removeItemPicture(i: number) {
  change(() => itemPics.splice(i, 1), true);
  await savePicturesNow();
}
async function setScenePicture(i: number, file: File | null) {
  const s = await toSlot(file, file?.name ?? '', true);
  if (file && !s.pic) return;
  change(() => {
    scenePics[i] = s;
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

const accept = 'image/png,image/jpeg,image/webp,image/gif,image/svg+xml';

// ------------------------------------------------------------------ the panel

const panel = el('div', { class: 'cs-panel' });

function chips(list: { label: string; value: string }[], get: () => string, set: (v: string) => void) {
  return el('div', { class: 'cs-chips' }, ...list.map((o) => el('button', { type: 'button', class: `chip${get() === o.value ? ' on' : ''}`, onclick: () => change(() => set(o.value), true) }, o.label)));
}

function moveRound(i: number, to: number) {
  if (to < 0 || to >= recipe.rounds.length) return;
  change(() => {
    [recipe.rounds[i], recipe.rounds[to]] = [recipe.rounds[to], recipe.rounds[i]];
  }, true);
}

function kindsBox(rd: Round) {
  const allowed = rd.scene === 'picture' ? PICTURE_KINDS : KINDS;
  return el(
    'div',
    { class: 'cs-chips' },
    ...allowed.map((k) =>
      el(
        'label',
        { class: 'cs-check' },
        el('input', {
          type: 'checkbox',
          checked: rd.kinds.includes(k),
          onchange: (e: Event) =>
            change(() => {
              const on = (e.target as HTMLInputElement).checked;
              rd.kinds = on ? [...rd.kinds.filter((x) => x !== k), k] : rd.kinds.filter((x) => x !== k);
            }),
        }),
        KIND_INFO[k].label,
      ),
    ),
  );
}

function roundFold(rd: Round, i: number, open: boolean) {
  const n = recipe.rounds.length;
  const rp = plan.rounds[i];
  const what = rd.scene === 'emoji' ? THEME_INFO[rd.theme].name.toLowerCase() : SCENE_INFO[rd.scene].label.toLowerCase();
  const summary = `Round ${i + 1} · ${what} · ${rd.changes} changes · ${rd.seconds}s`;
  const hasPic = !!scenePics[rd.picture]?.pic;
  return fold(
    summary,
    open,
    row('Picture', select(SCENES.map((s) => ({ value: s, label: SCENE_INFO[s].label })), () => rd.scene, (v) => (rd.scene = v as SceneKind), true)),
    el('p', { class: 'cs-note' }, SCENE_INFO[rd.scene].about),
    rd.scene === 'emoji' ? chips(THEMES.map((t) => ({ label: THEME_INFO[t].name, value: t })), () => rd.theme, (v) => (rd.theme = v as Theme)) : null,
    rd.scene === 'emoji' ? row('My own emojis', text(() => rd.things, (v) => (rd.things = v), { placeholder: THEME_INFO[rd.theme].things })) : null,
    rd.scene === 'emoji' ? check('Use my pictures (things under My pictures)', () => rd.myPictures, (v) => (rd.myPictures = v)) : null,
    rd.scene !== 'picture' ? row('Things in the picture', slider(() => rd.items, (v) => (rd.items = v), 4, 24, 1)) : null,
    rd.scene === 'picture'
      ? row('Which picture', select(Array.from({ length: MAX_SCENES }, (_, k) => ({ value: String(k), label: `Picture ${k + 1}${scenePics[k]?.pic ? '' : ' (not added)'}` })), () => String(rd.picture), (v) => (rd.picture = Number(v)), true))
      : null,
    rd.scene === 'picture' && !hasPic ? el('p', { class: 'cs-note' }, 'Add this picture under My pictures. Until then the round shows an emoji scene.') : null,
    row('Changes', slider(() => rd.changes, (v) => (rd.changes = v), 1, 7, 1)),
    row('How hard to see', slider(() => rd.subtle, (v) => (rd.subtle = v), 1, 10, 1, (v) => (v <= 3 ? `${v} · clear` : v <= 6 ? `${v} · medium` : `${v} · tiny`))),
    el('p', { class: 'cs-note' }, 'Kinds of change (none ticked = all):'),
    kindsBox(rd),
    rp ? el('p', { class: 'cs-note' }, `This round: ${rp.changes.map((c) => c.label).join(', ')}.`) : null,
    row('Seconds to look', slider(() => rd.seconds, (v) => (rd.seconds = v), 3, 40, 1)),
    row('Round label', text(() => rd.label, (v) => (rd.label = v), { placeholder: 'EASY' })),
    el(
      'div',
      { class: 'cs-btns' },
      el('button', { type: 'button', class: 'btn', disabled: i === 0, onclick: () => moveRound(i, i - 1) }, '↑ Up'),
      el('button', { type: 'button', class: 'btn', disabled: i === n - 1, onclick: () => moveRound(i, i + 1) }, '↓ Down'),
      el('button', { type: 'button', class: 'btn', disabled: n >= 12, onclick: () => change(() => recipe.rounds.splice(i + 1, 0, JSON.parse(JSON.stringify(rd)) as Round), true) }, 'Copy'),
      el('button', { type: 'button', class: 'btn', disabled: n <= 1, onclick: () => change(() => recipe.rounds.splice(i, 1), true) }, 'Delete'),
    ),
  );
}

function filePicker(multiple: boolean, take: (files: File[]) => void) {
  return el('input', {
    type: 'file',
    accept,
    multiple,
    onchange: (e: Event) => {
      const files = [...((e.target as HTMLInputElement).files ?? [])];
      if (files.length) take(files);
    },
  });
}

function picturesFold(open: boolean) {
  const input = filePicker(true, (files) => void addItemPictures(files));
  return fold(
    'My pictures',
    open,
    el('p', { class: 'cs-note' }, `Whole pictures (up to ${MAX_SCENES}) for "My picture" rounds: the code makes the changed copy. GIFs use their first frame here.`),
    ...scenePics.map((p, i) => {
      const pick = filePicker(false, (f) => void setScenePicture(i, f[0]));
      return el(
        'div',
        { class: 'cs-pic' },
        el('span', {}, `Picture ${i + 1}`),
        el('button', { type: 'button', class: 'btn', onclick: () => pick.click() }, p.name ? 'Change' : 'Add picture'),
        p.name ? el('em', {}, p.name) : null,
        p.name ? el('button', { type: 'button', class: 'btn', onclick: () => void setScenePicture(i, null) }, 'Remove') : null,
        pick,
      );
    }),
    el('p', { class: 'cs-note' }, `Things (up to ${MAX_ITEMS}) for emoji scenes with "Use my pictures" on: PNG, JPG, WebP, SVG or GIF, best with a see-through background.`),
    ...itemPics.map((p, i) => el('div', { class: 'cs-pic' }, el('span', {}, `Thing ${i + 1}`), el('em', {}, p.name), el('button', { type: 'button', class: 'btn', onclick: () => void removeItemPicture(i) }, 'Remove'))),
    el('div', { class: 'cs-btns' }, el('button', { type: 'button', class: 'btn primary', disabled: itemPics.length >= MAX_ITEMS, onclick: () => input.click() }, '+ Add things'), input),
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
      el('button', { type: 'button', class: 'btn', title: 'Same rounds, new scenes and new changes', onclick: () => change(() => (r.seed = 1 + Math.floor(Math.random() * 1e6)), true) }, '🎲 New changes (new seed)'),
    ),
    fold(
      'Rounds',
      isOpen('Rounds', true),
      el('p', { class: 'cs-note' }, 'Each round: two pictures, the second with a few changes. The timer runs, then a circle appears on each change. Open a round to change it.'),
      row('Pictures', select(LAYOUTS.map((v) => ({ value: v, label: LAYOUT_INFO[v] })), () => r.layout, (v) => (r.layout = v as Layout))),
      ...r.rounds.map((rd, i) => roundFold(rd, i, isOpen(`Round ${i + 1}`))),
      el('button', { type: 'button', class: 'btn primary', disabled: r.rounds.length >= 12, onclick: () => change(() => r.rounds.push(nextRound(r)), true) }, '+ Add a round (a bit harder)'),
    ),
    picturesFold(isOpen('My pictures')),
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
      row('Question', text(() => r.texts.ask, (v) => (r.texts.ask = v))),
      row('Last 3 seconds', text(() => r.texts.hurry, (v) => (r.texts.hurry = v))),
      row('Count', text(() => r.texts.found, (v) => (r.texts.found = v))),
      el('p', { class: 'cs-note' }, '{n} becomes the number of changes, {k} how many are circled so far.'),
      row('All found', text(() => r.texts.answer, (v) => (r.texts.answer = v))),
      row('Ending', text(() => r.texts.outro, (v) => (r.texts.outro = v))),
    ),
    fold(
      'Look',
      isOpen('Look'),
      row('Frame colour', color(() => r.frame, (v) => (r.frame = v))),
      check('Circles on both pictures', () => r.circleBoth, (v) => (r.circleBoth = v)),
      check('Flick the changed picture back and forth at the end', () => r.blink, (v) => (r.blink = v)),
      check('"HURRY!" in the last 3 seconds', () => r.hurry, (v) => (r.hurry = v)),
    ),
    backgroundFold(isOpen('Background')),
    fold(
      'Text colours',
      isOpen('Text colours'),
      row('Text', color(() => r.colors.text, (v) => (r.colors.text = v))),
      row('Accent', color(() => r.colors.accent, (v) => (r.colors.accent = v))),
      row('Second accent', color(() => r.colors.accent2, (v) => (r.colors.accent2 = v))),
      row('Badge and timer end', color(() => r.colors.badge, (v) => (r.colors.badge = v))),
      row('Circles and count', color(() => r.colors.ring, (v) => (r.colors.ring = v))),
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
async function openRecipe(r: DiffRecipe) {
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
  drawDiffFrame(ctx, plan, time, pics());
  scrub.value = String(plan.duration ? time / plan.duration : 0);
  timeLabel.textContent = `${time.toFixed(1)} / ${plan.duration.toFixed(1)} s`;
}

function updateInfo() {
  const answers = plan.rounds.map((rp) => `round ${rp.index + 1}: ${rp.changes.map((c) => c.label).join(', ') || 'no changes'}`);
  const fallback = plan.rounds.filter((rp) => rp.round.scene === 'picture' && rp.scene !== 'picture').map((rp) => rp.index + 1);
  info.textContent = `${plan.rounds.length} rounds, ${plan.duration.toFixed(1)} s long. Changes: ${answers.join('; ')}.${fallback.length ? ` Round ${fallback.join(', ')} has no picture yet, so it shows an emoji scene (add one under My pictures).` : ''}`;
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

const fileName = (s: string) => s.replace(/[^\p{L}\p{N}\- ]+/gu, '').trim().replace(/\s+/g, '-') || 'find-the-difference';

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
          drawDiffFrame(x, job, t, jobPics);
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
    el('strong', {}, 'Find the Difference'),
    el('span', { class: 'cs-sub' }, 'Spot-the-changes Reels, 9:16'),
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
