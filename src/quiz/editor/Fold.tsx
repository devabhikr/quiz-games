/**
 * A section of the side panel that opens and closes, like a drop-down.
 * Sections of one group open one at a time, and the panel remembers which one
 * was open, so the panel stays short and the timeline stays in reach.
 */
import { useCallback, useState, type ReactNode } from 'react';

const KEY = 'quiz-games-open-';

function read(group: string, fallback: string): string {
  try {
    return globalThis.localStorage?.getItem(KEY + group) ?? fallback;
  } catch {
    return fallback;
  }
}

/** Which section of `group` is open ('' = none), remembered between visits. */
export function useFolds(group: string, fallback = '') {
  const [open, setOpenState] = useState(() => read(group, fallback));
  const setOpen = useCallback(
    (id: string) => {
      setOpenState(id);
      try {
        globalThis.localStorage?.setItem(KEY + group, id);
      } catch {
        /* private mode: still works, just not remembered */
      }
    },
    [group],
  );
  /** Props for one section: open it, or close it if it is already open. */
  const fold = (id: string) => ({ open: open === id, onToggle: () => setOpen(open === id ? '' : id) });
  return { open, setOpen, fold };
}

interface FoldProps {
  title: ReactNode;
  /** A short line shown on the closed header (what is picked now). */
  summary?: ReactNode;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
  testid?: string;
  /** A smaller section inside another one. */
  small?: boolean;
}

export function Fold({ title, summary, open, onToggle, children, testid, small }: FoldProps) {
  return (
    <section className={`fold${open ? ' open' : ''}${small ? ' small' : ''}`} data-testid={testid}>
      <button type="button" className="fold-head" aria-expanded={open} onClick={onToggle}>
        <span className="fold-arrow" aria-hidden="true">
          ▸
        </span>
        <span className="fold-title">{title}</span>
        {summary !== undefined && summary !== '' && <span className="fold-sum">{summary}</span>}
      </button>
      {open && <div className="fold-body">{children}</div>}
    </section>
  );
}
