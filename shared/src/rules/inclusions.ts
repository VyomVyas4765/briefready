/**
 * "Included or not": whether the client says the freelancer should also do something (included) or that
 * they'll handle it / don't need it (excluded). Never inferred: no match means "not mentioned".
 */
import { decisionMaps as defaultMaps, type DecisionMaps, type InclusionItem } from '../data';
import type { CompiledLexicon } from '../lexicon/compiled';
import { findAll, overlaps, trimSpan } from '../text/terms';
import type { ProjectTypeId, Span } from '../types';

export interface InclusionMatch {
  item: InclusionItem;
  state: 'included' | 'excluded';
  span: Span;
}

/** The inclusion items that apply to these project types, in catalogue order. */
export function inclusionCatalogue(
  types: readonly ProjectTypeId[],
  lex: CompiledLexicon,
  maps: DecisionMaps = defaultMaps,
): InclusionItem[] {
  const wanted = new Set<string>();
  for (const id of types) {
    for (const itemId of maps.projectTypes.find((type) => type.id === id)?.inclusions ?? []) {
      wanted.add(itemId);
    }
  }
  return lex.lexicon.inclusions.filter((item) => wanted.has(item.id));
}

/**
 * For each catalogue item mentioned in the scopes, its stance. When both stances match, the later match wins
 * ("Photos we will send, but reels you'll have to shoot").
 */
export function matchInclusions(
  text: string,
  scopes: readonly Span[],
  catalogue: readonly InclusionItem[],
  lex: CompiledLexicon,
  blocked: readonly Span[] = [],
): InclusionMatch[] {
  const wanted = new Set(catalogue.map((item) => item.id));
  const results: InclusionMatch[] = [];
  for (const compiled of lex.inclusions) {
    if (!wanted.has(compiled.item.id)) continue;
    let latest: InclusionMatch | undefined;
    for (const scope of scopes) {
      const slice = text.slice(scope.start, scope.end);
      const consider = (regexes: readonly RegExp[], state: InclusionMatch['state']) => {
        for (const regex of regexes) {
          for (const match of findAll(regex, slice, scope.start)) {
            const span = trimSpan(text, match);
            if (span.end <= span.start || blocked.some((b) => overlaps(b, span))) continue;
            if (!latest || span.start > latest.span.start)
              latest = { item: compiled.item, state, span };
          }
        }
      };
      consider(compiled.included, 'included');
      consider(compiled.excluded, 'excluded');
    }
    if (latest) results.push(latest);
  }
  return results;
}

export function inclusionStatement(item: InclusionItem, state: InclusionMatch['state']): string {
  if (state === 'included') return `${item.label}: part of this work`;
  return item.excludedMeans === 'client_provides'
    ? `${item.label}: the client will provide`
    : `${item.label}: not needed`;
}
