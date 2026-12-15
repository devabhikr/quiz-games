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
import { blockPictures, DEFAULT_SHOULDER, HOST_VOICES, isRound, MASCOT_PARTS, MUSIC, newProject, SPEAKERS, type Block, type MascotPart, type QuizLang, type QuizProject, type Speaker, type TemplateId } from './model';
import { buildTimeline, sceneAt, type QuizTimeline } from './timeline';
import { drawFrame, H, W, type Assets } from './render';
import type { Img } from './mascot';
import { builtinHosts } from './draw/hosts';
import { makeVoices, missingLines, mixQuiz, QuizPlayer } from './sound';
import { deleteQuiz, lastQuizId, listQuizzes, loadQuiz, saveQuiz } from './storage';
import { gamesIn, savedLabel, startProject, type SavedQuiz } from './starters';
import { GamePicker } from './editor/GamePicker';
import { questionCount, templateOf } from './templates';
import type { QuestionData } from './templates/gk4';
import { Timeline } from './editor/Timeline';
import { BlockPanel } from './editor/BlockPanel';
import { clock, download, fileName, loadImage, makeCanvas, move, newId, readPicture, pickPicture } from './editor/util';

const PREVIEW_SCALE = 2 / 3; // 1280 × 720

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
          hosts: hostsWith(height > H ? builtinHosts(makeCanvas, 3) : builtin, (src) => originals.get(src)),
          makeCanvas,
        }),
      });
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [srcs, parts, builtin, !!p]);
  return assets;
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
  start: () => void;
  stop: () => void;
}

function useVoiceMaker(p: QuizProject | null, tl: QuizTimeline | null, update: Update): VoiceMaker {
  const [state, setState] = useState({ busy: false, text: '' });
  const ctl = useRef<AbortController | null>(null);
  const live = useRef(p);
  live.current = p;
  const counts = useMemo(() => {
    if (!p || !tl) return { missing: 0, total: 0, missingInRounds: 0 };
    const miss = missingLines(p, tl.lines);
    return { missing: miss.length, total: tl.lines.length, missingInRounds: miss.filter((l) => { const b = p.blocks[l.block]; return !!b && isRound(b); }).length };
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
  const [note, setNote] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [time, setTime] = useState(0);
  const seekRef = useRef<(t: number) => void>(() => undefined);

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
        .then(() => setSaved((list) => [{ id: p.id, title: p.title, updated: p.updated, games: gamesIn(p) }, ...list.filter((x) => x.id !== p.id)]))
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
        else copy.lines = copy.lines.map((l) => ({ ...l, id: Math.random().toString(36).slice(2, 10) }));
        const blocks = q.blocks.slice();
        blocks.splice(i + 1, 0, copy);
        setSelected(copy.id);
        return { ...q, blocks };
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

  const assets = useAssets(p);
  const tl = useMemo(() => (p ? buildTimeline(p) : null), [p]);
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

  const index = p.blocks.findIndex((b) => b.id === selected);
  const block = index >= 0 ? p.blocks[index] : null;
  const before = index >= 0 ? questionCount({ blocks: p.blocks.slice(0, index) }) : 0;

  return (
    <div className="qz ed">
      <header className="qz-top">
        <span className="qz-brand">Quiz Games</span>
        <input className="qz-title" aria-label="Video title" value={p.title} onChange={(e) => update((q) => ({ ...q, title: e.target.value }))} />
        <div className="qz-grow" />
        <button type="button" className={`btn${block ? '' : ' on'}`} onClick={() => setSelected(null)} data-testid="video-settings">
          Video settings
        </button>
        <select
          aria-label="Open a saved video"
          value={p.id}
          onChange={async (e) => {
            const next = await loadQuiz(e.target.value);
            if (next) {
              setP(next);
              setSelected(null);
            }
          }}
        >
          {!saved.some((s) => s.id === p.id) && <option value={p.id}>{savedLabel({ title: p.title, games: gamesIn(p), updated: p.updated })}</option>}
          {saved.map((s) => (
            <option key={s.id} value={s.id}>
              {savedLabel(s)}
            </option>
          ))}
        </select>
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
            const next = list[0] ? await loadQuiz(list[0].id) : null;
            setP(next ?? newProject(newId()));
            setSelected(null);
          }}
        >
          Delete
        </button>
      </header>
      {picker && (
        <GamePicker
          onClose={() => setPicker(false)}
          onPick={(kind, sample) => {
            setPicker(false);
            setP(startProject(newId(), kind, sample));
            setSelected(null);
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
          {block ? (
            <BlockPanel p={p} block={block} index={index} before={before} setBlock={setBlock} onMove={moveBlock} onCopy={copyBlock} onDelete={deleteBlock} onFocusCard={focusCard} />
          ) : (
            <VideoPanel p={p} update={update} voices={voices} />
          )}
        </aside>
        <section className="ed-stage">
          {assets ? <Preview p={p} tl={tl} assets={assets.preview} time={time} setTime={setTime} seekRef={seekRef} voices={voices} /> : <div className="qz-loading">Loading pictures…</div>}
          {assets && <ExportPanel p={p} tl={tl} full={assets.full} />}
        </section>
      </div>
      <Timeline p={p} tl={tl} time={time} selected={selected} onSelect={setSelected} onSeek={seek} onMove={moveBlock} onAdd={addBlock} />
    </div>
  );
}

// ------------------------------------------------------------ video settings

const VideoPanel = memo(function VideoPanel({ p, update, voices }: { p: QuizProject; update: Update; voices: VoiceMaker }) {
  return (
    <div className="bp" data-testid="video-panel">
      <div className="bp-head">
        <div>
          <b>Video settings</b>
          <small>For the whole video. Pick a block on the timeline to edit it.</small>
        </div>
      </div>
      <LookSection p={p} update={update} />
      <VoiceSection p={p} update={update} voices={voices} />
      <HostsSection p={p} update={update} />
    </div>
  );
});

function LookSection({ p, update }: { p: QuizProject; update: Update }) {
  return (
    <section>
      <h3>Look and music</h3>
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
    </section>
  );
}

function VoiceSection({ p, update, voices }: { p: QuizProject; update: Update; voices: VoiceMaker }) {
  return (
    <section>
      <h3>Voices</h3>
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
    </section>
  );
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

function HostsSection({ p, update }: { p: QuizProject; update: Update }) {
  const [who, setWho] = useState<Speaker>('zubo');
  const art = p.hosts[who];
  const shoulder = art.shoulder ?? DEFAULT_SHOULDER[who];
  const setArt = (f: (a: QuizProject['hosts'][Speaker]) => QuizProject['hosts'][Speaker]) => update((q) => ({ ...q, hosts: { ...q.hosts, [who]: f(q.hosts[who]) } }));
  return (
    <section>
      <h3>Hosts</h3>
      <div className="bp-toggles">
        <button type="button" className={`toggle${p.hosts.on ? ' on' : ''}`} role="switch" aria-checked={p.hosts.on} onClick={() => update((q) => ({ ...q, hosts: { ...q.hosts, on: !q.hosts.on } }))}>
          <span className="toggle-knob" />
          Show Zubo and Dinko
        </button>
      </div>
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
    </section>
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
}

function Preview({ p, tl, assets, time, setTime, seekRef, voices }: PreviewProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [playing, setPlaying] = useState(false);
  const player = useRef(new QuizPlayer());
  const scratch = useRef<[HTMLCanvasElement, HTMLCanvasElement] | null>(null);
  const live = useRef({ p, tl, assets });
  live.current = { p, tl, assets };
  const pw = Math.round(W * PREVIEW_SCALE);
  const ph = Math.round(H * PREVIEW_SCALE);
  const paint = useCallback(
    (t: number) => {
      const c = canvas.current?.getContext('2d');
      if (!c) return;
      scratch.current ??= [makeCanvas(pw, ph), makeCanvas(pw, ph)];
      const { p, tl, assets } = live.current;
      drawFrame(c, p, tl, assets, t, PREVIEW_SCALE, () => scratch.current!);
    },
    [pw, ph],
  );
  useEffect(() => {
    if (!playing) paint(Math.min(time, tl.duration));
  }, [p, tl, assets, time, playing, paint]);

  const run = useRef(0);
  const stop = useCallback(() => {
    run.current++;
    player.current.stop();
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
    const { ctx, startedAt } = await player.current.play(tl.sounds, from, tl.duration);
    const step = () => {
      if (id !== run.current) return;
      const t = Math.max(from, from + (ctx.currentTime - startedAt));
      if (t >= live.current.tl.duration) {
        setTime(live.current.tl.duration);
        stop();
        return;
      }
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
      <canvas ref={canvas} width={pw} height={ph} data-testid="quiz-canvas" />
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
      {(voices.missing > 0 || voices.busy) && (
        <div className="ed-voice-note" data-testid="voice-note">
          <span>
            {voices.busy
              ? 'Making the voices… Each line is heard as soon as it is made.'
              : voices.missingInRounds
                ? `${voices.missingInRounds} question and answer lines have no voice yet, so Zubo only moves his mouth there. Make the voices to hear him ask.`
                : `${voices.missing} lines have no voice yet, so the hosts only move their mouths there.`}
          </span>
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
type Quality = (typeof QUALITIES)[number];
const sizeOf = (q: Quality) => ({ width: Math.round((W / H) * q.height), height: q.height });

const ExportPanel = memo(function ExportPanel({ p, tl, full }: { p: QuizProject; tl: QuizTimeline; full: (height: number) => Assets }) {
  const [qid, setQid] = useState<Quality['id']>('2160p60');
  /** Which sizes this device can make as MP4 (null while checking). */
  const [mp4Ok, setMp4Ok] = useState<Record<string, boolean> | null>(null);
  const [prog, setProg] = useState<ExportProgress | null>(null);
  const [msg, setMsg] = useState('');
  const ctl = useRef<AbortController | null>(null);
  const q = QUALITIES.find((x) => x.id === qid)!;
  const { width, height } = sizeOf(q);
  useEffect(() => {
    let alive = true;
    (async () => {
      const ok: Record<string, boolean> = {};
      for (const x of QUALITIES) {
        const s = sizeOf(x);
        ok[x.id] = await canExportMp4(s.width, s.height, x.fps, x.bitrate).catch(() => false);
      }
      if (!alive) return;
      setMp4Ok(ok);
      // 4K 60 fps is the default; step down only when this device can't make it.
      const best = QUALITIES.find((x) => ok[x.id]);
      if (!ok['2160p60'] && best) {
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
    const scale = height / H;
    const scratch: [HTMLCanvasElement, HTMLCanvasElement] = [makeCanvas(width, height), makeCanvas(width, height)];
    // Full-size pictures and sharp hosts only for the export; they are let go when it ends.
    const assets = full(height);
    const began = Date.now();
    try {
      const res = await exportFrames(
        {
          width,
          height,
          fps: q.fps,
          duration: tl.duration,
          bitrate: q.bitrate,
          container: mp4 ? 'mp4' : 'webm',
          sound: tl.sounds.length ? () => mixQuiz(tl.sounds, tl.duration) : undefined,
          drawFrame: (c, t) => drawFrame(c.getContext('2d')!, p, tl, assets, t, scale, () => scratch),
        },
        setProg,
        ctl.current.signal,
      );
      download(res.blob, `${fileName(p.title)}-${res.height}p${q.fps}.${mp4 ? 'mp4' : 'webm'}`);
      setMsg(`Saved: ${res.width} × ${res.height}, ${q.fps} fps, ${clock(tl.duration)}${res.audio ? '' : ', no sound'}. It took ${clock((Date.now() - began) / 1000)}.${res.audioWarning ? ` ${res.audioWarning}` : ''}`);
    } catch (e) {
      const text = e instanceof Error ? e.message : String(e);
      setMsg(
        e instanceof ExportCancelled
          ? 'Export cancelled.'
          : q.height > 1080
            ? `The 4K export failed on this device (${text}). Pick 1080p, 60 fps and try again.`
            : `Export failed: ${text}`,
      );
    } finally {
      setProg(null);
    }
  };
  const pct = prog ? Math.round((prog.frame / Math.max(1, prog.frames)) * 100) : 0;
  return (
    <div className="qz-export">
      <div className="qz-row">
        <b>Export</b>
        <select aria-label="Quality" value={qid} onChange={(e) => setQid(e.target.value as Quality['id'])} data-testid="quiz-quality">
          {QUALITIES.map((x) => (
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
            Export {clock(tl.duration)} video
          </button>
        )}
      </div>
      {q.height > 1080 && !prog && <p className="qz-muted ed-export-note">4K at 60 fps takes a while: every frame is drawn at full size. Keep this tab open and in front until it finishes.</p>}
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
    </div>
  );
});
