/**
 * Measures how much detail each part of your picture has (a small grid,
 * 0 = plain, 1 = busy), as the picture fills a box of w × h. The plan uses it
 * to put changes on things you can see, not on plain sky.
 */
import type { Pic } from '@/cupShuffle/draw';
import type { Grid } from './plan';

type Make = (w: number, h: number) => { getContext(type: '2d'): unknown };

export function detailGrid(pic: Pic, w: number, h: number, make: Make, cols = 24): Grid {
  const rows = Math.max(4, Math.round((cols * h) / w));
  const cell = 4;
  const cw = cols * cell;
  const ch = rows * cell;
  const x = make(cw, ch).getContext('2d') as CanvasRenderingContext2D;
  const k = Math.max(cw / pic.w, ch / pic.h);
  x.drawImage(pic.frame(0), (cw - pic.w * k) / 2, (ch - pic.h * k) / 2, pic.w * k, pic.h * k);
  const d = x.getImageData(0, 0, cw, ch).data;
  const v: number[] = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      // Spread of brightness in the cell.
      let s = 0;
      let s2 = 0;
      for (let yy = 0; yy < cell; yy++)
        for (let xx = 0; xx < cell; xx++) {
          const i = ((r * cell + yy) * cw + c * cell + xx) * 4;
          const l = (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255;
          s += l;
          s2 += l * l;
        }
      const n = cell * cell;
      const spread = Math.sqrt(Math.max(0, s2 / n - (s / n) ** 2));
      v.push(spread);
    }
  const mx = Math.max(...v, 1e-6);
  return { cols, rows, v: v.map((a) => Math.min(1, a / mx)) };
}
