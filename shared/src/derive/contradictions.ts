/**
 * Rules contradictions: two points in the same slot with incompatible numbers ("5 pages" vs "ek page",
 * "15k" vs "under 10k"). A range that contains the other value is not a contradiction, and a date is never
 * compared with a duration.
 */
import { parseValue } from '../text/numbers';
import { findAll } from '../text/terms';
import type { Contradiction, Point } from '../types';
import type { DeriveContext } from './context';

const NUMERIC_SLOTS = new Set([
  'budget',
  'deadline',
  'pages',
  'product_count',
  'post_frequency',
  'concepts_count',
]);

const DAYS_PER_UNIT: [RegExp, number][] = [
  [/^(?:days?|din)$/i, 1],
  [/^(?:weeks?|hafte|hafton)$/i, 7],
  [/^(?:months?|mahine|mahina)$/i, 30],
];

interface Valued {
  point: Point;
  low: number;
  high: number;
  /** Deadlines: compare dates with dates and durations with durations only. */
  category: 'amount' | 'duration' | 'date';
  /** The value phrase, for the question options ("5 pages"). */
  phrase: string;
}

function valueOf(point: Point, ctx: DeriveContext): Valued | undefined {
  const statement = point.statement;
  if (point.slotId === 'deadline') {
    const duration = findAll(ctx.lex.patterns.duration, statement)[0];
    if (duration) {
      const m =
        /(\d+|one|two|three|four|five|six|a|an|ek|do|teen)\s?(?:(?:-|to)\s?(\d+)\s?)?(days?|weeks?|months?|din|hafte|hafton|mahine|mahina)/i.exec(
          duration.text,
        );
      if (!m) return undefined;
      const count = parseValue(m[1]!.replace(/^(a|an)$/i, '1'));
      const factor = DAYS_PER_UNIT.find(([pattern]) => pattern.test(m[3]!))?.[1] ?? 1;
      if (!count) return undefined;
      return {
        point,
        low: count.low * factor,
        high: count.high * factor,
        category: 'duration',
        phrase: duration.text.trim(),
      };
    }
    const date = findAll(ctx.lex.patterns.dateExplicit, statement)[0];
    if (!date) return undefined;
    // Explicit dates are compared as written (normalised): different text means a different date.
    const key = date.text.toLowerCase().replace(/\s+/g, ' ');
    let hash = 0;
    for (const ch of key) hash = (hash * 31 + ch.charCodeAt(0)) | 0;
    return { point, low: hash, high: hash, category: 'date', phrase: date.text };
  }
  const value = parseValue(statement.replace(/^[^:]*:\s*/, ''), ctx.lex.lexicon);
  if (!value) return undefined;
  return {
    point,
    ...value,
    category: 'amount',
    phrase: statement.replace(/^Budget:\s*/i, '').replace(/[\s.!]+$/, ''),
  };
}

/** Where the point's words are in the request; a client's later answer counts as the latest message. */
function messageOrder(point: Point): number {
  return point.quotes.find((quote) => !quote.replyId)?.span.start ?? Number.MAX_SAFE_INTEGER;
}

/** The quote that shows a point's value: its words in the request, else the client's answer. */
const sideQuote = (point: Point) =>
  point.quotes.find((quote) => !quote.replyId) ?? point.quotes[0]!;

export function deriveContradictions(
  points: readonly Point[],
  ctx: DeriveContext,
): Contradiction[] {
  const valued = points
    .filter(
      (point) =>
        NUMERIC_SLOTS.has(point.slotId) && point.status !== 'assumption' && point.quotes.length,
    )
    .map((point) => valueOf(point, ctx))
    .filter((entry): entry is Valued => entry !== undefined);

  const result: Contradiction[] = [];
  for (let i = 0; i < valued.length; i++) {
    for (let j = i + 1; j < valued.length; j++) {
      const a = valued[i]!;
      const b = valued[j]!;
      if (a.point.slotId !== b.point.slotId || a.category !== b.category) continue;
      if (a.high >= b.low && b.high >= a.low) continue;
      const [first, later] = messageOrder(a.point) <= messageOrder(b.point) ? [a, b] : [b, a];
      const slotLabel =
        ctx.maps.slots[first.point.slotId]?.label.toLowerCase() ?? first.point.slotId;
      result.push({
        id: `c-${first.point.slotId}-${first.point.id}-${later.point.id}`,
        a: sideQuote(first.point),
        b: sideQuote(later.point),
        note: ctx.isChat
          ? `Two different ${slotLabel} values: "${first.phrase}", then "${later.phrase}" in a later message.`
          : `Two different ${slotLabel} values: "${first.phrase}" and "${later.phrase}".`,
        slotId: first.point.slotId,
        source: 'rules',
      });
    }
  }
  return result;
}

/** The short value phrases behind a contradiction, used as the question's answer options. */
export function contradictionOptions(contradiction: Contradiction): [string, string] {
  const match = /"([^"]+)".*"([^"]+)"/.exec(contradiction.note);
  return [match?.[1] ?? contradiction.a.text, match?.[2] ?? contradiction.b.text];
}
