/**
 * Composes the brief document from an analysis. The summary is built only from templates and confirmed
 * facts, so it can never state something the client didn't say.
 */
import { lexicon } from '../data';
import { unmask as unmaskText } from '../input/mask';
import type { Analysis, BriefDoc, BriefItem, BriefSection, Mode, Point } from '../types';

export interface Profile {
  name?: string;
  role?: string;
  businessName?: string;
}

export interface ComposeOptions {
  profile?: Profile;
  /** Include the original request (Settings preference, on by default). */
  includeOriginal?: boolean;
  /** Put contact details back (device only; never for share links unless the user turned masking off). */
  unmask?: boolean;
  date?: Date;
}

const BAND_LABEL: Record<Mode, Record<Analysis['readiness']['band'], string>> = {
  freelancer: {
    not_ready: 'Not ready to quote',
    almost: 'Almost there',
    ready: 'Ready to quote',
    not_applicable: 'Not a project request',
  },
  client: {
    not_ready: 'Not ready for a quote yet',
    almost: 'Almost ready for a quote',
    ready: 'Ready for a quote',
    not_applicable: 'Not a project request',
  },
};

const HEADINGS: Record<Mode, Record<BriefSection['id'], string>> = {
  freelancer: {
    summary: 'Summary',
    original: 'Original request',
    confirmed: 'Confirmed requirements',
    unclear: 'Unclear wording',
    missing: 'Missing decisions',
    checklist: 'Deliverables checklist',
    questions: 'Questions for the client',
    materials: 'What the client needs to send',
    inclusions: 'Included or not',
    assumptions: 'Assumptions',
    notes: 'Notes',
  },
  client: {
    summary: 'Summary',
    original: 'Your request',
    confirmed: 'Clear',
    unclear: 'Could be read different ways',
    missing: 'Not in your request yet',
    checklist: 'Deliverables checklist',
    questions: 'Questions a freelancer will ask you',
    materials: 'What you may need to send',
    inclusions: 'Included or not',
    assumptions: 'Assumptions',
    notes: 'Notes',
  },
};

/** Inclusion items whose "excluded" stance means the client supplies them (rather than "not needed"). */
const CLIENT_PROVIDES = new Set(
  lexicon.inclusions
    .filter((item) => item.excludedMeans === 'client_provides')
    .map((item) => item.id),
);

const INCLUSION_LABEL = {
  included: 'Included in this work',
  excluded_client_provides: 'The client will provide it',
  excluded_not_needed: 'Not needed',
  not_mentioned: 'Not mentioned yet',
} as const;

function count(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

function joinNatural(parts: readonly string[]): string {
  if (parts.length <= 1) return parts.join('');
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

/** "A website" → "a website" for use mid-sentence (names like "Instagram" inside are left alone). */
/**
 * A deliverable statement as the object of "The client wants …": drops a leading "Need"/"We want"/"Looking
 * for" (statements often start that way) and the closing full stop.
 */
function asThing(statement: string): string {
  return statement
    .trim()
    .replace(
      /^(?:(?:i|we|they|the client)\s+)?(?:really\s+)?(?:needs?|wants?|would like|(?:is |are )?looking for|requires?)\s+(?:to have\s+)?/i,
      '',
    )
    .replace(/[\s.!]+$/, '');
}

function lowerFirst(text: string): string {
  return /^(?:An?\s|\p{Lu}\p{Ll})/u.test(text) ? text[0]!.toLowerCase() + text.slice(1) : text;
}

/** A section's heading in the given mode, whether or not the section has content yet. */
export function sectionHeading(mode: Mode, id: BriefSection['id']): string {
  return HEADINGS[mode][id];
}

export function formatBriefDate(date: Date): string {
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

/** Summary sentences, from templates and confirmed facts only. */
export function composeSummary(analysis: Analysis, u: (text: string) => string = (t) => t): string {
  if (analysis.summaryOverride) return analysis.summaryOverride;
  const client = analysis.mode === 'client';
  if (analysis.readiness.band === 'not_applicable')
    return "This doesn't look like a project request.";
  const deliverables = analysis.points
    .filter((point) => point.status === 'confirmed' && point.kind === 'deliverable')
    .map((point) => lowerFirst(asThing(u(point.statement))));
  const confirmed = analysis.points.filter((point) => point.status === 'confirmed').length;
  const unclear = analysis.points.filter((point) => point.status === 'unclear').length;
  const missing = analysis.missing.filter((item) => item.tier === 'core').length;

  const first = deliverables.length
    ? client
      ? `Your request asks for ${joinNatural(deliverables)}.`
      : `The client wants ${joinNatural(deliverables)}.`
    : client
      ? "Your request doesn't say yet what needs to be made."
      : "The request doesn't say yet what needs to be made.";
  const second = client
    ? `${count(confirmed, 'detail is', 'details are')} clear, ${count(unclear, 'could', 'could')} be read different ways and ${count(missing, 'decision is', 'decisions are')} not in your request yet.`
    : `${count(confirmed, 'detail is', 'details are')} confirmed, ${count(unclear, 'needs', 'need')} clarifying and ${count(missing, 'decision is', 'decisions are')} still open.`;
  const third = {
    not_ready: client ? "It isn't ready for a quote yet." : "It isn't ready to quote yet.",
    almost: client ? "It's almost ready for a quote." : "It's almost ready to quote.",
    ready: client ? "It's ready for a quote." : "It's ready to quote.",
  }[analysis.readiness.band];
  return `${first} ${second} ${third}`;
}

function quoteOf(point: Point, u: (text: string) => string): string | undefined {
  const quote = point.quotes[0]?.text;
  return quote ? u(quote) : undefined;
}

/** A client's "yes" only makes sense next to the suggestion it answers. */
function replyContext(
  point: Point,
  analysis: Analysis,
  u: (text: string) => string,
): string | undefined {
  const contextId = point.quotes[0]?.contextMessageId;
  const context = contextId
    ? analysis.input.messages?.find((m) => m.id === contextId)?.text
    : undefined;
  return context ? `In reply to “${u(context)}”` : undefined;
}

export function composeBrief(analysis: Analysis, options: ComposeOptions = {}): BriefDoc {
  const u = options.unmask
    ? (text: string) => unmaskText(text, analysis.input.maskMap)
    : (text: string) => text;
  const mode = analysis.mode;
  const headings = HEADINGS[mode];
  const sections: BriefSection[] = [];
  const section = (id: BriefSection['id'], body: Omit<BriefSection, 'id' | 'heading'>) =>
    sections.push({ id, heading: headings[id], ...body });

  section('summary', { text: composeSummary(analysis, u) });
  if (options.includeOriginal !== false) {
    const original =
      options.unmask && analysis.input.raw ? analysis.input.raw : analysis.input.masked;
    section('original', { text: original });
  }

  const byStatus = (status: Point['status']) =>
    analysis.points.filter((point) => point.status === status);
  section('confirmed', {
    items: byStatus('confirmed').map((point) => {
      const item: BriefItem = { id: point.id, text: u(point.statement), tag: 'Confirmed' };
      const quote = quoteOf(point, u);
      if (quote) item.quote = quote;
      const context = replyContext(point, analysis, u);
      if (context) item.detail = context;
      return item;
    }),
  });
  section('unclear', {
    items: byStatus('unclear').map((point) => {
      const item: BriefItem = { id: point.id, text: u(point.statement), tag: 'Unclear' };
      const quote = quoteOf(point, u);
      if (quote) item.quote = quote;
      const readings = point.ambiguity?.readings ?? [];
      if (point.flags.includes('contradiction')) {
        item.detail = 'Mentioned in two different ways.';
      } else if (readings.length) {
        const label = point.ambiguity?.method === 'lexicon' ? 'Common readings' : 'Could mean';
        const total = point.ambiguity?.readers ?? 0;
        item.detail = `${label}: ${readings
          .map((r) => (r.count && total ? `${r.text} (${r.count} of ${total})` : r.text))
          .join(' · ')}`;
      }
      return item;
    }),
  });
  section('missing', {
    items: analysis.missing
      .filter((item) => item.tier === 'core')
      .map((item) => ({
        id: item.id,
        text: item.label,
        tag: 'Missing' as const,
        detail: item.why,
      })),
  });
  section('checklist', {
    items: analysis.checklist.map((item) => ({
      id: item.id,
      text: u(item.label),
      tag: item.status === 'confirmed' ? ('Confirmed' as const) : ('To be confirmed' as const),
      checked: item.done,
    })),
  });
  section('questions', {
    items: analysis.questions
      .filter((question) => question.visible)
      .map((question) => {
        const item: BriefItem = { id: question.id, text: u(question.text) };
        if (question.options.length) item.options = question.options.map(u);
        return item;
      }),
  });
  if (mode === 'freelancer' && analysis.materials.length) {
    const stateLabel = {
      needed: 'Needed',
      client_will_send: 'Client will send',
      freelancer_provides: "You'll provide",
    };
    section('materials', {
      items: analysis.materials.map((material) => ({
        id: material.id,
        text: material.label,
        detail: stateLabel[material.state],
      })),
    });
  }
  if (analysis.aids.inclusions.length) {
    section('inclusions', {
      items: analysis.aids.inclusions.map((state) => {
        let detail: string;
        if (state.state === 'included') detail = INCLUSION_LABEL.included;
        else if (state.state === 'not_mentioned') detail = INCLUSION_LABEL.not_mentioned;
        else if (CLIENT_PROVIDES.has(state.itemId))
          detail = INCLUSION_LABEL.excluded_client_provides;
        else detail = INCLUSION_LABEL.excluded_not_needed;
        const item: BriefItem = { id: `inc-${state.itemId}`, text: state.label, detail };
        if (state.quote) item.quote = u(state.quote.text);
        return item;
      }),
    });
  }
  const assumptions = byStatus('assumption');
  if (assumptions.length) {
    section('assumptions', {
      items: assumptions.map((point) => {
        const item: BriefItem = { id: point.id, text: u(point.statement), tag: 'Assumption' };
        if (point.note) item.detail = point.note;
        return item;
      }),
    });
  }
  if (analysis.notes?.trim()) section('notes', { text: analysis.notes.trim() });

  const confirmed = byStatus('confirmed').length;
  const unclear = byStatus('unclear').length;
  const missing = analysis.missing.filter((item) => item.tier === 'core').length;
  const band = BAND_LABEL[mode][analysis.readiness.band];
  const counts =
    mode === 'client'
      ? `${confirmed} clear · ${unclear} to clarify · ${missing} not in your request yet`
      : `${confirmed} confirmed · ${unclear} unclear · ${missing} missing`;
  const statusLine = analysis.readiness.band === 'not_applicable' ? band : `${band} · ${counts}`;

  const doc: BriefDoc = {
    title: u(analysis.title),
    statusLine,
    date: formatBriefDate(options.date ?? new Date(analysis.updatedAt)),
    sections,
  };
  const name = options.profile?.name?.trim();
  if (name)
    doc.preparedBy = options.profile?.role?.trim()
      ? `${name}, ${options.profile.role.trim()}`
      : name;
  return doc;
}
