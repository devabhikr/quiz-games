/**
 * Every template, by id. The "Add block" menu lists them in this order.
 */
import type { TemplateId } from '../model';
import { gk4 } from './gk4';
import { intro } from './intro';
import { outro } from './outro';
import type { Template } from './types';

export const TEMPLATES: Template[] = [intro, gk4, outro] as unknown as Template[];

export function templateOf(id: TemplateId): Template {
  const t = TEMPLATES.find((x) => x.id === id);
  if (!t) throw new Error(`Unknown template "${id}".`);
  return t;
}

/** Game formats planned next (shown greyed out in the "Add block" menu). Each will be its own template file. */
export const COMING_SOON = ['True or false', 'A vs B pictures', 'Guess the animal', 'Odd one out', 'Emoji guess'];
