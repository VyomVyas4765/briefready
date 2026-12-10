/**
 * Questions for the client: one decision each, ranked by how much the answer changes the work, at most 7
 * shown. Questions the user edited or added keep their place and count toward the 7.
 */
import { ENGINE } from '../config';
import { formatDay, nextFestival } from '../text/festivals';
import { describeRelativeDate, resolveRelativeDate } from '../text/relativeDates';
import { escapeRegExp } from '../text/terms';
import type { Contradiction, MissingItem, Point, Question } from '../types';
import { contradictionOptions } from './contradictions';
import type { DeriveContext } from './context';

type SourceType = Question['source']['type'];

const TYPE_ORDER: Record<SourceType, number> = {
  contradiction: 0,
  unclear: 1,
  like: 2,
  missing: 3,
  user: 4,
};

interface Candidate extends Omit<Question, 'rank' | 'visible'> {
  order: number;
}

function shortQuote(text: string, maxWords = 6): string {
  // A statement's closing full stop doesn't belong inside the quotation marks of a question.
  const clean = text.trim().replace(/[\s.!]+$/, '');
  const words = clean.split(/\s+/);
  return words.length <= maxWords ? clean : `${words.slice(0, maxWords).join(' ')}…`;
}

/** The answers offered when a festival deadline is put to the client as a date (in this order). */
export const FESTIVAL_OPTIONS = [
  'Yes, before then',
  'A week or two before',
  'Around then is fine',
  'A different date',
] as const;

/** The answers offered when a relative deadline ("next Friday") is put to the client as a date. */
export const RELATIVE_DATE_OPTIONS = [
  'Yes, by then',
  'Around then is fine',
  'A different date',
] as const;

/** "Wants it like Swiggy (which part isn't said)" → "Swiggy". */
export function likeReferenceOf(point: Point): string | undefined {
  return /^Wants it like (.+) \(which part isn't said\)$/.exec(point.statement)?.[1];
}

export function deriveQuestions(args: {
  points: readonly Point[];
  missing: readonly MissingItem[];
  contradictions: readonly Contradiction[];
  previous?: readonly Question[];
  /** Ids of questions the user deleted: never generated again. */
  removed?: ReadonlySet<string>;
  ctx: DeriveContext;
  /** No project type and no deliverable: "what needs to be made" must be asked first. */
  askDeliverableFirst?: boolean;
  /** When the request was made: festival deadlines ("before Navratri") are dated from here. */
  asOf?: Date;
}): Question[] {
  const { ctx } = args;
  const orderOf = (slotId: string) => {
    const index = ctx.slotOrder.indexOf(slotId);
    return index === -1 ? ctx.slotOrder.length : index;
  };
  const weightOf = (slotId: string) => ctx.maps.slots[slotId]?.weight ?? 2;
  const candidates: Candidate[] = [];

  for (const contradiction of args.contradictions) {
    const slotId = contradiction.slotId ?? 'other';
    const [a, b] = contradictionOptions(contradiction);
    candidates.push({
      id: `q-contradiction-${slotId}`,
      text: `Earlier you mentioned "${shortQuote(a)}", later "${shortQuote(b)}". Which one should we go with?`,
      options: [shortQuote(a), shortQuote(b)],
      allowOther: true,
      source: { type: 'contradiction', refId: contradiction.id },
      slotId,
      impact: weightOf(slotId) + 3,
      order: orderOf(slotId),
    });
  }

  for (const point of args.points) {
    if (point.status !== 'unclear') continue;
    const slot = ctx.maps.slots[point.slotId];
    const reference = likeReferenceOf(point);
    if (reference) {
      candidates.push({
        id: `q-like-${point.slotId}`,
        text: `What do you like about ${reference}?`,
        options: ctx.lex.lexicon.likeAspects.slice(0, 5),
        allowOther: true,
        source: { type: 'like', refId: point.id },
        slotId: point.slotId,
        impact: Math.max(3, weightOf(point.slotId) * 1.2),
        order: orderOf(point.slotId),
      });
      continue;
    }
    // "Before Navratri": anyone knows roughly when that is, so ask to confirm the date rather than "by when?".
    // The point stays Unclear until the client confirms; the date is BriefReady's reading.
    const festival =
      (point.slotId === 'deadline' || point.slotId === 'start_date') && args.asOf
        ? nextFestival(point.quotes[0]?.text ?? point.statement, args.asOf)
        : undefined;
    if (festival) {
      candidates.push({
        id: `q-unclear-${point.slotId}`,
        text: `${festival.label} starts on ${formatDay(festival.date)}. Do you need it live before then?`,
        options: [...FESTIVAL_OPTIONS],
        allowOther: true,
        source: { type: 'unclear', refId: point.id },
        slotId: point.slotId,
        impact: (slot?.weight ?? weightOf(point.slotId)) * 1.2,
        order: orderOf(point.slotId),
      });
      continue;
    }
    // "Next Friday", "agle hafte tak": name the date it reads as, for the client to confirm.
    const relative =
      (point.slotId === 'deadline' || point.slotId === 'start_date') && args.asOf
        ? resolveRelativeDate(point.quotes[0]?.text ?? point.statement, args.asOf)
        : undefined;
    if (relative) {
      const phrase = relative.phrase.charAt(0).toUpperCase() + relative.phrase.slice(1);
      candidates.push({
        id: `q-unclear-${point.slotId}`,
        text: `“${phrase}” would be ${describeRelativeDate(relative)}. Is that when you need it live?`,
        options: [...RELATIVE_DATE_OPTIONS],
        allowOther: true,
        source: { type: 'unclear', refId: point.id },
        slotId: point.slotId,
        impact: (slot?.weight ?? weightOf(point.slotId)) * 1.2,
        order: orderOf(point.slotId),
      });
      continue;
    }
    const ambiguity = point.ambiguity;
    if (ambiguity && ambiguity.readings.length >= 2) {
      const phrase = ambiguity.phrase.toLowerCase().replace(/\s+/g, ' ');
      const word = ctx.lex.loadedByTerm.get(phrase);
      // The lexicon's question names its headline word ("minimal"); if the client used a sibling ("clean"),
      // ask about their own word instead.
      const askMentions = (term: string) =>
        new RegExp('(?<![\\p{L}])' + escapeRegExp(term) + '(?![\\p{L}])', 'iu').test(
          word?.ask ?? '',
        );
      const useLexiconAsk =
        word !== undefined &&
        (askMentions(phrase) || !word.terms.some((term) => askMentions(term)));
      candidates.push({
        id: `q-unclear-${point.slotId}`,
        text: useLexiconAsk ? word.ask : `When you say "${ambiguity.phrase}", what do you mean?`,
        options: ambiguity.readings.slice(0, 4).map((reading) => reading.text),
        allowOther: true,
        source: { type: 'unclear', refId: point.id },
        slotId: point.slotId,
        impact: weightOf(point.slotId) * (ambiguity.severity === 'high' ? 1.5 : 1.2),
        order: orderOf(point.slotId),
      });
      continue;
    }
    // Unclear without readings (e.g. "before Diwali"): ask the slot's own question.
    if (!slot) continue;
    candidates.push({
      id: `q-unclear-${point.slotId}`,
      text: slot.question,
      options: slot.options.slice(0, 5),
      allowOther: slot.allowOther,
      source: { type: 'unclear', refId: point.id },
      slotId: point.slotId,
      impact: slot.weight * 1.2,
      order: orderOf(point.slotId),
    });
  }

  for (const item of args.missing) {
    const slot = ctx.maps.slots[item.slotId];
    if (!slot) continue;
    const boost = args.askDeliverableFirst && item.slotId === 'deliverable' ? 100 : 0;
    candidates.push({
      id: `q-missing-${item.slotId}`,
      text: slot.question,
      options: slot.options.slice(0, 5),
      allowOther: slot.allowOther,
      source: { type: 'missing', refId: item.id },
      slotId: item.slotId,
      impact: (item.tier === 'core' ? slot.weight : slot.weight * 0.5) + boost,
      order: orderOf(item.slotId),
    });
  }

  // One question per slot: keep the strongest (contradiction and unclear beat the missing template).
  const bySlot = new Map<string, Candidate>();
  for (const candidate of candidates) {
    const current = bySlot.get(candidate.slotId);
    if (
      !current ||
      TYPE_ORDER[candidate.source.type] < TYPE_ORDER[current.source.type] ||
      (TYPE_ORDER[candidate.source.type] === TYPE_ORDER[current.source.type] &&
        candidate.impact > current.impact)
    ) {
      bySlot.set(candidate.slotId, candidate);
    }
  }
  const generated = [...bySlot.values()].sort(
    (a, b) =>
      b.impact - a.impact ||
      TYPE_ORDER[a.source.type] - TYPE_ORDER[b.source.type] ||
      a.order - b.order,
  );

  // Keep user-edited and user-added questions at their positions; carry over client-mode answers.
  const previous = args.previous ?? [];
  const preserved = previous
    .filter((question) => question.edited || question.source.type === 'user')
    .sort((a, b) => a.rank - b.rank);
  const removed = args.removed ?? new Set<string>();
  const preservedIds = new Set(preserved.map((question) => question.id));
  const answers = new Map(previous.filter((q) => q.answer).map((q) => [q.id, q.answer!]));
  const list: Omit<Question, 'rank' | 'visible'>[] = generated
    .filter((candidate) => !preservedIds.has(candidate.id) && !removed.has(candidate.id))
    .map(({ order: _order, ...question }) => {
      const answer = answers.get(question.id);
      return answer ? { ...question, answer } : question;
    });
  for (const question of preserved.filter((q) => !removed.has(q.id))) {
    const { rank, visible: _visible, ...rest } = question;
    list.splice(Math.min(Math.max(rank - 1, 0), list.length), 0, rest);
  }

  return list.map((question, index) => ({
    ...question,
    impact: Math.round(question.impact * 100) / 100,
    rank: index + 1,
    visible: index < ENGINE.MAX_VISIBLE_QUESTIONS,
  }));
}
