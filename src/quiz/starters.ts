/**
 * Starting a new video from one game, and telling saved videos apart.
 */
import { blankProject, isRound, newGame, newIntro, newOutro, newProject, newSting, ROUNDS, type GameId, type QuizProject, type TemplateId, type VideoFormat } from './model';
import { shortsProject } from './shorts';
import { templateOf, TEMPLATES } from './templates';

/** The games a video can be built from, in menu order (every round template). */
export const GAME_KINDS: TemplateId[] = TEMPLATES.map((t) => t.id).filter((id) => id !== 'sting' && id !== 'intro' && id !== 'outro' && id !== 'media');

/** The title a new video gets (Zubo says it in the intro). */
export const GAME_TITLES: Record<TemplateId, string> = {
  sting: 'Quiz',
  intro: 'Quiz',
  outro: 'Quiz',
  media: 'My video',
  gk4: 'General Knowledge Quiz',
  tf: 'True or False Quiz',
  animal: 'Guess the Animal',
  emoji: 'Guess the Word from Emojis',
  avb: 'A or B Picture Quiz',
  odd: 'Spot the Odd One Out',
  letter: 'Name It from a Letter',
  country: 'Guess the Country',
  shadow: 'Guess the Shadow',
  count: 'Count Them!',
  pattern: 'What Comes Next?',
  mix: 'Mix the Colours',
};

/**
 * A new video for one game: intro, an Easy, a Medium and a Hard round, ending.
 * With samples the rounds hold example cards; without, each has 3 empty cards.
 */
export function startProject(id: string, kind: TemplateId, sample: boolean): QuizProject {
  const p = startBare(id, kind, sample);
  // Every new video opens with the channel intro.
  return { ...p, blocks: [newSting(), ...p.blocks] };
}

function startBare(id: string, kind: TemplateId, sample: boolean): QuizProject {
  if (kind === 'gk4') return sample ? newProject(id) : blankProject(id);
  const spec = templateOf(kind).game;
  if (!spec) return newProject(id);
  const rounds = ROUNDS.map((r) => newGame(kind as GameId, r, sample ? spec.sample(r) : [spec.blank(), spec.blank(), spec.blank()], spec.time[r]));
  return { ...newProject(id), title: GAME_TITLES[kind], blocks: [newIntro(), ...rounds, newOutro()] };
}

/** Questions in a new Short: about 30 to 50 seconds with the ending. */
export const SHORT_QUESTIONS = 2;

/**
 * A new Short (tall, a minute or less) for one game: its Easy round with a few
 * questions and a one-line goodbye. No channel intro or hello, so the game
 * starts at once.
 */
export function startShort(id: string, kind: TemplateId, sample: boolean): QuizProject {
  const p = startBare(id, kind, sample);
  const round = p.blocks.find(isRound);
  const made = round ? shortsProject(p, round.id, sample ? SHORT_QUESTIONS : 3) : p;
  // Without samples the round's empty cards stay (shortsProject keeps only ready ones).
  const blocks = sample || !round ? made.blocks : [{ ...round, cards: round.cards.slice(0, 3) } as QuizProject['blocks'][number], ...made.blocks.filter((b) => !isRound(b))];
  return { ...p, format: 'short', title: GAME_TITLES[kind], blocks };
}

/** A new Short made from one round of a video: its first `n` ready questions and a one-line goodbye. */
export function shortFrom(p: QuizProject, blockId: string, n: number, id: string): QuizProject {
  const made = shortsProject(p, blockId, n);
  return { ...made, id, format: 'short', title: p.title, updated: Date.now() };
}

/** The game names in a video, in the order they first appear. */
export function gamesIn(p: Pick<QuizProject, 'blocks'>): string[] {
  const out: string[] = [];
  for (const b of p.blocks) {
    if (!isRound(b)) continue;
    const name = templateOf(b.template).name;
    if (!out.includes(name)) out.push(name);
  }
  return out;
}

export interface SavedQuiz {
  id: string;
  title: string;
  updated: number;
  games: string[];
  /** A long video or a Short (older saves: long). */
  format?: VideoFormat;
}

/** How a saved video shows in the list: its title, its games and when it was last changed. */
export function savedLabel(s: Pick<SavedQuiz, 'title' | 'games' | 'updated'>): string {
  const games = s.games.length > 2 ? `${s.games.slice(0, 2).join(', ')} +${s.games.length - 2}` : s.games.join(', ');
  const when = new Date(s.updated).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  return [s.title.trim() || 'Quiz', games, when].filter(Boolean).join(' · ');
}
