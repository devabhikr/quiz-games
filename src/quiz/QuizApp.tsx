/**
 * Quiz Games: a timeline editor for long quiz videos.
 *
 * Top: the live preview. Bottom: the timeline of ready blocks (intro, game
 * rounds, ending). Left: the settings and content of the block you picked
 * (or the whole video's settings when no block is picked). How each block
 * looks and moves lives in its template file (src/quiz/templates/), so
 * nothing here needs keyframes.
 */
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { canExportMp4, ExportCancelled, exportFrames, type ExportProgress } from '@/services/video/videoExport';
import { voicesFor } from '@/services/story/piper';
import { blockPictures, hostsWithCopy, isMediaRef, DEFAULT_SHOULDER, HOST_VOICES, isRound, isShort, MASCOT_PARTS, MUSIC, newProject, pageOf, SPEAKERS, type Block, type MascotPart, type Overlay, type QuizLang, type QuizProject, type Speaker, type TemplateId, type VideoFormat } from './model';
import { blockAt, buildTimeline, overlayWindow, sceneAt, videosAt, type QuizTimeline } from './timeline';
import { drawFrame, type Assets } from './render';
import type { MediaEl } from './draw/kit';
import { mediaUrl } from './media';
import { exporting, keepPlaying, pauseAll, seekExact, showStill, whileExporting } from './editor/videoSync';
import type { Img } from './mascot';
import { builtinHosts } from './draw/hosts';
import { makeVoices, missingLines, mixQuiz, QuizPlayer } from './sound';
import { canStandIn, dueLines, hush, sayLine } from './standIn';
import { deleteQuiz, lastQuizId, listQuizzes, loadQuiz, saveQuiz } from './storage';
import { gamesIn, savedLabel, SHORT_QUESTIONS, shortFrom, startProject, startShort, type SavedQuiz } from './starters';
import { GamePicker } from './editor/GamePicker';
import { JsonDialog, MissingPicturesNote, PicturesFold } from './editor/JsonPanel';
import { questionCount, templateOf } from './templates';
import type { QuestionData } from './templates/gk4';
import { Timeline } from './editor/Timeline';
import { BlockPanel } from './editor/BlockPanel';
import { HostWhere, hostWhereSum } from './editor/HostPlaces';
import { StylePanel, type Scope } from './editor/StylePanel';
import { Fold, useFolds } from './editor/Fold';
import { AudioFold } from './editor/MediaPanels';
import { hitAt, type Hit } from './look/active';
import { loadFonts } from './look/fonts';
import { mergeLooks, type Look, type Role } from './look/types';
import { readyOf, SHORT_MAX, SHORT_QUALITIES, shortRounds } from './shorts';
import { clock, download, fileName, loadImage, makeCanvas, move, newId, readPicture, pickPicture } from './editor/util';

const PREVIEW_SCALE = 2 / 3; // 1280 × 720 (a Short: 720 × 1280)

/** Every font a video's looks use (so they are loaded before drawing). */
export function lookFonts(p: QuizProject): string[] {
  const out = new Set<string>();
  const add = (l: Look | undefined) => {
    if (!l) return;
    if (l.font) out.add(l.font);
    for (const e of Object.values(l.el ?? {})) if (e?.font) out.add(e.font);
  };
  add(p.look);
  p.blocks.forEach((b) => add(b.look));
  return [...out];
}

/** The project with one part of one block moved (while it is dragged on the preview). */
function withMoved(p: QuizProject, blockId: string, role: Role, dx: number, dy: number): QuizProject {
  return {
    ...p,
    blocks: p.blocks.map((b) => {
      if (b.id !== blockId) return b;
      const look = b.look ?? {};
      return { ...b, look: { ...look, el: { ...look.el, [role]: { ...look.el?.[role], dx: Math.round(dx), dy: Math.round(dy) } } } };
    }),
  };
}

/** Longest side of a picture in the preview (the preview is 1280 × 720). */
const PREVIEW_MAX = 1280;
/** Longest side of a host part in the preview. */
const PREVIEW_PART_MAX = 600;

/** A smaller copy of a big picture, so the preview stays quick. Small pictures are used as they are. */
function shrink(img: Img, max: number): Img {
  const big = Math.max(img.width, img.height);
  if (big <= max) return img;
  const k = max / big;
  const cv = makeCanvas(Math.round(img.width * k), Math.round(img.height * k));
  const c = cv.getContext('2d')!;
  c.imageSmoothingQuality = 'high';
  c.drawImage(img, 0, 0, cv.width, cv.height);
  return cv;
}

interface LoadedAssets {
  /** Light pictures for the preview. */
  preview: Assets;
  /** Full-size pictures and sharp hosts for an export at `height` lines (built when the export starts). */
  full: (height: number) => Assets;
}

/**
 * Every picture the video uses, loaded once, plus the hosts' parts. The preview
 * gets small copies (so the editor stays quick); an export gets the full pictures.
 */
function useAssets(p: QuizProject | null): LoadedAssets | null {
  const builtin = useMemo(() => builtinHosts(makeCanvas), []);
  const [assets, setAssets] = useState<LoadedAssets | null>(null);
  const cache = useRef(new Map<string, Img>());
  const small = useRef(new Map<string, Img>());
  const srcs = useMemo(() => {
    if (!p) return '';
    const set = new Set<string>();
    if (p.background) set.add(p.background);
    for (const b of p.blocks) blockPictures(b).forEach((x) => set.add(x));
    for (const s of SPEAKERS) Object.values(p.hosts[s.id].parts).forEach((x) => x && set.add(x));
    return [...set].join('\n');
  }, [p]);
  const parts = p ? JSON.stringify([p.hosts.zubo.parts, p.hosts.dinko.parts].map((x) => Object.keys(x).map((k) => `${k}:${(x[k as MascotPart] ?? '').length}`))) : '';
  useEffect(() => {
    if (!p) return;
    let alive = true;
    (async () => {
      const list = srcs ? srcs.split('\n') : [];
      await Promise.all(
        list.map(async (src) => {
          if (cache.current.has(src)) return;
          try {
            cache.current.set(src, await loadImage(src));
          } catch {
            /* skipped: shown as no picture */
          }
        }),
      );
      if (!alive) return;
      // Forget pictures that are no longer in the video, so memory doesn't grow.
      const keep = new Set(list);
      for (const m of [cache.current, small.current]) for (const k of [...m.keys()]) if (!keep.has(k)) m.delete(k);
      const own = SPEAKERS.flatMap((s) => Object.values(p.hosts[s.id].parts)).filter(Boolean) as string[];
      const smallOf = (src: string) => {
        let img = small.current.get(src);
        if (!img) {
          const big = cache.current.get(src);
          if (!big) return undefined;
          img = shrink(big, own.includes(src) ? PREVIEW_PART_MAX : PREVIEW_MAX);
          small.current.set(src, img);
        }
        return img;
      };
      const hostsWith = (base: Record<Speaker, Record<MascotPart, Img>>, pick: (src: string) => Img | undefined) => {
        const hosts = { zubo: { ...base.zubo }, dinko: { ...base.dinko } };
        for (const s of SPEAKERS)
          for (const [k, v] of Object.entries(p.hosts[s.id].parts)) {
            const img = v ? pick(v) : undefined;
            if (img) hosts[s.id][k as MascotPart] = img;
          }
        return hosts;
      };
      const images = new Map<string, Img>();
      for (const src of cache.current.keys()) {
        const img = smallOf(src);
        if (img) images.set(src, img);
      }
      const originals = new Map(cache.current);
      setAssets({
        preview: { images, hosts: hostsWith(builtin, smallOf), makeCanvas },
        full: (height) => ({
          images: originals,
          hosts: hostsWith(height > 1080 ? builtinHosts(makeCanvas, 3) : builtin, (src) => originals.get(src)),
          makeCanvas,
        }),
      });
    })();
    return () => {
      alive = false;
    };
  }, [srcs, parts, builtin, !!p]);
  return assets;
}

/** Your own files the video shows, loaded once (videos shared; pictures small for the preview). */
interface LoadedMedia {
  preview: Map<string, MediaEl>;
  full: Map<string, MediaEl>;
  /** Files that are not in this browser. */
  missing: Set<string>;
  /** Goes up when a video has a new frame to show. */
  version: number;
}

/** Which kind each picture or video file is shown as (sounds are only in the mix). */
function shownMedia(p: QuizProject): Map<string, 'video' | 'image'> {
  const out = new Map<string, 'video' | 'image'>();
  for (const b of p.blocks) {
    if (b.template === 'media' && isMediaRef(b.src)) out.set(b.src, b.kind);
    for (const o of b.overlays ?? []) if (isMediaRef(o.src)) out.set(o.src, o.kind);
  }
  return out;
}

function useMedia(p: QuizProject | null): LoadedMedia {
  const els = useRef(new Map<string, { kind: 'video' | 'image'; full: MediaEl; small: MediaEl }>());
  const [missing, setMissing] = useState<Set<string>>(() => new Set());
  const [version, setVersion] = useState(0);
  const want = useMemo(() => (p ? [...shownMedia(p)].map(([k, v]) => `${v}|${k}`).join('\n') : ''), [p]);
  const audio = useMemo(() => (p ? (p.audio ?? []).map((a) => a.src).join('\n') : ''), [p]);
  useEffect(() => {
    let alive = true;
    const bump = () => alive && !exporting() && setVersion((v) => v + 1);
    (async () => {
      const list = want ? want.split('\n').map((x) => x.split('|') as ['video' | 'image', string]) : [];
      const gone = new Set<string>();
      await Promise.all(
        list.map(async ([kind, ref]) => {
          if (els.current.get(ref)?.kind === kind) return;
          const url = await mediaUrl(ref);
          if (!url) {
            gone.add(ref);
            return;
          }
          try {
            if (kind === 'image') {
              const img = await loadImage(url);
              els.current.set(ref, { kind, full: { kind: 'image', img }, small: { kind: 'image', img: shrink(img, PREVIEW_MAX) } });
            } else {
              const video = document.createElement('video');
              video.muted = true;
              video.playsInline = true;
              video.preload = 'auto';
              video.crossOrigin = 'anonymous';
              video.addEventListener('loadeddata', bump);
              video.addEventListener('seeked', bump);
              video.src = url;
              const el: MediaEl = { kind: 'video', video };
              els.current.set(ref, { kind, full: el, small: el });
            }
          } catch {
            gone.add(ref);
          }
        }),
      );
      // Sounds of your own: only checked, so a missing one can be shown.
      await Promise.all((audio ? audio.split('\n') : []).map(async (ref) => (isMediaRef(ref) && !(await mediaUrl(ref)) ? gone.add(ref) : undefined)));
      if (!alive) return;
      const keep = new Set(list.map((x) => x[1]));
      for (const [k, v] of [...els.current]) {
        if (keep.has(k)) continue;
        if (v.full.kind === 'video') v.full.video.removeAttribute('src');
        els.current.delete(k);
      }
      setMissing(gone);
      bump();
    })();
    return () => {
      alive = false;
    };
  }, [want, audio]);
  return useMemo(() => {
    const preview = new Map<string, MediaEl>();
    const full = new Map<string, MediaEl>();
    for (const [k, v] of els.current) {
      preview.set(k, v.small);
      full.set(k, v.full);
    }
    return { preview, full, missing, version };
  }, [missing, version]);
}

type Update = (f: (p: QuizProject) => QuizProject) => void;

/** Making the hosts' voices: shared by Video settings and the preview's note. */
export interface VoiceMaker {
  busy: boolean;
  text: string;
  /** Lines with no voice yet, and all lines. */
  missing: number;
  total: number;
  /** Missing lines that are questions or answers in a round. */
  missingInRounds: number;
  /** Missing lines for each host. */
  missingBy: Record<Speaker, number>;
  start: () => void;
  stop: () => void;
}

function useVoiceMaker(p: QuizProject | null, tl: QuizTimeline | null, update: Update): VoiceMaker {
  const [state, setState] = useState({ busy: false, text: '' });
  const ctl = useRef<AbortController | null>(null);
  const live = useRef(p);
  live.current = p;
  const counts = useMemo(() => {
    if (!p || !tl) return { missing: 0, total: 0, missingInRounds: 0, missingBy: { zubo: 0, dinko: 0 } };
    const miss = missingLines(p, tl.lines);
    return {
      missing: miss.length,
      total: tl.lines.length,
      missingInRounds: miss.filter((l) => { const b = p.blocks[l.block]; return !!b && isRound(b); }).length,
      missingBy: { zubo: miss.filter((l) => l.who === 'zubo').length, dinko: miss.filter((l) => l.who === 'dinko').length },
    };
  }, [p, tl]);
  const start = useCallback(async () => {
    const cur = live.current;
    if (!cur) return;
    ctl.current = new AbortController();
    setState({ busy: true, text: 'Starting…' });
    try {
      const res = await makeVoices(
        cur,
        (_d, _t, text) => setState({ busy: true, text }),
        (lines) => update((q) => ({ ...q, voice: { ...q.voice, lines } })),
        ctl.current.signal,
      );
      const text = ctl.current.signal.aborted
        ? 'Stopped. Press again to make the rest.'
        : res.failed.length
          ? `${res.failed.length} line${res.failed.length === 1 ? '' : 's'} could not be made (${res.error}). Press again to try them.`
          : 'Voices ready.';
      setState({ busy: false, text });
    } catch (e) {
      setState({ busy: false, text: `The voice could not be made: ${e instanceof Error ? e.message : String(e)}` });
    }
  }, [update]);
  const stop = useCallback(() => ctl.current?.abort(), []);
  // One steady object, so the panels that show it don't redraw on every preview frame.
  return useMemo(() => ({ ...state, ...counts, start: () => void start(), stop }), [state, counts, start, stop]);
}

export function QuizApp() {
  const [p, setP] = useState<QuizProject | null>(null);
  const [saved, setSaved] = useState<SavedQuiz[]>([]);
  const [picker, setPicker] = useState(false);
  const [jsonOpen, setJsonOpen] = useState(false);
  const [note, setNote] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [time, setTime] = useState(0);
  const seekRef = useRef<(t: number) => void>(() => undefined);
  const [tab, setTab] = useState<'content' | 'style'>('content');
  const [role, setRole] = useState<Role>('question');
  const [scope, setScope] = useState<Scope>('block');

  // Open the last video (or start one with sample questions).
  useEffect(() => {
    (async () => {
      const id = lastQuizId();
      const last = id ? await loadQuiz(id).catch(() => null) : null;
      setP(last ?? newProject(newId()));
      setSaved(await listQuizzes().catch(() => []));
    })();
  }, []);

  // Autosave.
  useEffect(() => {
    if (!p) return;
    const t = setTimeout(() => {
      // Keep the list of saved videos up to date here: reading every saved video
      // back (with all its voices and pictures) after each save slowed the whole app.
      saveQuiz(p)
        .then(() => setSaved((list) => [{ id: p.id, title: p.title, updated: p.updated, games: gamesIn(p), format: isShort(p) ? 'short' : 'long' }, ...list.filter((x) => x.id !== p.id)]))
        .catch(() => setNote('Could not save in this browser (storage may be full).'));
    }, 600);
    return () => clearTimeout(t);
  }, [p]);

  const update: Update = useCallback((f) => setP((cur) => (cur ? { ...f(cur), updated: Date.now() } : cur)), []);
  const setBlock = useCallback((id: string, f: (b: Block) => Block) => update((q) => ({ ...q, blocks: q.blocks.map((b) => (b.id === id ? f(b) : b)) })), [update]);
  const moveBlock = useCallback((from: number, to: number) => update((q) => ({ ...q, blocks: move(q.blocks, from, to) })), [update]);
  const copyBlock = useCallback(
    (id: string) =>
      update((q) => {
        const i = q.blocks.findIndex((b) => b.id === id);
        if (i < 0) return q;
        const copy = JSON.parse(JSON.stringify(q.blocks[i])) as Block;
        copy.id = Math.random().toString(36).slice(2, 10);
        if (copy.template === 'gk4') copy.cards = copy.cards.map((c) => ({ ...c, id: Math.random().toString(36).slice(2, 10) }));
        else if (isRound(copy)) copy.cards = copy.cards.map((c) => ({ ...c, id: Math.random().toString(36).slice(2, 10) }));
        else if (copy.template === 'intro' || copy.template === 'outro') copy.lines = copy.lines.map((l) => ({ ...l, id: Math.random().toString(36).slice(2, 10) }));
        if (copy.overlays) copy.overlays = copy.overlays.map((o) => ({ ...o, id: Math.random().toString(36).slice(2, 10) }));
        const blocks = q.blocks.slice();
        blocks.splice(i + 1, 0, copy);
        setSelected(copy.id);
        return { ...q, blocks, hosts: hostsWithCopy(q.hosts, id, copy.id) };
      }),
    [update],
  );
  const deleteBlock = useCallback(
    (id: string) => {
      if (!confirm('Delete this block from the video?')) return;
      update((q) => ({ ...q, blocks: q.blocks.filter((b) => b.id !== id) }));
      setSelected(null);
    },
    [update],
  );
  const addBlock = useCallback(
    (template: TemplateId) =>
      update((q) => {
        const block = templateOf(template).create();
        const blocks = q.blocks.slice();
        const sel = blocks.findIndex((b) => b.id === selected);
        // After the picked block; with none picked, before the ending.
        let at = sel >= 0 ? sel + 1 : blocks.length;
        if (sel < 0 && template !== 'outro') {
          const end = blocks.findIndex((b) => b.template === 'outro');
          if (end >= 0) at = end;
        }
        if (template === 'intro' && sel < 0) at = 0;
        blocks.splice(at, 0, block);
        setSelected(block.id);
        return { ...q, blocks };
      }),
    [update, selected],
  );

  const setLook = useCallback(
    (sc: Scope, f: (l: Look) => Look) =>
      update((q) => {
        const id = selected;
        if (sc === 'video' || !id || !q.blocks.some((b) => b.id === id)) return { ...q, look: f(q.look ?? {}) };
        return { ...q, blocks: q.blocks.map((b) => (b.id === id ? { ...b, look: f(b.look ?? {}) } : b)) };
      }),
    [update, selected],
  );
  const copyToRounds = useCallback(
    () =>
      update((q) => {
        const from = q.blocks.find((b) => b.id === selected);
        if (!from) return q;
        return { ...q, blocks: q.blocks.map((b) => (b.template === from.template && b.id !== from.id ? { ...b, look: from.look ? structuredClone(from.look) : undefined } : b)) };
      }),
    [update, selected],
  );
  /** A tap on the preview: pick the block that is on and the part that was tapped, and show its style. */
  const pickPart = useCallback((blockId: string, r: Role) => {
    setSelected(blockId);
    setRole(r);
    setScope('block');
    setTab('style');
  }, []);
  /** A part was dragged on the preview: keep its new place in its block's look. */
  const movePart = useCallback(
    (blockId: string, r: Role, dx: number, dy: number) => update((q) => withMoved(q, blockId, r, dx, dy)),
    [update],
  );

  /** A question bar was stretched on the timeline: that card gets its own time to think. */
  const stretchCard = useCallback(
    (bi: number, cardId: string, seconds: number) =>
      update((q) => ({
        ...q,
        blocks: q.blocks.map((b, i) => {
          if (i !== bi || !isRound(b)) return b;
          return { ...b, cards: (b.cards as { id: string; time: number | null }[]).map((c) => (c.id === cardId ? { ...c, time: seconds } : c)) } as Block;
        }),
      })),
    [update],
  );

  /** An overlay was dragged or resized on the preview. */
  const moveOverlay = useCallback(
    (blockId: string, id: string, box: OverlayBox) => setBlock(blockId, (b) => ({ ...b, overlays: (b.overlays ?? []).map((o) => (o.id === id ? { ...o, ...box } : o)) })),
    [setBlock],
  );
  const pickOverlay = useCallback((blockId: string) => {
    setSelected(blockId);
    setTab('content');
  }, []);

  const loaded = useAssets(p);
  const media = useMedia(p);
  const assets = useMemo(
    () => (loaded ? { preview: { ...loaded.preview, media: media.preview }, full: (h: number) => ({ ...loaded.full(h), media: media.full }) } : null),
    [loaded, media],
  );
  const tl = useMemo(() => (p ? buildTimeline(p) : null), [p]);
  /** One of your own sounds was dragged along the sound row to time t. */
  const moveAudio = useCallback(
    (id: string, t: number) =>
      update((q) => {
        const spans = buildTimeline(q).spans;
        let bi = spans.findIndex((s) => t >= s.start && t < s.end);
        if (bi < 0) bi = t <= 0 ? 0 : spans.length - 1;
        if (bi < 0) return q;
        return { ...q, audio: (q.audio ?? []).map((a) => (a.id === id ? { ...a, block: q.blocks[bi].id, at: Math.max(0, Math.round((t - spans[bi].start) * 10) / 10), whole: false } : a)) };
      }),
    [update],
  );
  const voices = useVoiceMaker(p, tl, update);
  const seek = useCallback((t: number) => seekRef.current(t), []);
  const focusCard = useCallback(
    (cardId: string) => {
      if (!tl) return;
      const s = tl.scenes.find((x) => x.kind === 'question' && (x.data as QuestionData).card.id === cardId);
      if (s) seek(s.start + (s.data as QuestionData).times.think + 0.5);
    },
    [tl, seek],
  );
  if (!p || !tl) return <div className="qz-loading">Loading…</div>;

  const short = isShort(p);
  const format: VideoFormat = short ? 'short' : 'long';
  const savedHere = saved.filter((s) => (s.format ?? 'long') === format);
  /** Long videos and Shorts are kept apart: switching opens the latest of the other kind (or makes one). */
  const switchTo = async (to: 'long' | 'short') => {
    if (to === format) return;
    // Save the open video first: switching cancels the save that was waiting.
    const here = await saveQuiz(p).then(() => true, () => false);
    const list = here ? [{ id: p.id, title: p.title, updated: p.updated, games: gamesIn(p), format: format }, ...saved.filter((x) => x.id !== p.id)] : saved;
    setSaved(list);
    const latest = list.find((s) => (s.format ?? 'long') === to);
    let next = latest ? await loadQuiz(latest.id).catch(() => null) : null;
    if (!next && to === 'short') {
      const r = shortRounds(p)[0];
      next = r ? shortFrom(p, r.id, SHORT_QUESTIONS, newId()) : startShort(newId(), 'gk4', true);
    }
    next ??= startProject(newId(), 'gk4', true);
    setP(next);
    setSelected(null);
    seek(0);
  };
  const makeShort = (blockId: string, n: number) => {
    void saveQuiz(p).catch(() => undefined);
    setP(shortFrom(p, blockId, n, newId()));
    setSelected(null);
    seek(0);
  };

  const index = p.blocks.findIndex((b) => b.id === selected);
  const block = index >= 0 ? p.blocks[index] : null;
  const before = index >= 0 ? questionCount({ blocks: p.blocks.slice(0, index) }) : 0;

  return (
    <div className={`qz ed${short ? ' short' : ''}`}>
      <header className="qz-top">
        <span className="qz-brand">Quiz Games</span>
        <a className="btn" href="./cup-shuffle.html" title="Find-the-ball Reels maker">
          Cup Shuffle
        </a>
        <div className="seg qz-format" role="radiogroup" aria-label="Long videos or Shorts">
          <button type="button" role="radio" aria-checked={!short} className={short ? '' : 'on'} onClick={() => void switchTo('long')} data-testid="mode-long">
            Long video
          </button>
          <button type="button" role="radio" aria-checked={short} className={short ? 'on' : ''} onClick={() => void switchTo('short')} data-testid="mode-short">
            Shorts
          </button>
        </div>
        <input className="qz-title" aria-label="Video title" value={p.title} onChange={(e) => update((q) => ({ ...q, title: e.target.value }))} />
        <div className="qz-grow" />
        <a className="btn" href="./find-the-difference.html" title="Spot-the-changes Reels maker">
          Find the Difference
        </a>
        <button type="button" className={`btn${block ? '' : ' on'}`} onClick={() => setSelected(null)} data-testid="video-settings">
          Video settings
        </button>
        <select
          aria-label={short ? 'Open a saved Short' : 'Open a saved video'}
          value={p.id}
          onChange={async (e) => {
            const next = await loadQuiz(e.target.value);
            if (next) {
              setP(next);
              setSelected(null);
            }
          }}
        >
          {!savedHere.some((s) => s.id === p.id) && <option value={p.id}>{savedLabel({ title: p.title, games: gamesIn(p), updated: p.updated })}</option>}
          {savedHere.map((s) => (
            <option key={s.id} value={s.id}>
              {savedLabel(s)}
            </option>
          ))}
        </select>
        <button type="button" className="btn" onClick={() => setJsonOpen(true)} data-testid="json-open" title="Build a whole video from JSON, export it, or copy the master prompt">
          JSON
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => setPicker(true)}
          data-testid="new-video"
        >
          New
        </button>
        <button
          type="button"
          className="btn danger"
          onClick={async () => {
            if (!confirm(`Delete "${p.title}"? This cannot be undone.`)) return;
            await deleteQuiz(p.id).catch(() => undefined);
            const list = await listQuizzes().catch(() => []);
            setSaved(list);
            const same = list.find((s) => (s.format ?? 'long') === format);
            const next = same ? await loadQuiz(same.id) : null;
            setP(next ?? (short ? startShort(newId(), 'gk4', true) : newProject(newId())));
            setSelected(null);
          }}
        >
          Delete
        </button>
      </header>
      {picker && (
        <GamePicker
          short={short}
          onClose={() => setPicker(false)}
          onPick={(kind, sample) => {
            setPicker(false);
            setP(short ? startShort(newId(), kind, sample) : startProject(newId(), kind, sample));
            setSelected(null);
          }}
        />
      )}
      {jsonOpen && (
        <JsonDialog
          p={p}
          onClose={() => setJsonOpen(false)}
          onBuild={(next, msg) => {
            void saveQuiz(p).catch(() => undefined);
            setJsonOpen(false);
            setP(next);
            setSelected(null);
            setNote(msg);
            seek(0);
          }}
        />
      )}
      {note && (
        <div className="qz-note" onClick={() => setNote('')}>
          {note}
        </div>
      )}
      <div className="ed-main">
        <aside className="ed-side">
          <div className="ed-tabs" role="tablist">
            <button type="button" role="tab" aria-selected={tab === 'content'} className={tab === 'content' ? 'on' : ''} onClick={() => setTab('content')} data-testid="tab-content">
              {block ? 'Content' : 'Video settings'}
            </button>
            <button type="button" role="tab" aria-selected={tab === 'style'} className={tab === 'style' ? 'on' : ''} onClick={() => setTab('style')} data-testid="tab-style">
              Style
            </button>
          </div>
          {tab === 'style' ? (
            <StylePanel p={p} block={block} role={role} setRole={setRole} scope={scope} setScope={setScope} setLook={setLook} copyToRounds={copyToRounds} />
          ) : block ? (
            <BlockPanel p={p} update={update} block={block} index={index} before={before} span={tl.spans[index]} missing={media.missing} setBlock={setBlock} onMove={moveBlock} onCopy={copyBlock} onDelete={deleteBlock} onFocusCard={focusCard} />
          ) : (
            <VideoPanel p={p} tl={tl} update={update} voices={voices} missing={media.missing} />
          )}
        </aside>
        <section className="ed-stage">
          {assets ? (
            <Preview p={p} tl={tl} assets={assets.preview} time={time} setTime={setTime} seekRef={seekRef} voices={voices} outline={tab === 'style' && block ? { blockId: block.id, role } : null} onPick={pickPart} onMovePart={movePart} selectedId={selected} onPickOverlay={pickOverlay} onMoveOverlay={moveOverlay} />
          ) : (
            <div className="qz-loading">Loading pictures…</div>
          )}
          {assets && <ExportPanel p={p} tl={tl} full={assets.full} onMakeShort={makeShort} />}
        </section>
      </div>
      <Timeline p={p} tl={tl} time={time} selected={selected} onSelect={setSelected} onSeek={seek} onMove={moveBlock} onAdd={addBlock} onStretch={stretchCard} onMoveAudio={moveAudio} />
    </div>
  );
}

// ------------------------------------------------------------ video settings

type FoldBits = { open: boolean; onToggle: () => void };

const VideoPanel = memo(function VideoPanel({ p, tl, update, voices, missing }: { p: QuizProject; tl: QuizTimeline; update: Update; voices: VoiceMaker; missing: Set<string> }) {
  const folds = useFolds('video', 'look');
  return (
    <div className="bp" data-testid="video-panel">
      <div className="bp-head">
        <div>
          <b>Video settings</b>
          <small>For the whole video. Pick a block on the timeline to edit it.</small>
        </div>
      </div>
      <LookSection p={p} update={update} fold={folds.fold('look')} />
      <VoiceSection p={p} update={update} voices={voices} fold={folds.fold('voices')} />
      <AudioFold p={p} tl={tl} update={update} missing={missing} fold={folds.fold('audio')} />
      <HostsSection p={p} update={update} fold={folds.fold('hosts')} />
      <PicturesFold p={p} update={update} fold={folds.fold('pictures')} />
    </div>
  );
});

function LookSection({ p, update, fold }: { p: QuizProject; update: Update; fold: FoldBits }) {
  return (
    <Fold title="Look and music" {...fold}>
      <div className="qz-field">
        <span>Background</span>
        <div className="qz-row">
          <input type="color" value={p.colours[0]} aria-label="Background colour 1" onChange={(e) => update((q) => ({ ...q, colours: [e.target.value, q.colours[1]] }))} />
          <input type="color" value={p.colours[1]} aria-label="Background colour 2" onChange={(e) => update((q) => ({ ...q, colours: [q.colours[0], e.target.value] }))} />
          <button
            type="button"
            className="btn"
            onClick={async () => {
              const f = await pickPicture();
              if (f) {
                const src = await readPicture(f, 3840);
                update((q) => ({ ...q, background: src }));
              }
            }}
          >
            {p.background ? 'Change picture' : 'Use a picture'}
          </button>
          {p.background && (
            <button type="button" className="btn" onClick={() => update((q) => ({ ...q, background: null }))}>
              Colours only
            </button>
          )}
        </div>
      </div>
      <label className="qz-field">
        <span>Music (each block can turn it off)</span>
        <select value={p.music} onChange={(e) => update((q) => ({ ...q, music: e.target.value }))}>
          {MUSIC.map((m) => (
            <option key={m.src} value={m.src}>
              {m.name}
            </option>
          ))}
        </select>
      </label>
    </Fold>
  );
}

function VoiceSection({ p, update, voices, fold }: { p: QuizProject; update: Update; voices: VoiceMaker; fold: FoldBits }) {
  return (
    <Fold title="Voices" {...fold}>
      <div className="qz-row">
        <select
          aria-label="Language"
          value={p.voice.lang}
          onChange={(e) => {
            const lang = e.target.value as QuizLang;
            update((q) => ({ ...q, voice: { ...q.voice, lang, zubo: HOST_VOICES[lang].zubo, dinko: HOST_VOICES[lang].dinko } }));
          }}
        >
          <option value="en">English</option>
          <option value="hi">हिन्दी (Hindi)</option>
        </select>
      </div>
      {SPEAKERS.map((s) => (
        <label key={s.id} className="qz-field">
          <span>{s.name}’s voice</span>
          <select value={p.voice[s.id]} onChange={(e) => update((q) => ({ ...q, voice: { ...q.voice, [s.id]: e.target.value } }))}>
            {voicesFor(p.voice.lang).map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        </label>
      ))}
      <p className="qz-help">
        {voices.missing ? `${voices.missing} of ${voices.total} lines still need a voice. Until then the hosts only move their mouths for them.` : 'Every line has its voice.'} Voices are made on this computer, free. The first time, they download once and then work offline. Change a line (or a question) and only that line is made again.
      </p>
      <MakeVoicesButton voices={voices} />
    </Fold>
  );
}

/** What the preview's note says about lines that have no made voice yet. */
export function voiceNote(v: Pick<VoiceMaker, 'missing' | 'missingBy'>): string {
  const who = (['zubo', 'dinko'] as const)
    .filter((x) => v.missingBy[x])
    .map((x) => `${x === 'zubo' ? 'Zubo' : 'Dinko'} ${v.missingBy[x]}`)
    .join(', ');
  const n = v.missing === 1 ? '1 line has' : `${v.missing} lines have`;
  return `${n} no made voice yet (${who}). Until you make them, Play reads them with your device's own voice, and the exported video has no voice there. Press Make voices to make them.`;
}

function MakeVoicesButton({ voices }: { voices: VoiceMaker }) {
  return (
    <div className="qz-row">
      {!voices.busy ? (
        <button type="button" className="btn primary" disabled={!voices.missing} onClick={voices.start} data-testid="make-voices">
          Make voices ({voices.missing})
        </button>
      ) : (
        <button type="button" className="btn" onClick={voices.stop}>
          Stop
        </button>
      )}
      <span className="qz-muted">{voices.text}</span>
    </div>
  );
}

function HostsSection({ p, update, fold }: { p: QuizProject; update: Update; fold: FoldBits }) {
  const [who, setWho] = useState<Speaker>('zubo');
  const art = p.hosts[who];
  const shoulder = art.shoulder ?? DEFAULT_SHOULDER[who];
  const setArt = (f: (a: QuizProject['hosts'][Speaker]) => QuizProject['hosts'][Speaker]) => update((q) => ({ ...q, hosts: { ...q.hosts, [who]: f(q.hosts[who]) } }));
  return (
    <Fold title="Hosts" summary={p.hosts.on ? hostWhereSum(p) : "Off"} {...fold}>
      <div className="bp-toggles">
        <button type="button" className={`toggle${p.hosts.on ? ' on' : ''}`} role="switch" aria-checked={p.hosts.on} onClick={() => update((q) => ({ ...q, hosts: { ...q.hosts, on: !q.hosts.on } }))}>
          <span className="toggle-knob" />
          Show Zubo and Dinko
        </button>
      </div>
      {p.hosts.on && <HostWhere p={p} update={update} />}
      <div className="seg">
        {SPEAKERS.map((s) => (
          <button key={s.id} type="button" className={who === s.id ? 'on' : ''} onClick={() => setWho(s.id)}>
            {s.name}
          </button>
        ))}
      </div>
      <p className="qz-help">
        The hosts are simple stand-in drawings for now. To use your own art, save each part as a transparent PNG of the same size (for example 400 × 400). The mouth moves with the voice, the eyes blink and the arm turns at the shoulder. Parts you don’t add stay built-in.
      </p>
      <div className="qz-parts">
        {MASCOT_PARTS.map((m) => (
          <div key={m.id} className="qz-part" title={m.hint}>
            <div className="qz-part-pic">{art.parts[m.id] ? <img src={art.parts[m.id]} alt={m.name} /> : <span>built-in</span>}</div>
            <span>{m.name}</span>
            <div className="qz-row">
              <button
                type="button"
                className="btn"
                onClick={async () => {
                  const f = await pickPicture();
                  if (!f) return;
                  const src = await readPicture(f, 1200);
                  setArt((a) => ({ ...a, parts: { ...a.parts, [m.id]: src } }));
                }}
              >
                Pick
              </button>
              {art.parts[m.id] && (
                <button
                  type="button"
                  className="btn"
                  onClick={() =>
                    setArt((a) => {
                      const parts = { ...a.parts };
                      delete parts[m.id];
                      return { ...a, parts };
                    })
                  }
                >
                  Reset
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
      <div className="qz-row">
        <label className="qz-field">
          <span>Shoulder across: {Math.round(shoulder.x * 100)}%</span>
          <input type="range" min={0} max={1} step={0.01} value={shoulder.x} onChange={(e) => setArt((a) => ({ ...a, shoulder: { ...shoulder, x: Number(e.target.value) } }))} />
        </label>
        <label className="qz-field">
          <span>Shoulder down: {Math.round(shoulder.y * 100)}%</span>
          <input type="range" min={0} max={1} step={0.01} value={shoulder.y} onChange={(e) => setArt((a) => ({ ...a, shoulder: { ...shoulder, y: Number(e.target.value) } }))} />
        </label>
      </div>
    </Fold>
  );
}

// ------------------------------------------------------------------ preview

interface PreviewProps {
  p: QuizProject;
  tl: QuizTimeline;
  assets: Assets;
  time: number;
  setTime: (t: number) => void;
  /** Lets the timeline and the cards move the preview. */
  seekRef: React.MutableRefObject<(t: number) => void>;
  voices: VoiceMaker;
  /** The part to outline (while styling it). */
  outline: { blockId: string; role: Role } | null;
  /** A part was tapped. */
  onPick: (blockId: string, role: Role) => void;
  /** A part was dragged to a new place (page pixels from where the game puts it). */
  onMovePart: (blockId: string, role: Role, dx: number, dy: number) => void;
  /** The block whose overlays show their frame and corner handle. */
  selectedId: string | null;
  /** An overlay was tapped, or dragged or resized (its new box, page pixels). */
  onPickOverlay: (blockId: string) => void;
  onMoveOverlay: (blockId: string, id: string, box: OverlayBox) => void;
}

type OverlayBox = Pick<Overlay, 'x' | 'y' | 'w' | 'h'>;

/** An overlay being dragged (move) or resized from its corner (size). */
interface OverlayDrag {
  blockId: string;
  id: string;
  mode: 'move' | 'size';
  x0: number;
  y0: number;
  from: OverlayBox;
  box: OverlayBox;
  moved: boolean;
  pointer: number;
}

/** The corner handle of an overlay, page pixels. */
const HANDLE = 46;

/** The overlays showing at time t (the last one is on top). */
function overlaysOn(p: QuizProject, tl: QuizTimeline, t: number): { block: Block; o: Overlay }[] {
  if (!tl.scenes.length) return [];
  const bi = blockAt(tl, t);
  const b = p.blocks[bi];
  const span = tl.spans[bi];
  if (!b || !span) return [];
  return (b.overlays ?? []).filter((o) => {
    const w = overlayWindow(o, span.start, span.end);
    return !!w && t >= w.start && t < w.end;
  }).map((o) => ({ block: b, o }));
}

/** The project with one overlay in a new box (while it is dragged). */
function withOverlay(p: QuizProject, blockId: string, id: string, box: OverlayBox): QuizProject {
  return { ...p, blocks: p.blocks.map((b) => (b.id === blockId ? { ...b, overlays: (b.overlays ?? []).map((o) => (o.id === id ? { ...o, ...box } : o)) } : b)) };
}

interface Drag {
  blockId: string;
  role: Role;
  /** Where it was, and where the pointer went down (canvas pixels). */
  dx0: number;
  dy0: number;
  x0: number;
  y0: number;
  dx: number;
  dy: number;
  moved: boolean;
  pointer: number;
}

function Preview({ p, tl, assets, time, setTime, seekRef, voices, outline, onPick, onMovePart, selectedId, onPickOverlay, onMoveOverlay }: PreviewProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [playing, setPlaying] = useState(false);
  /** Set when the browser kept the sound off on the last Play. */
  const [muted, setMuted] = useState(false);
  const player = useRef(new QuizPlayer());
  // Phones only allow sound after a tap: wake it on the first tap anywhere on the page.
  useEffect(() => {
    const wake = () => player.current.unlock();
    window.addEventListener('pointerdown', wake, { once: true });
    window.addEventListener('keydown', wake, { once: true });
    return () => {
      window.removeEventListener('pointerdown', wake);
      window.removeEventListener('keydown', wake);
    };
  }, []);
  const scratch = useRef<[HTMLCanvasElement, HTMLCanvasElement] | null>(null);
  const live = useRef({ p, tl, assets, outline, selectedId });
  live.current = { p, tl, assets, outline, selectedId };
  const hits = useRef<Hit[]>([]);
  const drag = useRef<Drag | null>(null);
  const ovDrag = useRef<OverlayDrag | null>(null);
  // A Short's page is tall (1080 × 1920), a long video's wide.
  const page = pageOf(p);
  const pw = Math.round(page.w * PREVIEW_SCALE);
  const ph = Math.round(page.h * PREVIEW_SCALE);
  const paint = useCallback(
    (t: number, still = false) => {
      const c = canvas.current?.getContext('2d');
      if (!c) return;
      if (!scratch.current || scratch.current[0].width !== pw || scratch.current[0].height !== ph) scratch.current = [makeCanvas(pw, ph), makeCanvas(pw, ph)];
      const { tl, assets, outline } = live.current;
      const d = drag.current;
      const od = ovDrag.current;
      let p = d?.moved ? withMoved(live.current.p, d.blockId, d.role, d.dx, d.dy) : live.current.p;
      if (od?.moved) p = withOverlay(p, od.blockId, od.id, od.box);
      if (still) showStill(assets.media, videosAt(p, tl, t));
      else keepPlaying(assets.media, videosAt(p, tl, t));
      // Where each part was drawn is kept only for a still picture (to find taps); playing skips it.
      const found: Hit[] | undefined = still ? [] : undefined;
      drawFrame(c, p, tl, assets, t, PREVIEW_SCALE, () => scratch.current!, found);
      if (found) hits.current = found;
      // Dashed outline around the part being styled.
      if (still && outline && tl.scenes.length && p.blocks[blockAt(tl, t)]?.id === outline.blockId) {
        c.save();
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.setLineDash([8, 6]);
        c.lineWidth = 2;
        c.strokeStyle = '#ffffff';
        c.shadowColor = 'rgba(0,0,0,0.8)';
        c.shadowBlur = 3;
        for (const h of found ?? []) if (h.role === outline.role) c.strokeRect(h.x - 4, h.y - 4, h.w + 8, h.h + 8);
        c.restore();
      }
      // The picked block's overlays: a frame and a corner to resize from.
      if (still)
        for (const { block, o } of overlaysOn(p, tl, t)) {
          if (block.id !== live.current.selectedId) continue;
          const k = PREVIEW_SCALE;
          c.save();
          c.setTransform(1, 0, 0, 1, 0, 0);
          c.setLineDash([8, 6]);
          c.lineWidth = 2;
          c.strokeStyle = '#ffd23f';
          c.strokeRect(o.x * k, o.y * k, o.w * k, o.h * k);
          c.setLineDash([]);
          c.fillStyle = '#ffd23f';
          c.fillRect((o.x + o.w - HANDLE / 2) * k, (o.y + o.h - HANDLE / 2) * k, (HANDLE / 2) * k, (HANDLE / 2) * k);
          c.restore();
        }
    },
    [pw, ph],
  );
  useEffect(() => {
    if (!playing) paint(Math.min(time, tl.duration), true);
  }, [p, tl, assets, time, playing, paint, outline, selectedId]);
  // Fonts picked in a look load in the background: draw again when they arrive.
  const fontIds = lookFonts(p).join(',');
  useEffect(() => {
    let alive = true;
    void loadFonts(fontIds ? fontIds.split(',') : []).then(() => {
      if (alive && !playing) paint(Math.min(live.current.tl.duration, time), true);
    });
    return () => {
      alive = false;
    };
  }, [fontIds]);

  /** Canvas pixels under the pointer. */
  const at = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * e.currentTarget.width) / r.width, y: ((e.clientY - r.top) * e.currentTarget.height) / r.height };
  };
  const down = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (playing || !tl.scenes.length) return;
    const { x, y } = at(e);
    // Your own pictures and videos are on top: they are found first.
    const px = x / PREVIEW_SCALE;
    const py = y / PREVIEW_SCALE;
    const on = overlaysOn(p, tl, time);
    for (let i = on.length - 1; i >= 0; i--) {
      const { block, o } = on[i];
      if (px < o.x || px > o.x + o.w || py < o.y || py > o.y + o.h) continue;
      const corner = px > o.x + o.w - HANDLE && py > o.y + o.h - HANDLE;
      onPickOverlay(block.id);
      const box = { x: o.x, y: o.y, w: o.w, h: o.h };
      ovDrag.current = { blockId: block.id, id: o.id, mode: corner ? 'size' : 'move', x0: px, y0: py, from: box, box, moved: false, pointer: e.pointerId };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    const bi = blockAt(tl, time);
    const b = p.blocks[bi];
    if (!b) return;
    const hit = hitAt(hits.current, x, y);
    const role: Role = hit?.role ?? 'background';
    onPick(b.id, role);
    if (role === 'background') return;
    const st = mergeLooks(p.look, b.look).el?.[role] ?? {};
    drag.current = { blockId: b.id, role, dx0: st.dx ?? 0, dy0: st.dy ?? 0, x0: x, y0: y, dx: st.dx ?? 0, dy: st.dy ?? 0, moved: false, pointer: e.pointerId };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const moveP = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const od = ovDrag.current;
    if (od && od.pointer === e.pointerId) {
      const { x, y } = at(e);
      const dx = x / PREVIEW_SCALE - od.x0;
      const dy = y / PREVIEW_SCALE - od.y0;
      if (!od.moved && Math.hypot(dx, dy) < 8) return;
      od.moved = true;
      const f = od.from;
      if (od.mode === 'move') od.box = { ...f, x: Math.round(f.x + dx), y: Math.round(f.y + dy) };
      else {
        // Resized from the corner, keeping its shape.
        const w = Math.max(80, Math.min(page.w * 1.5, f.w + Math.max(dx, (dy * f.w) / f.h)));
        od.box = { ...f, w: Math.round(w), h: Math.round((w * f.h) / f.w) };
      }
      paint(Math.min(time, tl.duration), true);
      return;
    }
    const d = drag.current;
    if (!d || d.pointer !== e.pointerId) return;
    const { x, y } = at(e);
    if (!d.moved && Math.hypot(x - d.x0, y - d.y0) < 5) return;
    d.moved = true;
    d.dx = d.dx0 + (x - d.x0) / PREVIEW_SCALE;
    d.dy = d.dy0 + (y - d.y0) / PREVIEW_SCALE;
    paint(Math.min(time, tl.duration), true);
  };
  const up = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const od = ovDrag.current;
    if (od && od.pointer === e.pointerId) {
      ovDrag.current = null;
      if (od.moved) onMoveOverlay(od.blockId, od.id, od.box);
      return;
    }
    const d = drag.current;
    if (!d || d.pointer !== e.pointerId) return;
    drag.current = null;
    if (d.moved) onMovePart(d.blockId, d.role, d.dx, d.dy);
  };

  const run = useRef(0);
  const stop = useCallback(() => {
    run.current++;
    player.current.stop();
    hush();
    pauseAll(live.current.assets.media);
    setPlaying(false);
  }, []);
  useEffect(() => () => player.current.stop(), []);
  seekRef.current = (t: number) => {
    stop();
    setTime(Math.max(0, Math.min(t, live.current.tl.duration)));
  };

  const play = useCallback(async () => {
    const id = ++run.current;
    const from = time >= tl.duration - 0.05 ? 0 : time;
    setPlaying(true);
    const { now, heard } = await player.current.play(tl.sounds, from, tl.duration);
    setMuted(!heard);
    // Lines with no made voice yet are read by the device's own voice (preview only).
    const lang = live.current.p.voice?.lang === 'hi' ? 'hi' : 'en';
    let said = from - 0.02;
    const step = () => {
      if (id !== run.current) return;
      const t = from + now();
      if (t >= live.current.tl.duration) {
        setTime(live.current.tl.duration);
        stop();
        return;
      }
      if (canStandIn()) for (const line of dueLines(live.current.tl.talk, said, t)) sayLine(line, lang);
      said = t;
      paint(t);
      setTime(t);
      requestAnimationFrame(step);
    };
    if (id === run.current) requestAnimationFrame(step);
    else player.current.stop();
  }, [time, tl, paint, stop, setTime]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || (e.target as HTMLElement).closest('input, textarea, select, button, [contenteditable]')) return;
      e.preventDefault();
      if (playing) stop();
      else void play();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [playing, play, stop]);

  const i = sceneAt(tl, time);
  const s = tl.scenes[i];
  const label = s ? templateOf(s.template).sceneLabel(s) : '';
  return (
    <div className="qz-preview">
      <canvas ref={canvas} width={pw} height={ph} data-testid="quiz-canvas" className="qz-tappable" onPointerDown={down} onPointerMove={moveP} onPointerUp={up} onPointerCancel={up} title="Tap a part to change its style. Drag it to move it." />
      <div className="qz-row qz-controls">
        <button type="button" className="btn primary" data-testid="quiz-play" onClick={() => (playing ? stop() : void play())}>
          {playing ? 'Pause' : 'Play'}
        </button>
        <input
          type="range"
          className="qz-grow"
          min={0}
          max={tl.duration}
          step={0.01}
          value={Math.min(time, tl.duration)}
          aria-label="Time"
          data-testid="quiz-time"
          onChange={(e) => {
            stop();
            setTime(Number(e.target.value));
          }}
        />
        <span className="qz-muted">{label}</span>
      </div>
      {muted && playing && (
        <div className="ed-voice-note" data-testid="sound-off">
          <span>The browser kept the sound off. Check the phone isn&apos;t on silent, then press Pause and Play again.</span>
        </div>
      )}
      {(voices.missing > 0 || voices.busy) && (
        <div className="ed-voice-note" data-testid="voice-note">
          <span>{voices.busy ? 'Making the voices… Each line is heard as soon as it is made.' : voiceNote(voices)}</span>
          <MakeVoicesButton voices={voices} />
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------- export

/** Export sizes, best first. 4K at 60 fps is the default; the others are for devices that can't make it. */
export const QUALITIES = [
  { id: '2160p60', label: '4K, 60 fps', height: 2160, fps: 60, bitrate: 40_000_000 },
  { id: '1080p60', label: '1080p, 60 fps', height: 1080, fps: 60, bitrate: 12_000_000 },
  { id: '1080p30', label: '1080p, 30 fps', height: 1080, fps: 30, bitrate: 8_000_000 },
  { id: '720p30', label: '720p, 30 fps', height: 720, fps: 30, bitrate: 5_000_000 },
] as const;
type Quality = { id: string; label: string; width: number; height: number; fps: number; bitrate: number };
/** The sizes for a video's shape: wide for a long video, tall for a Short (4K 60 fps first). */
const qualitiesOf = (p: QuizProject): readonly Quality[] =>
  isShort(p) ? SHORT_QUALITIES : QUALITIES.map((q) => ({ ...q, width: Math.round((16 / 9) * q.height) }));

const ExportPanel = memo(function ExportPanel({ p, tl, full, onMakeShort }: { p: QuizProject; tl: QuizTimeline; full: (height: number) => Assets; onMakeShort: (blockId: string, n: number) => void }) {
  return (
    <div className="qz-export">
      <MissingPicturesNote p={p} />
      <VideoExport key={isShort(p) ? 'short' : 'long'} p={p} tl={tl} full={full} />
      {!isShort(p) && <MakeShort p={p} onMake={onMakeShort} />}
    </div>
  );
});

/** Makes a Short from one round of this video: it opens in the Shorts editor. */
function MakeShort({ p, onMake }: { p: QuizProject; onMake: (blockId: string, n: number) => void }) {
  const rounds = shortRounds(p);
  const [roundId, setRoundId] = useState(rounds[0]?.id ?? '');
  const round = rounds.find((b) => b.id === roundId) ?? rounds[0];
  const most = round ? readyOf(round).length : 0;
  const [n, setN] = useState(SHORT_QUESTIONS);
  if (!round) return null;
  const count = Math.max(1, Math.min(n, most));
  return (
    <div className="qz-row ex-short" data-testid="make-short">
      <b>Short</b>
      <label>
        From{' '}
        <select value={round.id} onChange={(e) => setRoundId(e.target.value)} aria-label="Round for the Short">
          {rounds.map((b) => (
            <option key={b.id} value={b.id}>
              {templateOf(b.template).name} · {b.difficulty}
            </option>
          ))}
        </select>
      </label>
      <label>
        Questions{' '}
        <select value={count} onChange={(e) => setN(Number(e.target.value))} aria-label="Questions in the Short">
          {Array.from({ length: most }, (_, i) => i + 1).map((k) => (
            <option key={k} value={k}>
              {k}
            </option>
          ))}
        </select>
      </label>
      <div className="qz-grow" />
      <button type="button" className="btn" data-testid="make-short-go" onClick={() => onMake(round.id, count)}>
        Make a Short
      </button>
    </div>
  );
}

function VideoExport({ p, tl, full }: { p: QuizProject; tl: QuizTimeline; full: (height: number) => Assets }) {
  const short = isShort(p);
  const list = qualitiesOf(p);
  const [qid, setQid] = useState<string>(list[0].id);
  /** Which sizes this device can make as MP4 (null while checking). */
  const [mp4Ok, setMp4Ok] = useState<Record<string, boolean> | null>(null);
  const [prog, setProg] = useState<ExportProgress | null>(null);
  const [msg, setMsg] = useState('');
  const ctl = useRef<AbortController | null>(null);
  const q = list.find((x) => x.id === qid) ?? list[0];
  const { width, height } = q;
  useEffect(() => {
    let alive = true;
    (async () => {
      const ok: Record<string, boolean> = {};
      for (const x of list) ok[x.id] = await canExportMp4(x.width, x.height, x.fps, x.bitrate).catch(() => false);
      if (!alive) return;
      setMp4Ok(ok);
      // 4K 60 fps is the default; step down only when this device can't make it.
      const best = list.find((x) => ok[x.id]);
      if (!ok[list[0].id] && best) {
        setQid(best.id);
        setMsg(`This device can't make a 4K 60 fps MP4, so export is set to ${best.label}.`);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);
  const mp4 = mp4Ok ? mp4Ok[q.id] : null;
  const go = async () => {
    ctl.current = new AbortController();
    setMsg('');
    // Every frame is drawn at the full export size (not stretched), so text and shapes stay sharp at 4K.
    const scale = height / pageOf(p).h;
    const scratch: [HTMLCanvasElement, HTMLCanvasElement] = [makeCanvas(width, height), makeCanvas(width, height)];
    // Full-size pictures and sharp hosts only for the export; they are let go when it ends.
    const assets = full(height);
    const began = Date.now();
    try {
      // Fonts picked in the looks must be loaded, or the video falls back to another font.
      await loadFonts(lookFonts(p), 8000);
      const res = await whileExporting(() => exportFrames(
        {
          width,
          height,
          fps: q.fps,
          duration: tl.duration,
          bitrate: q.bitrate,
          container: mp4 ? 'mp4' : 'webm',
          sound: tl.sounds.length ? () => mixQuiz(tl.sounds, tl.duration) : undefined,
          drawFrame: async (c, t) => {
            // Your own videos go to their exact frame first.
            await seekExact(assets.media, videosAt(p, tl, t));
            drawFrame(c.getContext('2d')!, p, tl, assets, t, scale, () => scratch);
          },
        },
        setProg,
        ctl.current?.signal,
      ));
      download(res.blob, `${fileName(p.title)}${short ? '-short' : ''}-${res.height}p${q.fps}.${mp4 ? 'mp4' : 'webm'}`);
      setMsg(`Saved: ${res.width} × ${res.height}, ${q.fps} fps, ${clock(tl.duration)}${res.audio ? '' : ', no sound'}. It took ${clock((Date.now() - began) / 1000)}.${res.audioWarning ? ` ${res.audioWarning}` : ''}`);
    } catch (e) {
      const text = e instanceof Error ? e.message : String(e);
      setMsg(
        e instanceof ExportCancelled
          ? 'Export cancelled.'
          : q.width > 1920 || q.height > 1920
            ? `The 4K export failed on this device (${text}). Pick ${short ? '1080 × 1920' : '1080p'}, 60 fps and try again.`
            : `Export failed: ${text}`,
      );
    } finally {
      setProg(null);
    }
  };
  const pct = prog ? Math.round((prog.frame / Math.max(1, prog.frames)) * 100) : 0;
  return (
    <>
      <div className="qz-row">
        <b>Export</b>
        <select aria-label="Quality" value={q.id} onChange={(e) => setQid(e.target.value)} data-testid="quiz-quality">
          {list.map((x) => (
            <option key={x.id} value={x.id}>
              {x.label}
              {mp4Ok && !mp4Ok[x.id] ? ' (not on this device)' : ''}
            </option>
          ))}
        </select>
        <span className="qz-muted">{mp4 === null ? 'Checking…' : mp4 ? 'MP4' : 'WebM (this browser cannot make this MP4)'}</span>
        <div className="qz-grow" />
        {prog ? (
          <button type="button" className="btn" onClick={() => ctl.current?.abort()}>
            Cancel
          </button>
        ) : (
          <button type="button" className="btn primary" data-testid="quiz-export" disabled={!p.blocks.length || mp4 === null} onClick={() => void go()}>
            Export {clock(tl.duration)} {short ? 'Short' : 'video'}
          </button>
        )}
      </div>
      {short && tl.duration > SHORT_MAX && (
        <p className="qz-warn ed-export-note" data-testid="short-length">
          This Short is {clock(tl.duration)}, over 1 minute. Take a question out or make the timer shorter, or YouTube shows it as a normal video.
        </p>
      )}
      {(q.width > 1920 || q.height > 1920) && !prog && <p className="qz-muted ed-export-note">4K at 60 fps takes a while: every frame is drawn at full size. Keep this tab open and in front until it finishes.</p>}
      {prog && (
        <div className="qz-progress">
          <div style={{ width: `${pct}%` }} />
          <span>{prog.phase === 'sound' ? 'Mixing the sound…' : prog.phase === 'finishing' ? 'Finishing…' : `Making frames: ${pct}% (${prog.frame} of ${prog.frames})`}</span>
        </div>
      )}
      {msg && (
        <p className="qz-muted" data-testid="quiz-export-msg">
          {msg}
        </p>
      )}
    </>
  );
}
