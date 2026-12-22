/**
 * Your pictures for Spot the Odd One, kept in this browser (IndexedDB) under
 * the recipe's name, so a saved recipe opens with its pictures. Its own
 * store, so it never touches Cup Shuffle's pictures.
 */
const DB = 'spot-the-odd';
const STORE = 'pictures';

/** `item-0`, `odd-0` (round 1's thing and its odd one), … and `background`. */
export type Slot = `item-${number}` | `odd-${number}` | 'background';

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

const key = (recipe: string, slot: Slot) => `${recipe}::${slot}`;

export const savePicture = (recipe: string, slot: Slot, blob: Blob | null) =>
  (blob ? run('readwrite', (s) => s.put(blob, key(recipe, slot))) : run('readwrite', (s) => s.delete(key(recipe, slot)))).catch(() => undefined);

export const readPicture = (recipe: string, slot: Slot): Promise<Blob | null> =>
  run<Blob | undefined>('readonly', (s) => s.get(key(recipe, slot)) as IDBRequest<Blob | undefined>)
    .then((b) => b ?? null)
    .catch(() => null);
