/**
 * The panel for the block picked on the timeline: its small settings (timer,
 * pause, questions, explanation, voice, music) and its content (question
 * cards, or the hosts' lines).
 */
import { memo } from 'react';
import { Fold, useFolds } from './Fold';
import { isGame, isRound, newCard, rememberSting, STING_STYLES, type StingBlock, ROUNDS, SPEAKERS, speakerName, uid, wordsFor, type Block, type GameBlock, type IntroBlock, type Line, type OutroBlock, type QuizProject, type Round, type RoundBlock } from '../model';
import { templateOf } from '../templates';
import { GameCards } from './GameCards';
import { QuestionCards } from './QuestionCards';
import { move } from './util';

interface Props {
  p: QuizProject;
  block: Block;
  index: number;
  /** Questions in the rounds before this block. */
  before: number;
  setBlock: (id: string, f: (b: Block) => Block) => void;
  onMove: (from: number, to: number) => void;
  onCopy: (id: string) => void;
  onDelete: (id: string) => void;
  onFocusCard: (cardId: string) => void;
}

/** The closed Settings header: the main choices at a glance. */
function settingsSum(b: Block): string {
  const bits: string[] = [];
  if (isRound(b)) bits.push(wordsFor('en').roundTitle(b.difficulty));
  if (!b.voice) bits.push('no voice');
  if (!b.music) bits.push('no music');
  return bits.join(' · ');
}

export const BlockPanel = memo(function BlockPanel({ p, block, index, before, setBlock, onMove, onCopy, onDelete, onFocusCard }: Props) {
  const tpl = templateOf(block.template);
  const change = <B extends Block>(f: (b: B) => B) => setBlock(block.id, (b) => f(b as B));
  const folds = useFolds('block', 'content');
  return (
    <div className="bp" data-testid="block-panel">
      <div className="bp-head" style={{ ['--c' as string]: tpl.colour }}>
        <span className="tl-dot" />
        <div>
          <b>{isRound(block) ? `${tpl.name} · ${wordsFor('en').roundTitle(block.difficulty)}` : tpl.name}</b>
          <small>{tpl.about}</small>
        </div>
        <div className="qz-grow" />
        <button type="button" className="btn icon" title="Move earlier" disabled={index === 0} onClick={() => onMove(index, index - 1)}>
          ←
        </button>
        <button type="button" className="btn icon" title="Move later" disabled={index === p.blocks.length - 1} onClick={() => onMove(index, index + 1)}>
          →
        </button>
        <button type="button" className="btn icon" title="Copy this block" onClick={() => onCopy(block.id)}>
          ⧉
        </button>
        <button type="button" className="btn icon danger" title="Delete this block" data-testid="block-delete" onClick={() => onDelete(block.id)}>
          ×
        </button>
      </div>

      <Fold title="Settings" summary={settingsSum(block)} testid="block-settings" {...folds.fold('settings')}>
        {isRound(block) && <RoundSettings b={block} change={change} />}
        {block.template === 'intro' && <IntroSettings p={p} b={block} change={change} />}
        {block.template === 'outro' && (
          <label className="qz-field">
            <span>Big text on screen</span>
            <input value={block.title} onChange={(e) => change<OutroBlock>((b) => ({ ...b, title: e.target.value }))} />
          </label>
        )}
        <div className="bp-toggles">
          <Toggle on={block.voice} label="Hosts read it aloud" onChange={(v) => change((b) => ({ ...b, voice: v }))} />
          <Toggle on={block.music} label="Music" onChange={(v) => change((b) => ({ ...b, music: v }))} />
        </div>
      </Fold>

      <Fold title={isRound(block) ? 'Questions' : block.template === 'sting' ? 'Channel intro' : 'What the hosts say'} summary={isRound(block) ? `${block.cards.length} ${block.cards.length === 1 ? "question" : "questions"}` : undefined} testid="block-content" {...folds.fold('content')}>
        {block.template === 'gk4' ? (
          <QuestionCards block={block} before={before} change={change} onFocusCard={onFocusCard} />
        ) : isGame(block) && tpl.game ? (
          <GameCards block={block} spec={tpl.game} before={before} change={(f) => change<GameBlock>(f)} onFocusCard={onFocusCard} />
        ) : isRound(block) ? null : block.template === 'sting' ? (
          <StingSettings block={block} change={(f) => change<StingBlock>(f)} />
        ) : (
          <Lines lines={block.lines} change={(f) => change<IntroBlock | OutroBlock>((b) => ({ ...b, lines: f(b.lines) }))} />
        )}
      </Fold>
    </div>
  );
});

function StingSettings({ block, change }: { block: StingBlock; change: (f: (b: StingBlock) => StingBlock) => void }) {
  const set = (f: (b: StingBlock) => StingBlock) =>
    change((b) => {
      const n = f(b);
      rememberSting(n);
      return n;
    });
  return (
    <div className="sp-sting">
      <label className="qz-field">
        <span>Channel name</span>
        <input value={block.channel} onChange={(e) => set((b) => ({ ...b, channel: e.target.value }))} placeholder="Your channel" />
      </label>
      <div className="sp-chips" role="radiogroup" aria-label="Intro style">
        {STING_STYLES.map((s) => (
          <button key={s.id} type="button" role="radio" aria-checked={block.style === s.id} className={`sp-chip${block.style === s.id ? ' on' : ''}`} onClick={() => set((b) => ({ ...b, style: s.id }))}>
            {s.name}
          </button>
        ))}
      </div>
      <p className="qz-muted">Every new video starts with this. Delete the block to leave it out.</p>
    </div>
  );
}

function Toggle({ on, label, onChange }: { on: boolean; label: string; onChange: (v: boolean) => void }) {
  return (
    <button type="button" className={`toggle${on ? ' on' : ''}`} role="switch" aria-checked={on} onClick={() => onChange(!on)}>
      <span className="toggle-knob" />
      {label}
    </button>
  );
}

function Num({ label, value, min, max, step, unit, onChange, testid }: { label: string; value: number; min: number; max: number; step: number; unit: string; onChange: (v: number) => void; testid?: string }) {
  const set = (v: number) => onChange(Math.round(Math.max(min, Math.min(max, v)) * 10) / 10);
  return (
    <div className="num" data-testid={testid}>
      <span>{label}</span>
      <div className="num-box">
        <button type="button" className="btn icon" onClick={() => set(value - step)} disabled={value <= min}>
          −
        </button>
        <b>
          {value}
          {unit}
        </b>
        <button type="button" className="btn icon" onClick={() => set(value + step)} disabled={value >= max}>
          +
        </button>
      </div>
    </div>
  );
}

function RoundSettings({ b, change }: { b: RoundBlock; change: <B extends Block>(f: (b: B) => B) => void }) {
  const c = (f: (b: RoundBlock) => RoundBlock) => change<RoundBlock>(f);
  const spec = isGame(b) ? templateOf(b.template).game : undefined;
  return (
    <>
      <div className="seg" role="radiogroup" aria-label="Difficulty">
        {ROUNDS.map((r: Round) => (
          <button key={r} type="button" role="radio" aria-checked={b.difficulty === r} className={b.difficulty === r ? `on ${r}` : r} onClick={() => c((x) => ({ ...x, difficulty: r }))}>
            {wordsFor('en').round[r]}
          </button>
        ))}
      </div>
      <div className="bp-nums">
        <Num label="Timer" value={b.time} min={2} max={30} step={1} unit=" s" onChange={(v) => c((x) => ({ ...x, time: v }))} testid="set-timer" />
        <Num label="Pause before answer" value={b.pause} min={0} max={5} step={0.5} unit=" s" onChange={(v) => c((x) => ({ ...x, pause: v }))} />
        <Num
          label="Questions"
          value={b.cards.length}
          min={1}
          max={50}
          step={1}
          unit=""
          testid="set-count"
          onChange={(v) =>
            c((x) => {
              if (v > x.cards.length) {
                if (x.template === 'gk4') return { ...x, cards: [...x.cards, ...Array.from({ length: v - x.cards.length }, () => newCard())] };
                const blank = spec?.blank;
                return blank ? { ...x, cards: [...x.cards, ...Array.from({ length: v - x.cards.length }, () => blank())] } : x;
              }
              const cut: { id: string }[] = x.cards.slice(v);
              if (cut.some((k) => ('question' in k ? (k.question as string) : ((k as { prompt?: string }).prompt ?? '')).trim()) && !confirm(`Remove the last ${cut.length === 1 ? 'question' : `${cut.length} questions`}?`)) return x;
              return { ...x, cards: x.cards.slice(0, v) } as RoundBlock;
            })
          }
        />
      </div>
      <div className="bp-toggles">
        <Toggle on={b.explain} label="Explain the answer" onChange={(v) => c((x) => ({ ...x, explain: v }))} />
        <Toggle on={b.dinkoGuess} label="Dinko guesses (wrong)" onChange={(v) => c((x) => ({ ...x, dinkoGuess: v }))} />
      </div>
    </>
  );
}

function IntroSettings({ p, b, change }: { p: QuizProject; b: IntroBlock; change: <B extends Block>(f: (b: B) => B) => void }) {
  return (
    <>
      <label className="qz-field">
        <span>Today’s game (said as {'{game}'})</span>
        <input value={b.game} placeholder={p.title} onChange={(e) => change<IntroBlock>((x) => ({ ...x, game: e.target.value }))} />
      </label>
      <div className="bp-toggles">
        <Toggle on={b.subscribe} label="Subscribe button" onChange={(v) => change<IntroBlock>((x) => ({ ...x, subscribe: v }))} />
      </div>
    </>
  );
}

function Lines({ lines, change }: { lines: Line[]; change: (f: (l: Line[]) => Line[]) => void }) {
  const set = (id: string, f: (l: Line) => Line) => change((ls) => ls.map((l) => (l.id === id ? f(l) : l)));
  return (
    <div className="lines">
      {lines.map((l, i) => (
        <div key={l.id} className={`line ${l.who}`}>
          <button type="button" className="line-who" title="Tap to switch who says it" onClick={() => set(l.id, (x) => ({ ...x, who: x.who === 'zubo' ? 'dinko' : 'zubo' }))}>
            {speakerName(l.who)}
          </button>
          <input value={l.text} onChange={(e) => set(l.id, (x) => ({ ...x, text: e.target.value }))} placeholder="What they say" />
          <button type="button" className="btn icon" title="Move up" disabled={i === 0} onClick={() => change((ls) => move(ls, i, i - 1))}>
            ↑
          </button>
          <button type="button" className="btn icon danger" title="Delete" onClick={() => change((ls) => ls.filter((x) => x.id !== l.id))}>
            ×
          </button>
        </div>
      ))}
      <div className="qz-row">
        {SPEAKERS.map((s) => (
          <button key={s.id} type="button" className="btn" onClick={() => change((ls) => [...ls, { id: uid(), who: s.id, text: '' }])}>
            + {s.name} line
          </button>
        ))}
      </div>
      <p className="qz-help">
        {'{game}'} becomes today’s game and {'{count}'} the number of questions. Each line shows in a speech bubble while it is said.
      </p>
    </div>
  );
}
