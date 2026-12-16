/**
 * The side-panel parts for your own files: the "Your video / picture" block,
 * pictures and videos on top of any block (overlays), and your own sounds on
 * the voice row (with a microphone recorder).
 */
import { useRef, useState } from 'react';
import { audioLength, mediaLength, newAudio, newOverlay, type AudioItem, type Block, type MediaBlock, type Overlay, type QuizProject } from '../model';
import { addFile, pickFile, startRecording } from '../media';
import { ENTRANCES } from '../look/motion';
import { audioStart, type QuizTimeline } from '../timeline';
import { Fold } from './Fold';
import { Num, Toggle } from './controls';
import { clock } from './util';

const VIDEO_OR_PICTURE = 'video/*,image/*,.mp4,.webm,.mov,.m4v';
const SOUND = 'audio/*,.mp3,.wav,.m4a,.aac,.ogg,.opus';

/** Picks and keeps a file, telling the person in plain words when it fails. */
function useAdder() {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const run = async (accept: string, want: ('video' | 'image' | 'audio')[], then: (f: Awaited<ReturnType<typeof addFile>>) => void) => {
    const file = await pickFile(accept);
    if (!file) return;
    setBusy(true);
    setMsg('');
    try {
      then(await addFile(file, want));
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return { busy, msg, setMsg, run };
}

function Missing({ show, what }: { show: boolean; what: string }) {
  return show ? <p className="qz-warn" data-testid="media-missing">{what} is not in this browser any more. Add it again.</p> : null;
}

/** Volume as a slider, 0 to 150%. */
function Volume({ value, onChange, label = 'Volume' }: { value: number; onChange: (v: number) => void; label?: string }) {
  return (
    <label className="qz-field">
      <span>
        {label}: {Math.round(value * 100)}%
      </span>
      <input type="range" min={0} max={1.5} step={0.05} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}

// ------------------------------------------------------------- the block

export function MediaSettings({ block, change, missing }: { block: MediaBlock; change: (f: (b: MediaBlock) => MediaBlock) => void; missing: Set<string> }) {
  const add = useAdder();
  const isVideo = block.kind === 'video';
  return (
    <div className="mp" data-testid="media-settings">
      <div className="qz-row">
        <button
          type="button"
          className="btn primary"
          disabled={add.busy}
          data-testid="media-pick"
          onClick={() =>
            void add.run(VIDEO_OR_PICTURE, ['video', 'image'], (f) =>
              change((b) => ({ ...b, src: f.ref, kind: f.kind === 'image' ? 'image' : 'video', name: f.name, length: f.length, trimStart: 0, trimEnd: 0 })),
            )
          }
        >
          {add.busy ? 'Adding…' : block.src ? 'Change file' : 'Pick a video or picture'}
        </button>
        {block.name && <span className="qz-muted mp-name">{block.name}</span>}
      </div>
      {add.msg && <p className="qz-warn">{add.msg}</p>}
      <Missing show={!!block.src && missing.has(block.src)} what={`"${block.name || 'This file'}"`} />
      <div className="sp-chips" role="radiogroup" aria-label="Fit">
        {(
          [
            ['fit', 'Fit (show all of it)'],
            ['fill', 'Fill the screen'],
          ] as const
        ).map(([id, name]) => (
          <button key={id} type="button" role="radio" aria-checked={block.fit === id} className={`sp-chip${block.fit === id ? ' on' : ''}`} onClick={() => change((b) => ({ ...b, fit: id }))}>
            {name}
          </button>
        ))}
        <label className="sp-chip mp-colour" title="Colour around it">
          <input type="color" value={block.bg} aria-label="Colour around it" onChange={(e) => change((b) => ({ ...b, bg: e.target.value }))} />
          Colour around it
        </label>
      </div>
      {isVideo && block.src ? (
        <>
          <p className="qz-muted">
            Plays {clock(mediaLength(block))} of {clock(block.length)}.
          </p>
          <div className="bp-nums">
            <Num label="Cut from start" value={block.trimStart} min={0} max={Math.max(0, Math.floor(block.length - block.trimEnd - 1))} step={0.5} unit=" s" onChange={(v) => change((b) => ({ ...b, trimStart: v }))} />
            <Num label="Cut from end" value={block.trimEnd} min={0} max={Math.max(0, Math.floor(block.length - block.trimStart - 1))} step={0.5} unit=" s" onChange={(v) => change((b) => ({ ...b, trimEnd: v }))} />
          </div>
          <Volume value={block.volume} onChange={(v) => change((b) => ({ ...b, volume: v }))} label="Video sound" />
        </>
      ) : (
        <div className="bp-nums">
          <Num label="On screen for" value={block.seconds} min={1} max={600} step={1} unit=" s" onChange={(v) => change((b) => ({ ...b, seconds: v }))} />
        </div>
      )}
      <div className="bp-toggles">
        {isVideo && <Toggle on={block.mute} label="Mute the video" onChange={(v) => change((b) => ({ ...b, mute: v }))} />}
        <Toggle on={block.hosts} label="Zubo and Dinko over it" onChange={(v) => change((b) => ({ ...b, hosts: v }))} />
      </div>
      <p className="qz-help">Your files stay in this browser, apart from the video (so saving stays quick). A long video of your own works too: the block lasts as long as the clip.</p>
    </div>
  );
}

// ------------------------------------------------------------- overlays

export function OverlaysFold({ block, span, change, missing, fold, pageW = 1920 }: { block: Block; span: { start: number; end: number } | undefined; change: (f: (b: Block) => Block) => void; missing: Set<string>; fold: { open: boolean; onToggle: () => void }; pageW?: number }) {
  const add = useAdder();
  const list = block.overlays ?? [];
  const length = span ? Math.round((span.end - span.start) * 10) / 10 : 60;
  const set = (id: string, f: (o: Overlay) => Overlay) => change((b) => ({ ...b, overlays: (b.overlays ?? []).map((o) => (o.id === id ? f(o) : o)) }));
  return (
    <Fold title="On top: your picture or video" summary={list.length ? `${list.length} on top` : 'None'} testid="block-overlays" {...fold}>
      <p className="qz-help">A logo, an ad or a small video in a box over this block. Drag it on the preview to move it; drag its yellow corner to resize it.</p>
      {list.map((o, i) => (
        <div key={o.id} className="mp-item" data-testid={`overlay-${i}`}>
          <div className="qz-row">
            <b className="mp-name">{o.name || (o.kind === 'video' ? 'Video' : 'Picture')}</b>
            <div className="qz-grow" />
            <button type="button" className="btn icon danger" title="Remove" onClick={() => change((b) => ({ ...b, overlays: (b.overlays ?? []).filter((x) => x.id !== o.id) }))}>
              ×
            </button>
          </div>
          <Missing show={missing.has(o.src)} what={`"${o.name || 'This file'}"`} />
          <div className="bp-nums">
            <Num label="Shows from" value={o.start} min={0} max={Math.max(0, length - 0.5)} step={0.5} unit=" s" onChange={(v) => set(o.id, (x) => ({ ...x, start: v }))} />
            <Num label="Until (0 = the end)" value={o.end} min={0} max={length} step={0.5} unit=" s" onChange={(v) => set(o.id, (x) => ({ ...x, end: v }))} />
          </div>
          <label className="qz-field">
            <span>Comes in with</span>
            <select value={o.enter} onChange={(e) => set(o.id, (x) => ({ ...x, enter: e.target.value }))}>
              <option value="">Just shows</option>
              {ENTRANCES.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>
          <div className="sp-chips" aria-label="Size">
            {(
              [
                ['Small', 380],
                ['Medium', 640],
                ['Big', 1000],
              ] as const
            ).map(([name, w]) => (
              <button key={name} type="button" className={`sp-chip${Math.abs(o.w - w) < 4 ? ' on' : ''}`} onClick={() => set(o.id, (x) => ({ ...x, w, h: Math.round((w * x.h) / x.w), x: Math.min(x.x, 1920 - w - 20) }))}>
                {name}
              </button>
            ))}
            <button type="button" className="sp-chip" onClick={() => set(o.id, (x) => ({ ...x, x: Math.round((1920 - x.w) / 2), y: Math.round((1080 - x.h) / 2) }))}>
              Centre
            </button>
          </div>
          {o.kind === 'video' && (
            <>
              <Volume value={o.volume} onChange={(v) => set(o.id, (x) => ({ ...x, volume: v }))} label="Video sound" />
              <div className="bp-toggles">
                <Toggle on={o.mute} label="Mute" onChange={(v) => set(o.id, (x) => ({ ...x, mute: v }))} />
              </div>
            </>
          )}
        </div>
      ))}
      <button
        type="button"
        className="btn"
        disabled={add.busy}
        data-testid="overlay-add"
        onClick={() => void add.run(VIDEO_OR_PICTURE, ['video', 'image'], (f) => change((b) => ({ ...b, overlays: [...(b.overlays ?? []), newOverlay(f.ref, f.kind === 'video' ? 'video' : 'image', f.name, f.length, f.ratio, pageW)] })))}
      >
        {add.busy ? 'Adding…' : '+ Add a picture or video on top'}
      </button>
      {add.msg && <p className="qz-warn">{add.msg}</p>}
    </Fold>
  );
}

// ------------------------------------------------------------- sounds

type Update = (f: (p: QuizProject) => QuizProject) => void;

export function AudioFold({ p, tl, update, missing, fold }: { p: QuizProject; tl: QuizTimeline; update: Update; missing: Set<string>; fold: { open: boolean; onToggle: () => void } }) {
  const add = useAdder();
  const [rec, setRec] = useState<{ since: number } | null>(null);
  const recorder = useRef<Awaited<ReturnType<typeof startRecording>> | null>(null);
  const list = p.audio ?? [];
  const set = (id: string, f: (a: AudioItem) => AudioItem) => update((q) => ({ ...q, audio: (q.audio ?? []).map((a) => (a.id === id ? f(a) : a)) }));
  const put = (f: Awaited<ReturnType<typeof addFile>>) => update((q) => ({ ...q, audio: [...(q.audio ?? []), newAudio(f.ref, f.name, f.length, q.blocks[0]?.id ?? '', 0)] }));
  return (
    <Fold title="Your own sounds" summary={list.length ? `${list.length} added` : 'None'} testid="video-audio" {...fold}>
      <p className="qz-help">A voice-over, an ad or any MP3, WAV or M4A file. Drag it along the sound row under the timeline to move it. It moves with the block it starts in.</p>
      {list.map((a, i) => {
        const at = audioStart(p, tl.spans, a);
        return (
          <div key={a.id} className="mp-item" data-testid={`audio-${i}`}>
            <div className="qz-row">
              <b className="mp-name">{a.name || 'Sound'}</b>
              <span className="qz-muted">{a.whole ? 'whole video' : at === null ? 'its block is gone' : `at ${clock(at)}`}</span>
              <div className="qz-grow" />
              <button type="button" className="btn icon danger" title="Remove" onClick={() => update((q) => ({ ...q, audio: (q.audio ?? []).filter((x) => x.id !== a.id) }))}>
                ×
              </button>
            </div>
            <Missing show={missing.has(a.src)} what={`"${a.name || 'This sound'}"`} />
            <div className="bp-toggles">
              <Toggle on={a.whole} label="Under the whole video" onChange={(v) => set(a.id, (x) => ({ ...x, whole: v, underVoices: v ? true : x.underVoices }))} />
              <Toggle on={a.duckMusic} label="Music quieter under it" onChange={(v) => set(a.id, (x) => ({ ...x, duckMusic: v }))} />
              <Toggle on={a.underVoices} label="Quieter when the hosts talk" onChange={(v) => set(a.id, (x) => ({ ...x, underVoices: v }))} />
            </div>
            {!a.whole && (
              <label className="qz-field">
                <span>Starts in</span>
                <select value={a.block} onChange={(e) => set(a.id, (x) => ({ ...x, block: e.target.value }))}>
                  {!p.blocks.some((b) => b.id === a.block) && <option value={a.block}>(deleted block)</option>}
                  {p.blocks.map((b, bi) => (
                    <option key={b.id} value={b.id}>
                      {bi + 1}. {blockName(b)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className="bp-nums">
              {!a.whole && <Num label="Seconds into it" value={a.at} min={0} max={600} step={0.5} unit=" s" onChange={(v) => set(a.id, (x) => ({ ...x, at: v }))} />}
              <Num label="Cut from start" value={a.trimStart} min={0} max={Math.max(0, Math.floor(a.length - a.trimEnd - 0.5))} step={0.5} unit=" s" onChange={(v) => set(a.id, (x) => ({ ...x, trimStart: v }))} />
              <Num label="Cut from end" value={a.trimEnd} min={0} max={Math.max(0, Math.floor(a.length - a.trimStart - 0.5))} step={0.5} unit=" s" onChange={(v) => set(a.id, (x) => ({ ...x, trimEnd: v }))} />
              <Num label="Fade in" value={a.fadeIn} min={0} max={10} step={0.5} unit=" s" onChange={(v) => set(a.id, (x) => ({ ...x, fadeIn: v }))} />
              <Num label="Fade out" value={a.fadeOut} min={0} max={10} step={0.5} unit=" s" onChange={(v) => set(a.id, (x) => ({ ...x, fadeOut: v }))} />
            </div>
            <p className="qz-muted">Plays {clock(audioLength(a))} of {clock(a.length)}.</p>
            <Volume value={a.volume} onChange={(v) => set(a.id, (x) => ({ ...x, volume: v }))} />
          </div>
        );
      })}
      <div className="qz-row">
        <button type="button" className="btn" disabled={add.busy || !!rec} data-testid="audio-add" onClick={() => void add.run(SOUND, ['audio'], put)}>
          {add.busy ? 'Adding…' : '+ Add a sound file'}
        </button>
        {rec ? (
          <button
            type="button"
            className="btn danger"
            data-testid="audio-rec-stop"
            onClick={async () => {
              const r = recorder.current;
              recorder.current = null;
              setRec(null);
              if (!r) return;
              add.setMsg('');
              try {
                const file = await r.stop();
                put(await addFile(file, ['audio']));
              } catch (e) {
                add.setMsg(`The recording could not be kept: ${e instanceof Error ? e.message : String(e)}`);
              }
            }}
          >
            ■ Stop recording
          </button>
        ) : (
          <button
            type="button"
            className="btn"
            disabled={add.busy}
            data-testid="audio-rec"
            onClick={async () => {
              add.setMsg('');
              try {
                recorder.current = await startRecording();
                setRec({ since: Date.now() });
              } catch {
                add.setMsg('The microphone could not start. Allow the microphone for this page and try again.');
              }
            }}
          >
            ● Record with the mic
          </button>
        )}
      </div>
      {rec && <p className="qz-muted">Recording… press Stop when you are done.</p>}
      {add.msg && <p className="qz-warn">{add.msg}</p>}
    </Fold>
  );
}

function blockName(b: Block): string {
  if (b.template === 'media') return b.name || 'Your video';
  if (b.template === 'sting') return 'Channel intro';
  if (b.template === 'intro') return 'Intro';
  if (b.template === 'outro') return 'Ending';
  return `${b.template === 'gk4' ? 'Quiz' : 'Game'} · ${b.difficulty}`;
}
