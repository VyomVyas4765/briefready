/**
 * The derived stages: contradictions, Missing, questions, aids, materials, readiness, sitemap, checklist,
 * title and notices. Pure and fast. The server runs it after the AI stages; the browser runs it in quick
 * mode and again after every edit or type change, always preserving the user's edits.
 */
import { contentWords } from '../text/terms';
import type { Analysis, Point } from '../types';
import { deriveAids, emptyAids } from './aids';
import { readBudgets, readRelativeDeadlines } from './commonSense';
import { makeContext, type DeriveOptions } from './context';
import { deriveContradictions } from './contradictions';
import { deriveMissing, nothingToMake } from './coverage';
import { deriveNotices } from './notices';
import { deriveQuestions } from './questions';
import {
  deriveChecklist,
  deriveMaterials,
  deriveReadiness,
  deriveSitemap,
  deriveTitle,
  isGeneratedTitle,
} from './tools';

type Derived =
  | 'missing'
  | 'questions'
  | 'aids'
  | 'materials'
  | 'readiness'
  | 'sitemap'
  | 'checklist'
  | 'notices';

/** An analysis before derivation; previously derived parts (if any) are used to preserve user edits. */
export type AnalysisDraft = Omit<Analysis, Derived> & Partial<Pick<Analysis, Derived>>;

/** Undo the effects of an earlier contradiction pass, so a resolved contradiction doesn't linger. */
function resetContradictionEffects(points: readonly Point[]): Point[] {
  return points.map((point) => {
    if (!point.flags.includes('contradiction')) return point;
    const next = { ...point, flags: point.flags.filter((flag) => flag !== 'contradiction') };
    if (
      next.status === 'unclear' &&
      !next.vague &&
      !next.edited &&
      next.ambiguity?.severity !== 'medium' &&
      next.ambiguity?.severity !== 'high'
    ) {
      next.status = 'confirmed';
    }
    return next;
  });
}

export function deriveAll(draft: AnalysisDraft, options: DeriveOptions = {}): Analysis {
  const ctx = makeContext(draft.input, draft.projectTypes, options);
  const dismissed = new Set(draft.dismissedSlots ?? []);
  const messages = draft.input.messages;
  const contentWordCount = ctx.scopes
    .map((scope) => contentWords(ctx.text.slice(scope.start, scope.end), ctx.lex.stopwords).length)
    .reduce((sum, count) => sum + count, 0);

  if (!draft.isProjectRequest) {
    const readiness = { score: null, band: 'not_applicable' as const, drivers: [] };
    return {
      ...draft,
      title: isGeneratedTitle(draft.title, ctx) ? 'Not a project request' : draft.title,
      points: [],
      missing: [],
      questions: [],
      aids: emptyAids(),
      materials: [],
      readiness,
      checklist: [],
      notices: deriveNotices({
        input: draft.input,
        ctx,
        isProjectRequest: false,
        injectionDetected: draft.injectionDetected,
        readiness,
        contentWordCount,
        ...(draft.notices ? { previous: draft.notices } : {}),
      }),
    };
  }

  // Contradictions: rules ones are recomputed; AI ones (verified earlier) are kept unless the rules already
  // found the same pair of quotes.
  let points = resetContradictionEffects(draft.points);
  const rulesContradictions = deriveContradictions(points, ctx);
  const touches = (a: { start: number; end: number }, b: { start: number; end: number }) =>
    a.start < b.end && b.start < a.end;
  const aiContradictions = (draft.aids?.contradictions ?? []).filter(
    (c) =>
      c.source === 'ai' &&
      !rulesContradictions.some(
        (r) =>
          (r.slotId === c.slotId || !c.slotId) &&
          ((touches(r.a.span, c.a.span) && touches(r.b.span, c.b.span)) ||
            (touches(r.a.span, c.b.span) && touches(r.b.span, c.a.span))),
      ),
  );
  const contradictions = [...rulesContradictions, ...aiContradictions];
  // Only the points that carry the conflicting values become Unclear (not, say, the page list beside "5 pages").
  const inside = (inner: { start: number; end: number }, outer: { start: number; end: number }) =>
    outer.start <= inner.start && inner.end <= outer.end;
  points = points.map((point) => {
    const involved = contradictions.some(
      (c) =>
        (c.slotId === undefined || c.slotId === point.slotId) &&
        point.quotes.some(
          // A client's answer has its own text: its offsets say nothing about the request's.
          (quote) =>
            !quote.replyId && (inside(quote.span, c.a.span) || inside(quote.span, c.b.span)),
        ),
    );
    if (!involved || point.status === 'assumption') return point;
    return { ...point, status: 'unclear', flags: [...new Set([...point.flags, 'contradiction'])] };
  });
  // A budget that names its amount ("around 20-25k, thoda adjust") is a budget, not a mystery.
  points = readBudgets(points);
  // "Next Friday" is a date only once the client confirms which one.
  points = readRelativeDeadlines(points, new Date(draft.createdAt));

  const missing = deriveMissing(points, ctx, dismissed);
  const questions = deriveQuestions({
    points,
    missing,
    contradictions,
    ctx,
    askDeliverableFirst: nothingToMake(points, ctx),
    // Festival deadlines are dated from when the request was made, so samples stay stable.
    asOf: new Date(draft.createdAt),
    ...(draft.questions ? { previous: draft.questions } : {}),
    removed: new Set(draft.removedQuestions ?? []),
  });
  const aids = deriveAids({
    ctx,
    highlights: draft.highlights,
    points,
    contradictions,
    questions,
    injectionDetected: draft.injectionDetected,
    messages,
    ...(draft.aids ? { previous: draft.aids } : {}),
  });
  const readiness = deriveReadiness({
    points,
    ctx,
    contradictions: contradictions.length,
    questions,
    dismissed,
    isProjectRequest: true,
  });
  const sitemap = deriveSitemap(points, ctx);
  const analysis: Analysis = {
    ...draft,
    title: isGeneratedTitle(draft.title, ctx) ? deriveTitle(ctx) : draft.title,
    points,
    missing,
    questions,
    aids,
    materials: deriveMaterials(points, ctx, draft.materials),
    readiness,
    checklist: deriveChecklist(points, ctx, draft.checklist, new Set(draft.removedChecklist ?? [])),
    notices: deriveNotices({
      input: draft.input,
      ctx,
      isProjectRequest: true,
      injectionDetected: draft.injectionDetected,
      readiness,
      contentWordCount,
      ...(draft.notices ? { previous: draft.notices } : {}),
    }),
  };
  if (sitemap) analysis.sitemap = sitemap;
  else delete analysis.sitemap;
  return analysis;
}
