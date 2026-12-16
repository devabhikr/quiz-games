/**
 * Library: fonts. All are free fonts from Google Fonts (SIL Open Font
 * License), loaded by the page (index.html). Before an export the app waits
 * until the fonts the video uses are ready, so the video never falls back to
 * another font.
 */

export interface FontChoice {
  id: string;
  name: string;
  /** The CSS font family (with fall-backs for Hindi and emoji). */
  family: string;
  /** The weight it is drawn with (some fonts have only one). */
  weight?: number;
}

const TAIL = `"Nirmala UI","Mangal","Noto Sans Devanagari","Noto Color Emoji","Segoe UI Emoji",sans-serif`;
const fam = (name: string) => `"${name}","Baloo 2","Nunito",${TAIL}`;

export const FONTS: FontChoice[] = [
  { id: 'baloo', name: 'Baloo', family: `"Baloo 2","Nunito","Comic Sans MS","Chalkboard SE",${TAIL}` },
  { id: 'fredoka', name: 'Fredoka', family: fam('Fredoka'), weight: 700 },
  { id: 'luckiest', name: 'Luckiest Guy', family: fam('Luckiest Guy'), weight: 400 },
  { id: 'lilita', name: 'Lilita One', family: fam('Lilita One'), weight: 400 },
  { id: 'titan', name: 'Titan One', family: fam('Titan One'), weight: 400 },
  { id: 'chewy', name: 'Chewy', family: fam('Chewy'), weight: 400 },
  { id: 'bubblegum', name: 'Bubblegum', family: fam('Bubblegum Sans'), weight: 400 },
  { id: 'sniglet', name: 'Sniglet', family: fam('Sniglet'), weight: 800 },
  { id: 'nunito', name: 'Nunito', family: fam('Nunito'), weight: 900 },
  { id: 'comic', name: 'Comic Neue', family: fam('Comic Neue'), weight: 700 },
  { id: 'patrick', name: 'Patrick Hand', family: fam('Patrick Hand'), weight: 400 },
  { id: 'gochi', name: 'Gochi Hand', family: fam('Gochi Hand'), weight: 400 },
];

export const fontChoice = (id: string | undefined) => (id ? FONTS.find((f) => f.id === id) : undefined);

/** The Google Fonts stylesheet the page loads (keep in step with FONTS). */
export const FONT_CSS =
  'https://fonts.googleapis.com/css2?family=Baloo+2:wght@600;700;800&family=Bubblegum+Sans&family=Chewy&family=Comic+Neue:wght@700&family=Fredoka:wght@600;700&family=Gochi+Hand&family=Lilita+One&family=Luckiest+Guy&family=Nunito:wght@800;900&family=Patrick+Hand&family=Sniglet:wght@800&family=Titan+One&display=swap';

/** Waits (at most `ms`) until these fonts are loaded, so canvas text uses them. */
export async function loadFonts(ids: string[], ms = 4000): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts?.load) return;
  const list = [...new Set(['baloo', ...ids])].map(fontChoice).filter((f): f is FontChoice => !!f);
  const jobs = list.map((f) => document.fonts.load(`${f.weight ?? 800} 40px ${f.family.split(',')[0]}`).catch(() => []));
  await Promise.race([Promise.all(jobs), new Promise((r) => setTimeout(r, ms))]);
}
