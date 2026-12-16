/**
 * The Style panel: change how a block (or the whole video) looks, part by
 * part, like Canva. Tap a part on the preview (or a chip here) and its
 * choices show: box styles, colours, fonts, how it comes in, its text
 * animation and its place. Presets set everything at once; "My templates"
 * keeps looks you made for later. All choices come from the library in
 * `look/`, so adding an entry there adds it here.
 */
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { isRound, type Block, type QuizProject } from '../model';
import { templateOf } from '../templates';
import { GK_LAYOUTS } from '../templates/gk4';
import { BACKGROUNDS, backgroundStyle } from '../look/backgrounds';
import { BOXES } from '../look/boxes';
import { CARDS } from '../look/cards';
import { FONTS } from '../look/fonts';
import { CHEERS, ENTRANCES, MOVES, TEXT_ANIMS } from '../look/motion';
import { TRANSITIONS } from '../look/transitions';
import { LOOK_PRESETS, loadMyLooks, QUICK_STYLES, saveMyLooks, type MyLook } from '../look/presets';
import { EFFECTS } from '../look/sounds';
import { effectName, FX_SLOTS, FX_SUGGESTED, FX_TUNE_LIMITS, fxLive, PIXEL_EFFECTS, type FxSlot, type FxTune } from '../look/effects';
import { TIMERS, type TimerState } from '../look/timers';
import { cleanStyle, mergeLooks, ROLES, SOUND_SLOTS, type ElementStyle, type Look, type Role } from '../look/types';
import { QuizPlayer } from '../sound';
import { Fold, useFolds } from './Fold';

export type Scope = 'block' | 'video';

interface Props {
  p: QuizProject;
  block: Block | null;
  role: Role;
  setRole: (r: Role) => void;
  scope: Scope;
  setScope: (s: Scope) => void;
  /** Changes the look of the block (or the video when block is null). */
  setLook: (scope: Scope, f: (l: Look) => Look) => void;
  /** Gives every round of the same game this block's look. */
  copyToRounds: () => void;
}

/** Roles each kind of block has (others don't show). */
function rolesOf(b: Block | null): Role[] {
  if (!b) return ROLES.map((r) => r.id);
  if (b.template === 'sting') return ['background', 'title'];
  if (b.template === 'intro' || b.template === 'outro') return ['background'];
  if (b.template === 'media') return ['picture'];
  if (b.template === 'gk4') return ['background', 'question', 'option', 'timer', 'badge', 'picture', 'title'];
  return ['background', 'question', 'option', 'timer', 'badge', 'picture', 'title'];
}

// ------------------------------------------------------------- little pictures

const TW = 160;
const TH = 90;

/** A small canvas that draws a library entry once. */
function Thumb({ draw, label }: { draw: (c: CanvasRenderingContext2D) => void; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current?.getContext('2d');
    if (!c) return;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, TW, TH);
    try {
      draw(c);
    } catch {
      /* a broken entry shows blank instead of breaking the panel */
    }
  }, [draw]);
  return <canvas ref={ref} width={TW} height={TH} aria-label={label} />;
}

const boxThumb = (id: string, fill: string) => (c: CanvasRenderingContext2D) => {
  c.fillStyle = '#5b3cc4';
  c.fillRect(0, 0, TW, TH);
  const box = BOXES.find((b) => b.id === id)!;
  box.draw(c, 22, 22, 116, 42, { fill, r: 14, depth: 5, edge: 'rgba(0,0,0,0.25)' });
};
const bgThumb = (id: string, colours?: [string, string]) => (c: CanvasRenderingContext2D) => {
  const bg = backgroundStyle(id)!;
  c.scale(TW / 1920, TH / 1080);
  bg.draw(c, 1.5, colours ?? bg.colours);
};
const sample: TimerState = { left: 0.6, secs: 4, think: 6, lt: 2.2, hurry: false, colour: '#2ecc71' };
const timerThumb = (id: string) => (c: CanvasRenderingContext2D) => {
  c.fillStyle = '#5b3cc4';
  c.fillRect(0, 0, TW, TH);
  c.save();
  c.scale(0.16, 0.16);
  TIMERS.find((t) => t.id === id)!.draw(c, 120, 240, 760, 48, sample);
  c.restore();
};

// ------------------------------------------------------------- pieces

function Chips<T extends string>({ items, value, onPick, own = "Game's own", label }: { items: { id: T; name: string }[]; value: T | undefined; onPick: (v: T | undefined) => void; own?: string | null; label: string }) {
  return (
    <div className="sp-chips" role="radiogroup" aria-label={label}>
      {own !== null && (
        <button type="button" role="radio" aria-checked={!value} className={`sp-chip${!value ? ' on' : ''}`} onClick={() => onPick(undefined)}>
          {own}
        </button>
      )}
      {items.map((x) => (
        <button key={x.id} type="button" role="radio" aria-checked={value === x.id} className={`sp-chip${value === x.id ? ' on' : ''}`} onClick={() => onPick(x.id)}>
          {x.name}
        </button>
      ))}
    </div>
  );
}

function Gallery({ items, value, onPick, label }: { items: { id: string; name: string; draw: (c: CanvasRenderingContext2D) => void }[]; value: string | undefined; onPick: (v: string | undefined) => void; label: string }) {
  return (
    <div className="sp-gallery" role="radiogroup" aria-label={label}>
      <button type="button" role="radio" aria-checked={!value} className={`sp-tile own${!value ? ' on' : ''}`} onClick={() => onPick(undefined)}>
        <span className="sp-own">Game's own</span>
      </button>
      {items.map((x) => (
        <button key={x.id} type="button" role="radio" aria-checked={value === x.id} className={`sp-tile${value === x.id ? ' on' : ''}`} onClick={() => onPick(x.id)} title={x.name}>
          <Thumb draw={x.draw} label={x.name} />
          <small>{x.name}</small>
        </button>
      ))}
    </div>
  );
}

function Colour({ label, value, onChange }: { label: string; value: string | undefined; onChange: (v: string | undefined) => void }) {
  return (
    <label className="sp-colour">
      <input type="color" value={value && /^#[0-9a-f]{6}$/i.test(value) ? value : '#ffffff'} onChange={(e) => onChange(e.target.value)} aria-label={label} />
      <span>{label}</span>
      {value && (
        <button type="button" className="sp-x" onClick={() => onChange(undefined)} aria-label={`Reset ${label}`}>
          ×
        </button>
      )}
    </label>
  );
}

function Slider({ label, value, min, max, step, onChange, unit = '' }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; unit?: string }) {
  return (
    <label className="sp-slider">
      <span>{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      <b>
        {Math.round(value * 100) / 100}
        {unit}
      </b>
    </label>
  );
}

// ------------------------------------------------------------- the panel

export const StylePanel = memo(function StylePanel({ p, block, role, setRole, scope, setScope, setLook, copyToRounds }: Props) {
  const index = block ? p.blocks.findIndex((b) => b.id === block.id) : -1;
  const at: Scope = block ? scope : 'video';
  /** What shows on screen for this block (video look, then the block's own). */
  const shown = useMemo(() => mergeLooks(p.look, block?.look), [p.look, block?.look]);
  const own = at === 'video' ? p.look : (block?.look ?? {});
  const roles = rolesOf(block);
  const r = roles.includes(role) ? role : roles[0];
  const el: ElementStyle = shown.el?.[r] ?? {};
  const set = (f: (l: Look) => Look) => setLook(at, f);
  const setEl = (patch: Partial<ElementStyle>) =>
    set((l) => {
      const next = cleanStyle({ ...(l.el?.[r] ?? {}), ...patch });
      const all = { ...l.el };
      if (next) all[r] = next;
      else delete all[r];
      return { ...l, el: all };
    });
  const [mine, setMine] = useState<MyLook[]>(() => loadMyLooks());
  const player = useRef<QuizPlayer | null>(null);
  const hear = (src: string) => {
    player.current ??= new QuizPlayer();
    void player.current.play([{ src, start: 0, volume: 0.8 }], 0, 4).catch(() => undefined);
  };
  const tpl = block ? templateOf(block.template) : null;
  const roleInfo = ROLES.find((x) => x.id === r)!;
  const textRole = r === 'question' || r === 'option' || r === 'title' || r === 'badge';
  const boxRole = r === 'question' || r === 'option' || r === 'badge' || r === 'picture';

  // Sections open one at a time (remembered), so the panel stays short.
  const top = useFolds('style', 'part');
  const sub = useFolds('style-part', 'look');
  const subIds = [r === 'background' && 'look', r === 'timer' && 'look', QUICK_STYLES[r] && 'quick', boxRole && 'look', textRole && 'font', r !== 'background' && 'enter', r !== 'background' && 'place'].filter(Boolean) as string[];
  const subOpen = sub.open === '' || subIds.includes(sub.open) ? sub.open : subIds[0];
  const subFold = (id: string) => ({ open: subOpen === id, onToggle: () => sub.setOpen(subOpen === id ? '' : id), small: true });
  // Tapping a part on the preview opens its options.
  const firstRole = useRef(true);
  useEffect(() => {
    if (firstRole.current) {
      firstRole.current = false;
      return;
    }
    top.setOpen('part');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r]);
  const fxSwitch = fxLive(shown);
  const fxPicked = FX_SLOTS.filter((x) => shown.effects?.[x.id]).length;
  const fxSum = fxSwitch ? (fxPicked ? `On · ${fxPicked} picked` : 'On') : 'Off';
  const [tuning, setTuning] = useState<FxSlot | null>(null);
  const setFx = (slot: FxSlot, v: string | undefined) =>
    set((l) => {
      const effects = { ...l.effects };
      if (v === undefined) delete effects[slot];
      else effects[slot] = v;
      return { ...l, effects: Object.keys(effects).length ? effects : undefined };
    });
  const setFxOn = (v: boolean | undefined) => set((l) => ({ ...l, fxOn: v }));
  const tuneOf = (slot: FxSlot): FxTune => shown.fxTune?.[slot] ?? {};
  const setTune = (slot: FxSlot, k: keyof FxTune, v: number | string | undefined) =>
    set((l) => {
      const one: FxTune = { ...l.fxTune?.[slot], [k]: v };
      if (v === undefined) delete one[k];
      const all = { ...l.fxTune, [slot]: one };
      if (!Object.keys(one).length) delete all[slot];
      return { ...l, fxTune: Object.keys(all).length ? all : undefined };
    });
  const resetTune = (slot: FxSlot) =>
    set((l) => {
      const all = { ...l.fxTune };
      delete all[slot];
      return { ...l, fxTune: Object.keys(all).length ? all : undefined };
    });
  const setChange = (k: 'block' | 'question', v: string | undefined) =>
    set((l) => {
      const ch = { ...l.change, [k]: v };
      if (v === undefined) delete ch[k];
      return { ...l, change: Object.keys(ch).length ? ch : undefined };
    });
  const changeSum = [TRANSITIONS.find((x) => x.id === shown.change?.block)?.name ?? 'Paint splash', TRANSITIONS.find((x) => x.id === shown.change?.question)?.name ?? 'Slide'].join(' · ');
  const changedSounds = SOUND_SLOTS.filter((x) => shown.sounds?.[x.id] !== undefined).length;
  const sceneSum = [block?.template === 'gk4' ? GK_LAYOUTS.find((l) => l.id === shown.layout)?.name ?? GK_LAYOUTS[0].name : '', CARDS.find((c) => c.id === shown.card)?.name ?? "Game's own card"].filter(Boolean).join(' · ');
  const wholeSum = [FONTS.find((x) => x.id === own.font)?.name, BOXES.find((x) => x.id === own.box)?.name].filter(Boolean).join(' · ') || "Game's own";

  return (
    <div className="bp sp" data-testid="style-panel">
      <div className="bp-head">
        <div>
          <b>Style{tpl ? `: ${tpl.name}` : ': whole video'}</b>
          <small>Tap a part of the picture to change it. Drag it to move it.</small>
        </div>
      </div>

      {block && (
        <section className="sp-scope">
          <div className="seg" role="radiogroup" aria-label="Change">
            <button type="button" className={at === 'block' ? 'on' : ''} onClick={() => setScope('block')}>
              This block
            </button>
            <button type="button" className={at === 'video' ? 'on' : ''} onClick={() => setScope('video')}>
              Whole video
            </button>
          </div>
          <small className="qz-muted">{at === 'block' ? 'Changes here are for this block only.' : 'Changes here are for every block (a block’s own choices stay on top).'}</small>
        </section>
      )}

      <Fold title="Presets" summary={`${LOOK_PRESETS.length + mine.length} looks`} testid="fold-presets" {...top.fold('presets')}>
        <div className="sp-presets">
          {LOOK_PRESETS.map((x) => (
            <button key={x.id} type="button" className="sp-preset" onClick={() => set(() => structuredClone(x.look))} title={`Use the ${x.name} look`}>
              <span className="sp-swatch">
                {x.swatch.map((s, i) => (
                  <i key={i} style={{ background: s }} />
                ))}
              </span>
              {x.name}
            </button>
          ))}
        </div>
        {mine.length > 0 && (
          <>
            <h4>My templates</h4>
            <div className="sp-presets">
              {mine.map((x) => (
                <span key={x.id} className="sp-mine">
                  <button type="button" className="sp-preset" onClick={() => set(() => structuredClone(x.look))} title={`Use ${x.name} (made on ${x.game})`}>
                    {x.name}
                  </button>
                  <button
                    type="button"
                    className="sp-x"
                    aria-label={`Delete ${x.name}`}
                    onClick={() => {
                      if (!confirm(`Delete your template "${x.name}"?`)) return;
                      const list = mine.filter((m) => m.id !== x.id);
                      saveMyLooks(list);
                      setMine(list);
                    }}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          </>
        )}
        <div className="qz-row sp-actions">
          <button
            type="button"
            className="btn"
            onClick={() => {
              const name = prompt('Name your template', tpl ? `My ${tpl.name}` : 'My look')?.trim();
              if (!name) return;
              const list = [...mine, { id: Math.random().toString(36).slice(2, 10), name, look: structuredClone(shown), game: tpl?.name ?? 'Video' }];
              saveMyLooks(list);
              setMine(list);
            }}
          >
            Save as my template
          </button>
          {block && isRound(block) && (
            <button type="button" className="btn" onClick={copyToRounds} title="Give every round of this game this look">
              Use on every round
            </button>
          )}
          <button
            type="button"
            className="btn"
            disabled={!Object.keys(own).length}
            onClick={() => {
              if (confirm(at === 'block' ? 'Take this block back to its game’s own look?' : 'Take the whole video back to each game’s own look?')) set(() => ({}));
            }}
          >
            Reset look
          </button>
        </div>
      </Fold>

      {block && isRound(block) && (
        <Fold title="Scene templates" summary={sceneSum} testid="fold-scenes" {...top.fold('scenes')}>
          {block.template === 'gk4' && <Chips label="Layout" items={GK_LAYOUTS} value={shown.layout} own={null} onPick={(v) => set((l) => ({ ...l, layout: v === 'classic' ? undefined : v }))} />}
          <h4>Round card</h4>
          <Chips label="Round card" items={CARDS} value={shown.card} onPick={(v) => set((l) => ({ ...l, card: v }))} />
          <small className="qz-muted">The game sets the timing; these change where things sit and how the round card looks. Easy, Medium and Hard rounds can each have their own.</small>
        </Fold>
      )}

      <Fold title="Changes between scenes" summary={changeSum} testid="fold-changes" {...top.fold('changes')}>
        <h4>Into a new block (intro, round card, ending)</h4>
        <Chips label="Into a new block" items={TRANSITIONS.filter((x) => x.id !== 'splash')} value={shown.change?.block} own="Paint splash" onPick={(v) => setChange('block', v === 'splash' ? undefined : v)} />
        <h4>Between the questions of a round</h4>
        <Chips label="Between questions" items={TRANSITIONS.filter((x) => x.id !== 'slide')} value={shown.change?.question} own="Slide" onPick={(v) => setChange('question', v === 'slide' ? undefined : v)} />
      </Fold>

      <Fold title="Part" summary={roleInfo.name} testid="fold-part" {...top.fold('part')}>
        <div className="sp-roles" role="tablist" aria-label="Part">
          {roles.map((id) => (
            <button key={id} type="button" role="tab" aria-selected={id === r} className={`sp-chip${id === r ? ' on' : ''}${shown.el?.[id] || (id === 'background' && shown.bg) || (id === 'timer' && shown.timer) ? ' set' : ''}`} onClick={() => setRole(id)}>
              {ROLES.find((x) => x.id === id)!.name}
            </button>
          ))}
        </div>
        <small className="qz-muted">{roleInfo.hint}</small>

      {r === 'background' && (
        <Fold title="Background" summary={shown.bg ? (shown.bg.kind === 'picture' ? 'Your picture' : backgroundStyle(shown.bg.kind)?.name) : "Game's own"} {...subFold('look')}>
          <Gallery
            label="Background"
            items={[{ id: 'picture', name: 'Your picture', draw: (c) => ((c.fillStyle = '#444'), c.fillRect(0, 0, TW, TH), (c.fillStyle = '#ddd'), (c.font = '16px sans-serif'), c.fillText(p.background ? 'Your picture' : 'No picture yet', 16, 50)) }, ...BACKGROUNDS.map((b) => ({ id: b.id, name: b.name, draw: bgThumb(b.id) }))]}
            value={shown.bg?.kind}
            onPick={(v) => set((l) => ({ ...l, bg: v ? { kind: v, colours: v === 'picture' ? undefined : backgroundStyle(v)?.colours } : undefined }))}
          />
          {shown.bg && shown.bg.kind !== 'picture' && (
            <div className="qz-row">
              {[0, 1].map((i) => (
                <Colour
                  key={i}
                  label={`Colour ${i + 1}`}
                  value={(shown.bg!.colours ?? backgroundStyle(shown.bg!.kind)?.colours)?.[i]}
                  onChange={(v) =>
                    set((l) => {
                      const kind = l.bg?.kind ?? shown.bg!.kind;
                      const cs = [...(l.bg?.colours ?? shown.bg!.colours ?? backgroundStyle(kind)?.colours ?? ['#5b3cc4', '#ff7eb3'])] as [string, string];
                      cs[i] = v ?? backgroundStyle(kind)?.colours[i] ?? cs[i];
                      return { ...l, bg: { kind, colours: cs } };
                    })
                  }
                />
              ))}
            </div>
          )}
          {shown.bg?.kind === 'picture' && !p.background && <p className="qz-warn">Add a picture in Video settings first.</p>}
        </Fold>
      )}

      {r === 'timer' && (
        <Fold title="Timer" summary={TIMERS.find((t) => t.id === shown.timer)?.name ?? "Game's own"} {...subFold('look')}>
          <Gallery label="Timer" items={TIMERS.map((t) => ({ id: t.id, name: t.name, draw: timerThumb(t.id) }))} value={shown.timer} onPick={(v) => set((l) => ({ ...l, timer: v }))} />
          <div className="qz-row">
            <Colour label="Colour" value={el.fill} onChange={(v) => setEl({ fill: v })} />
          </div>
        </Fold>
      )}

      {QUICK_STYLES[r] && (
        <Fold title="Quick styles" {...subFold('quick')}>
          <div className="sp-presets">
            {QUICK_STYLES[r]!.map((q) => (
              <button key={q.name} type="button" className="sp-preset" onClick={() => setEl({ ...q.style })}>
                <span className="sp-swatch">
                  {(q.style.palette ?? [q.style.fill ?? '#ffffff', q.style.ink ?? '#1d2b53']).slice(0, 4).map((s, i) => (
                    <i key={i} style={{ background: s }} />
                  ))}
                </span>
                {q.name}
              </button>
            ))}
          </div>
        </Fold>
      )}

      {boxRole && (
        <Fold title="Box and colours" summary={BOXES.find((b) => b.id === (el.box ?? shown.box))?.name ?? "Game's own"} {...subFold('look')}>
          <Gallery label="Box style" items={BOXES.map((b) => ({ id: b.id, name: b.name, draw: boxThumb(b.id, el.fill ?? (r === 'option' ? (el.palette?.[0] ?? '#3fa9f5') : '#ffffff')) }))} value={el.box ?? (shown.box && shown.box !== 'chunky' ? shown.box : undefined)} onPick={(v) => setEl({ box: v })} />
          <div className="qz-row">
            {r !== 'option' && <Colour label="Box colour" value={el.fill} onChange={(v) => setEl({ fill: v })} />}
            {r !== 'picture' && <Colour label="Text colour" value={el.ink} onChange={(v) => setEl({ ink: v })} />}
          </div>
          {r === 'option' && (
            <div className="qz-row">
              {[0, 1, 2, 3].map((i) => (
                <Colour
                  key={i}
                  label={'ABCD'[i]}
                  value={el.palette?.[i]}
                  onChange={(v) => {
                    const pal = [...(el.palette ?? ['#ff7a59', '#3fa9f5', '#9b5de5', '#f5a524'])];
                    pal[i] = v ?? ['#ff7a59', '#3fa9f5', '#9b5de5', '#f5a524'][i];
                    setEl({ palette: pal });
                  }}
                />
              ))}
              {el.palette && (
                <button type="button" className="btn" onClick={() => setEl({ palette: undefined })}>
                  Game's colours
                </button>
              )}
            </div>
          )}
        </Fold>
      )}

      {textRole && (
        <Fold title="Font and text animation" summary={[FONTS.find((x) => x.id === el.font)?.name, TEXT_ANIMS.find((x) => x.id === el.text)?.name].filter(Boolean).join(' · ') || "Game's own"} {...subFold('font')}>
          <div className="sp-fonts" role="radiogroup" aria-label="Font">
            <button type="button" className={`sp-chip${!el.font ? ' on' : ''}`} onClick={() => setEl({ font: undefined })}>
              {shown.font ? 'Same as all' : "Game's own"}
            </button>
            {FONTS.map((f) => (
              <button key={f.id} type="button" className={`sp-chip${el.font === f.id ? ' on' : ''}`} style={{ fontFamily: f.family, fontWeight: f.weight }} onClick={() => setEl({ font: f.id })}>
                {f.name}
              </button>
            ))}
          </div>
          {r !== 'badge' && (
            <>
              <h4>Text animation</h4>
              <Chips label="Text animation" items={TEXT_ANIMS.filter((x) => x.id !== 'none')} value={el.text} own="Still" onPick={(v) => setEl({ text: v })} />
            </>
          )}
        </Fold>
      )}

      {r !== 'background' && (
        <>
        <Fold title="Animation" summary={[ENTRANCES.find((x) => x.id === el.enter)?.name, MOVES.find((x) => x.id === el.move)?.name, CHEERS.find((x) => x.id === el.cheer)?.name].filter(Boolean).join(' · ') || "Game's own"} {...subFold('enter')}>
          <span className="sp-label">How it comes in</span>
          <Chips label="Entrance" items={ENTRANCES} value={el.enter} onPick={(v) => setEl({ enter: v })} />
          <span className="sp-label">Once it is in</span>
          <Chips label="Keeps moving" items={MOVES} value={el.move} own="Still" onPick={(v) => setEl({ move: v })} />
          {r === 'option' && (
            <>
              <span className="sp-label">The right answer at the reveal</span>
              <Chips label="Right answer" items={CHEERS} value={el.cheer} onPick={(v) => setEl({ cheer: v })} />
            </>
          )}
        </Fold>
        <Fold title="Place and size" summary={el.dx || el.dy || (el.scale ?? 1) !== 1 ? 'Moved' : 'In its place'} {...subFold('place')}>
          <Slider label="Left / right" value={el.dx ?? 0} min={-600} max={600} step={5} unit=" px" onChange={(v) => setEl({ dx: v })} />
          <Slider label="Up / down" value={el.dy ?? 0} min={-400} max={400} step={5} unit=" px" onChange={(v) => setEl({ dy: v })} />
          <Slider label="Size" value={el.scale ?? 1} min={0.5} max={1.6} step={0.05} unit="×" onChange={(v) => setEl({ scale: v })} />
          <button type="button" className="btn" disabled={!el.dx && !el.dy && (el.scale ?? 1) === 1} onClick={() => setEl({ dx: undefined, dy: undefined, scale: undefined })}>
            Back to its place
          </button>
        </Fold>
        </>
      )}
      </Fold>

      <Fold title={`Whole ${at === 'block' ? 'block' : 'video'}: font and boxes`} summary={wholeSum} testid="fold-whole" {...top.fold('whole')}>
        <h4>Font for all text</h4>
        <select aria-label="Font for all text" value={own.font ?? ''} onChange={(e) => set((l) => ({ ...l, font: e.target.value || undefined }))}>
          <option value="">{at === 'block' && p.look.font ? 'Same as the video' : "Game's own"}</option>
          {FONTS.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>
        <h4>Box style for all boxes</h4>
        <select aria-label="Box style for all boxes" value={own.box ?? ''} onChange={(e) => set((l) => ({ ...l, box: e.target.value || undefined }))}>
          <option value="">{at === 'block' && p.look.box ? 'Same as the video' : "Game's own"}</option>
          {BOXES.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      </Fold>

      <Fold title="Sounds" summary={changedSounds ? `${changedSounds} changed` : "Game's own"} testid="fold-sounds" {...top.fold('sounds')}>
        <small className="qz-muted">Every sound is made by the app itself, so it is free to use in your videos.</small>
        <div className="sp-sounds">
          {SOUND_SLOTS.map((s) => {
            const v = shown.sounds?.[s.id];
            const now = v === undefined ? s.src : v;
            return (
              <div key={s.id} className="sp-sound">
                <span>{s.name}</span>
                <select
                  aria-label={`Sound for ${s.name}`}
                  value={v === undefined ? '*' : v}
                  onChange={(e) =>
                    set((l) => {
                      const sounds = { ...l.sounds };
                      if (e.target.value === '*') delete sounds[s.id];
                      else sounds[s.id] = e.target.value;
                      return { ...l, sounds };
                    })
                  }
                >
                  <option value="*">Game's own</option>
                  <option value="">No sound</option>
                  {EFFECTS.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                    </option>
                  ))}
                </select>
                <button type="button" className="btn icon" disabled={!now} aria-label={`Hear ${s.name}`} onClick={() => hear(now)}>
                  ▶
                </button>
              </div>
            );
          })}
        </div>
      </Fold>
      <Fold title="Pixel effects" summary={fxSum} testid="fold-effects" {...top.fold('effects')}>
        <small className="qz-muted">Pixel-art confetti, fireworks and more on the game&apos;s own moments. When they are on, an effect takes the place of the game&apos;s own confetti, and it is gone before the next scene.</small>
        <div className="seg sp-fx-switch" role="radiogroup" aria-label="Pixel effects on or off">
          {at === 'block' && (
            <button type="button" role="radio" aria-checked={own.fxOn === undefined} className={own.fxOn === undefined ? 'on' : ''} data-testid="fx-same" onClick={() => setFxOn(undefined)}>
              Same as the video ({fxLive(p.look) ? 'On' : 'Off'})
            </button>
          )}
          <button type="button" role="radio" aria-checked={own.fxOn !== undefined ? !own.fxOn : at === 'video' && !fxSwitch} className={(own.fxOn !== undefined ? !own.fxOn : at === 'video' && !fxSwitch) ? 'on' : ''} data-testid="fx-switch-off" onClick={() => setFxOn(at === 'video' ? undefined : false)}>
            Off
          </button>
          <button type="button" role="radio" aria-checked={own.fxOn === true} className={own.fxOn === true ? 'on' : ''} data-testid="fx-switch-on" onClick={() => setFxOn(true)}>
            On
          </button>
        </div>
        {fxSwitch ? (
          <>
            <div className="sp-sounds">
              {FX_SLOTS.map((s) => {
                const v = own.effects?.[s.id];
                const picked = shown.effects?.[s.id];
                const tune = tuneOf(s.id);
                return (
                  <div key={s.id} className="sp-fx">
                    <div className="sp-sound">
                      <span>{s.name}</span>
                      <select
                        aria-label={`Pixel effect for ${s.name}`}
                        data-testid={`fx-${s.id}`}
                        value={v === undefined ? '*' : v}
                        onChange={(e) => setFx(s.id, e.target.value === '*' ? undefined : e.target.value)}
                      >
                        <option value="*">{at === 'block' && p.look.effects?.[s.id] ? `Same as the video (${effectName(p.look.effects[s.id]!)})` : 'None'}</option>
                        {at === 'block' && p.look.effects?.[s.id] && <option value="">None</option>}
                        {PIXEL_EFFECTS.map((x) => (
                          <option key={x.id} value={x.id}>
                            {x.name}
                          </option>
                        ))}
                      </select>
                      <button type="button" className="btn" disabled={!picked} aria-expanded={tuning === s.id} data-testid={`fx-tune-${s.id}`} onClick={() => setTuning(tuning === s.id ? null : s.id)}>
                        {tuning === s.id ? 'Done' : 'Change'}
                      </button>
                    </div>
                    {picked && tuning === s.id && (
                      <div className="sp-fx-tune" data-testid={`fx-tuning-${s.id}`}>
                        <Slider label="Size" value={tune.size ?? 1} min={FX_TUNE_LIMITS.size[0]} max={FX_TUNE_LIMITS.size[1]} step={0.1} unit="×" onChange={(n) => setTune(s.id, 'size', n === 1 ? undefined : n)} />
                        <Slider label="Speed" value={tune.speed ?? 1} min={FX_TUNE_LIMITS.speed[0]} max={FX_TUNE_LIMITS.speed[1]} step={0.1} unit="×" onChange={(n) => setTune(s.id, 'speed', n === 1 ? undefined : n)} />
                        <Slider label="Start later" value={tune.delay ?? 0} min={FX_TUNE_LIMITS.delay[0]} max={FX_TUNE_LIMITS.delay[1]} step={0.1} unit="s" onChange={(n) => setTune(s.id, 'delay', n || undefined)} />
                        <Slider label="Left / right" value={tune.x ?? 0} min={FX_TUNE_LIMITS.x[0]} max={FX_TUNE_LIMITS.x[1]} step={10} onChange={(n) => setTune(s.id, 'x', n || undefined)} />
                        <Slider label="Up / down" value={tune.y ?? 0} min={FX_TUNE_LIMITS.y[0]} max={FX_TUNE_LIMITS.y[1]} step={10} onChange={(n) => setTune(s.id, 'y', n || undefined)} />
                        <Colour label="Colour" value={tune.colour} onChange={(c) => setTune(s.id, 'colour', c)} />
                        <button type="button" className="btn" onClick={() => resetTune(s.id)}>
                          Back to its own
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            {!fxPicked && (
              <div className="qz-row">
                <button type="button" className="btn" data-testid="fx-try" onClick={() => set((l) => ({ ...l, fxOn: true, effects: { ...FX_SUGGESTED } }))}>
                  Try pixel effects
                </button>
              </div>
            )}
          </>
        ) : (
          <div className="qz-row">
            <button type="button" className="btn" data-testid="fx-try" onClick={() => set((l) => ({ ...l, fxOn: true, effects: fxPicked ? l.effects : { ...FX_SUGGESTED } }))}>
              {fxPicked ? 'Turn on your picked effects' : 'Try pixel effects'}
            </button>
          </div>
        )}
      </Fold>
      {index < 0 && !block && <p className="qz-muted sp-foot">Pick a block on the timeline to style just that block.</p>}
    </div>
  );
});
