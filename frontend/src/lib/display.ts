import type { Analysis, Highlight, Span } from '@briefready/shared';
import { unmask } from '@briefready/shared';
import i18next from 'i18next';

/** Dates and times in the interface's language ("3 मिनट पहले" in Hindi). */
export const uiLocale = () => (i18next.language === 'hi' ? 'hi-IN' : 'en-IN');

/** Puts contact details back for display on this device (the server only ever saw the masked text). */
export function unmasker(analysis: Pick<Analysis, 'input'>): (text: string) => string {
  const map = analysis.input.maskMap;
  return (text) => unmask(text, map);
}

export type MarkKind = 'confirmed' | 'unclear' | 'risk' | 'detail';

export interface Mark {
  span: Span;
  kind: MarkKind;
  /** The point this mark quotes, so tapping it can focus that item. */
  pointId?: string;
}

const HIGHLIGHT_KIND: Record<Highlight['kind'], MarkKind> = {
  loaded: 'unclear',
  urgency: 'unclear',
  quantity: 'unclear',
  like_ref: 'risk',
  open_scope: 'risk',
  injection: 'risk',
  money: 'detail',
  date: 'detail',
};

/**
 * The underlines for the original request: the client's words behind each point (solid for Confirmed, wavy
 * for Unclear, using the exact vague phrase when the engine recorded one), and the instant-scan highlights.
 * Marks may nest: "Build a modern website quickly" is solid overall with "modern" and "quickly" wavy inside.
 */
export function marksFor(analysis: Pick<Analysis, 'points' | 'highlights'>): Mark[] {
  const marks: Mark[] = [];
  for (const point of analysis.points) {
    if (point.status === 'assumption') continue;
    const kind: MarkKind = point.status === 'confirmed' ? 'confirmed' : 'unclear';
    // A quote from the client's answer (through a share link) is in that answer, not in this text.
    const spans =
      point.status === 'unclear' && point.ambiguity?.span
        ? [point.ambiguity.span]
        : point.quotes.filter((q) => !q.replyId).map((q) => q.span);
    for (const span of spans) marks.push({ span, kind, pointId: point.id });
  }
  for (const highlight of analysis.highlights) {
    marks.push({ span: highlight.span, kind: HIGHLIGHT_KIND[highlight.kind] });
  }
  return marks;
}

const length = (m: Mark) => m.span.end - m.span.start;
const RANK: Record<MarkKind, number> = { unclear: 0, risk: 1, confirmed: 2, detail: 3 };

/** The mark that decides how a piece looks: the narrowest; on a tie, one tied to a point, then by kind. */
function pick(covering: readonly Mark[]): Mark | undefined {
  const sorted = [...covering].sort(
    (a, b) =>
      length(a) - length(b) ||
      Number(Boolean(b.pointId)) - Number(Boolean(a.pointId)) ||
      RANK[a.kind] - RANK[b.kind],
  );
  const top = sorted[0];
  if (!top) return undefined;
  // Tapping a piece should still reach a point if any covering mark belongs to one.
  return top.pointId
    ? top
    : {
        ...top,
        ...(sorted.find((m) => m.pointId)?.pointId
          ? { pointId: sorted.find((m) => m.pointId)!.pointId }
          : {}),
      };
}

/** Splits `text` (which starts at `offset` in the transcript) into runs, each with the mark that shows on it. */
export function markRuns(
  text: string,
  marks: readonly Mark[],
  offset = 0,
): Array<{ text: string; mark?: Mark; start: number }> {
  const end = offset + text.length;
  const relevant = marks.filter(
    (m) => m.span.end > offset && m.span.start < end && m.span.end > m.span.start,
  );
  const cuts = new Set([offset, end]);
  for (const m of relevant) {
    cuts.add(Math.max(m.span.start, offset));
    cuts.add(Math.min(m.span.end, end));
  }
  const points = [...cuts].sort((a, b) => a - b);
  const runs: Array<{ text: string; mark?: Mark; start: number }> = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i]!;
    const b = points[i + 1]!;
    if (b <= a) continue;
    const mark = pick(relevant.filter((m) => m.span.start <= a && m.span.end >= b));
    const last = runs[runs.length - 1];
    // Join neighbours that look the same, so a long quote stays one element.
    if (last && last.mark?.kind === mark?.kind && last.mark?.pointId === mark?.pointId) {
      last.text += text.slice(a - offset, b - offset);
    } else {
      runs.push({ text: text.slice(a - offset, b - offset), start: a, ...(mark ? { mark } : {}) });
    }
  }
  return runs;
}

/** "3 minutes ago", "yesterday", "12 Nov" for saved briefs. */
export function relativeDate(iso: string, now = new Date()): string {
  const then = new Date(iso);
  const seconds = Math.round((now.getTime() - then.getTime()) / 1000);
  const rtf = new Intl.RelativeTimeFormat(uiLocale(), { numeric: 'auto' });
  if (seconds < 60) return rtf.format(0, 'second');
  if (seconds < 3600) return rtf.format(-Math.round(seconds / 60), 'minute');
  if (seconds < 86_400) return rtf.format(-Math.round(seconds / 3600), 'hour');
  if (seconds < 7 * 86_400) return rtf.format(-Math.round(seconds / 86_400), 'day');
  return then.toLocaleDateString(uiLocale(), { day: 'numeric', month: 'short' });
}

/** "in 7 days", "in 3 hours", "tomorrow" for a moment ahead (share link expiry). */
export function timeUntil(iso: string, now = new Date()): string {
  const seconds = Math.max(0, Math.round((new Date(iso).getTime() - now.getTime()) / 1000));
  const rtf = new Intl.RelativeTimeFormat(uiLocale(), { numeric: 'auto' });
  if (seconds < 3600) return rtf.format(Math.max(1, Math.round(seconds / 60)), 'minute');
  if (seconds < 86_400) return rtf.format(Math.round(seconds / 3600), 'hour');
  return rtf.format(Math.round(seconds / 86_400), 'day');
}
