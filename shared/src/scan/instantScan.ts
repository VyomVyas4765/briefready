/**
 * Instant highlighting: vague and loaded words, urgency, open-ended scope, "like X" references, money, dates
 * and vague quantities. Pure regex work, fast enough to run on every keystroke and with no network.
 */
import type { CompiledLexicon } from '../lexicon/compiled';
import { compileLexicon } from '../lexicon/compiled';
import { findAll, overlaps, trimSpan } from '../text/terms';
import type { Highlight, Span } from '../types';
import { findLikeRefs } from './likeRefs';

type HighlightKind = Highlight['kind'];

const PRIORITY: Record<HighlightKind, number> = {
  injection: 8,
  like_ref: 7,
  urgency: 6,
  loaded: 5,
  open_scope: 4,
  money: 3,
  date: 2,
  quantity: 1,
};

interface Candidate {
  span: Span;
  kind: HighlightKind;
  termId?: string;
}

/** Money mentions, with ranges ("10-15k") taking precedence over the amounts inside them. */
export function findMoney(text: string, lex: CompiledLexicon, scope?: Span): Span[] {
  const offset = scope?.start ?? 0;
  const slice = scope ? text.slice(scope.start, scope.end) : text;
  const ranges = findAll(lex.patterns.moneyRange, slice, offset).map((m) => trimSpan(text, m));
  const singles = findAll(lex.patterns.money, slice, offset)
    .map((m) => trimSpan(text, m))
    .filter((m) => !ranges.some((range) => overlaps(range, m)));
  return [...ranges, ...singles].sort((a, b) => a.start - b.start);
}

/** Dates, relative dates, durations (not service periods like "one month of support") and festivals. */
export function findDates(text: string, lex: CompiledLexicon, scope?: Span): Span[] {
  const offset = scope?.start ?? 0;
  const slice = scope ? text.slice(scope.start, scope.end) : text;
  const notDeadlines = findAll(lex.patterns.nonDeadlineDuration, slice, offset);
  const durations = findAll(lex.patterns.duration, slice, offset)
    .map((m) => trimSpan(text, m))
    .filter((m) => m.end > m.start && !notDeadlines.some((n) => overlaps(n, m)));
  return [
    ...findAll(lex.patterns.dateExplicit, slice, offset),
    ...findAll(lex.patterns.relativeDate, slice, offset),
    ...findAll(lex.festivals, slice, offset),
    ...durations,
  ].map((m) => trimSpan(text, m));
}

/**
 * A loaded word used as a figure of speech isn't a requirement: "toh best hai" ("it'd be best if"),
 * "would be nice".
 */
export function isIdiomatic(text: string, span: Span): boolean {
  const before = text.slice(Math.max(0, span.start - 10), span.start);
  const after = text.slice(span.end, span.end + 9);
  return (
    (/(?:^|\s)(?:toh|to)\s+$/i.test(before) &&
      /^\s+(?:hai|hoga|hogi|rahega|rahegi)(?![\p{L}])/iu.test(after)) ||
    /(?:would|will|'d)\s+be\s+$/i.test(before)
  );
}

const WORK_NOUNS =
  /^\s+(?:sa\s+|si\s+)?(?:website|site|webpage|web\s?page|app|application|pages?|project|logo|portal|system|job|work|change|version|budget|team)(?![\p{L}])/iu;

/** "small"/"big" are vague only when they describe the work ("a small website"), not the client ("small gym"). */
function isSizeOfSomethingElse(text: string, span: Span, lex: CompiledLexicon): boolean {
  const word = lex.loadedByTerm.get(text.slice(span.start, span.end).toLowerCase());
  return word?.category === 'size' && !WORK_NOUNS.test(text.slice(span.end, span.end + 20));
}

export function instantScan(
  text: string,
  lex: CompiledLexicon = compileLexicon(),
  scope?: Span,
): Highlight[] {
  const offset = scope?.start ?? 0;
  const slice = scope ? text.slice(scope.start, scope.end) : text;
  const candidates: Candidate[] = [];
  const add = (
    kind: HighlightKind,
    spans: readonly Span[],
    termOf?: (span: Span) => string | undefined,
  ) => {
    for (const raw of spans) {
      const span = trimSpan(text, raw);
      if (span.end <= span.start) continue;
      const termId = termOf?.(span);
      candidates.push(termId ? { span, kind, termId } : { span, kind });
    }
  };
  const loadedId = (span: Span) =>
    lex.loadedByTerm.get(text.slice(span.start, span.end).toLowerCase().replace(/\s+/g, ' '))?.id;

  for (const regex of lex.patterns.injection) add('injection', findAll(regex, slice, offset));
  add(
    'like_ref',
    findLikeRefs(text, lex, scope).map((ref) => ref.span),
  );
  add('urgency', findAll(lex.urgency, slice, offset), loadedId);
  add(
    'loaded',
    findAll(lex.loaded, slice, offset).filter(
      (span) => !isIdiomatic(text, span) && !isSizeOfSomethingElse(text, span, lex),
    ),
    loadedId,
  );
  add('open_scope', findAll(lex.openEnded, slice, offset));
  add('money', findMoney(text, lex, scope));
  add('date', findDates(text, lex, scope));
  add('quantity', findAll(lex.vagueQuantities, slice, offset));

  candidates.sort(
    (a, b) =>
      PRIORITY[b.kind] - PRIORITY[a.kind] ||
      b.span.end - b.span.start - (a.span.end - a.span.start) ||
      a.span.start - b.span.start,
  );
  const accepted: Candidate[] = [];
  for (const candidate of candidates) {
    if (!accepted.some((other) => overlaps(other.span, candidate.span))) accepted.push(candidate);
  }
  return accepted
    .sort((a, b) => a.span.start - b.span.start)
    .map((c) =>
      c.termId ? { span: c.span, kind: c.kind, termId: c.termId } : { span: c.span, kind: c.kind },
    );
}
