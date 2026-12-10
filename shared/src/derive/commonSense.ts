/**
 * A little common sense, the reading any freelancer would make, never more than the client's words allow.
 *
 * Budget: "around 20-25k, thoda adjust ho sakta hai" is a budget of 20,000–25,000 with some room, not a
 * mystery to ask about. When an Unclear budget point quotes an actual amount, it becomes Confirmed and says
 * the amount in the client's own figures (no currency they didn't write). A budget without an amount stays
 * Unclear, and anything the user changed is left alone.
 */
import { nextFestival } from '../text/festivals';
import { extractNumbers } from '../text/numbers';
import { resolveRelativeDate } from '../text/relativeDates';
import type { Point } from '../types';

const DATE_SLOTS = new Set(['deadline', 'start_date']);

/**
 * "Next Friday", "kal tak", "in 2 weeks": a date that depends on when it was said. Until the client confirms
 * the date it reads as, the deadline is Unclear (its question names the date). Anything the user changed or
 * the client already answered is left alone.
 */
export function readRelativeDeadlines(points: readonly Point[], asOf: Date): Point[] {
  return points.map((point) => {
    if (!DATE_SLOTS.has(point.slotId) || point.status !== 'confirmed') return point;
    if (point.edited || point.origin === 'user' || point.origin === 'client') return point;
    const words = point.quotes.find((q) => !q.replyId)?.text ?? '';
    if (nextFestival(words, asOf) || !resolveRelativeDate(words, asOf)) return point;
    return { ...point, status: 'unclear' };
  });
}

const FLEXIBLE =
  /\b(?:adjust|flexib\w*|negotiab\w*|thoda (?:upar|kam|zyada)|kam zyada|upar niche|(?:a )?(?:bit|little) more|more if needed)\b/i;
const ROUGH = /\b(?:around|approx\w*|roughly|about|lagbhag|kareeb)\b/i;
const AT_MOST = /\b(?:max\w*|up ?to|tak|within|not more than)\b/i;
const CURRENCY = /₹|\brs\.?|\brupees?\b|\binr\b/i;

/** "20-25k" reads as 20 and 25,000: the smaller number takes the larger one's scale (20,000). */
function scaled(numbers: number[]): number[] {
  if (numbers.length < 2) return numbers;
  const [a, b] = [Math.min(...numbers), Math.max(...numbers)] as [number, number];
  if (a >= 1000 || b < 1000) return [a, b];
  let p = 1;
  while (a * p * 10 <= b) p *= 10;
  return [a * p, b];
}

const money = (n: number) => new Intl.NumberFormat('en-IN').format(n);

const amountsOf = (point: Point) =>
  scaled(extractNumbers(point.quotes[0]?.text ?? point.statement)).filter((n) => n >= 100);

export function readBudgets(points: readonly Point[]): Point[] {
  // Amounts already confirmed (e.g. the rules engine's "Budget: 25k"): an Unclear point saying the same
  // amount adds nothing, and is dropped rather than confirmed twice.
  const known = new Set(
    points
      .filter((p) => p.slotId === 'budget' && p.status === 'confirmed')
      .map((p) => amountsOf(p).join('-'))
      .filter(Boolean),
  );
  const duplicate = (p: Point) =>
    p.slotId === 'budget' &&
    p.status === 'unclear' &&
    !p.edited &&
    !p.flags.includes('contradiction') &&
    known.has(amountsOf(p).join('-'));
  // "Thoda adjust ho sakta hai" / "maybe a bit more" on its own, beside a confirmed budget, is that budget's
  // flexibility: it joins the budget ("(some flexibility)") instead of becoming a question of its own.
  const flexOnly = (p: Point) =>
    p.slotId === 'budget' &&
    p.status === 'unclear' &&
    !p.edited &&
    !p.flags.includes('contradiction') &&
    !amountsOf(p).length &&
    FLEXIBLE.test(p.quotes[0]?.text ?? '');
  const settled = points.find(
    (p) => p.slotId === 'budget' && p.status === 'confirmed' && !p.edited,
  );
  const merge = settled !== undefined && points.some(flexOnly);
  return points
    .filter((point) => !duplicate(point) && !(merge && flexOnly(point)))
    .map((point) =>
      merge && point === settled && !point.statement.includes('flexib')
        ? { ...point, statement: `${point.statement.replace(/[.\s]+$/, '')} (some flexibility)` }
        : point,
    )
    .map((point) => {
      if (point.slotId !== 'budget' || point.status !== 'unclear' || point.edited) return point;
      if (point.flags.includes('contradiction')) return point;
      const quote = point.quotes[0]?.text ?? '';
      // Scale first ("20-25k" reads 20 and 25,000), then drop stray small numbers ("2 pages").
      const amounts = amountsOf(point);
      if (!amounts.length) return point;
      const currency = CURRENCY.test(quote) ? '₹' : '';
      const value =
        amounts.length >= 2 && amounts[0] !== amounts[1]
          ? `${currency}${money(amounts[0]!)}–${money(amounts[1]!)}`
          : `${AT_MOST.test(quote) ? 'up to ' : ROUGH.test(quote) ? 'around ' : ''}${currency}${money(amounts[0]!)}`;
      const room = FLEXIBLE.test(quote) ? ' (some flexibility)' : '';
      // No longer vague: drop the readings, so Review doesn't show them under a confirmed budget.
      const { ambiguity: _readings, vague: _vague, ...rest } = point;
      return {
        ...rest,
        statement: `Budget: ${value}${room}`,
        status: 'confirmed',
        grounding: 'verified',
      };
    });
}
