/**
 * The scope-creep guard. Once the scope is agreed, a new message from the client is checked against it: each
 * thing they ask is New (a change request), Changed (a different deadline, budget or count) or Already
 * agreed. The polite reply it drafts only quotes the client back: it never names a price or a date.
 */
import { getSlot, lexicon } from '../data';
import { extractNumbers } from '../text/numbers';
import { contentWords } from '../text/terms';
import { isHedged } from '../text/wording';
import type { Analysis, PointKind } from '../types';

/** One thing in the agreed scope, as the user saw it (device only: the text is shown unmasked). */
export interface ScopeItem {
  id: string;
  statement: string;
  slotId: string;
  kind: PointKind;
  /** The client's words behind it. */
  quote?: string;
  /** From the original request, or added from a later message. */
  source: 'request' | 'message';
}

export interface ScopeVersion {
  id: string;
  at: string;
  /** "Agreed scope", "Added from a message". */
  label: string;
  items: ScopeItem[];
}

export interface DiffItem {
  /** The client's words in the new message. */
  quote: string;
  statement: string;
  slotId: string;
  kind: PointKind;
  /** For a change: what was agreed. */
  was?: ScopeItem;
  /** Changed: which kind of value moved. */
  what?: 'deadline' | 'budget' | 'count';
}

export interface ScopeDiff {
  added: DiffItem[];
  changed: DiffItem[];
  agreed: DiffItem[];
}

const BUDGET = new Set(['budget', 'ad_budget']);
const DEADLINE = new Set(['deadline', 'start_date']);
const COUNTS = new Set([
  'pages',
  'product_count',
  'post_frequency',
  'concepts_count',
  'revisions',
  'contract_length',
]);
const STOPWORDS = new Set(lexicon.stopwords.map((word) => word.toLowerCase()));

/**
 * Words that don't tell one piece of scope from another ("online shop" isn't "online booking"): only the
 * distinctive words decide whether something was already agreed.
 */
const GENERIC = new Set(
  contentWords(
    'website site web online page pages app application client customer customers user users people need needs want wants add also still main thing things should allow allows able want wanted like please can could would will make made have has get',
    new Set(),
  ),
);
const words = (text: string) =>
  new Set(contentWords(text, STOPWORDS).filter((word) => !GENERIC.has(word)));
/** How much of `a`'s meaning is in `b` (share of a's content words). */
function overlap(a: string, b: string): number {
  const wa = words(a);
  if (!wa.size) return 0;
  const wb = words(b);
  return [...wa].filter((w) => wb.has(w)).length / wa.size;
}

const numbersOf = (text: string) => extractNumbers(text).filter((n) => n > 0);

/** What the client has agreed to so far: confirmed points (and the user's agreed assumptions). */
export function snapshotScope(
  analysis: Pick<Analysis, 'points'>,
  options: { at: Date; label: string; u?: (text: string) => string; id?: string },
): ScopeVersion {
  const u = options.u ?? ((text: string) => text);
  return {
    id: options.id ?? `v-${options.at.getTime()}`,
    at: options.at.toISOString(),
    label: options.label,
    items: analysis.points
      .filter((p) => p.status === 'confirmed' || p.status === 'assumption')
      .filter((p) => !isHedged(p.statement, p.quotes[0]?.text))
      .map((p) => {
        const item: ScopeItem = {
          id: p.id,
          statement: u(p.statement),
          slotId: p.slotId,
          kind: p.kind,
          source: 'request',
        };
        const quote = p.quotes[0]?.text;
        if (quote) item.quote = u(quote);
        return item;
      }),
  };
}

/** The value-bearing kind of a slot, if any. */
const valueKind = (slotId: string): DiffItem['what'] =>
  BUDGET.has(slotId)
    ? 'budget'
    : DEADLINE.has(slotId)
      ? 'deadline'
      : COUNTS.has(slotId)
        ? 'count'
        : undefined;

/** Two values differ: different numbers, or (for dates said in words) different words. */
function differs(agreed: ScopeItem, incoming: { statement: string; quote: string }): boolean {
  // Each point's own statement first: a quote can hold several values ("budget 25k, deadline 15 January").
  const valueOf = (statement: string, quote: string) => {
    const own = numbersOf(statement);
    return own.length ? own : numbersOf(quote);
  };
  const before = valueOf(agreed.statement, agreed.quote ?? '');
  const after = valueOf(incoming.statement, incoming.quote);
  if (before.length || after.length) {
    return (
      before.length !== after.length || before.some((n) => !after.includes(n)) || !after.length
    );
  }
  return overlap(incoming.quote, `${agreed.statement} ${agreed.quote ?? ''}`) < 0.5;
}

/** Sorts what a new message asks for against the agreed scope. */
export function scopeDiff(
  version: ScopeVersion,
  incoming: Pick<Analysis, 'points' | 'isProjectRequest'>,
  u: (text: string) => string = (text) => text,
): ScopeDiff {
  const diff: ScopeDiff = { added: [], changed: [], agreed: [] };
  const seen = new Set<string>();
  for (const point of incoming.points) {
    if (point.status === 'assumption' || !point.quotes.length) continue;
    const quote = u(point.quotes[0]!.text);
    // One entry per piece of the message (several points can quote the same words).
    if (seen.has(`${point.slotId}|${quote}`)) continue;
    seen.add(`${point.slotId}|${quote}`);
    const item: DiffItem = {
      quote,
      statement: u(point.statement),
      slotId: point.slotId,
      kind: point.kind,
    };
    const sameSlot = version.items.filter((i) => i.slotId === point.slotId);
    // A count is compared as a number only when there is one: "Pages: Timings, Booking" is a list of pages.
    const kind = valueKind(point.slotId);
    const what =
      kind === 'count' &&
      !numbersOf(item.statement).length &&
      !sameSlot.some((i) => numbersOf(i.statement).length)
        ? undefined
        : kind;
    if (what) {
      const before = sameSlot[0];
      if (!before) diff.added.push(item);
      else if (differs(before, item)) diff.changed.push({ ...item, was: before, what });
      else diff.agreed.push({ ...item, was: before });
      continue;
    }
    // Scope (a page, a feature…): agreed if the same thing was agreed, in any slot.
    const match = version.items.find(
      (i) =>
        overlap(`${point.statement} ${quote}`, `${i.statement} ${i.quote ?? ''}`) >= 0.5 ||
        overlap(i.statement, `${point.statement} ${quote}`) >= 0.6,
    );
    if (match) diff.agreed.push({ ...item, was: match });
    else diff.added.push(item);
  }
  return diff;
}

const WHAT: Record<NonNullable<DiffItem['what']>, string> = {
  deadline: 'the timeline',
  budget: 'the budget',
  count: 'the number of',
};

/** "the number of pages", "the timeline". */
function changeLabel(item: DiffItem): string {
  if (item.what === 'count') {
    const slot = getSlot(item.slotId)?.label.toLowerCase() ?? 'items';
    return `${WHAT.count} ${slot.replace(/^number of\s+/, '')}`;
  }
  return item.what ? WHAT[item.what] : (getSlot(item.slotId)?.label.toLowerCase() ?? 'this');
}

/**
 * A friendly reply to a change request, in the freelancer's voice. It quotes the client's own words and
 * offers to update the quote: it never states a price, a date or how long anything takes.
 */
export function changeRequestReply(
  diff: ScopeDiff,
  options: { agreedOn: string; name?: string },
): string {
  const added = diff.added.map((item) => `• “${item.quote}”`);
  const changed = diff.changed.map((item) => `• ${capitalise(changeLabel(item))}: “${item.quote}”`);
  if (!added.length && !changed.length) {
    return "Thanks for the message! All of this is already part of what we agreed, so we're on track.";
  }
  const lines = [
    `Thanks for the message! A few of these go beyond the scope we agreed on ${options.agreedOn}:`,
    '',
    ...added,
    ...changed,
    '',
    "I'm happy to take them on. I'll send you an updated quote and timeline for these changes, and we can go ahead once you're happy with it.",
  ];
  if (diff.agreed.length) {
    lines.push('', 'Everything else in your message is already part of the plan.');
  }
  if (options.name?.trim()) lines.push('', options.name.trim());
  return lines.join('\n');
}

const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** The next agreed version: the changes accepted (a changed value replaces the old one). */
export function acceptChanges(
  version: ScopeVersion,
  diff: ScopeDiff,
  options: { at: Date; label: string },
): ScopeVersion {
  const replaced = new Set(diff.changed.map((item) => item.was?.id).filter(Boolean));
  const fromMessage = [...diff.added, ...diff.changed].map((item, index) => ({
    id: `m-${options.at.getTime()}-${index}`,
    statement: item.statement,
    slotId: item.slotId,
    kind: item.kind,
    quote: item.quote,
    source: 'message' as const,
  }));
  return {
    id: `v-${options.at.getTime()}`,
    at: options.at.toISOString(),
    label: options.label,
    items: [...version.items.filter((item) => !replaced.has(item.id)), ...fromMessage],
  };
}
