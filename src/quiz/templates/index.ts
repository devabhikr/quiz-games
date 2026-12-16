/**
 * Every template, by id. The "Add block" menu lists them in this order.
 */
import type { QuizProject, TemplateId } from '../model';
import { animal } from './animal';
import { avb } from './avb';
import { count } from './count';
import { country } from './country';
import { emoji } from './emoji';
import { gk4 } from './gk4';
import { intro } from './intro';
import { letter } from './letter';
import { media } from './media';
import { mix } from './mix';
import { odd } from './odd';
import { outro } from './outro';
import { pattern } from './pattern';
import { shadow } from './shadow';
import { sting } from './sting';
import { tf } from './tf';
import type { Template } from './types';

export const TEMPLATES: Template[] = [sting, intro, gk4, tf, animal, emoji, avb, odd, letter, country, shadow, count, pattern, mix, outro, media] as unknown as Template[];

export function templateOf(id: TemplateId): Template {
  const t = TEMPLATES.find((x) => x.id === id);
  if (!t) throw new Error(`Unknown template "${id}".`);
  return t;
}

/** How many questions the whole video has (said as {count} in the intro). */
export const questionCount = (p: Pick<QuizProject, 'blocks'>) => p.blocks.reduce((n, b) => n + (templateOf(b.template).count?.(b as never) ?? 0), 0);

/** Game formats planned next (shown greyed out in the "Add block" menu). Each will be its own template file. */
export const COMING_SOON: string[] = [];
