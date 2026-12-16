/** A pretend canvas for tests (drawing runs, nothing is painted). */
/** A pretend canvas: every drawing call is counted and does nothing. */
export function fakeCtx() {
  const calls = { n: 0 };
  /** Every drawing call, by name, with its arguments. */
  const log: { name: string; args: unknown[] }[] = [];
  const grad = { addColorStop: () => {} };
  // Tracks translate and scale, so hit boxes come out where the part is drawn.
  let m = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
  const stack: (typeof m)[] = [];
  const props: Record<string | symbol, unknown> = {
    globalAlpha: 1,
    canvas: { width: 1920, height: 1080 },
    save: () => stack.push({ ...m }),
    restore: () => {
      m = stack.pop() ?? m;
    },
    translate: (x: number, y: number) => {
      m = { ...m, e: m.e + m.a * x + m.c * y, f: m.f + m.b * x + m.d * y };
    },
    scale: (x: number, y: number) => {
      m = { ...m, a: m.a * x, b: m.b * x, c: m.c * y, d: m.d * y };
    },
    setTransform: (a: number, b: number, c: number, d: number, e: number, f: number) => {
      m = { a, b, c, d, e, f };
    },
    resetTransform: () => {
      m = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
    },
    getTransform: () => ({ ...m }),
  };
  const ctx: unknown = new Proxy(props, {
    get(o, k) {
      if (k in o) return o[k];
      if (k === 'measureText') return (s: string) => ({ width: String(s).length * 20, actualBoundingBoxAscent: 20, actualBoundingBoxDescent: 5 });
      if (k === 'getImageData') return (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h });
      if (k === 'getLineDash') return () => [];
      if (typeof k === 'string' && /^create/.test(k)) return () => grad;
      return (...args: unknown[]) => {
        calls.n++;
        log.push({ name: String(k), args });
      };
    },
    set(o, k, v) {
      o[k] = v;
      return true;
    },
  });
  return { c: ctx as CanvasRenderingContext2D, calls, log };
}
export const fakeCanvas = (w: number, h: number) => ({ width: w, height: h, getContext: () => fakeCtx().c }) as unknown as HTMLCanvasElement;
