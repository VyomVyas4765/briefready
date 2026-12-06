/**
 * Client mode, "Improve my request": the original text plus a "More details" list made only of the client's
 * own answers. Nothing is added by the engine.
 */
import { decisionMaps as defaultMaps, type DecisionMaps } from '../data';
import type { Question } from '../types';

export function composeImprovedRequest(
  original: string,
  questions: readonly Pick<Question, 'slotId' | 'text' | 'answer'>[],
  maps: DecisionMaps = defaultMaps,
): string {
  const lines = questions
    .filter((question) => question.answer?.trim())
    .map((question) => {
      const label = maps.slots[question.slotId]?.label ?? question.text.replace(/\?$/, '');
      return `- ${label}: ${question.answer!.trim()}`;
    });
  if (!lines.length) return original;
  return `${original.trimEnd()}\n\nMore details:\n${lines.join('\n')}`;
}
