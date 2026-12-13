/**
 * Rules-based project type detection. Keywords from every type are matched together, longest first, so
 * "web app" counts for web_app only and is never also counted as "app" for mobile_app.
 */
import { decisionMaps as defaultMaps, type DecisionMaps } from '../data';
import { findAll, termsRegex } from '../text/terms';
import type { ProjectTypeGuess, ProjectTypeId, Span } from '../types';

interface KeywordHit {
  type: ProjectTypeId;
  weight: 1 | 2;
}

interface Classifier {
  regex: RegExp;
  hitsByTerm: Map<string, KeywordHit[]>;
}

const cache = new WeakMap<DecisionMaps, Classifier>();

function classifier(maps: DecisionMaps): Classifier {
  const cached = cache.get(maps);
  if (cached) return cached;
  const hitsByTerm = new Map<string, KeywordHit[]>();
  const add = (term: string, hit: KeywordHit) => {
    const key = term.toLowerCase().replace(/\s+/g, ' ');
    hitsByTerm.set(key, [...(hitsByTerm.get(key) ?? []), hit]);
  };
  for (const type of maps.projectTypes) {
    for (const term of type.typeKeywords) add(term, { type: type.id, weight: 2 });
    for (const term of type.signalKeywords) add(term, { type: type.id, weight: 1 });
  }
  const built = { regex: termsRegex([...hitsByTerm.keys()]), hitsByTerm };
  cache.set(maps, built);
  return built;
}

export interface TypeScore {
  id: ProjectTypeId;
  score: number;
  typeKeywordHits: number;
  /** Spans of the type keywords that matched (used for deliverable points). */
  keywordSpans: Span[];
}

/** Scores every project type against the text (or only the given scopes, e.g. a client's chat messages). */
export function scoreProjectTypes(
  text: string,
  scopes?: readonly Span[],
  maps: DecisionMaps = defaultMaps,
): TypeScore[] {
  const { regex, hitsByTerm } = classifier(maps);
  const scores = new Map<ProjectTypeId, TypeScore>();
  for (const type of maps.projectTypes) {
    scores.set(type.id, { id: type.id, score: 0, typeKeywordHits: 0, keywordSpans: [] });
  }
  const areas = scopes ?? [{ start: 0, end: text.length }];
  for (const area of areas) {
    for (const match of findAll(regex, text.slice(area.start, area.end), area.start)) {
      const hits = hitsByTerm.get(match.text.toLowerCase().replace(/\s+/g, ' ')) ?? [];
      for (const hit of hits) {
        const entry = scores.get(hit.type);
        if (!entry) continue;
        entry.score += hit.weight;
        if (hit.weight === 2) {
          entry.typeKeywordHits++;
          entry.keywordSpans.push({ start: match.start, end: match.end });
        }
      }
    }
  }
  const order = maps.projectTypes.map((type) => type.id);
  // On a tie, what the client asks for first leads: "Need a logo… it goes on the website" is a logo job.
  const firstAsked = (entry: TypeScore) =>
    Math.min(Infinity, ...entry.keywordSpans.map((span) => span.start));
  return [...scores.values()].sort(
    (a, b) =>
      b.score - a.score ||
      b.typeKeywordHits - a.typeKeywordHits ||
      firstAsked(a) - firstAsked(b) ||
      order.indexOf(a.id) - order.indexOf(b.id),
  );
}

/**
 * Primary type = highest score (confidence = top / sum, capped at 0.95; "other" at 0.3 with no matches).
 * Secondary types score at least half the top score and have at least one type keyword, which (when
 * `isRequestContext` is given) must sit where something is being asked for: "Saw your work on Instagram"
 * doesn't make a gym app a social media job too.
 */
export function classifyProjectType(
  text: string,
  scopes?: readonly Span[],
  maps: DecisionMaps = defaultMaps,
  isRequestContext?: (span: Span) => boolean,
): ProjectTypeGuess[] {
  const scores = scoreProjectTypes(text, scopes, maps).filter((entry) => entry.id !== 'other');
  const total = scores.reduce((sum, entry) => sum + entry.score, 0);
  const top = scores[0];
  if (!top || top.score === 0) return [{ id: 'other', confidence: 0.3, source: 'rules' }];
  const round = (value: number) => Math.round(value * 100) / 100;
  const guesses: ProjectTypeGuess[] = [
    { id: top.id, confidence: round(Math.min(0.95, top.score / total)), source: 'rules' },
  ];
  for (const entry of scores.slice(1)) {
    const asked = !isRequestContext || entry.keywordSpans.some((span) => isRequestContext(span));
    if (entry.score >= 0.5 * top.score && entry.typeKeywordHits > 0 && asked) {
      guesses.push({
        id: entry.id,
        confidence: round(Math.min(0.95, entry.score / total)),
        source: 'rules',
      });
    }
  }
  return guesses;
}
