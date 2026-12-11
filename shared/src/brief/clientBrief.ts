/**
 * The client version of the brief: what a freelancer can send as it is. It keeps what the client said, the
 * scope, one entry per open topic (what they said, the question, what to send), sign-off and a next step.
 * It leaves out everything that is the freelancer's own working: readiness, the AI readers' counts, the
 * freelancer's assumptions and notes.
 */
import { getSlot, lexicon } from '../data';
import { unmask as unmaskText } from '../input/mask';
import { deliverableLabel, isHedged, toClient } from '../text/wording';
import type { Analysis, BriefDoc, BriefItem, BriefSection, Point, Question } from '../types';
import {
  fill,
  hi,
  localize,
  localizeQuestion,
  localizeTitle,
  slotLabelIn,
  type BriefLocale,
} from './clientLocale';
import {
  composeBrief,
  composeSignoff,
  coreMissing,
  formatBriefDate,
  type ComposeOptions,
} from './compose';

const SCOPE_KINDS = new Set<Point['kind']>(['deliverable', 'page', 'feature']);
const SIGNOFF_SLOTS = new Set(['sign_off', 'approvals', 'revisions']);

const INCLUSION_DETAIL = {
  included: 'Included in this work',
  client_provides: "You'll provide this",
  not_needed: 'Not needed',
} as const;
const CLIENT_PROVIDES = new Set(
  lexicon.inclusions.filter((i) => i.excludedMeans === 'client_provides').map((i) => i.id),
);

/** The closing line when the user hasn't written their own. */
export function defaultNextStep(analysis: Analysis, locale?: BriefLocale): string {
  const asks = analysis.questions.some((q) => q.visible);
  if (locale === 'hi') return asks ? hi.brief.nextStepQuestions : hi.brief.nextStepConfirm;
  return asks
    ? "Please reply with your answers to the questions above (a word or two each is fine) and send what you can from the list. I'll then send you a quote."
    : "If this matches what you have in mind, reply to confirm and I'll send you a quote.";
}

function count(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

export function composeClientBrief(analysis: Analysis, options: ComposeOptions = {}): BriefDoc {
  // Client mode (the user is the client) and non-requests keep the one full version.
  if (analysis.mode !== 'freelancer' || analysis.readiness.band === 'not_applicable') {
    return composeBrief(analysis, options);
  }
  const u = options.unmask
    ? (text: string) => unmaskText(text, analysis.input.maskMap)
    : (text: string) => text;
  const locale = options.locale === 'hi' ? 'hi' : undefined;
  /** A fixed string in the brief's language (the client's own words never go through this). */
  const L = (text: string) => localize(locale, text);
  const heading = (id: keyof typeof hi.brief.headings, en: string) =>
    locale ? hi.brief.headings[id] : en;
  const quoteOf = (point: Point | undefined) => {
    const text = point?.quotes[0]?.text;
    return text ? u(text) : undefined;
  };
  const sections: BriefSection[] = [];
  const confirmed = analysis.points.filter((p) => p.status === 'confirmed');
  const hedged = (p: Point) => isHedged(p.statement, p.quotes[0]?.text);
  /**
   * In Hindi, a point the client's words back reads as its topic ("बजट") with their words quoted below it:
   * the AI's English wording isn't translated by guesswork.
   */
  const understoodText = (p: Point) => {
    const english = toClient(u(p.statement));
    if (!locale) return english;
    const fixed = L(u(p.statement));
    if (fixed !== u(p.statement)) return fixed;
    return quoteOf(p) ? (slotLabelIn(locale, p.slotId) ?? english) : english;
  };
  const toSend = analysis.materials.filter((m) => m.state !== 'freelancer_provides');
  const usedMaterials = new Set<string>();
  const sendFor = (slots: readonly string[]) => {
    const send = toSend.filter((m) => slots.includes(m.slotId) && !usedMaterials.has(m.id));
    send.forEach((m) => usedMaterials.add(m.id));
    return send.length ? send.map((m) => L(m.label)).join(', ') : undefined;
  };

  // Anything the client said is (or isn't) included, with what to send for it ("Photos: you'll provide
  // them. Please send: …"). Its topics aren't repeated under "What I understood".
  const stated = analysis.aids.inclusions.filter((i) => i.state !== 'not_mentioned');
  const statedSlots = new Set(
    stated.flatMap((i) => lexicon.inclusions.find((item) => item.id === i.itemId)?.slotIds ?? []),
  );

  // What I understood: the confirmed facts that aren't scope or sign-off (budget, audience, timing…).
  sections.push({
    id: 'understood',
    heading: heading('understood', 'What I understood'),
    text: locale
      ? hi.brief.understoodIntro
      : "Thanks for the details. Here's what I understood from your message, and what I need from you before I can send a quote.",
    items: confirmed
      .filter(
        (p) =>
          !SCOPE_KINDS.has(p.kind) &&
          !SIGNOFF_SLOTS.has(p.slotId) &&
          !statedSlots.has(p.slotId) &&
          !hedged(p),
      )
      .map((p) => withQuote({ id: p.id, text: understoodText(p) }, quoteOf(p))),
  });

  // Scope: agreed work, then the usual parts of this kind of work (one line, to confirm), what was only
  // mentioned for later, and what the client said is or isn't included.
  const usual = analysis.checklist.filter((c) => c.status === 'to_be_confirmed');
  const scope: BriefItem[] = [
    ...analysis.checklist
      .filter((c) => c.status === 'confirmed')
      .map((c) => ({ id: c.id, text: L(u(c.label)), tag: 'Confirmed' as const })),
    ...(usual.length
      ? [
          {
            id: 'scope-usual',
            text: locale ? hi.brief.scopeUsual : 'Usually part of this work, to be confirmed',
            detail: [...new Set(usual.map((c) => L(u(c.label))))].join(', '),
          },
        ]
      : []),
    ...confirmed
      // Anything floated as a maybe, whatever its kind, so nothing the client said goes missing.
      .filter((p) => hedged(p) && !SIGNOFF_SLOTS.has(p.slotId))
      .map((p) =>
        withQuote(
          { id: `later-${p.id}`, text: L(deliverableLabel(u(p.statement))), tag: 'Later' },
          quoteOf(p),
        ),
      ),
    ...stated.map((i) => {
      const item: BriefItem = {
        id: `inc-${i.itemId}`,
        text: L(i.label),
        detail: (locale ? hi.brief.inclusion : INCLUSION_DETAIL)[
          i.state === 'included'
            ? 'included'
            : CLIENT_PROVIDES.has(i.itemId)
              ? 'client_provides'
              : 'not_needed'
        ],
      };
      if (i.state !== 'included' && CLIENT_PROVIDES.has(i.itemId)) {
        const send = sendFor(
          lexicon.inclusions.find((item) => item.id === i.itemId)?.slotIds.slice(0, 1) ?? [],
        );
        if (send) item.send = send;
      }
      return withQuote(item, i.quote ? u(i.quote.text) : undefined);
    }),
  ];
  sections.push({ id: 'scope', heading: heading('scope', 'Scope'), items: scope });

  // Before I can quote: one entry per topic, each with the client's words (if any), the question, its
  // options and what to send for it. Nothing is listed twice.
  const coveredSlots = new Set<string>();
  const visible = analysis.questions.filter((q) => q.visible).sort((a, b) => a.rank - b.rank);
  const open: BriefItem[] = visible.map((question) => {
    coveredSlots.add(question.slotId);
    const item: BriefItem = {
      id: question.id,
      text: L(topicLabel(question, analysis, locale)),
      question: u(localizeQuestion(question, analysis, locale)),
    };
    if (question.options.length)
      item.options = question.options.map((o) => (locale && L(o) !== o ? L(o) : toClient(u(o))));
    if (question.allowOther) item.allowOther = true;
    const said = saidFor(question, analysis);
    if (said)
      item.detail = locale ? fill(hi.brief.youSaid, { text: u(said) }) : `You said “${u(said)}”`;
    const send = sendFor([question.slotId]);
    if (send) item.send = send;
    return item;
  });
  const alsoAgree = coreMissing(analysis).filter(
    (m) => !coveredSlots.has(m.slotId) && !SIGNOFF_SLOTS.has(m.slotId),
  );
  if (alsoAgree.length) {
    open.push({
      id: 'open-also',
      text: locale ? hi.brief.alsoToAgree : 'Also to agree',
      detail: alsoAgree.map((m) => L(m.label)).join(', '),
    });
  }
  sections.push({ id: 'open', heading: heading('open', 'Before I can quote'), items: open });

  const rest = toSend.filter((m) => !usedMaterials.has(m.id));
  if (rest.length) {
    sections.push({
      id: 'materials',
      heading: heading('materials', 'What to send'),
      items: rest.map((m) => ({ id: m.id, text: L(m.label) })),
    });
  }

  // Sign-off rows that are already open questions aren't asked twice.
  const asked = (slots: readonly string[]) => slots.some((slot) => coveredSlots.has(slot));
  const signoff = composeSignoff(
    analysis,
    u,
    locale ? { ...hi.brief.signoff, youTold: hi.brief.youTold } : undefined,
  ).filter(
    (row) =>
      !(row.id === 'signoff-approval' && asked(['sign_off', 'approvals'])) &&
      !(row.id === 'signoff-revisions' && asked(['revisions'])),
  );
  sections.push({ id: 'signoff', heading: heading('signoff', 'Sign-off'), items: signoff });
  sections.push({
    id: 'nextStep',
    heading: heading('nextStep', 'Next step'),
    text: analysis.nextStep?.trim() || defaultNextStep(analysis, locale),
  });
  if (options.includeOriginal !== false) {
    const original =
      options.unmask && analysis.input.raw ? analysis.input.raw : analysis.input.masked;
    sections.push({ id: 'original', heading: heading('original', 'Your message'), text: original });
  }

  const doc: BriefDoc = {
    audience: 'client',
    title: u(localizeTitle(locale, analysis.title)),
    statusLine: locale
      ? visible.length
        ? fill(hi.brief.statusQuestions, { count: visible.length })
        : hi.brief.statusLine
      : visible.length
        ? `Draft for your review · ${count(visible.length, 'question', 'questions')} to answer`
        : 'Draft for your review',
    date: formatBriefDate(options.date ?? new Date(analysis.updatedAt), locale),
    sections,
  };
  if (locale) doc.locale = locale;
  const name = options.profile?.name?.trim();
  if (name) {
    const by = options.profile?.businessName?.trim();
    const role = options.profile?.role?.trim();
    doc.preparedBy = [name, role, by].filter(Boolean).join(', ');
  }
  return doc;
}

function withQuote(item: BriefItem, quote: string | undefined): BriefItem {
  return quote ? { ...item, quote } : item;
}

/** A short name for what a question is about ("Deadline", "Photos and images"). */
function topicLabel(question: Question, analysis: Analysis, locale?: BriefLocale): string {
  const topic = locale ? hi.brief.topic : undefined;
  if (question.source.type === 'missing') {
    const missing = analysis.missing.find((m) => m.id === question.source.refId);
    if (missing) return missing.label;
  }
  if (question.source.type === 'contradiction')
    return topic?.contradiction ?? 'Two different answers';
  if (question.source.type === 'user') return topic?.user ?? 'One more thing';
  const slot = getSlot(question.slotId);
  return slot?.label ?? topic?.fallback ?? 'To clarify';
}

/** The client's own words a question is about: an unclear point, or a "like X" reference. */
function saidFor(question: Question, analysis: Analysis): string | undefined {
  if (question.source.type !== 'unclear' && question.source.type !== 'like') return undefined;
  return analysis.points.find((p) => p.id === question.source.refId)?.quotes[0]?.text;
}
