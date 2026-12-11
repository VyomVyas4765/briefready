/**
 * The client reply loop: the client answers the brief's questions on the shared page, and each answer updates
 * only the points its question was about, quoting the answer as the source. Every applied answer is recorded
 * as a Change that can be undone. Pure: the caller saves the result.
 *
 * By question type:
 * - unclear: that point becomes Confirmed, its statement from the answer ("Deadline: within a month")
 * - festival: "Live before 30 September 2027 (Navratri)", the date the question itself named
 * - like: "Like Swiggy: how it works, step by step"
 * - missing: a new Confirmed point in that slot ("Budget: ₹25,000–50,000")
 * - contradiction: the side the client chose is Confirmed and the other removed; their own words replace both
 * - the user's own question, or one no longer in the brief: a Confirmed point with the question and answer
 *
 * An answer that leaves the decision open ("Not sure yet", "Let's discuss") is recorded but stays Unclear, so
 * the question is still asked. Nothing is filled in for the client: the statement is their answer, or an
 * option they picked from the question they were shown.
 */
import { getSlot } from '../data';
import { contradictionOptions } from '../derive/contradictions';
import { deriveAll } from '../derive/deriveAll';
import { FESTIVAL_OPTIONS, likeReferenceOf, RELATIVE_DATE_OPTIONS } from '../derive/questions';
import { formatDay, nextFestival } from '../text/festivals';
import { describeRelativeDate, resolveRelativeDate } from '../text/relativeDates';
import { toClient } from '../text/wording';
import { localize } from './clientLocale';
import type {
  Analysis,
  Change,
  Contradiction,
  Impact,
  Point,
  PointKind,
  Question,
  Quote,
  Reply,
  ShareAnswer,
  Span,
} from '../types';

/** The kind of point an answer to a slot's question becomes (anything else is 'other'). */
const KIND_OF_SLOT: Record<string, PointKind> = {
  deliverable: 'deliverable',
  pages: 'page',
  features: 'feature',
  core_flows: 'feature',
  accounts_login: 'feature',
  notifications: 'feature',
  admin_panel: 'feature',
  payments: 'feature',
  shipping: 'feature',
  integrations: 'feature',
  content: 'content',
  images: 'content',
  product_content: 'content',
  content_types: 'content',
  visual_style: 'style',
  branding: 'style',
  colour_preferences: 'style',
  reference_sites: 'reference',
  competitors: 'reference',
  deadline: 'deadline',
  start_date: 'deadline',
  budget: 'budget',
  ad_budget: 'budget',
  platform: 'platform',
  devices: 'platform',
  app_platforms: 'platform',
  store_platform: 'platform',
  social_platforms: 'platform',
  audience: 'audience',
  users_roles: 'audience',
  goal: 'goal',
  goals_metrics: 'goal',
};

/** An answer that leaves the decision open (including the decision maps' own "Not sure yet" options). */
const UNDECIDED =
  /(?<![\p{L}\p{M}])(?:not sure|unsure|let'?s discuss|need help|don'?t know|no idea|undecided|you (?:decide|suggest|choose)|your call|pata nahi|nahi pata|discuss kar\w*|पता नहीं|पक्का नहीं|बात करके)(?![\p{L}\p{M}])/iu;

export function isUndecided(text: string): boolean {
  return UNDECIDED.test(text);
}

/** The id an answer gets on the freelancer's device: the same answer is never applied twice. */
export function replyId(shareId: string, answer: Pick<ShareAnswer, 'questionId' | 'at'>): string {
  return `${shareId}-${answer.questionId}-${Date.parse(answer.at).toString(36)}`;
}

/** A share link's stored answers as replies to apply. */
export function toReplies(shareId: string, answers: readonly ShareAnswer[]): Reply[] {
  return answers.map((answer) => ({
    id: replyId(shareId, answer),
    questionId: answer.questionId,
    question: answer.question,
    text: answer.text,
    ...(answer.choice !== undefined ? { choice: answer.choice } : {}),
    at: answer.at,
  }));
}

const clean = (text: string) =>
  text
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[.\s]+$/, '');
const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
/** "The features" reads as "the features" after a colon; names and "I" keep their capital. */
const softLower = (text: string) =>
  /^(?:The|A|An|Its|Their|How|What|Just|Only|Same|Similar|Everything|All|Mostly|Mainly)\b/.test(
    text,
  )
    ? text.charAt(0).toLowerCase() + text.slice(1)
    : text;
const norm = (text: string) =>
  text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/**
 * The option the client picked, if their answer is one of the question's options: as shown in English, or
 * in the Hindi client version of the brief.
 */
function chosenOption(question: Question, reply: Reply): number | undefined {
  const same = (option: string) =>
    norm(option) === norm(reply.text) ||
    norm(toClient(option)) === norm(reply.text) ||
    norm(localize('hi', option)) === norm(reply.text);
  if (reply.choice !== undefined) {
    const option = question.options[reply.choice];
    if (option !== undefined && same(option)) return reply.choice;
  }
  const index = question.options.findIndex(same);
  return index === -1 ? undefined : index;
}

/** "q-missing-budget" → "budget": the slot a question was about, even after it left the brief. */
function slotOfQuestionId(questionId: string): string | undefined {
  const slotId = /^q-(?:contradiction|unclear|like|missing)-(.+)$/.exec(questionId)?.[1];
  return slotId && getSlot(slotId) ? slotId : undefined;
}

export function replyQuote(reply: Reply): Quote {
  return {
    text: reply.text,
    span: { start: 0, end: reply.text.length },
    replyId: reply.id,
    match: 'exact',
  };
}

/** The client's words in the original request (not an earlier answer). */
const requestQuotes = (point: Point) => point.quotes.filter((quote) => !quote.replyId);

function applyOne(
  analysis: Analysis,
  reply: Reply,
  at: string,
): { next: Analysis; change: Change } {
  const question = analysis.questions.find((q) => q.id === reply.questionId);
  // An option picked in the Hindi version reads as that option in the freelancer's brief; the client's own
  // words stay the quote.
  const picked = question ? chosenOption(question, reply) : undefined;
  const pickedText = picked !== undefined ? question!.options[picked] : undefined;
  const translated =
    pickedText !== undefined &&
    norm(localize('hi', pickedText)) === norm(reply.text) &&
    norm(pickedText) !== norm(reply.text);
  const undecided = isUndecided(reply.text) || (translated && isUndecided(pickedText!));
  const status: Point['status'] = undecided ? 'unclear' : 'confirmed';
  const quote = replyQuote(reply);
  const answer = clean(translated ? pickedText! : reply.text);
  let points = [...analysis.points];
  const added: string[] = [];
  let contradictions = analysis.aids.contradictions;
  const settled: Contradiction[] = [];

  const labelOf = (slotId: string) => getSlot(slotId)?.label ?? 'Answer';
  const addPoint = (slotId: string, statement: string, extra: Quote[] = []): Point => {
    const slot = getSlot(slotId);
    const point: Point = {
      id: `cl-${slotId}-${reply.id}`,
      statement,
      status,
      kind: KIND_OF_SLOT[slotId] ?? 'other',
      slotId,
      quotes: [quote, ...extra],
      origin: 'client',
      grounding: 'verified',
      whoDecides: slot?.whoDecides ?? 'client',
      impact: (slot?.weight ?? 3) as Impact,
      flags: [],
    };
    points.push(point);
    added.push(point.id);
    return point;
  };
  /** An existing point, now resting on the client's answer (quoted first, before their original words). */
  const answerPoint = (id: string, statement: string, pointStatus = status) => {
    points = points.map((p) => {
      if (p.id !== id) return p;
      const next: Point = {
        ...p,
        statement,
        status: pointStatus,
        origin: 'client',
        grounding: 'verified',
        flags: p.flags.filter((flag) => flag !== 'contradiction'),
        quotes: [quote, ...requestQuotes(p)],
      };
      // Settled: the readers' competing readings no longer apply.
      if (pointStatus === 'confirmed') {
        delete next.ambiguity;
        delete next.vague;
      }
      return next;
    });
  };
  const removePoints = (ids: ReadonlySet<string>) => {
    points = points.filter((p) => !ids.has(p.id));
  };

  let summary: string;
  /** The answer leaves the topic open: the question stays in the brief. */
  let open = undecided;
  const verdict = (statement: string) =>
    undecided ? `Noted, still open: ${statement}` : `Confirmed: ${statement}`;
  const source = question?.source.type;
  const target =
    question && (source === 'unclear' || source === 'like')
      ? points.find((p) => p.id === question.source.refId)
      : undefined;
  const contradiction =
    question && source === 'contradiction'
      ? contradictions.find((c) => c.id === question.source.refId)
      : undefined;

  if (question && target && undecided) {
    // "Not sure yet": the point keeps its wording, with the answer quoted, and stays Unclear.
    answerPoint(target.id, target.statement, 'unclear');
    summary = verdict(`${labelOf(target.slotId)}: ${answer}`);
  } else if (question && target && source === 'like') {
    const reference = likeReferenceOf(target) ?? 'the reference';
    const statement = `Like ${reference}: ${softLower(answer)}`;
    answerPoint(target.id, statement);
    summary = verdict(statement);
  } else if (question && target) {
    const chosen = chosenOption(question, reply);
    const festival =
      (target.slotId === 'deadline' || target.slotId === 'start_date') &&
      question.options[0] === FESTIVAL_OPTIONS[0]
        ? nextFestival(
            requestQuotes(target)[0]?.text ?? target.statement,
            new Date(analysis.createdAt),
          )
        : undefined;
    const dated = target.slotId === 'deadline' || target.slotId === 'start_date';
    const relative =
      dated && question.options[0] === RELATIVE_DATE_OPTIONS[0]
        ? resolveRelativeDate(
            requestQuotes(target)[0]?.text ?? target.statement,
            new Date(analysis.createdAt),
          )
        : undefined;
    let statement: string;
    let pointStatus: Point['status'] = 'confirmed';
    if (relative && (chosen === 0 || chosen === 1)) {
      // The date the question named, with the client's own words beside it.
      const when = `${describeRelativeDate(relative)} (“${relative.phrase}”)`;
      statement = chosen === 0 ? `Live by ${when}` : `Live around ${when}`;
    } else if ((festival && chosen === 3) || (relative && chosen === 2)) {
      // "A different date" without the date: still to agree.
      statement = target.statement;
      pointStatus = 'unclear';
      open = true;
    } else if (festival && chosen !== undefined && chosen < 3) {
      const when = `${formatDay(festival.date)} (${festival.label})`;
      statement = [
        `Live before ${when}`,
        `Live a week or two before ${when}`,
        `Live around ${when}`,
      ][chosen]!;
    } else if (target.ambiguity && question.text !== getSlot(target.slotId)?.question) {
      // Asked about their word ("When you say modern…"), not the topic's own question.
      // The client's own word and what they meant by it: "Modern: a clean, minimal look".
      statement = `${capitalise(clean(target.ambiguity.phrase))}: ${softLower(answer)}`;
    } else {
      statement = `${labelOf(target.slotId)}: ${answer}`;
    }
    answerPoint(target.id, statement, pointStatus);
    summary =
      pointStatus === 'confirmed' ? `Confirmed: ${statement}` : `Noted, still open: ${statement}`;
  } else if (question && source === 'missing') {
    const statement =
      question.slotId === 'deliverable'
        ? capitalise(answer)
        : `${labelOf(question.slotId)}: ${answer}`;
    addPoint(question.slotId, statement);
    summary = undecided ? verdict(statement) : `Added: ${statement}`;
  } else if (question && contradiction && !undecided) {
    const [phraseA, phraseB] = contradictionOptions(contradiction);
    const slotId = contradiction.slotId ?? question.slotId;
    const inside = (q: Quote, outer: Span) =>
      !q.replyId && outer.start <= q.span.start && q.span.end <= outer.end;
    const side = (span: Span) =>
      points.filter(
        (p) =>
          (contradiction.slotId === undefined || p.slotId === contradiction.slotId) &&
          p.quotes.some((q) => inside(q, span)),
      );
    const sideA = side(contradiction.a.span);
    const sideB = side(contradiction.b.span);
    const chosen = chosenOption(question, reply);
    if (chosen === 0 || chosen === 1) {
      const [keep, drop, keepQuote, keepPhrase, dropPhrase] =
        chosen === 0
          ? [sideA, sideB, contradiction.a, phraseA, phraseB]
          : [sideB, sideA, contradiction.b, phraseB, phraseA];
      const keepIds = new Set(keep.map((p) => p.id));
      removePoints(new Set(drop.filter((p) => !keepIds.has(p.id)).map((p) => p.id)));
      let statement: string;
      if (keep.length) {
        for (const p of keep) answerPoint(p.id, p.statement);
        statement = keep[0]!.statement;
      } else {
        statement = `${labelOf(slotId)}: ${keepPhrase}`;
        addPoint(slotId, statement, [keepQuote]);
      }
      summary = `Settled: ${clean(statement)} (“${dropPhrase}” removed)`;
    } else {
      removePoints(new Set([...sideA, ...sideB].map((p) => p.id)));
      const statement = `${labelOf(slotId)}: ${answer}`;
      addPoint(slotId, statement);
      summary = `Settled: ${statement} (“${phraseA}” and “${phraseB}” removed)`;
    }
    settled.push(contradiction);
    contradictions = contradictions.filter((c) => c.id !== contradiction.id);
  } else {
    // The user's own question, a question no longer in the brief, or "not sure" on two different answers:
    // the answer is kept with the question it answers.
    const slotId =
      question && question.slotId !== 'other'
        ? question.slotId
        : (slotOfQuestionId(reply.questionId) ?? 'other');
    const asked = clean(reply.question);
    const statement =
      slotId !== 'other'
        ? `${labelOf(slotId)}: ${answer}`
        : /\?$/.test(reply.question.trim())
          ? `${reply.question.trim()} ${capitalise(answer)}`
          : `${asked}: ${answer}`;
    addPoint(slotId, statement);
    summary = verdict(statement);
  }

  // The answered question leaves the brief (generated ones are re-derived from the points anyway; one the
  // user wrote or edited would otherwise stay). An open answer keeps it, so it is asked again.
  const keepQuestion = open || !question;
  const removedQuestion =
    !keepQuestion && question && (question.edited || question.source.type === 'user')
      ? question
      : undefined;
  const original = new Map(analysis.points.map((p) => [p.id, p]));
  const now = new Map(points.map((p) => [p.id, p]));
  const before = [...original.values()].filter((p) => now.get(p.id) !== p);

  const change: Change = {
    id: `chg-${reply.id}`,
    at,
    replyId: reply.id,
    questionId: reply.questionId,
    summary,
    before,
    added,
    order: analysis.points.map((p) => p.id),
    ...(removedQuestion ? { questions: [removedQuestion] } : {}),
    ...(settled.length ? { contradictions: settled } : {}),
  };
  const next = deriveAll({
    ...analysis,
    points,
    aids: { ...analysis.aids, contradictions },
    questions: keepQuestion
      ? analysis.questions
      : analysis.questions.filter((q) => q.id !== question?.id),
    input: { ...analysis.input, replies: [...(analysis.input.replies ?? []), reply] },
    changes: [...(analysis.changes ?? []), change],
    skippedReplies: (analysis.skippedReplies ?? []).filter((id) => id !== reply.id),
  });
  return { next, change };
}

export interface AppliedReplies {
  analysis: Analysis;
  /** One per answer applied, in order. */
  changes: Change[];
}

/**
 * Applies the client's answers in order. An answer already applied is skipped; a changed answer to a
 * question answered before replaces the earlier one (that change is undone first).
 */
export function applyReplies(
  analysis: Analysis,
  replies: readonly Reply[],
  options: { now?: Date } = {},
): AppliedReplies {
  const at = (options.now ?? new Date()).toISOString();
  let current = analysis;
  const changes: Change[] = [];
  for (const reply of replies) {
    if (!reply.text.trim() || current.input.replies?.some((r) => r.id === reply.id)) continue;
    const earlier = current.changes?.find((c) => c.questionId === reply.questionId);
    if (earlier) current = undoChange(current, earlier.id);
    const { next, change } = applyOne(current, reply, at);
    current = next;
    changes.push(change);
  }
  return { analysis: current, changes };
}

const touchedBy = (change: Change) => new Set([...change.before.map((p) => p.id), ...change.added]);

function revert(analysis: Analysis, change: Change): Analysis {
  const restored = new Map(change.before.map((p) => [p.id, p]));
  const added = new Set(change.added);
  const points = analysis.points
    .filter((p) => !added.has(p.id))
    .map((p) => restored.get(p.id) ?? p);
  const present = new Set(points.map((p) => p.id));
  points.push(...change.before.filter((p) => !present.has(p.id)));
  // Removed points go back where they were; anything newer keeps its place after them.
  const position = new Map((change.order ?? []).map((id, index) => [id, index]));
  const ordered = points
    .map((point, index) => ({ point, key: position.get(point.id) ?? position.size + index }))
    .sort((a, b) => a.key - b.key)
    .map(({ point }) => point);
  const questionIds = new Set(analysis.questions.map((q) => q.id));
  const contradictionIds = new Set(analysis.aids.contradictions.map((c) => c.id));
  return {
    ...analysis,
    points: ordered,
    questions: [
      ...analysis.questions,
      ...(change.questions ?? []).filter((q) => !questionIds.has(q.id)),
    ],
    aids: {
      ...analysis.aids,
      contradictions: [
        ...analysis.aids.contradictions,
        ...(change.contradictions ?? []).filter((c) => !contradictionIds.has(c.id)),
      ],
    },
    input: {
      ...analysis.input,
      replies: (analysis.input.replies ?? []).filter((r) => r.id !== change.replyId),
    },
    changes: (analysis.changes ?? []).filter((c) => c.id !== change.id),
  };
}

/**
 * Undoes one applied answer: its points go back exactly as they were, and the answer can be applied again.
 * A later answer that changed the same points is undone with it (newest first), so nothing is half-restored.
 */
export function undoChange(analysis: Analysis, changeId: string): Analysis {
  const changes = analysis.changes ?? [];
  const index = changes.findIndex((c) => c.id === changeId);
  if (index === -1) return analysis;
  const target = touchedBy(changes[index]!);
  const later = changes
    .slice(index + 1)
    .filter((c) => [...touchedBy(c)].some((id) => target.has(id)))
    .reverse();
  let current = analysis;
  for (const change of [...later, changes[index]!]) current = revert(current, change);
  return deriveAll(current);
}
