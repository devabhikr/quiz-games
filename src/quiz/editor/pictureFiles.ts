/**
 * Pictures for a JSON video: picking many files (or a folder), reading only
 * the ones the video asks for, and fetching https links.
 */
import { nameKey, missingPictures } from '../jsonVideo';
import type { QuizProject } from '../model';
import { readPicture } from './util';
import doc from '../../../docs/master-prompt.md?raw';

/** The master prompt to paste into an AI (the part under the first --- line). */
export const MASTER_PROMPT = (() => {
  const i = doc.indexOf('\n---\n');
  return (i >= 0 ? doc.slice(i + 5) : doc).trim() + '\n';
})();

/** Opens the file picker for many pictures, or for a whole folder. */
export function pickFiles(folder: boolean, accept = 'image/*'): Promise<File[]> {
  return new Promise((res) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.multiple = true;
    if (folder) (input as HTMLInputElement & { webkitdirectory: boolean }).webkitdirectory = true;
    input.onchange = () => res(Array.from(input.files ?? []));
    input.oncancel = () => res([]);
    input.click();
  });
}

/** Reads the picked files whose names the video asks for (others are not read). */
export async function readWanted(p: QuizProject, files: File[]): Promise<{ map: Map<string, string>; used: number; other: number }> {
  const keys = new Set<string>();
  for (const w of p.wanted ?? []) {
    keys.add(nameKey(w.name));
    if (w.also) keys.add(nameKey(w.also));
  }
  const map = new Map<string, string>();
  let other = 0;
  for (const f of files) {
    const k = nameKey(f.name);
    if (!keys.has(k) || map.has(k)) {
      if (f.type.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(f.name)) other++;
      continue;
    }
    try {
      map.set(k, await readPicture(f));
    } catch {
      other++;
    }
  }
  return { map, used: map.size, other };
}

/** Fetches the https pictures still missing. Sites that do not allow it stay missing. */
export async function fetchLinks(p: QuizProject): Promise<{ links: Map<string, string>; failed: string[] }> {
  const links = new Map<string, string>();
  const failed: string[] = [];
  for (const w of missingPictures(p)) {
    if (!w.url || !/^https:\/\//i.test(w.url) || links.has(w.url)) continue;
    try {
      const r = await fetch(w.url, { mode: 'cors' });
      if (!r.ok) throw new Error(String(r.status));
      const blob = await r.blob();
      if (!blob.type.startsWith('image/')) throw new Error(blob.type);
      links.set(w.url, await readPicture(blob));
    } catch {
      failed.push(w.name);
    }
  }
  return { links, failed };
}

/** Copies text; false when the browser would not allow it. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const t = document.createElement('textarea');
    t.value = text;
    t.style.position = 'fixed';
    t.style.opacity = '0';
    document.body.appendChild(t);
    t.select();
    const ok = document.execCommand('copy');
    t.remove();
    return ok;
  }
}
