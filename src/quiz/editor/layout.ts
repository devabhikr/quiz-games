/**
 * Where the blocks sit on the timeline strip. A block is as wide as it is
 * long (pixels per second), but never narrower than `minW`, so a short or
 * empty block can still be clicked and dragged. Time and position map both
 * ways, block by block.
 */
export interface StripBlock {
  x: number;
  w: number;
  start: number;
  end: number;
}

export interface Strip {
  blocks: StripBlock[];
  width: number;
  toX(t: number): number;
  toTime(x: number): number;
}

export function stripLayout(spans: { start: number; end: number }[], pps: number, minW = 84, gap = 4): Strip {
  let x = 0;
  const blocks = spans.map((s) => {
    const w = Math.max(minW, (s.end - s.start) * pps);
    const b = { x, w, start: s.start, end: s.end };
    x += w + gap;
    return b;
  });
  const width = Math.max(0, x - gap);
  return {
    blocks,
    width,
    toX(t) {
      for (const b of blocks) {
        if (t < b.end || b === blocks[blocks.length - 1]) {
          if (t < b.start) return b.x;
          const len = b.end - b.start;
          return b.x + (len > 0 ? Math.min(1, (t - b.start) / len) * b.w : 0);
        }
      }
      return 0;
    },
    toTime(px) {
      for (const b of blocks) {
        if (px <= b.x + b.w + gap / 2) {
          const k = Math.max(0, Math.min(1, (px - b.x) / b.w));
          return b.start + k * (b.end - b.start);
        }
      }
      const last = blocks[blocks.length - 1];
      return last ? last.end : 0;
    },
  };
}

/** Where a dragged block lands: the index whose middle the pointer passed. */
export function dropIndex(blocks: StripBlock[], from: number, px: number): number {
  let to = 0;
  blocks.forEach((b, i) => {
    if (i !== from && px > b.x + b.w / 2) to++;
  });
  return to;
}
