/**
 * Your own video, picture and sound files. They can be big (a whole video),
 * so they are not kept inside the project (which is saved often) but in their
 * own store in this browser, once each. The project keeps "media:<id>".
 *
 * Files live only in this browser: a project opened on another device, or
 * after the browser's data was cleared, shows "missing" until the file is
 * added again.
 */
import { MEDIA, type MediaKind } from './model';
import { setSourceReader } from '@/services/audio/audioSources';

const DB = 'quiz-games-media';
const STORE = 'media';

interface Stored {
  id: string;
  blob: Blob;
  name: string;
  type: string;
  added: number;
}

let db: Promise<IDBDatabase> | null = null;
function open(): Promise<IDBDatabase> {
  db ??= new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => {
      if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE, { keyPath: 'id' });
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

/** What kind of file it is (null = not one we can use). */
export function kindOf(file: { type: string; name: string }): MediaKind | null {
  const t = file.type;
  if (t.startsWith('video/')) return 'video';
  if (t.startsWith('image/')) return 'image';
  if (t.startsWith('audio/')) return 'audio';
  const ext = file.name.toLowerCase().split('.').pop() ?? '';
  if (['mp4', 'webm', 'mov', 'm4v', 'mkv'].includes(ext)) return 'video';
  if (['png', 'jpg', 'jpeg', 'gif', 'webp'].includes(ext)) return 'image';
  if (['mp3', 'wav', 'm4a', 'aac', 'ogg', 'oga', 'opus', 'flac'].includes(ext)) return 'audio';
  return null;
}

const urls = new Map<string, Promise<string | null>>();

/** Keeps a file and gives its reference ("media:<id>"). */
export async function putMedia(file: Blob, name: string): Promise<string> {
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  await run('readwrite', (s) => s.put({ id, blob: file, name, type: file.type, added: Date.now() } satisfies Stored));
  const ref = MEDIA + id;
  urls.set(ref, Promise.resolve(URL.createObjectURL(file)));
  return ref;
}

/** The kept file (null when it is missing in this browser). */
export async function getMedia(ref: string): Promise<Blob | null> {
  if (!ref.startsWith(MEDIA)) return null;
  try {
    const r = await run<Stored | undefined>('readonly', (s) => s.get(ref.slice(MEDIA.length)));
    return r?.blob ?? null;
  } catch {
    return null;
  }
}

/** A blob URL for the file, made once (null when it is missing). */
export function mediaUrl(ref: string): Promise<string | null> {
  let u = urls.get(ref);
  if (!u) {
    u = getMedia(ref).then((b) => (b ? URL.createObjectURL(b) : null));
    urls.set(ref, u);
    // A missing file is asked for again next time (it may have been added back).
    void u.then((x) => x || urls.delete(ref));
  }
  return u;
}

/** How long a video or sound file plays (s), read from the file. */
export function fileLength(url: string, kind: 'video' | 'audio'): Promise<{ length: number; width: number; height: number }> {
  return new Promise((res, rej) => {
    const el = document.createElement(kind);
    el.preload = 'metadata';
    el.muted = true;
    const done = () => {
      const v = el as HTMLVideoElement;
      res({ length: Number.isFinite(el.duration) ? el.duration : 0, width: v.videoWidth || 0, height: v.videoHeight || 0 });
    };
    el.onloadedmetadata = () => {
      // Some recordings say "Infinity" until the browser looks at the end.
      if (Number.isFinite(el.duration)) done();
      else {
        el.currentTime = 1e9;
        el.ontimeupdate = () => {
          el.ontimeupdate = null;
          done();
        };
      }
    };
    el.onerror = () => rej(new Error('This browser cannot read that file.'));
    el.src = url;
  });
}

// Sounds of your own (and the sound of your own videos) are read from the store.
setSourceReader(MEDIA, async (src) => {
  const b = await getMedia(src);
  if (!b) throw new Error('missing');
  return b.arrayBuffer();
});

/** A file of your own, kept and measured. */
export interface AddedFile {
  ref: string;
  kind: MediaKind;
  name: string;
  /** Videos and sounds: how long they play (s). */
  length: number;
  /** Width / height (pictures and videos; 0 = not known). */
  ratio: number;
}

/** Keeps a picked file and reads its length and shape. Throws a plain message when it can't be used. */
export async function addFile(file: File, want?: MediaKind[]): Promise<AddedFile> {
  const kind = kindOf(file);
  if (!kind || (want && !want.includes(kind))) throw new Error(`"${file.name}" is not a ${want ? want.join(' or ') : 'video, picture or sound'} file this app can use.`);
  const url = URL.createObjectURL(file);
  let length = 0;
  let ratio = 0;
  try {
    if (kind === 'image') {
      const img = await new Promise<HTMLImageElement>((res, rej) => {
        const i = new Image();
        i.onload = () => res(i);
        i.onerror = () => rej(new Error('This browser cannot read that picture.'));
        i.src = url;
      });
      ratio = img.naturalWidth / Math.max(1, img.naturalHeight);
    } else {
      const m = await fileLength(url, kind);
      length = Math.round(m.length * 1000) / 1000;
      ratio = m.height ? m.width / m.height : 0;
      if (!(length > 0)) throw new Error('This browser cannot tell how long that file is. Try an MP4, WebM, MP3 or WAV file.');
    }
  } finally {
    URL.revokeObjectURL(url);
  }
  const ref = await putMedia(file, file.name);
  return { ref, kind, name: file.name, length, ratio };
}

/** Opens the file picker for one file. */
export function pickFile(accept: string): Promise<File | null> {
  return new Promise((res) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.onchange = () => res(input.files?.[0] ?? null);
    input.click();
  });
}

/** Records from the microphone until `stop` is called; gives the recording as a file. */
export async function startRecording(): Promise<{ stop: () => Promise<File>; cancel: () => void }> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const type = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find((t) => MediaRecorder.isTypeSupported?.(t)) ?? '';
  const rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
  const parts: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
  rec.start();
  const end = () => stream.getTracks().forEach((t) => t.stop());
  return {
    stop: () =>
      new Promise<File>((res) => {
        rec.onstop = () => {
          end();
          const mime = rec.mimeType || type || 'audio/webm';
          const ext = mime.includes('mp4') ? 'm4a' : mime.includes('ogg') ? 'ogg' : 'webm';
          const when = new Date().toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
          res(new File(parts, `Recording ${when}.${ext}`, { type: mime.split(';')[0] }));
        };
        rec.stop();
      }),
    cancel: () => {
      rec.onstop = end;
      rec.stop();
    },
  };
}
