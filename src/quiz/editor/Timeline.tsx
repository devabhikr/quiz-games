/**
 * The timeline at the bottom: one coloured block per intro, round and ending,
 * in video order. Click a block to edit it, drag it to move it, click the
 * strip to jump the preview there. The thin marks inside a round are its
 * questions.
 *
 * Under the blocks, like ProDraw: the scene track (each question is a bar;
 * drag its right edge to give it more or less time to think) and the voice
 * track (when Zubo and Dinko talk; click a bar to hear it from there), and a
 * row for your own sounds (drag one to move it).
 */
import { useMemo, useRef, useState } from 'react';
import { audioLength, isRound, voiceKey, type Block, type QuizProject, type TemplateId } from '../model';
import { COMING_SOON, TEMPLATES, templateOf } from '../templates';
import { GameThumb } from './GamePicker';
import { audioStart, type QuizTimeline } from '../timeline';
import { dropIndex, stripLayout } from './layout';
import { clock } from './util';

interface Props {
  p: QuizProject;
  tl: QuizTimeline;
  time: number;
  selected: string | null;
  onSelect: (id: string | null) => void;
  onSeek: (t: number) => void;
  onMove: (from: number, to: number) => void;
  onAdd: (template: TemplateId) => void;
  /** A question's bar was stretched: its new time to think (seconds). */
  onStretch: (blockIndex: number, cardId: string, seconds: number) => void;
  /** One of your own sounds was dragged to start at time t. */
  onMoveAudio: (id: string, t: number) => void;
}

/** The question card a scene shows, and its time to think (questions only). */
function sceneCard(tl: QuizTimeline, i: number): { id: string; think: number } | null {
  const s = tl.scenes[i];
  if (s.kind !== 'question') return null;
  const d = s.data as { card?: { id: string }; times?: { think: number; timerEnd: number } };
  if (!d.card || !d.times) return null;
  return { id: d.card.id, think: d.times.timerEnd - d.times.think };
}

/** Time to think is kept between these (seconds), in half seconds. */
export const stretchTime = (think: number, dt: number) => Math.max(2, Math.min(30, Math.round((think + dt) * 2) / 2));

const ZOOMS = [2, 4, 8, 14, 24];

function blockProblem(b: Block): string {
  if (isRound(b)) return templateOf(b.template).count?.(b as never) ? '' : 'No questions ready yet';
  if (b.template === 'sting') return '';
  if (b.template === 'media') return b.src ? '' : 'Pick a video or picture';
  if (!b.lines.some((l) => l.text.trim())) return 'No lines';
  return '';
}

export function Timeline({ p, tl, time, selected, onSelect, onSeek, onMove, onAdd, onStretch, onMoveAudio }: Props) {
  /** A sound of your own being dragged along its row. */
  const [slide, setSlide] = useState<{ id: string; x0: number; dx: number; pointer: number } | null>(null);
  const own = useMemo(
    () =>
      (p.audio ?? []).flatMap((a) => {
        const start = audioStart(p, tl.spans, a);
        if (start === null || start >= tl.duration) return [];
        return [{ a, start, end: Math.min(tl.duration, start + audioLength(a)) }];
      }),
    [p, tl],
  );
  const [zoom, setZoom] = useState(1);
  const [menu, setMenu] = useState(false);
  const [drag, setDrag] = useState<{ from: number; dx: number; to: number } | null>(null);
  const press = useRef<{ i: number; x0: number; moved: boolean; id: number } | null>(null);
  const track = useRef<HTMLDivElement>(null);
  /** A question bar being stretched: which scene, from where, and by how many pixels. */
  const [stretch, setStretch] = useState<{ i: number; x0: number; dx: number; pps: number; think: number; id: number } | null>(null);
  const strip = useMemo(() => stripLayout(tl.spans, ZOOMS[zoom]), [tl.spans, zoom]);
  const px = strip.toX(time);
  // Blocks with lines whose voice is not made yet (the hosts only mime there).
  const silent = useMemo(() => new Set(tl.lines.filter((l) => !p.voice.lines[voiceKey(l.voice, l.text)]).map((l) => l.block)), [tl.lines, p.voice.lines]);

  const localX = (clientX: number) => {
    const el = track.current!;
    return clientX - el.getBoundingClientRect().left + el.scrollLeft - 12;
  };

  return (
    <div className="tl">
      <div className="tl-bar">
        <div className="tl-add">
          <button type="button" className="btn primary" data-testid="tl-add" onClick={() => setMenu((m) => !m)}>
            + Add block
          </button>
          {menu && (
            <div className="tl-menu" role="menu">
              <div className="tl-menu-head">Game rounds</div>
              {TEMPLATES.filter((t) => t.id !== 'intro' && t.id !== 'outro' && t.id !== 'media').map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="menuitem"
                  className="tl-menu-game"
                  onClick={() => {
                    setMenu(false);
                    onAdd(t.id);
                  }}
                >
                  <GameThumb kind={t.id} className="tl-menu-thumb" />
                  <span>
                    <b>{t.name}</b>
                    <small>{t.about}</small>
                  </span>
                </button>
              ))}
              <div className="tl-menu-head">Intro and ending</div>
              {TEMPLATES.filter((t) => t.id === 'intro' || t.id === 'outro').map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenu(false);
                    onAdd(t.id);
                  }}
                >
                  <span className="tl-dot" style={{ background: t.colour }} />
                  <span>
                    <b>{t.name}</b>
                    <small>{t.about}</small>
                  </span>
                </button>
              ))}
              <div className="tl-menu-head">Your own</div>
              {TEMPLATES.filter((t) => t.id === 'media').map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="menuitem"
                  data-testid="tl-add-media"
                  onClick={() => {
                    setMenu(false);
                    onAdd(t.id);
                  }}
                >
                  <span className="tl-dot" style={{ background: t.colour }} />
                  <span>
                    <b>{t.name}</b>
                    <small>{t.about}</small>
                  </span>
                </button>
              ))}
              {COMING_SOON.length > 0 && <div className="tl-menu-soon">Coming next: {COMING_SOON.join(', ')}</div>}
            </div>
          )}
        </div>
        <span className="tl-time">
          {clock(time)} / {clock(tl.duration)}
        </span>
        <span className="qz-muted tl-count">
          {p.blocks.length} blocks · {tl.count} questions
        </span>
        <span className="qz-muted tl-legend">Rows: blocks, scenes (drag a question’s right edge to change its time), voices, your own sounds</span>
        <div className="qz-grow" />
        <button type="button" className="btn icon" aria-label="Zoom out" onClick={() => setZoom((z) => Math.max(0, z - 1))} disabled={zoom === 0}>
          −
        </button>
        <button type="button" className="btn icon" aria-label="Zoom in" onClick={() => setZoom((z) => Math.min(ZOOMS.length - 1, z + 1))} disabled={zoom === ZOOMS.length - 1}>
          +
        </button>
      </div>
      <div
        className="tl-track"
        ref={track}
        data-testid="tl-track"
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest('.tl-block')) return;
          onSeek(strip.toTime(localX(e.clientX)));
        }}
      >
        <div className={`tl-inner${own.length ? ' has-own' : ''}`} style={{ width: strip.width + 24 }}>
          {p.blocks.map((b, i) => {
            const at = strip.blocks[i];
            if (!at) return null;
            const tpl = templateOf(b.template);
            const problem = blockProblem(b);
            const dragging = drag?.from === i;
            // While dragging, the others make room for the dragged block.
            let shift = 0;
            if (drag && !dragging) {
              const w = strip.blocks[drag.from].w + 4;
              if (i > drag.from && i <= drag.to) shift = -w;
              if (i < drag.from && i >= drag.to) shift = w;
            }
            const scenes = tl.scenes.filter((s) => s.block === i);
            return (
              <div
                key={b.id}
                className={`tl-block${selected === b.id ? ' on' : ''}${dragging ? ' dragging' : ''}${problem ? ' warn' : ''}`}
                data-testid={`tl-block-${i}`}
                style={{ left: at.x + 12, width: at.w, transform: `translateX(${dragging ? drag.dx : shift}px)`, ['--c' as string]: tpl.colour }}
                title={problem || `${tpl.name}: click to edit, drag to move`}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  press.current = { i, x0: e.clientX, moved: false, id: e.pointerId };
                }}
                onPointerMove={(e) => {
                  const pr = press.current;
                  if (!pr || pr.i !== i) return;
                  const dx = e.clientX - pr.x0;
                  if (!pr.moved && Math.abs(dx) < 6) return;
                  pr.moved = true;
                  setDrag({ from: i, dx, to: dropIndex(strip.blocks, i, at.x + at.w / 2 + dx) });
                }}
                onPointerUp={() => {
                  const pr = press.current;
                  press.current = null;
                  if (!pr) return;
                  if (pr.moved && drag) {
                    if (drag.to !== drag.from) onMove(drag.from, drag.to);
                  } else {
                    onSelect(b.id);
                    if (at.end > at.start) onSeek(at.start + Math.min(1.5, (at.end - at.start) / 2));
                  }
                  setDrag(null);
                }}
                onPointerCancel={() => {
                  press.current = null;
                  setDrag(null);
                }}
              >
                {scenes.slice(1).map((s) => (
                  <span key={s.start} className="tl-mark" style={{ left: ((s.start - at.start) / Math.max(0.001, at.end - at.start)) * at.w }} />
                ))}
                <span className="tl-name">
                  {tpl.kind === 'round' ? `${tpl.name}` : tpl.name}
                  {problem && <span className="tl-warn"> !</span>}
                </span>
                <span className="tl-sum">
                  {tpl.summary(b as never)}
                  {silent.has(i) && <span className="tl-warn" title="Some lines here have no voice yet: make voices in Video settings"> · no voice yet</span>}
                </span>
                <span className="tl-len">{clock(at.end - at.start)}</span>
              </div>
            );
          })}
          {tl.scenes.map((s, i) => {
            const at = strip.blocks[s.block];
            if (!at) return null;
            const x0 = strip.toX(s.start);
            let w = Math.max(3, strip.toX(s.end) - x0 - 2);
            const card = sceneCard(tl, i);
            const pps = at.w / Math.max(0.001, at.end - at.start);
            const live = stretch?.i === i ? stretch : null;
            if (live) w = Math.max(3, w + live.dx);
            const label = templateOf(s.template).sceneLabel(s);
            const think = live && card ? stretchTime(live.think, live.dx / live.pps) : null;
            return (
              <div
                key={`s${i}`}
                className={`tl-scene${s.kind === 'question' ? ' q' : ''}`}
                style={{ left: x0 + 12, width: w, ['--c' as string]: templateOf(s.template).colour }}
                title={card ? `${label}: ${card.think} s to think. Drag the right edge to change it.` : label}
                onPointerDown={(e) => {
                  if ((e.target as HTMLElement).closest('.tl-stretch')) return;
                  e.stopPropagation();
                  onSeek(s.start + Math.min(2, (s.end - s.start) / 2));
                }}
              >
                <span>{think !== null ? `${think} s` : label}</span>
                {card && (
                  <span
                    className="tl-stretch"
                    data-testid={`tl-stretch-${i}`}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      e.currentTarget.setPointerCapture(e.pointerId);
                      setStretch({ i, x0: e.clientX, dx: 0, pps, think: card.think, id: e.pointerId });
                    }}
                    onPointerMove={(e) => {
                      if (stretch?.i !== i || stretch.id !== e.pointerId) return;
                      setStretch({ ...stretch, dx: e.clientX - stretch.x0 });
                    }}
                    onPointerUp={() => {
                      if (stretch?.i !== i) return;
                      const next = stretchTime(stretch.think, stretch.dx / stretch.pps);
                      setStretch(null);
                      if (next !== card.think) onStretch(s.block, card.id, next);
                    }}
                    onPointerCancel={() => setStretch(null)}
                  />
                )}
              </div>
            );
          })}
          {tl.talk.map((v, i) => {
            const x0 = strip.toX(v.start);
            const w = Math.max(3, strip.toX(v.end) - x0);
            return (
              <div
                key={`v${i}`}
                className={`tl-voice ${v.who}`}
                style={{ left: x0 + 12, width: w }}
                title={`${v.who === 'zubo' ? 'Zubo' : 'Dinko'} talks`}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onSeek(v.start);
                }}
              >
                {w > 16 ? (v.who === 'zubo' ? 'Z' : 'D') : ''}
              </div>
            );
          })}
          {own.map(({ a, start, end }) => {
            const live = slide?.id === a.id ? slide : null;
            const x0 = strip.toX(start) + (live?.dx ?? 0);
            const w = Math.max(6, strip.toX(end) - strip.toX(start));
            return (
              <div
                key={`a${a.id}`}
                className={`tl-own${a.whole ? ' whole' : ''}`}
                data-testid="tl-own"
                style={{ left: x0 + 12, width: w }}
                title={a.whole ? `${a.name}: under the whole video` : `${a.name}: drag to move it`}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  if (a.whole) return onSeek(start);
                  e.currentTarget.setPointerCapture(e.pointerId);
                  setSlide({ id: a.id, x0: e.clientX, dx: 0, pointer: e.pointerId });
                }}
                onPointerMove={(e) => {
                  if (!slide || slide.id !== a.id || slide.pointer !== e.pointerId) return;
                  setSlide({ ...slide, dx: e.clientX - slide.x0 });
                }}
                onPointerUp={() => {
                  if (!slide || slide.id !== a.id) return;
                  setSlide(null);
                  if (Math.abs(slide.dx) < 4) onSeek(start);
                  else onMoveAudio(a.id, Math.max(0, strip.toTime(strip.toX(start) + slide.dx)));
                }}
                onPointerCancel={() => setSlide(null)}
              >
                {w > 30 ? `♪ ${a.name}` : '♪'}
              </div>
            );
          })}
          <div className="tl-head" style={{ left: px + 12 }} data-testid="tl-head" />
        </div>
      </div>
    </div>
  );
}
