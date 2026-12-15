/**
 * Question cards for a game round: one card per question. Type the question,
 * tap an option to mark it right (it turns green), drop or paste a picture on
 * the question or on an option, or paste a whole list to make many cards at
 * once.
 */
import { memo, useState } from 'react';
import { cardProblem, looksLikeList, newCard, OPTION_LETTERS, parseQuestionList, type Card, type Gk4Block } from '../model';
import { move, pickPicture, pictureIn, readPicture } from './util';

interface Props {
  block: Gk4Block;
  /** Questions before this round (for the numbers Q1, Q2…). */
  before: number;
  change: (f: (b: Gk4Block) => Gk4Block) => void;
  /** Show this card in the preview. */
  onFocusCard: (id: string) => void;
}

const TIMES = [3, 4, 5, 6, 7, 8, 10, 12, 15];

export function QuestionCards({ block, before, change, onFocusCard }: Props) {
  const [paste, setPaste] = useState(false);
  const [note, setNote] = useState<string[]>([]);
  const setCard = (id: string, f: (c: Card) => Card) => change((b) => ({ ...b, cards: b.cards.map((c) => (c.id === id ? f(c) : c)) }));
  /** Adds pasted cards after card `after` (replacing it when it is still empty). */
  const addList = (cards: Card[], after?: string) =>
    change((b) => {
      const i = after ? b.cards.findIndex((c) => c.id === after) : b.cards.length - 1;
      const replace = i >= 0 && !b.cards[i].question.trim() && b.cards[i].options.every((o) => !o.trim());
      const list = b.cards.slice();
      list.splice(replace ? i : i + 1, replace ? 1 : 0, ...cards);
      return { ...b, cards: list };
    });
  let n = before;
  return (
    <div className="qc-list">
      <div className="qz-row">
        <button type="button" className="btn" data-testid="qc-paste-open" onClick={() => setPaste((v) => !v)}>
          {paste ? 'Close' : 'Paste a list of questions'}
        </button>
        <span className="qz-muted">Tip: paste a picture straight onto a card.</span>
      </div>
      {paste && (
        <PasteList
          onDone={(text) => {
            const { cards, problems } = parseQuestionList(text);
            setNote(cards.length ? [`Made ${cards.length} card${cards.length === 1 ? '' : 's'}.`, ...problems] : ['No questions found. Check the format below the box.', ...problems]);
            if (cards.length) {
              addList(cards);
              setPaste(false);
            }
          }}
        />
      )}
      {note.length > 0 && (
        <ul className="qz-problems" onClick={() => setNote([])}>
          {note.map((x, i) => (
            <li key={i}>{x}</li>
          ))}
        </ul>
      )}
      {block.cards.map((c, i) => {
        const problem = cardProblem(c);
        if (!problem) n++;
        return (
          <QuestionCard
            key={c.id}
            card={c}
            label={problem ? `Card ${i + 1}` : `Q${n}`}
            problem={problem}
            roundTime={block.time}
            explain={block.explain}
            first={i === 0}
            last={i === block.cards.length - 1}
            set={setCard}
            onFocus={onFocusCard}
            onList={(text) => {
              const { cards, problems } = parseQuestionList(text);
              if (cards.length < 2) return false;
              addList(cards, c.id);
              setNote([`Made ${cards.length} cards from the paste.`, ...problems]);
              return true;
            }}
            onMove={(d) => change((b) => ({ ...b, cards: move(b.cards, i, i + d) }))}
            onCopy={() => change((b) => ({ ...b, cards: [...b.cards.slice(0, i + 1), { ...c, id: newCard().id }, ...b.cards.slice(i + 1)] }))}
            onDelete={() => {
              if (c.question.trim() && !confirm('Delete this question?')) return;
              change((b) => ({ ...b, cards: b.cards.filter((x) => x.id !== c.id) }));
            }}
          />
        );
      })}
      <button type="button" className="btn qc-add" data-testid="qc-add" onClick={() => change((b) => ({ ...b, cards: [...b.cards, newCard()] }))}>
        + Add a question
      </button>
    </div>
  );
}

function PasteList({ onDone }: { onDone: (text: string) => void }) {
  const [text, setText] = useState('');
  return (
    <div className="qc-paste">
      <textarea
        data-testid="qc-paste"
        autoFocus
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={'Which animal is the King of the Jungle?\nLion *\nTiger\nBear\nElephant\n\nHow many legs does a spider have?\n6\n4\n8 *\n10'}
      />
      <p className="qz-help">
        One question, then its options on the next lines, with a <b>*</b> after the right one. Leave an empty line between questions. Rows copied from Google Sheets or Excel work too (question, A, B, C, D, answer, explanation). "Answer: B" and "Explanation: …" lines work as well.
      </p>
      <button type="button" className="btn primary" data-testid="qc-paste-go" disabled={!text.trim()} onClick={() => onDone(text)}>
        Make cards
      </button>
    </div>
  );
}

interface CardProps {
  card: Card;
  label: string;
  problem: string;
  roundTime: number;
  explain: boolean;
  first: boolean;
  last: boolean;
  set: (id: string, f: (c: Card) => Card) => void;
  onFocus: (id: string) => void;
  /** A pasted list of questions: returns true when it made cards. */
  onList: (text: string) => boolean;
  onMove: (d: number) => void;
  onCopy: () => void;
  onDelete: () => void;
}

const QuestionCard = memo(function QuestionCard({ card: c, label, problem, roundTime, explain, first, last, set, onFocus, onList, onMove, onCopy, onDelete }: CardProps) {
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState<number | 'q' | null>(null);
  const upd = (f: (c: Card) => Card) => set(c.id, f);
  /** Puts a picture on the question ('q') or on option i. */
  const putPicture = async (file: File | null, where: number | 'q') => {
    if (!file) return;
    setBusy(true);
    try {
      const src = await readPicture(file, where === 'q' ? 1280 : 600);
      upd((x) => (where === 'q' ? { ...x, picture: src } : { ...x, optionPictures: x.optionPictures.map((p, k) => (k === where ? src : p)) }));
    } finally {
      setBusy(false);
    }
  };
  const dropProps = (where: number | 'q') => ({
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
  /** Pasting a picture: onto the option being typed in, else onto the question. */
  const onPaste = (e: React.ClipboardEvent, where: number | 'q') => {
    const f = pictureIn(e.clipboardData);
    if (f) {
      e.preventDefault();
      e.stopPropagation();
      void putPicture(f, where);
      return;
    }
    if (where === 'q') {
      const text = e.clipboardData.getData('text/plain');
      if (looksLikeList(text) && onList(text)) e.preventDefault();
    }
  };
  const nOpt = c.options.length;
  return (
    <div
      className={`qc${problem ? ' qc-bad' : ''}`}
      data-testid="qc"
      onFocusCapture={() => onFocus(c.id)}
      onPaste={(e) => {
        const f = pictureIn(e.clipboardData);
        if (f) {
          e.preventDefault();
          void putPicture(f, 'q');
        }
      }}
    >
      <div className="qc-head">
        <b>{label}</b>
        <span className={problem ? 'qz-warn' : 'qz-ok'}>{problem || 'Ready'}</span>
        <div className="qz-grow" />
        <label className="qc-time" title="Seconds to think for this question">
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
      <div className="qc-top">
        <textarea
          className="qc-q"
          data-testid="qc-question"
          rows={2}
          value={c.question}
          placeholder="Type the question (or paste a whole list of questions here)"
          onChange={(e) => upd((x) => ({ ...x, question: e.target.value }))}
          onPaste={(e) => {
            e.stopPropagation();
            onPaste(e, 'q');
          }}
        />
        <div className={`qc-pic${over === 'q' ? ' over' : ''}`} {...dropProps('q')} onClick={async () => !c.picture && putPicture(await pickPicture(), 'q')} title="Drop, paste or click to add a picture">
          {c.picture ? (
            <>
              <img src={c.picture} alt="" />
              <button
                type="button"
                className="qc-x"
                title="Remove picture"
                onClick={(e) => {
                  e.stopPropagation();
                  upd((x) => ({ ...x, picture: null }));
                }}
              >
                ×
              </button>
            </>
          ) : (
            <span>{busy ? 'Adding…' : '+ Picture'}</span>
          )}
        </div>
      </div>
      <div className="qc-options">
        {c.options.map((o, i) => {
          const right = c.answer === i;
          const pic = c.optionPictures[i];
          return (
            <div
              key={i}
              className={`qc-opt${right ? ' right' : ''}${over === i ? ' over' : ''}`}
              data-testid={`qc-opt-${i}`}
              {...dropProps(i)}
              onClick={(e) => {
                if ((e.target as HTMLElement).closest('input, button')) return;
                upd((x) => ({ ...x, answer: i }));
              }}
            >
              <button type="button" className="qc-letter" title={right ? 'The right answer' : 'Tap to make this the right answer'} aria-pressed={right} onClick={() => upd((x) => ({ ...x, answer: i }))}>
                {right ? '✓' : OPTION_LETTERS[i]}
              </button>
              <input
                value={o}
                placeholder={i < 2 ? `Option ${OPTION_LETTERS[i]}` : `Option ${OPTION_LETTERS[i]} (optional)`}
                onChange={(e) => upd((x) => ({ ...x, options: x.options.map((v, k) => (k === i ? e.target.value : v)) }))}
                onPaste={(e) => {
                  e.stopPropagation();
                  onPaste(e, i);
                }}
              />
              {pic ? (
                <button type="button" className="qc-optpic" title="Remove this picture" onClick={() => upd((x) => ({ ...x, optionPictures: x.optionPictures.map((p, k) => (k === i ? null : p)) }))}>
                  <img src={pic} alt="" />
                </button>
              ) : (
                <button type="button" className="qc-optpic empty" title="Add a picture to this option (or drop / paste one)" onClick={async () => putPicture(await pickPicture(), i)}>
                  🖼
                </button>
              )}
            </div>
          );
        })}
        {nOpt < 4 && <span />}
      </div>
      <input
        className={`qc-explain${explain ? '' : ' off'}`}
        value={c.explanation}
        placeholder={explain ? 'Explanation after the answer (Zubo says it)' : 'Explanation (turn on "Explain the answer" in the round settings to use it)'}
        onChange={(e) => upd((x) => ({ ...x, explanation: e.target.value }))}
      />
    </div>
  );
});
