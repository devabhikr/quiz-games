/**
 * A whole video as JSON: paste or open a .json file to build the video, add
 * the pictures by file name, export the open video, and copy the master
 * prompt for an AI. Everything stays editable by hand after the import.
 */
import { useEffect, useMemo, useState } from 'react';
import { fillPictures, fromJson, missingPictures, pictureList, pictureListText, toJson } from '../jsonVideo';
import type { QuizProject } from '../model';
import { Fold } from './Fold';
import { copyText, fetchLinks, MASTER_PROMPT, pickFiles, readWanted } from './pictureFiles';
import { download, fileName, newId } from './util';

type Update = (f: (p: QuizProject) => QuizProject) => void;

/** Adds picked pictures (and https links) to the video; returns a line to show. */
async function addPictures(p: QuizProject, files: File[], update: Update): Promise<string> {
  const { map, used, other } = await readWanted(p, files);
  const { links, failed } = await fetchLinks(p);
  const { filled } = fillPictures(p, map, links);
  if (filled.length) update((q) => fillPictures(q, map, links).project);
  const left = missingPictures(fillPictures(p, map, links).project).length;
  const parts = [`Added ${filled.length} picture${filled.length === 1 ? '' : 's'}.`];
  if (files.length && !used) parts.push('None of the picked files has a name from the list.');
  if (other) parts.push(`${other} other file${other === 1 ? ' was' : 's were'} not used.`);
  if (failed.length) parts.push(`${failed.length} link${failed.length === 1 ? '' : 's'} could not be fetched (the site does not allow it): save ${failed.length === 1 ? 'that picture' : 'those pictures'} and add by name.`);
  parts.push(left ? `${left} still missing.` : 'All pictures are in.');
  return parts.join(' ');
}

/** The JSON window (from the JSON button at the top). */
export function JsonDialog({ p, onClose, onBuild }: { p: QuizProject; onClose: () => void; onBuild: (next: QuizProject, note: string) => void }) {
  const [text, setText] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [inside, setInside] = useState(false);
  const [msg, setMsg] = useState('');
  const check = useMemo(() => (text.trim() ? fromJson(text, 'check', p) : null), [text, p]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose]);

  const build = async () => {
    const r = fromJson(text, newId(), p);
    if (!r.project) return;
    setBusy(true);
    let next = r.project;
    let note = `Built "${next.title}" from JSON. Everything can be changed by hand now.`;
    if (r.notes) note += ` Notes in the JSON: ${r.notes}`;
    if (r.wanted.length) {
      const { map } = await readWanted(next, files);
      const { links } = await fetchLinks(next);
      next = fillPictures(next, map, links).project;
      const left = missingPictures(next).length;
      note += left ? ` ${left} of ${r.wanted.length} pictures are still missing: see Video settings > Pictures.` : ` All ${r.wanted.length} pictures are in.`;
    }
    setBusy(false);
    onBuild(next, note);
  };

  const openJson = async () => {
    const [f] = await pickFiles(false, '');
    if (f) setText(await f.text());
  };

  const exported = () => toJson(p, { pictures: inside });

  return (
    <div className="gp-back" onClick={onClose}>
      <div className="gp js" role="dialog" aria-modal="true" aria-label="Video from JSON" onClick={(e) => e.stopPropagation()} data-testid="json-dialog">
        <div className="gp-head">
          <div>
            <h2>Video from JSON</h2>
            <p className="qz-muted">Paste the JSON an AI made with the master prompt, or open a .json file. Build video makes a new video with every block; you can change anything by hand after.</p>
          </div>
          <button type="button" className="btn icon" aria-label="Close" onClick={onClose}>
            ×
          </button>
        </div>

        <div className="qz-row js-tools">
          <button type="button" className="btn" data-testid="copy-prompt" onClick={async () => setMsg((await copyText(MASTER_PROMPT)) ? 'Master prompt copied. Paste it into any AI chat and fill in "My video" at the end.' : 'Could not copy here. Use Download instead.')}>
            Copy master prompt
          </button>
          <button type="button" className="btn" onClick={() => download(new Blob([MASTER_PROMPT], { type: 'text/markdown' }), 'master-prompt.md')}>
            Download master prompt
          </button>
        </div>

        <h3 className="js-h">Import</h3>
        <textarea className="js-text" value={text} onChange={(e) => setText(e.target.value)} placeholder='{ "title": "Guess the Animal", "mode": "long", "blocks": [ … ] }' spellCheck={false} aria-label="JSON of a video" data-testid="json-text" />
        <div className="qz-row">
          <button type="button" className="btn" onClick={() => void openJson()}>
            Open .json file
          </button>
          <button type="button" className="btn" onClick={async () => setFiles(await pickFiles(false))}>
            Pick pictures
          </button>
          <button type="button" className="btn" onClick={async () => setFiles(await pickFiles(true))}>
            Pick a folder
          </button>
          {files.length > 0 && <span className="qz-muted">{files.length} files picked</span>}
          <div className="qz-grow" />
          <button type="button" className="btn primary" disabled={!check?.project || busy} onClick={() => void build()} data-testid="json-build">
            {busy ? 'Building…' : 'Build video'}
          </button>
        </div>
        {check && <JsonCheck notes={check.notes ?? ''} errors={check.errors} warnings={check.warnings} pictures={check.project ? pictureListText({ ...check.project }) : ''} count={check.wanted.length} />}

        <h3 className="js-h">Export this video</h3>
        <p className="qz-muted">Saves "{p.title}" in the same format, to keep, share or give to an AI to change.</p>
        <label className="gp-sample">
          <input type="checkbox" checked={inside} onChange={(e) => setInside(e.target.checked)} />
          Put the pictures inside the file (a much bigger file)
        </label>
        <div className="qz-row">
          <button type="button" className="btn" data-testid="json-export" onClick={() => {
            const { text: t, left } = exported();
            download(new Blob([t], { type: 'application/json' }), `${fileName(p.title)}.json`);
            setMsg(left.length ? `Downloaded. Not in the JSON: ${left.join(', ')}.` : 'Downloaded.');
          }}>
            Download JSON
          </button>
          <button type="button" className="btn" onClick={async () => {
            const { text: t } = exported();
            setMsg((await copyText(t)) ? 'JSON copied.' : 'Could not copy here. Use Download instead.');
          }}>
            Copy JSON
          </button>
        </div>
        {msg && <p className="qz-muted js-msg">{msg}</p>}
      </div>
    </div>
  );
}

function JsonCheck({ notes, errors, warnings, pictures, count }: { notes: string; errors: string[]; warnings: string[]; pictures: string; count: number }) {
  return (
    <div className="js-check" data-testid="json-check">
      {notes && (
        <p className="js-notes" data-testid="json-notes">
          <b>Notes from the JSON:</b> {notes}
        </p>
      )}
      {errors.map((e, i) => (
        <p key={`e${i}`} className="js-err">
          {e}
        </p>
      ))}
      {!errors.length && <p className="qz-ok">Looks good{warnings.length ? `, with ${warnings.length} thing${warnings.length === 1 ? '' : 's'} to check` : ''}. {count ? `It asks for ${count} picture${count === 1 ? '' : 's'}.` : ''}</p>}
      {warnings.map((w, i) => (
        <p key={`w${i}`} className="qz-warn">
          {w}
        </p>
      ))}
      {count > 0 && (
        <details>
          <summary>Picture names this video wants</summary>
          <pre className="js-names">{pictures.replace(/ {2}\(missing\)/g, '')}</pre>
        </details>
      )}
    </div>
  );
}

/** Video settings > Pictures: every picture the JSON asked for, found or missing, and adding them by name. */
export function PicturesFold({ p, update, fold }: { p: QuizProject; update: Update; fold: { open: boolean; onToggle: () => void } }) {
  const items = pictureList(p);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  if (!items.length) return null;
  const missing = items.filter((x) => !x.found).length;
  const groups = new Map<string, typeof items>();
  for (const x of items) groups.set(x.w.section, [...(groups.get(x.w.section) ?? []), x]);
  const add = async (folder: boolean | null) => {
    const files = folder === null ? [] : await pickFiles(folder);
    if (folder !== null && !files.length) return;
    setBusy(true);
    setMsg(await addPictures(p, files, update));
    setBusy(false);
  };
  const hasLinks = items.some((x) => !x.found && x.w.url);
  return (
    <Fold title="Pictures" summary={missing ? `${missing} missing` : `${items.length} found`} testid="fold-pictures" {...fold}>
      <p className="qz-muted">Name your pictures like this (.jpg or .webp work too), then pick them or their folder. Only these names are used.</p>
      <div className="qz-row">
        <button type="button" className="btn primary" disabled={busy} onClick={() => void add(false)} data-testid="add-pictures">
          Pick pictures
        </button>
        <button type="button" className="btn" disabled={busy} onClick={() => void add(true)}>
          Pick a folder
        </button>
        {hasLinks && (
          <button type="button" className="btn" disabled={busy} onClick={() => void add(null)}>
            Get link pictures
          </button>
        )}
      </div>
      <div className="qz-row">
        <button type="button" className="btn" onClick={async () => setMsg((await copyText(pictureListText(p))) ? 'All names copied.' : 'Could not copy here.')} data-testid="copy-names">
          Copy all names
        </button>
        {missing > 0 && (
          <button type="button" className="btn" onClick={async () => setMsg((await copyText(pictureListText(p, 'missing'))) ? 'Missing names copied.' : 'Could not copy here.')}>
            Copy missing
          </button>
        )}
      </div>
      {busy && <p className="qz-muted">Adding pictures…</p>}
      {msg && <p className="qz-muted">{msg}</p>}
      <div className="pics-list">
        {[...groups].map(([section, xs]) => (
          <div key={section} className="pics-group">
            <b>{section}</b>
            {xs.map(({ w, found }) => (
              <div key={`${w.card}${w.slot}`} className={`pics-row${found ? ' found' : ' missing'}`} data-testid="picture-row">
                <code>{w.name}</code>
                <span>
                  {w.what.replace(/^Round \d+ · /, '')}
                  {w.note ? ` (${w.note})` : ''}
                  {w.also ? ` · or ${w.also}` : ''}
                </span>
                <em>{found ? '✓' : 'missing'}</em>
              </div>
            ))}
          </div>
        ))}
      </div>
    </Fold>
  );
}

/** The yellow box before export when pictures are still missing. */
export function MissingPicturesNote({ p }: { p: QuizProject }) {
  const missing = missingPictures(p);
  if (!missing.length) return null;
  return (
    <div className="pics-warn" data-testid="pictures-missing">
      <b>
        {missing.length} picture{missing.length === 1 ? ' is' : 's are'} still missing
      </b>
      <span>
        {missing
          .slice(0, 8)
          .map((w) => w.name)
          .join(', ')}
        {missing.length > 8 ? ` and ${missing.length - 8} more` : ''}. Add them in Video settings &gt; Pictures, or export without them.
      </span>
    </div>
  );
}
