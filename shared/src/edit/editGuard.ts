/**
 * The edit guard: when the user edits a confirmed statement, it is re-checked against its quotes. An edit
 * that adds a number or name the client never gave can't stay Confirmed; the user can keep it as their own
 * labelled Assumption, undo it, or pick a different quote. Nothing changes status silently.
 */
import { lexicon as defaultLexicon, type Lexicon } from '../data';
import { extractNumbers, numberTokens } from '../text/numbers';
import { ground } from '../verify/quotes';
import type { Point } from '../types';

export interface EditProblem {
  kind: 'number' | 'name' | 'weak';
  /** The offending text as written in the edit, e.g. "₹20,000" or "WordPress". */
  token?: string;
}

export interface EditCheck {
  /** False when the edit adds a number or name that isn't in the client's words. */
  ok: boolean;
  problems: EditProblem[];
}

export function checkEdit(
  point: Point,
  newStatement: string,
  lexicon: Lexicon = defaultLexicon,
): EditCheck {
  // Assumptions have no quote to stay within: the user owns them.
  if (point.status === 'assumption' || point.quotes.length === 0) return { ok: true, problems: [] };
  const quotes = point.quotes.map((quote) => quote.text);
  const result = ground(newStatement, quotes, lexicon);
  const problems: EditProblem[] = [];
  if (result.missingNumbers.length) {
    const quoteValues = new Set(extractNumbers(quotes.join(' '), lexicon));
    const seen = new Set<string>();
    for (const token of numberTokens(newStatement, lexicon)) {
      if (!quoteValues.has(token.value) && !seen.has(token.text)) {
        seen.add(token.text);
        problems.push({ kind: 'number', token: token.text });
      }
    }
  }
  for (const name of result.missingNames) problems.push({ kind: 'name', token: name });
  if (!problems.length && result.result === 'weak') problems.push({ kind: 'weak' });
  return { ok: !problems.some((problem) => problem.kind !== 'weak'), problems };
}

/** Applies an edit that passed the guard: the statement changes, the original is remembered. */
export function applyEdit(point: Point, newStatement: string): Point {
  return {
    ...point,
    statement: newStatement,
    originalStatement: point.originalStatement ?? point.statement,
    edited: true,
  };
}

/** "Keep as assumption": kept and labelled, never deleted; the quotes stay for reference. */
export function keepAsAssumption(point: Point, newStatement: string, note?: string): Point {
  const next: Point = {
    ...applyEdit(point, newStatement),
    status: 'assumption',
    grounding: 'unsupported',
    origin: point.origin,
  };
  if (note) next.note = note;
  return next;
}
