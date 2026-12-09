/**
 * The engine's data, imported straight from /data (the single source; no copy step). It is validated against
 * its schemas by the test suite (test/schemas.test.ts), not at load time: the data is fixed at build time,
 * and skipping the runtime check keeps the schema library out of the browser's first download.
 */
import decisionMapsJson from '../../../data/decision-maps.json' with { type: 'json' };
import lexiconJson from '../../../data/lexicon.json' with { type: 'json' };
import type { ProjectTypeId } from '../types';
import type { DecisionMaps, Lexicon, ProjectType, Slot } from './schemas';

export const decisionMaps = decisionMapsJson as unknown as DecisionMaps;
export const lexicon = lexiconJson as unknown as Lexicon;

export function getProjectType(id: ProjectTypeId, maps: DecisionMaps = decisionMaps): ProjectType {
  const type = maps.projectTypes.find((candidate) => candidate.id === id);
  if (!type) throw new Error(`Unknown project type: ${id}`);
  return type;
}

export function getSlot(id: string, maps: DecisionMaps = decisionMaps): Slot | undefined {
  return maps.slots[id];
}

export * from './schemas';
