/**
 * Library: presets. A look preset sets a whole block at once (background,
 * boxes, fonts, colours, animations, timer, sounds) with parts that already
 * go together. A quick style does the same for one part (box + font + colours
 * + animation). Your own saved looks ("My templates") sit beside them.
 */
import type { ElementStyle, Look, Role } from './types';

export interface LookPreset {
  id: string;
  name: string;
  /** Colours for its little swatch. */
  swatch: string[];
  look: Look;
}

export const LOOK_PRESETS: LookPreset[] = [
  { id: 'game', name: "Game's own", swatch: ['#5b3cc4', '#ff7eb3', '#ffffff'], look: {} },
  {
    id: 'candy',
    name: 'Candy',
    swatch: ['#ff7aa2', '#ffb3c8', '#9b5de5'],
    look: {
      bg: { kind: 'dots', colours: ['#ff7aa2', '#ffb3c8'] },
      font: 'fredoka',
      box: 'glossy',
      timer: 'ring',
      card: 'stars',
      el: {
        question: { fill: '#ffffff', ink: '#c9184a', enter: 'bounce', text: 'words' },
        option: { palette: ['#ff5d8f', '#9b5de5', '#00bbf9', '#f15bb5'], enter: 'pop' },
        badge: { fill: '#ffffff', ink: '#c9184a' },
      },
      sounds: { appear: 'sfx:boing', right: 'sfx:chime' },
    },
  },
  {
    id: 'comic',
    name: 'Comic',
    swatch: ['#ffd23f', '#3fa9f5', '#1d2b53'],
    look: {
      bg: { kind: 'sunburst', colours: ['#ffe066', '#ff9f1c'] },
      font: 'luckiest',
      box: 'comic',
      timer: 'blocks',
      card: 'banner',
      el: {
        question: { fill: '#ffffff', ink: '#1d2b53', enter: 'zoom', text: 'drop' },
        option: { palette: ['#3fa9f5', '#ff4e6a', '#22c55e', '#9b5de5'], enter: 'spin' },
        title: { ink: '#ffd23f' },
      },
      sounds: { appear: 'sfx:click', right: 'sfx:yes', wrong: 'sfx:buzzer' },
    },
  },
  {
    id: 'neon',
    name: 'Neon night',
    swatch: ['#0b1d51', '#00f5d4', '#f15bb5'],
    look: {
      bg: { kind: 'night', colours: ['#0b1d51', '#3a0ca3'] },
      font: 'lilita',
      box: 'neon',
      timer: 'ring',
      card: 'burst',
      el: {
        question: { fill: '#00f5d4', ink: '#ffffff', enter: 'fade', text: 'typewriter' },
        option: { palette: ['#f15bb5', '#00f5d4', '#fee440', '#9b5de5'], enter: 'slide-left' },
        badge: { fill: '#f15bb5', ink: '#ffffff' },
        picture: { fill: '#00f5d4' },
      },
      sounds: { appear: 'sfx:click', right: 'sfx:coin' },
    },
  },
  {
    id: 'jungle',
    name: 'Jungle',
    swatch: ['#58b947', '#8fd3ff', '#a0622d'],
    look: {
      bg: { kind: 'hills', colours: ['#8fd3ff', '#58b947'] },
      font: 'chewy',
      box: 'chunky',
      timer: 'fuse',
      el: {
        question: { fill: '#fff4dc', ink: '#5a3410', enter: 'drop' },
        option: { palette: ['#e76f51', '#2a9d8f', '#e9c46a', '#a0622d'], enter: 'bounce' },
        badge: { fill: '#a0622d', ink: '#ffffff' },
        picture: { fill: '#fff4dc' },
      },
      sounds: { appear: 'sfx:pop', right: 'sfx:tada' },
    },
  },
  {
    id: 'ocean',
    name: 'Ocean',
    swatch: ['#0096c7', '#023e8a', '#ffd166'],
    look: {
      bg: { kind: 'ocean', colours: ['#48cae4', '#023e8a'] },
      font: 'bubblegum',
      box: 'cloud',
      timer: 'capsule',
      el: {
        question: { fill: '#ffffff', ink: '#023e8a', enter: 'slide-up', text: 'wave' },
        option: { palette: ['#ff7b54', '#06d6a0', '#ffd166', '#118ab2'], enter: 'slide-up' },
      },
      sounds: { appear: 'sfx:bubble', right: 'sfx:chime' },
    },
  },
  {
    id: 'space',
    name: 'Space',
    swatch: ['#120338', '#ff9e6d', '#7b2ff7'],
    look: {
      bg: { kind: 'space', colours: ['#3a0ca3', '#03001c'] },
      font: 'titan',
      box: 'pill',
      timer: 'pie',
      card: 'stars',
      el: {
        question: { fill: '#ffffff', ink: '#3a0ca3', enter: 'zoom' },
        option: { palette: ['#7b2ff7', '#f72585', '#4cc9f0', '#ff9e6d'], enter: 'zoom' },
        badge: { fill: '#4cc9f0', ink: '#03001c' },
      },
      sounds: { appear: 'sfx:slide-up', right: 'sfx:coin' },
    },
  },
  {
    id: 'school',
    name: 'Classroom',
    swatch: ['#2f5d50', '#ffffff', '#ffd23f'],
    look: {
      bg: { kind: 'chalk' },
      font: 'patrick',
      box: 'outline',
      timer: 'hourglass',
      card: 'banner',
      el: {
        question: { fill: '#ffffff', ink: '#2f5d50', enter: 'fade', text: 'typewriter' },
        option: { palette: ['#ffd23f', '#ff8fab', '#8ecae6', '#95d5b2'], enter: 'flip' },
      },
      sounds: { appear: 'sfx:click', right: 'sfx:bell' },
    },
  },
  {
    id: 'sticker',
    name: 'Sticker book',
    swatch: ['#fff6e0', '#ff6b8b', '#4cc9f0'],
    look: {
      bg: { kind: 'confetti', colours: ['#fff6e0', '#ffe0ec'] },
      font: 'sniglet',
      box: 'sticker',
      timer: 'bar',
      el: {
        question: { fill: '#4cc9f0', ink: '#ffffff', enter: 'spin', text: 'rainbow' },
        option: { palette: ['#ff6b8b', '#ffd23f', '#22c55e', '#9b5de5'], enter: 'pop' },
        badge: { fill: '#ff6b8b', ink: '#ffffff' },
      },
      sounds: { appear: 'sfx:pop', right: 'sfx:tada' },
    },
  },
  {
    id: 'notebook',
    name: 'Notebook',
    swatch: ['#fffdf5', '#7ab8ff', '#ff6b8b'],
    look: {
      bg: { kind: 'paper' },
      font: 'gochi',
      box: 'flat',
      timer: 'number',
      el: {
        question: { fill: '#ffffff', ink: '#1d2b53', enter: 'slide-left', text: 'typewriter' },
        option: { palette: ['#7ab8ff', '#ff8fab', '#ffd23f', '#95d5b2'], enter: 'slide-left' },
        badge: { fill: '#ff6b8b', ink: '#ffffff' },
      },
      sounds: { appear: 'sfx:click' },
    },
  },
  {
    id: 'floaty',
    name: 'Floaty jelly',
    swatch: ['#7bdff2', '#b2f7ef', '#f694c1'],
    look: {
      bg: { kind: 'bubbles', colours: ['#7bdff2', '#b2f7ef'] },
      font: 'fredoka',
      box: 'gummy',
      timer: 'ring',
      card: 'clouds',
      change: { block: 'bubbles', question: 'zoom' },
      el: {
        question: { fill: '#ffffff', ink: '#1d2b53', enter: 'jelly', move: 'float', text: 'words' },
        option: { palette: ['#f694c1', '#7bdff2', '#ffd23f', '#9b5de5'], enter: 'jelly', move: 'float', cheer: 'jelly' },
        picture: { move: 'sway' },
        badge: { fill: '#ffffff', ink: '#1d2b53', move: 'breathe' },
      },
      sounds: { appear: 'sfx:boing', right: 'sfx:chime' },
    },
  },
  {
    id: 'arcade',
    name: 'Arcade',
    swatch: ['#1b1b3a', '#ffd23f', '#22c55e'],
    look: {
      bg: { kind: 'space', colours: ['#1b1b3a', '#3a0ca3'] },
      font: 'lilita',
      box: 'pixel',
      timer: 'blocks',
      change: { block: 'blinds', question: 'push-up' },
      el: {
        question: { fill: '#ffd23f', ink: '#1d2b53', enter: 'unfold', text: 'typewriter' },
        option: { palette: ['#22c55e', '#4cc9f0', '#ff4e6a', '#ffd23f'], enter: 'drop', move: 'hop', cheer: 'jump' },
        badge: { fill: '#ffd23f', ink: '#1d2b53' },
      },
      sounds: { appear: 'sfx:click', right: 'sfx:yes', wrong: 'sfx:buzzer' },
    },
  },
  {
    id: 'camp',
    name: 'Camp sign',
    swatch: ['#8ac926', '#b87333', '#fff1c1'],
    look: {
      bg: { kind: 'hills', colours: ['#bde0fe', '#8ac926'] },
      font: 'chewy',
      box: 'wood',
      card: 'stage',
      change: { block: 'curtain', question: 'flip' },
      el: {
        question: { fill: '#fff1c1', ink: '#5b3416', enter: 'swing', move: 'sway' },
        option: { palette: ['#f4a261', '#8ac926', '#4cc9f0', '#ff6b8b'], enter: 'swing', cheer: 'wiggle' },
        badge: { fill: '#fff1c1', ink: '#5b3416' },
      },
      sounds: { appear: 'sfx:pop', right: 'sfx:tada' },
    },
  },
];

/** Quick styles for one part: a box, font, colours and animation that already match. */
export interface QuickStyle {
  name: string;
  style: ElementStyle;
}

export const QUICK_STYLES: Partial<Record<Role, QuickStyle[]>> = {
  question: [
    { name: 'Bubble', style: { box: 'bubble', fill: '#ffffff', ink: '#1d2b53', font: 'fredoka', enter: 'pop', text: 'words' } },
    { name: 'Comic', style: { box: 'comic', fill: '#ffe066', ink: '#1d2b53', font: 'luckiest', enter: 'zoom' } },
    { name: 'Neon', style: { box: 'neon', fill: '#00f5d4', ink: '#ffffff', font: 'lilita', enter: 'fade', text: 'typewriter' } },
    { name: 'Ribbon', style: { box: 'ribbon', fill: '#ff4e6a', ink: '#ffffff', font: 'titan', enter: 'slide-left' } },
    { name: 'Cloud', style: { box: 'cloud', fill: '#ffffff', ink: '#023e8a', font: 'bubblegum', enter: 'drop', text: 'wave' } },
    { name: 'Glossy', style: { box: 'glossy', fill: '#9b5de5', ink: '#ffffff', font: 'sniglet', enter: 'bounce', text: 'pulse' } },
    { name: 'Stitched', style: { box: 'stitched', fill: '#ff8fab', ink: '#ffffff', font: 'patrick', enter: 'unfold', move: 'breathe' } },
    { name: 'Wood sign', style: { box: 'wood', fill: '#fff1c1', ink: '#5b3416', font: 'chewy', enter: 'swing', move: 'sway' } },
  ],
  option: [
    { name: 'Candy', style: { box: 'glossy', palette: ['#ff5d8f', '#9b5de5', '#00bbf9', '#f15bb5'], font: 'fredoka', enter: 'pop' } },
    { name: 'Comic', style: { box: 'comic', palette: ['#3fa9f5', '#ff4e6a', '#22c55e', '#9b5de5'], font: 'luckiest', enter: 'spin' } },
    { name: 'Pills', style: { box: 'pill', palette: ['#f72585', '#7209b7', '#3a0ca3', '#4361ee'], font: 'nunito', enter: 'slide-right' } },
    { name: 'Neon', style: { box: 'neon', palette: ['#f15bb5', '#00f5d4', '#fee440', '#9b5de5'], font: 'lilita', enter: 'slide-left' } },
    { name: 'Stickers', style: { box: 'sticker', palette: ['#ff6b8b', '#ffd23f', '#22c55e', '#4cc9f0'], font: 'sniglet', enter: 'flip' } },
    { name: 'Blocks', style: { box: 'block', palette: ['#e76f51', '#2a9d8f', '#e9c46a', '#264653'], font: 'titan', enter: 'bounce' } },
    { name: 'Floating jelly', style: { box: 'gummy', palette: ['#f694c1', '#7bdff2', '#ffd23f', '#9b5de5'], font: 'fredoka', enter: 'jelly', move: 'float', cheer: 'jelly' } },
    { name: 'Candy stripes', style: { box: 'candy', palette: ['#ff5d8f', '#00bbf9', '#22c55e', '#ff9f1c'], font: 'chewy', enter: 'roll', move: 'drift', cheer: 'wiggle' } },
    { name: 'Tickets', style: { box: 'ticket', palette: ['#ff6b8b', '#4cc9f0', '#ffd23f', '#22c55e'], font: 'titan', enter: 'swing', cheer: 'grow' } },
    { name: 'Pixel', style: { box: 'pixel', palette: ['#22c55e', '#4cc9f0', '#ff4e6a', '#ffd23f'], font: 'lilita', enter: 'drop', move: 'hop', cheer: 'jump' } },
  ],
  badge: [
    { name: 'White pill', style: { box: 'pill', fill: '#ffffff', ink: '#1d2b53' } },
    { name: 'Ribbon', style: { box: 'ribbon', fill: '#ff4e6a', ink: '#ffffff', font: 'titan' } },
    { name: 'Neon', style: { box: 'neon', fill: '#f15bb5', ink: '#ffffff', font: 'lilita' } },
    { name: 'Comic', style: { box: 'comic', fill: '#ffd23f', ink: '#1d2b53', font: 'luckiest' } },
  ],
  title: [
    { name: 'Bouncy', style: { font: 'luckiest', text: 'drop', ink: '#ffffff' } },
    { name: 'Wavy', style: { font: 'fredoka', text: 'wave', ink: '#fff3b0' } },
    { name: 'Rainbow', style: { font: 'titan', text: 'rainbow' } },
    { name: 'Jelly', style: { font: 'chewy', text: 'jelly', ink: '#ffffff' } },
  ],
};

// ------------------------------------------------------------- my templates

export interface MyLook {
  id: string;
  name: string;
  look: Look;
  /** The game it was made on (shown on its card). */
  game: string;
}

const KEY = 'quiz-games-my-looks';

export function loadMyLooks(): MyLook[] {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    const list = raw ? (JSON.parse(raw) as MyLook[]) : [];
    return Array.isArray(list) ? list.filter((x) => x && typeof x.name === 'string' && x.look) : [];
  } catch {
    return [];
  }
}

export function saveMyLooks(list: MyLook[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* storage full or blocked: the list stays for this visit only */
  }
}
