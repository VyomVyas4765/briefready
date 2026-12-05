/** Helpers for building points consistently (ids, slot defaults, quotes). */
import { decisionMaps as defaultMaps, type DecisionMaps } from '../data';
import type {
  Impact,
  Point,
  PointKind,
  PointStatus,
  Quote,
  Span,
  SourceMessage,
  WhoDecides,
} from '../types';

export function slotDefaults(
  slotId: string,
  maps: DecisionMaps = defaultMaps,
): { whoDecides: WhoDecides; impact: Impact } {
  const slot = maps.slots[slotId];
  if (!slot) return { whoDecides: 'both', impact: 2 };
  return { whoDecides: slot.whoDecides, impact: slot.weight as Impact };
}

/** The kind of point that naturally belongs to a slot (used when a point is created from a phrase). */
export function kindForSlot(slotId: string): PointKind {
  switch (slotId) {
    case 'deliverable':
      return 'deliverable';
    case 'deadline':
    case 'start_date':
      return 'deadline';
    case 'budget':
    case 'ad_budget':
      return 'budget';
    case 'visual_style':
    case 'colour_preferences':
      return 'style';
    case 'pages':
      return 'page';
    case 'features':
    case 'core_flows':
      return 'feature';
    case 'reference_sites':
      return 'reference';
    case 'platform':
    case 'store_platform':
    case 'app_platforms':
      return 'platform';
    case 'audience':
      return 'audience';
    case 'goal':
    case 'goals_metrics':
      return 'goal';
    case 'content':
    case 'images':
      return 'content';
    default:
      return 'other';
  }
}

export function messageAt(
  messages: readonly SourceMessage[] | undefined,
  span: Span,
): SourceMessage | undefined {
  return messages?.find((m) => m.span && m.span.start <= span.start && span.end <= m.span.end);
}

export function makeQuote(text: string, span: Span, messages?: readonly SourceMessage[]): Quote {
  const quote: Quote = { text: text.slice(span.start, span.end), span, match: 'exact' };
  const message = messageAt(messages, span);
  if (message) quote.messageId = message.id;
  return quote;
}

export interface PointSpec {
  kind: PointKind;
  slotId: string;
  status: PointStatus;
  statement: string;
  quote: Quote;
  flags?: string[];
}

export function makeRulePoint(spec: PointSpec, maps: DecisionMaps = defaultMaps): Point {
  const { whoDecides, impact } = slotDefaults(spec.slotId, maps);
  const point: Point = {
    id: `r-${spec.slotId}-${spec.kind}-${spec.quote.span.start}-${spec.quote.span.end}`,
    statement: spec.statement,
    status: spec.status,
    kind: spec.kind,
    slotId: spec.slotId,
    quotes: [spec.quote],
    origin: 'rules',
    grounding: 'verified',
    whoDecides,
    impact,
    flags: spec.flags ?? [],
  };
  if (spec.status === 'unclear') point.vague = true;
  return point;
}
