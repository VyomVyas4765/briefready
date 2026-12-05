/** What every derivation step needs: the lexicon, the decision maps and which slots apply. */
import {
  decisionMaps as defaultMaps,
  lexicon as defaultLexicon,
  type DecisionMaps,
  type Lexicon,
} from '../data';
import { compileLexicon, type CompiledLexicon } from '../lexicon/compiled';
import { blockedSpans } from '../rules/extractors';
import type { AnalysisInput, Point, ProjectTypeGuess, ProjectTypeId, Span } from '../types';

export interface DeriveOptions {
  lexicon?: Lexicon;
  maps?: DecisionMaps;
}

export interface DeriveContext {
  lex: CompiledLexicon;
  maps: DecisionMaps;
  text: string;
  /** Where the client's own words are. */
  scopes: Span[];
  /** Sentences with instructions aimed at the AI. */
  blocked: Span[];
  isChat: boolean;
  types: ProjectTypeId[];
  /** Relevant slot ids in tie-break order (core slots first), each with its tier. */
  slotOrder: string[];
  tierOf: Map<string, 'core' | 'extra'>;
}

/** The client's own words: the whole text, or only the client's chat messages. */
export function clientScopes(input: AnalysisInput): Span[] {
  if (input.kind === 'chat' && input.messages?.length) {
    return input.messages
      .filter((message) => message.role === 'client' && message.span)
      .map((message) => message.span!);
  }
  return [{ start: 0, end: input.masked.length }];
}

/** Core and extra slots of every detected type (shared slots appear once; core wins over extra). */
export function relevantSlots(
  types: readonly ProjectTypeId[],
  maps: DecisionMaps = defaultMaps,
): { order: string[]; tierOf: Map<string, 'core' | 'extra'> } {
  const tierOf = new Map<string, 'core' | 'extra'>();
  const core: string[] = [];
  const extra: string[] = [];
  const list = types.length ? types : (['other'] as const);
  for (const id of list) {
    const type = maps.projectTypes.find((candidate) => candidate.id === id);
    for (const slot of type?.core ?? []) {
      if (tierOf.get(slot) !== 'core') {
        tierOf.set(slot, 'core');
        core.push(slot);
      }
    }
  }
  for (const id of list) {
    const type = maps.projectTypes.find((candidate) => candidate.id === id);
    for (const slot of type?.extra ?? []) {
      if (!tierOf.has(slot)) {
        tierOf.set(slot, 'extra');
        extra.push(slot);
      }
    }
  }
  return { order: [...core, ...extra], tierOf };
}

export function makeContext(
  input: AnalysisInput,
  projectTypes: readonly ProjectTypeGuess[],
  options: DeriveOptions = {},
): DeriveContext {
  const lex = compileLexicon(options.lexicon ?? defaultLexicon);
  const maps = options.maps ?? defaultMaps;
  const types = projectTypes.map((type) => type.id);
  const scopes = clientScopes(input);
  const { order, tierOf } = relevantSlots(types, maps);
  return {
    lex,
    maps,
    text: input.masked,
    scopes,
    blocked: blockedSpans(input.masked, scopes, lex),
    isChat: input.kind === 'chat',
    types,
    slotOrder: order,
    tierOf,
  };
}

export type SlotState = 'confirmed' | 'unclear' | 'missing';

/** A slot is confirmed by any confirmed point, otherwise unclear by any unclear point, otherwise missing. */
export function slotStates(points: readonly Point[]): Map<string, SlotState> {
  const states = new Map<string, SlotState>();
  for (const point of points) {
    if (point.status === 'confirmed') states.set(point.slotId, 'confirmed');
    else if (point.status === 'unclear' && states.get(point.slotId) !== 'confirmed') {
      states.set(point.slotId, 'unclear');
    }
  }
  return states;
}
