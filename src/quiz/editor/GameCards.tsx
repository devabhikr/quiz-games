/**
 * Cards for the game rounds (True or False, A vs B, Spot the odd one, Emoji
 * word, Guess the animal, Name from a letter, Country without vowels). Each
 * game says in its template which parts its card has (a statement and a
 * True/False switch, two pictures with names, a letter and answers…), and
 * this list shows just those. Tap to choose, drop or paste pictures, or paste
 * a whole list to make many cards at once.
 */
import { memo, useState } from 'react';
import { OPTION_LETTERS, type GameBlock, type GameCard } from '../model';
import { parseGameList } from '../templates/roundKit';
import type { FieldSpec, GameSpec } from '../templates/types';
import { move, pickPicture, pictureIn, readPicture } from './util';

interface Props {
  block: GameBlock;
  spec: GameSpec;
  /** Questions before this round (for the numbers Q1, Q2…). */
  before: number;
  change: (f: (b: GameBlock) => GameBlock) => void;
  onFocusCard: (id: string) => void;
}

const TIMES = [3, 4, 5, 6, 7, 8, 10, 12, 15];
const newId = () => Math.random().toString(36).slice(2, 10);

export function GameCards({ block, spec, before, change, onFocusCard }: Props) {
  const [paste, setPaste] = useState(false);
  const [text, setText] = useState('');
  const [note, setNote] = useState<string[]>([]);
  const setCard = (id: string, f: (c: GameCard) => GameCard) => change((b) => ({ ...b, cards: b.cards.map((c) => (c.id === id ? f(c) : c)) }));
  let n = before;
  return (
    <div className="qc-list">
      <div className="qz-row">
        <button type="button" className="btn" data-testid="gc-paste-open" onClick={() => setPaste((v) => !v)}>
          {paste ? 'Close' : 'Paste a list'}
        </button>
        <span className="qz-muted">Tip: paste a picture straight onto a card.</span>
      </div>
      {paste && (
        <div className="qc-paste">
          <textarea data-testid="gc-paste" autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder={spec.pastePlaceholder} />
          <p className="qz-help">{spec.pasteHelp}</p>
          <button
            type="button"
            className="btn primary"
            data-testid="gc-paste-go"
            disabled={!text.trim()}
            onClick={() => {
              const { cards, problems } = parseGameList(text, spec);
              setNote(cards.length ? [`Made ${cards.length} card${cards.length === 1 ? '' : 's'}.`, ...problems] : ['Nothing found. Check the format below the box.', ...problems]);
              if (!cards.length) return;
              // Empty cards at the end make room for the pasted ones.
              change((b) => {
                const keep = b.cards.slice();
                while (keep.length && spec.problem(keep[keep.length - 1]) && !keep[keep.length - 1].prompt.trim() && !keep[keep.length - 1].answer.trim()) keep.pop();
                return { ...b, cards: [...keep, ...cards] };
              });
              setText('');
              setPaste(false);
            }}
          >
            Make cards
          </button>
        </div>
      )}
      {note.length > 0 && (
        <ul className="qz-problems" onClick={() => setNote([])}>
          {note.map((x, i) => (
            <li key={i}>{x}</li>
          ))}
        </ul>
      )}
      {block.cards.map((c, i) => {
        const problem = spec.problem(c);
        if (!problem) n++;
        return (
          <GameCardView
            key={c.id}
            card={c}
            spec={spec}
            label={problem ? `Card ${i + 1}` : `Q${n}`}
            problem={problem}
            roundTime={block.time}
            explain={block.explain}
            first={i === 0}
            last={i === block.cards.length - 1}
            set={setCard}
            onFocus={onFocusCard}
            onMove={(d) => change((b) => ({ ...b, cards: move(b.cards, i, i + d) }))}
            onCopy={() => change((b) => ({ ...b, cards: [...b.cards.slice(0, i + 1), { ...c, id: newId() }, ...b.cards.slice(i + 1)] }))}
            onDelete={() => {
              if ((c.prompt.trim() || c.answer.trim()) && !confirm('Delete this card?')) return;
              change((b) => ({ ...b, cards: b.cards.filter((x) => x.id !== c.id) }));
            }}
          />
        );
      })}
      <button type="button" className="btn qc-add" data-testid="gc-add" onClick={() => change((b) => ({ ...b, cards: [...b.cards, spec.blank()] }))}>
        + Add a card
      </button>
    </div>
  );
}

interface CardProps {
  card: GameCard;
  spec: GameSpec;
  label: string;
  problem: string;
  roundTime: number;
  explain: boolean;
  first: boolean;
  last: boolean;
  set: (id: string, f: (c: GameCard) => GameCard) => void;
  onFocus: (id: string) => void;
  onMove: (d: number) => void;
  onCopy: () => void;
  onDelete: () => void;
}

type Where = 'picture' | 'picture2' | number;

const GameCardView = memo(function GameCardView({ card, spec, label, problem, roundTime, explain, first, last, set, onFocus, onMove, onCopy, onDelete }: CardProps) {
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState<Where | null>(null);
  // An older card is shown (and changed) the way the game keeps cards now.
  const tidy = spec.tidy ?? ((x: GameCard) => x);
  const c = tidy(card);
  const upd = (f: (c: GameCard) => GameCard) => set(c.id, (x) => f(tidy(x)));
  const putPicture = async (file: File | null, where: Where) => {
    if (!file) return;
    setBusy(true);
    try {
      const src = await readPicture(file, typeof where === 'number' ? 800 : 1280);
      upd((x) => (typeof where === 'number' ? { ...x, items: x.items.map((it, k) => (k === where ? { ...it, picture: src } : it)) } : { ...x, [where]: src }));
    } finally {
      setBusy(false);
    }
  };
  const dropProps = (where: Where) => ({
    onDragOver: (e: React.DragEvent) => {
      if (Array.from(e.dataTransfer.types).includes('Files')) {
        e.preventDefault();
        setOver(where);
      }
    },
    onDragLeave: () => setOver(null),
    onDrop: (e: React.DragEvent) => {
      const f = pictureIn(e.dataTransfer);
      setOver(null);
      if (!f) return;
      e.preventDefault();
      e.stopPropagation();
      void putPicture(f, where);
    },
  });
  const firstPicture = spec.fields.find((f) => f.kind === 'picture') as { key: 'picture' | 'picture2' } | undefined;
  const field = (fd: FieldSpec) => {
    switch (fd.kind) {
      case 'long':
        return <textarea key={fd.key} className="qc-q" rows={2} value={c.prompt} placeholder={fd.placeholder ?? fd.label} aria-label={fd.label} onChange={(e) => upd((x) => ({ ...x, prompt: e.target.value }))} />;
      case 'text':
      case 'letter':
      case 'emoji': {
        const key = fd.key;
        return (
          <label key={key} className={`gc-field gc-${fd.kind}`}>
            <span>{fd.label}</span>
            <input value={c[key]} maxLength={fd.kind === 'letter' ? 2 : undefined} placeholder={fd.placeholder} onChange={(e) => upd((x) => ({ ...x, [key]: fd.kind === 'letter' ? e.target.value.toUpperCase() : e.target.value }))} />
          </label>
        );
      }
      case 'truth':
        return (
          <div key="truth" className="gc-truth" role="radiogroup" aria-label={fd.label}>
            {[true, false].map((v) => (
              <button key={String(v)} type="button" role="radio" aria-checked={c.truth === v} className={`${v ? 'yes' : 'no'}${c.truth === v ? ' on' : ''}`} onClick={() => upd((x) => ({ ...x, truth: v }))}>
                {c.truth === v ? '✓ ' : ''}
                {v ? 'True' : 'False'}
              </button>
            ))}
          </div>
        );
      case 'picture': {
        const key = fd.key;
        const src = c[key];
        return (
          <div key={key} className={`qc-pic gc-pic${over === key ? ' over' : ''}`} {...dropProps(key)} onClick={async () => !src && putPicture(await pickPicture(), key)} title="Drop, paste or click to add a picture">
            {src ? (
              <>
                <img src={src} alt="" />
                <button
                  type="button"
                  className="qc-x"
                  title="Remove picture"
                  onClick={(e) => {
                    e.stopPropagation();
                    upd((x) => ({ ...x, [key]: null }));
                  }}
                >
                  ×
                </button>
              </>
            ) : (
              <span>{busy ? 'Adding…' : `+ ${fd.label}`}</span>
            )}
          </div>
        );
      }
      case 'items': {
        const items = c.items.length >= fd.min ? c.items : [...c.items, ...Array.from({ length: fd.min - c.items.length }, () => ({ text: '', picture: null }))];
        const setItems = (f: (l: GameCard['items']) => GameCard['items']) => upd((x) => ({ ...x, items: f(x.items.length >= fd.min ? x.items : items) }));
        return (
          <div key="items" className="gc-items">
            <span className="gc-label">{fd.label}</span>
            <div className="qc-options">
              {items.map((it, i) => {
                const right = fd.pick && c.pick === i;
                return (
                  <div key={i} className={`qc-opt${right ? ' right' : ''}${over === i ? ' over' : ''}`} {...dropProps(i)}>
                    {fd.pick ? (
                      <button type="button" className="qc-letter" title={right ? 'The right answer' : 'Tap to make this the right answer'} aria-pressed={right} onClick={() => upd((x) => ({ ...x, pick: i }))}>
                        {right ? '✓' : OPTION_LETTERS[i]}
                      </button>
                    ) : (
                      <span className="qc-letter">{i + 1}</span>
                    )}
                    <input value={it.text} placeholder={fd.placeholder ?? `${i + 1}`} onChange={(e) => setItems((l) => l.map((v, k) => (k === i ? { ...v, text: e.target.value } : v)))} />
                    {fd.pictures &&
                      (it.picture ? (
                        <button type="button" className="qc-optpic" title="Remove this picture" onClick={() => setItems((l) => l.map((v, k) => (k === i ? { ...v, picture: null } : v)))}>
                          <img src={it.picture} alt="" />
                        </button>
                      ) : (
                        <button type="button" className="qc-optpic empty" title="Add a picture (or drop / paste one)" onClick={async () => putPicture(await pickPicture(), i)}>
                          🖼
                        </button>
                      ))}
                    {items.length > fd.min && (
                      <button type="button" className="qc-optpic" title="Remove" onClick={() => setItems((l) => l.filter((_, k) => k !== i))}>
                        ×
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
            {items.length < fd.max && (
              <button type="button" className="btn gc-more" onClick={() => setItems((l) => [...l, { text: '', picture: null }])}>
                + Add
              </button>
            )}
          </div>
        );
      }
    }
  };
  const top = spec.fields.filter((f) => f.kind === 'long' || f.kind === 'picture');
  const rest = spec.fields.filter((f) => f.kind !== 'long' && f.kind !== 'picture');
  return (
    <div
      className={`qc${problem ? ' qc-bad' : ''}`}
      data-testid="gc"
      onFocusCapture={() => onFocus(c.id)}
      onPaste={(e) => {
        const f = pictureIn(e.clipboardData);
        if (f && firstPicture) {
          e.preventDefault();
          void putPicture(f, firstPicture.key);
        }
      }}
    >
      <div className="qc-head">
        <b>{label}</b>
        <span className={problem ? 'qz-warn' : 'qz-ok'}>{problem || 'Ready'}</span>
        <div className="qz-grow" />
        <label className="qc-time" title="Seconds to think for this card">
          ⏱
          <select value={c.time ?? ''} onChange={(e) => upd((x) => ({ ...x, time: e.target.value ? Number(e.target.value) : null }))}>
            <option value="">{roundTime} s (round)</option>
            {TIMES.map((t) => (
              <option key={t} value={t}>
                {t} s
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="btn icon" title="Move up" disabled={first} onClick={() => onMove(-1)}>
          ↑
        </button>
        <button type="button" className="btn icon" title="Move down" disabled={last} onClick={() => onMove(1)}>
          ↓
        </button>
        <button type="button" className="btn icon" title="Copy" onClick={onCopy}>
          ⧉
        </button>
        <button type="button" className="btn icon danger" title="Delete" onClick={onDelete}>
          ×
        </button>
      </div>
      {top.length > 0 && <div className="qc-top">{top.map(field)}</div>}
      {rest.map(field)}
      <input
        className={`qc-explain${explain ? '' : ' off'}`}
        value={c.explanation}
        placeholder={explain ? 'Explanation after the answer (Zubo says it)' : 'Explanation (turn on "Explain the answer" in the round settings to use it)'}
        onChange={(e) => upd((x) => ({ ...x, explanation: e.target.value }))}
      />
    </div>
  );
});
