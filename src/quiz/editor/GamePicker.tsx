/**
 * The game picker that "New" opens: one card per game with a small picture of
 * how it looks, so a new video starts with that game's rounds. The same small
 * pictures show in the "Add block" menu.
 */
import { useEffect, useRef, useState } from 'react';
import { builtinHosts } from '../draw/hosts';
import type { TemplateId } from '../model';
import { drawFrame, type Assets } from '../render';
import { GAME_KINDS, startProject } from '../starters';
import { templateOf } from '../templates';
import type { GameQuestion } from '../templates/roundKit';
import { buildTimeline } from '../timeline';
import { makeCanvas } from './util';

const TW = 320;
const TH = 180;
const thumbs = new Map<TemplateId, string>();
let hosts: Assets['hosts'] | null = null;

/** A small picture of a game's first question with the answer showing (made once, then kept). */
function thumbOf(kind: TemplateId): string {
  const done = thumbs.get(kind);
  if (done) return done;
  const p = startProject('thumb', kind, true);
  // Only the Easy round, so the picture is of the first question.
  p.blocks = p.blocks.filter((b) => b.template === kind).slice(0, 1);
  const tl = buildTimeline(p);
  const q = tl.scenes.find((s) => s.kind === 'question');
  hosts ??= builtinHosts(makeCanvas);
  const cv = makeCanvas(TW, TH);
  const c = cv.getContext('2d');
  if (!c) return '';
  const t = q ? q.start + ((q.data as GameQuestion).times?.reveal ?? 0) + 0.9 : 1;
  drawFrame(c, p, tl, { images: new Map(), hosts, makeCanvas }, t, TW / 1920, () => [makeCanvas(TW, TH), makeCanvas(TW, TH)]);
  const url = cv.toDataURL('image/jpeg', 0.82);
  thumbs.set(kind, url);
  return url;
}

/** A game's small picture. It is drawn after the first paint so menus open at once. */
export function GameThumb({ kind, className = 'gp-thumb' }: { kind: TemplateId; className?: string }) {
  const [url, setUrl] = useState(() => thumbs.get(kind) ?? '');
  useEffect(() => {
    if (url) return;
    const id = window.setTimeout(() => {
      try {
        setUrl(thumbOf(kind));
      } catch {
        /* a picture that can't be drawn just stays a coloured box */
      }
    }, 0);
    return () => window.clearTimeout(id);
  }, [kind, url]);
  return url ? <img className={className} src={url} alt="" /> : <span className={className} style={{ background: templateOf(kind).colour }} />;
}

interface Props {
  onPick: (kind: TemplateId, sample: boolean) => void;
  onClose: () => void;
  /** Starting a Short (tall, a minute or less) instead of a long video. */
  short?: boolean;
}

export function GamePicker({ onPick, onClose, short = false }: Props) {
  const [sample, setSample] = useState(true);
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    first.current?.focus();
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose]);

  return (
    <div className="gp-back" onClick={onClose}>
      <div className="gp" role="dialog" aria-modal="true" aria-label={short ? 'Start a new Short' : 'Start a new video'} onClick={(e) => e.stopPropagation()} data-testid="game-picker">
        <div className="gp-head">
          <div>
            <h2>{short ? 'Start a new Short' : 'Start a new video'}</h2>
            <p className="qz-muted">
              {short
                ? 'Pick a game. The Short is tall (9:16) and starts straight with a few questions, then a quick goodbye. Keep it under a minute.'
                : 'Pick a game. The video gets an intro, an Easy, a Medium and a Hard round of it, and the ending. You can mix in other games later with + Add block.'}
            </p>
          </div>
          <button type="button" className="btn icon" aria-label="Close" onClick={onClose}>
            ×
          </button>
        </div>
        <div className="gp-grid">
          {GAME_KINDS.map((k, i) => {
            const t = templateOf(k);
            return (
              <button key={k} ref={i === 0 ? first : undefined} type="button" className="gp-card" onClick={() => onPick(k, sample)} data-testid={`pick-${k}`}>
                <GameThumb kind={k} />
                <b>{t.name}</b>
                <small>{t.about}</small>
              </button>
            );
          })}
        </div>
        <label className="gp-sample">
          <input type="checkbox" checked={sample} onChange={(e) => setSample(e.target.checked)} />
          Start with sample questions (untick for empty cards)
        </label>
      </div>
    </div>
  );
}
