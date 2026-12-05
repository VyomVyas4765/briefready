/**
 * The engine's data, imported straight from /data (the single source; no copy step) and validated once
 * when the module loads.
 */
import decisionMapsJson from '../../../data/decision-maps.json' with { type: 'json' };
import lexiconJson from '../../../data/lexicon.json' with { type: 'json' };
import type { ProjectTypeId } from '../types';
import {
  DecisionMapsSchema,
  LexiconSchema,
  type DecisionMaps,
  type Lexicon,
  type ProjectType,
  type Slot,
} from './schemas';

export const decisionMaps: DecisionMaps = DecisionMapsSchema.parse(decisionMapsJson);
export const lexicon: Lexicon = LexiconSchema.parse(lexiconJson);

export function getProjectType(id: ProjectTypeId, maps: DecisionMaps = decisionMaps): ProjectType {
  const type = maps.projectTypes.find((candidate) => candidate.id === id);
  if (!type) throw new Error(`Unknown project type: ${id}`);
  return type;
}

export function getSlot(id: string, maps: DecisionMaps = decisionMaps): Slot | undefined {
  return maps.slots[id];
}

export * from './schemas';
