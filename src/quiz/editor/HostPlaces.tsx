/**
 * Where Zubo and Dinko show: for each host, the whole video, only the intro,
 * only picked blocks, or nowhere. In Video settings › Hosts, and as two ticks
 * in each block's Settings. Their voice is heard either way.
 */
import { HOST_SHOWS, hostShows, isRound, setHostInBlock, SPEAKERS, wordsFor, type Block, type HostShow, type QuizProject, type Speaker } from '../model';
import { templateOf } from '../templates';
import { Toggle } from './controls';

type Update = (f: (p: QuizProject) => QuizProject) => void;

/** A short name for a block in a list of ticks. */
export function blockName(b: Block, i: number): string {
  const tpl = templateOf(b.template);
  return `${i + 1}. ${isRound(b) ? `${tpl.name} · ${wordsFor('en').roundTitle(b.difficulty)}` : tpl.name}`;
}

/** One line under "Where they show" when the panel is closed. */
export function hostWhereSum(p: QuizProject): string {
  const name = (who: Speaker) => SPEAKERS.find((s) => s.id === who)?.name ?? who;
  const mode = (who: Speaker) => HOST_SHOWS.find((m) => m.id === (p.hosts[who].show ?? 'all'))?.name ?? '';
  return (['zubo', 'dinko'] as Speaker[]).map((w) => `${name(w)}: ${mode(w)}`).join(' · ');
}

export function HostWhere({ p, update }: { p: QuizProject; update: Update }) {
  const setShow = (who: Speaker, show: HostShow) =>
    update((q) => {
      const art = q.hosts[who];
      // Picking "Picked blocks" the first time starts from where the host shows now.
      const blocks = show === 'some' && !art.blocks?.length ? q.blocks.filter((_, i) => hostShows({ ...q, hosts: { ...q.hosts, on: true } }, who, i)).map((b) => b.id) : art.blocks;
      return { ...q, hosts: { ...q.hosts, [who]: { ...art, show, ...(blocks ? { blocks } : {}) } } };
    });
  return (
    <div className="hp" data-testid="host-where">
      <b className="hp-title">Where they show</b>
      {SPEAKERS.map((s) => {
        const art = p.hosts[s.id];
        const mode = art.show ?? 'all';
        return (
          <div key={s.id} className="hp-host" data-testid={`host-where-${s.id}`}>
            <span className="hp-name">{s.name}</span>
            <div className="seg hp-seg" role="radiogroup" aria-label={`Where ${s.name} shows`}>
              {HOST_SHOWS.map((m) => (
                <button key={m.id} type="button" role="radio" aria-checked={mode === m.id} className={mode === m.id ? 'on' : ''} onClick={() => setShow(s.id, m.id)}>
                  {m.name}
                </button>
              ))}
            </div>
            {mode === 'some' && (
              <div className="hp-blocks">
                {p.blocks.map((b, i) => {
                  const on = (art.blocks ?? []).includes(b.id);
                  return (
                    <label key={b.id} className={`hp-block${on ? ' on' : ''}`}>
                      <input type="checkbox" checked={on} onChange={(e) => update((q) => setHostInBlock(q, s.id, b.id, e.target.checked))} />
                      {blockName(b, i)}
                    </label>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
      <p className="qz-muted">A hidden host’s lines are still heard, as a voice over the picture.</p>
    </div>
  );
}

/** "Zubo here" and "Dinko here" in a block's Settings. */
export function HostHere({ p, block, index, update }: { p: QuizProject; block: Block; index: number; update: Update }) {
  if (!p.hosts.on) return null;
  if (block.template === 'media' && !block.hosts) return null;
  return (
    <>
      {SPEAKERS.map((s) => (
        <Toggle key={s.id} on={hostShows(p, s.id, index)} label={`${s.name} in this block`} onChange={(v) => update((q) => setHostInBlock(q, s.id, block.id, v))} />
      ))}
    </>
  );
}
