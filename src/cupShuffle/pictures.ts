/**
 * Your own pictures for Cup Shuffle (cup, hidden things, background):
 * PNG, JPG, WebP, SVG or GIF. GIFs play when the browser can read their
 * frames (Chrome, Edge, Android); elsewhere they show their first frame.
 * Files stay in this browser (IndexedDB), so they are still there next time.
 */
import type { Pic } from './draw';

export const SLOTS = ['cup', 'target1', 'target2', 'background'] as const;
export type Slot = (typeof SLOTS)[number];

const MAX_FRAMES = 240;

interface DecodedFrame {
  image: CanvasImageSource & { close?: () => void };
  duration: number | null;
}
interface GifDecoder {
  tracks: { ready: Promise<void>; selectedTrack: { frameCount: number } | null };
  decode(o: { frameIndex: number }): Promise<{ image: DecodedFrame['image'] & { duration: number | null; displayWidth: number; displayHeight: number } }>;
  close(): void;
}

async function gifPic(blob: Blob): Promise<Pic | null> {
  const Decoder = (globalThis as unknown as { ImageDecoder?: new (o: { data: ReadableStream | ArrayBuffer; type: string }) => GifDecoder }).ImageDecoder;
  if (!Decoder) return null;
  try {
    const dec = new Decoder({ data: await blob.arrayBuffer(), type: blob.type || 'image/gif' });
    await dec.tracks.ready;
    const count = Math.min(MAX_FRAMES, dec.tracks.selectedTrack?.frameCount ?? 1);
    const frames: ImageBitmap[] = [];
    const ends: number[] = [];
    let total = 0;
    let w = 1;
    let h = 1;
    for (let i = 0; i < count; i++) {
      const { image } = await dec.decode({ frameIndex: i });
      w = image.displayWidth;
      h = image.displayHeight;
      frames.push(await createImageBitmap(image as unknown as ImageBitmapSource));
      total += Math.max(0.02, (image.duration ?? 100000) / 1e6);
      ends.push(total);
      image.close?.();
    }
    dec.close();
    if (!frames.length) return null;
    return {
      w,
      h,
      frame: (t) => {
        if (frames.length === 1) return frames[0];
        const x = ((t % total) + total) % total;
        const i = ends.findIndex((e) => x < e);
        return frames[i < 0 ? frames.length - 1 : i];
      },
    };
  } catch {
    return null;
  }
}

/** A picture ready to draw. */
export async function loadPic(blob: Blob): Promise<Pic> {
  if (/gif/i.test(blob.type)) {
    const g = await gifPic(blob);
    if (g) return g;
  }
  const url = URL.createObjectURL(blob);
  const img = new Image();
  img.src = url;
  try {
    await img.decode();
  } catch {
    throw new Error('This picture could not be opened. Try PNG, JPG, WebP, SVG or GIF.');
  }
  const w = img.naturalWidth || 512;
  const h = img.naturalHeight || 512;
  // SVGs without a size: draw them once at 512 px so they scale cleanly.
  if (!img.naturalWidth) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    c.getContext('2d')!.drawImage(img, 0, 0, w, h);
    return { w, h, frame: () => c };
  }
  return { w, h, frame: () => img };
}

// ------------------------------------------------------------------ kept in this browser

const DB = 'cup-shuffle';
const STORE = 'pictures';
let db: Promise<IDBDatabase> | null = null;
function open(): Promise<IDBDatabase> {
  db ??= new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => {
      if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE);
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => {
      db = null;
      rej(r.error);
    };
  });
  return db;
}
function run<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then(
    (d) =>
      new Promise<T>((res, rej) => {
        const req = f(d.transaction(STORE, mode).objectStore(STORE));
        req.onsuccess = () => res(req.result);
        req.onerror = () => rej(req.error);
      }),
  );
}

/** Pictures are kept per recipe name, so each saved recipe keeps its own. */
const key = (recipe: string, slot: Slot) => `${recipe}::${slot}`;

export const savePicture = (recipe: string, slot: Slot, blob: Blob | null) =>
  (blob ? run('readwrite', (s) => s.put(blob, key(recipe, slot))) : run('readwrite', (s) => s.delete(key(recipe, slot)))).catch(() => undefined);

export const readPicture = (recipe: string, slot: Slot): Promise<Blob | null> =>
  run<Blob | undefined>('readonly', (s) => s.get(key(recipe, slot)) as IDBRequest<Blob | undefined>)
    .then((b) => b ?? null)
    .catch(() => null);
