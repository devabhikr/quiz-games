/** Small helpers for the editor page. */

export const makeCanvas = (w: number, h: number) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};

export const newId = () => `quiz-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => rej(new Error('Picture could not be read.'));
    img.src = src;
  });
}

/** Reads a picture file, made smaller when big (pictures are kept inside the quiz). */
export async function readPicture(file: Blob, max = 1280): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const k = Math.min(1, max / Math.max(img.width, img.height));
    const c = makeCanvas(Math.round(img.width * k), Math.round(img.height * k));
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return file.type === 'image/png' || file.type === 'image/webp' || file.type === 'image/gif' ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.9);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** The first picture in a paste or drop, if any. */
export function pictureIn(data: DataTransfer | null): File | null {
  if (!data) return null;
  for (const f of Array.from(data.files)) if (f.type.startsWith('image/')) return f;
  for (const it of Array.from(data.items ?? [])) if (it.kind === 'file' && it.type.startsWith('image/')) return it.getAsFile();
  return null;
}

/** Opens the file picker for one picture. */
export function pickPicture(): Promise<File | null> {
  return new Promise((res) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = () => res(input.files?.[0] ?? null);
    input.click();
  });
}

export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export const fileName = (s: string) => s.replace(/[^\p{L}\p{N}\- ]+/gu, '').trim().replace(/\s+/g, '-') || 'quiz';
export const clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

/** Moves item `from` to position `to` (a new array). */
export function move<T>(list: T[], from: number, to: number): T[] {
  const out = list.slice();
  const [x] = out.splice(from, 1);
  out.splice(Math.max(0, Math.min(out.length, to)), 0, x);
  return out;
}
