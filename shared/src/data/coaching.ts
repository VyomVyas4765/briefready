/**
 * Coaching tips, one per kind of flag ("Why it matters", "Next time, ask…"), from data/coaching.json. Its own
 * module, so only the screens that show tips (Review) load them.
 */
import coachingJson from '../../../data/coaching.json' with { type: 'json' };
import type { z } from 'zod';
import type { FlagTypeSchema } from '../schemas/trust';

export type FlagType = z.infer<typeof FlagTypeSchema>;

export interface CoachingTip {
  title: string;
  why: string;
  nextTime: string;
}

export const coaching = coachingJson as unknown as { tips: Record<FlagType, CoachingTip> };

export function coachingFor(flagType: FlagType): CoachingTip {
  return coaching.tips[flagType];
}
