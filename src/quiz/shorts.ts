/**
 * Shorts: a vertical (9:16) video of a minute or less. A Short is a project of
 * its own (format 'short'): the editor turns tall for it, and every template
 * draws its own tall layout on the 1080 × 1920 page. A Short can start from a
 * game, or from one round of a long video (its first few ready questions and
 * a quick goodbye).
 */
import { isRound, newOutro, readyCards, type Block, type QuizProject, type RoundBlock } from './model';
import { templateOf } from './templates';

/** YouTube counts a Short as up to a minute. */
export const SHORT_MAX = 60;

/** The cards of a round that go into the video. */
export function readyOf(b: RoundBlock) {
  if (b.template === 'gk4') return readyCards(b);
  const spec = templateOf(b.template).game!;
  return b.cards.filter((c) => !spec.problem(c));
}

/** The rounds a Short can be made from (those with ready questions). */
export const shortRounds = (p: QuizProject) => p.blocks.filter((b): b is RoundBlock => isRound(b) && readyOf(b).length > 0);

/** The project of a Short: one round with its first `n` ready questions, then a short ending. */
/** A "Your video / picture" block put at the start or the end of a Short (an ad, a promo). */
export interface ShortExtra {
  id: string;
  where: 'start' | 'end';
}

export function shortsProject(p: QuizProject, blockId: string, n: number, extra?: ShortExtra | null): QuizProject {
  const b = p.blocks.find((x) => x.id === blockId);
  if (!b || !isRound(b)) return { ...p, blocks: [] };
  const cards = readyOf(b).slice(0, Math.max(1, n));
  const round = { ...b, cards } as Block;
  const end = p.blocks.find((x) => x.template === 'outro');
  const outro = end && end.template === 'outro' ? { ...end, lines: end.lines.slice(0, 1) } : { ...newOutro(), lines: newOutro().lines.slice(0, 1) };
  const blocks: Block[] = [round, { ...outro, look: b.look ?? outro.look }];
  const own = extra ? p.blocks.find((x) => x.id === extra.id && x.template === 'media') : null;
  if (own) {
    if (extra!.where === 'start') blocks.unshift(own);
    else blocks.splice(1, 0, own);
  }
  return { ...p, blocks };
}

/** Sizes of a Short, best first (4K at 60 fps is the default, as for long videos). */
export const SHORT_QUALITIES = [
  { id: 's2160p60', label: '4K tall (2160 × 3840), 60 fps', width: 2160, height: 3840, fps: 60, bitrate: 40_000_000 },
  { id: 's1080p60', label: '1080 × 1920, 60 fps', width: 1080, height: 1920, fps: 60, bitrate: 12_000_000 },
  { id: 's720p30', label: '720 × 1280, 30 fps', width: 720, height: 1280, fps: 30, bitrate: 5_000_000 },
] as const;
