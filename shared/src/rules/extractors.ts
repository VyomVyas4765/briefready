/**
 * Rules-only point extraction: the engine for quick mode and the safety net under the AI. Every point's quote
 * comes from a regex match in the client's own text, so quotes are exact by construction.
 */
import { decisionMaps as defaultMaps, type DecisionMaps } from '../data';
import { scoreProjectTypes } from './projectType';
import { isPlatformMention, type CompiledLexicon } from '../data/lexicon';
import { findDates, findMoney, isIdiomatic } from './scan';
import { findLikeRefs } from './likeRefs';
import { clauses, enclosing, sentences } from '../text/clauses';
import { capitalize, contains, findAll, overlaps, trimSpan } from '../text/terms';
import type { Point, ProjectTypeId, SourceMessage, Span } from '../types';
import { inclusionCatalogue, inclusionStatement, matchInclusions } from './inclusions';
import { makeQuote, makeRulePoint, type PointSpec } from './points';

export interface ExtractContext {
  /** The masked text (or chat transcript). */
  text: string;
  /** Where the client's words are: the whole text, or the client's chat messages. */
  scopes: Span[];
  messages?: SourceMessage[];
  /** Detected (or chosen) project types, primary first. */
  types: ProjectTypeId[];
  relevantSlots: ReadonlySet<string>;
  lex: CompiledLexicon;
  maps?: DecisionMaps;
}

/** Platforms that describe how something is built (not social networks, payments or design tools). */
const NOT_BUILD_PLATFORMS = new Set([
  'instagram',
  'facebook',
  'youtube',
  'linkedin',
  'whatsapp',
  'razorpay',
  'paytm',
  'phonepe',
  'stripe',
  'google maps',
  'figma',
  'canva',
]);
const PHONE_PLATFORMS = new Set(['android', 'ios', 'iphone']);
const PAGE_CONTEXT = /(?<![\p{L}])(?:pages?|sections?|screens?|tabs?|पेज)(?![\p{L}])/iu;
const DEVANAGARI = /[\u0900-\u097F]/u;
/** Features that settle a decision of their own, when that decision applies to the project type. */
const FEATURE_SLOTS: Record<string, string> = {
  login: 'accounts_login',
  reminders: 'notifications',
};
/** What may sit between two page names in a list: "home, about", "Home and Contact", "menu aur gallery". */
const LIST_SEPARATOR = /^\s*(?:,|&|\/|and|aur|or)?\s*(?:,|&|and|aur)?\s*$/i;

const DEFAULT_DELIVERABLE: Record<ProjectTypeId, string> = {
  website: 'A website',
  web_app: 'A web app',
  mobile_app: 'An app',
  ecommerce: 'An online store',
  branding: 'A logo or branding',
  social_media: 'Social media work',
  other: 'A project',
};

function withArticle(phrase: string): string {
  return `${/^[aeio]/i.test(phrase) ? 'An' : 'A'} ${phrase}`;
}

function deliverableStatement(type: ProjectTypeId, keyword: string): string {
  const kw = keyword.toLowerCase().replace(/\s+/g, ' ');
  if (DEVANAGARI.test(kw)) return DEFAULT_DELIVERABLE[type];
  switch (type) {
    case 'social_media':
      if (kw === 'social media' || kw === 'social handles') return 'Social media work';
      return `Social media: ${capitalize(keyword.trim())}`;
    case 'ecommerce':
      return kw === 'sell online' || kw === 'online selling' ? 'Selling online' : withArticle(kw);
    case 'web_app':
      return withArticle(kw === 'crm' || kw === 'erp' ? kw.toUpperCase() : kw);
    case 'branding':
      return kw === 'branding' ? 'Branding' : withArticle(kw);
    case 'website':
    case 'mobile_app':
    case 'other':
      return withArticle(kw);
  }
}

function singularUnit(unit: string): string {
  const lower = unit.toLowerCase();
  if (lower.endsWith('ies')) return `${lower.slice(0, -3)}y`;
  if (lower.endsWith('ches') || lower.endsWith('shes')) return lower.slice(0, -2);
  if (lower.endsWith('s')) return lower.slice(0, -1);
  return lower;
}

/**
 * A loaded word's own template when the client used that very word ("modern"); otherwise a neutral
 * statement quoting the client's word, so the statement never puts words in their mouth.
 */
export function vagueStatement(term: string, template: string | undefined): string {
  if (template && template.toLowerCase().includes(term.toLowerCase())) return template;
  return `What "${term}" means isn't said yet`;
}

/** Vague budget wording: "Wants it affordable ("budget zyada nahi", no amount given)". */
export function budgetStatement(term: string, template: string | undefined): string {
  if (template && template.toLowerCase().includes(term.toLowerCase())) return template;
  return `Wants it affordable ("${term}", no amount given)`;
}

/** Urgency without a date: "Wants it done soon ("ASAP", no date given)". */
export function urgencyStatement(term: string): string {
  return `Wants it done soon ("${term}", no date given)`;
}

/** Sentences containing instructions aimed at the AI: nothing in them is ever turned into a requirement. */
export function blockedSpans(text: string, scopes: readonly Span[], lex: CompiledLexicon): Span[] {
  const blocked: Span[] = [];
  for (const scope of scopes) {
    const slice = text.slice(scope.start, scope.end);
    const hits = lex.patterns.injection.flatMap((regex) => findAll(regex, slice, scope.start));
    if (!hits.length) continue;
    for (const sentence of sentences(text, scope)) {
      if (hits.some((hit) => overlaps(hit, sentence))) blocked.push(sentence);
    }
  }
  return blocked;
}

export function extractRulePoints(ctx: ExtractContext): Point[] {
  const { text, scopes, lex, messages } = ctx;
  const maps = ctx.maps ?? defaultMaps;
  const blocked = blockedSpans(text, scopes, lex);
  const isBlocked = (span: Span) => blocked.some((b) => overlaps(b, span));
  const allClauses = scopes.flatMap((scope) => clauses(text, scope));
  const allSentences = scopes.flatMap((scope) => sentences(text, scope));
  const clauseOf = (span: Span) => enclosing(allClauses, span);
  const sentenceOf = (span: Span) => enclosing(allSentences, span);
  const inScope = (regex: RegExp) =>
    scopes.flatMap((scope) => findAll(regex, text.slice(scope.start, scope.end), scope.start));

  const specs: PointSpec[] = [];
  const add = (spec: Omit<PointSpec, 'quote'> & { span: Span }) => {
    const span = trimSpan(text, spec.span);
    if (span.end <= span.start || isBlocked(span)) return;
    const { span: _span, ...rest } = spec;
    specs.push({ ...rest, quote: makeQuote(text, span, messages) });
  };

  // ── Deliverables: one per detected project type, quoting the clause with its first keyword. ──
  const typeScores = scoreProjectTypes(text, scopes, maps);
  const keywordSpans: Span[] = typeScores.flatMap((score) => score.keywordSpans);
  for (const typeId of ctx.types) {
    const first = typeScores
      .find((score) => score.id === typeId)
      ?.keywordSpans.filter((span) => !isBlocked(span))
      .sort((a, b) => a.start - b.start)[0];
    if (!first) continue;
    add({
      kind: 'deliverable',
      slotId: 'deliverable',
      status: 'confirmed',
      statement: deliverableStatement(typeId, text.slice(first.start, first.end)),
      span: clauseOf(first),
    });
  }

  // ── Pages: page names in a sentence about pages, or a list of them ("home, about, menu"). ──
  const pageNameSpans: Span[] = [];
  for (const sentence of allSentences) {
    const sentenceText = text.slice(sentence.start, sentence.end);
    const found: { canonical: string; written: string; span: Span }[] = [];
    for (const match of findAll(lex.pageNames, sentenceText, sentence.start)) {
      if (keywordSpans.some((kw) => overlaps(kw, match))) continue;
      const canonical = lex.pageByVariant.get(match.text.toLowerCase().replace(/\s+/g, ' '));
      if (canonical)
        found.push({
          canonical,
          written: capitalize(match.text.replace(/\s+/g, ' ')),
          span: match,
        });
    }
    if (!found.length) continue;
    const listed = found.some((entry, index) => {
      const next = found[index + 1];
      return next !== undefined && LIST_SEPARATOR.test(text.slice(entry.span.end, next.span.start));
    });
    if (!PAGE_CONTEXT.test(sentenceText) && !listed) continue;
    const names = new Map<string, string>();
    for (const entry of found) {
      if (!names.has(entry.canonical)) names.set(entry.canonical, entry.written);
      pageNameSpans.push(entry.span);
    }
    add({
      kind: 'page',
      slotId: 'pages',
      status: 'confirmed',
      statement: `Pages: ${[...names.values()].join(', ')}`,
      span: sentence,
    });
  }

  // ── Features (one per feature), skipping words that are part of a deliverable ("booking system"). ──
  const seenFeatures = new Set<string>();
  for (const match of inScope(lex.features)) {
    // Skip words that belong to a deliverable ("booking system") or a page list ("gallery").
    if ([...keywordSpans, ...pageNameSpans].some((span) => overlaps(span, match))) continue;
    const feature = lex.featureByTerm.get(match.text.toLowerCase().replace(/\s+/g, ' '));
    if (!feature || seenFeatures.has(feature.id) || isBlocked(match)) continue;
    seenFeatures.add(feature.id);
    const ownSlot = FEATURE_SLOTS[feature.id];
    const slotId = ownSlot && ctx.relevantSlots.has(ownSlot) ? ownSlot : 'features';
    add({
      kind: 'feature',
      slotId,
      status: 'confirmed',
      statement: feature.label,
      span: clauseOf(match),
    });
  }

  // ── Chats: a client "yes" to the freelancer's suggestion confirms the suggested feature. ──
  if (messages) {
    messages.forEach((message, index) => {
      const previous = messages[index - 1];
      if (message.role !== 'client' || previous?.role !== 'freelancer' || !message.span) return;
      if (!lex.patterns.agreement.test(message.text.trim())) return;
      for (const match of findAll(lex.features, previous.text)) {
        const feature = lex.featureByTerm.get(match.text.toLowerCase().replace(/\s+/g, ' '));
        if (!feature || seenFeatures.has(feature.id)) continue;
        seenFeatures.add(feature.id);
        const quote = makeQuote(text, trimSpan(text, message.span), messages);
        quote.contextMessageId = previous.id;
        specs.push({
          kind: 'feature',
          slotId: 'features',
          status: 'confirmed',
          statement: feature.label,
          quote,
          flags: ['agreed_to_suggestion'],
        });
      }
    });
  }

  // ── Quantities ("5 pages", "2-3 options", "ek page"), with frequencies kept whole ("3 posts a week"). ──
  const frequencies = inScope(lex.patterns.nonDeadlineDuration);
  for (const scope of scopes) {
    const slice = text.slice(scope.start, scope.end);
    lex.patterns.quantityUnit.lastIndex = 0;
    for (const m of slice.matchAll(lex.patterns.quantityUnit)) {
      const unit = m[3];
      if (!unit || m.index === undefined) continue;
      const slotId = lex.unitSlots.get(singularUnit(unit));
      if (!slotId) continue;
      let span: Span = { start: scope.start + m.index, end: scope.start + m.index + m[0].length };
      const frequency = frequencies.find((f) => contains(f, span) || overlaps(f, span));
      if (frequency)
        span = {
          start: Math.min(span.start, frequency.start),
          end: Math.max(span.end, frequency.end),
        };
      add({
        kind: slotId === 'pages' ? 'page' : 'constraint',
        slotId,
        status: 'confirmed',
        statement: capitalize(text.slice(span.start, span.end).replace(/\s+/g, ' ')),
        span,
      });
    }
  }

  // ── Budget: amounts (ranges first), and vague budget wording. ──
  for (const scope of scopes) {
    for (const money of findMoney(text, lex, scope)) {
      add({
        kind: 'budget',
        slotId: 'budget',
        status: 'confirmed',
        statement: `Budget: ${text.slice(money.start, money.end)}`,
        span: clauseOf(money),
      });
    }
  }
  const affordable = lex.loadedById.get('affordable');
  for (const match of inScope(lex.vagueBudget)) {
    add({
      kind: 'budget',
      slotId: 'budget',
      status: 'unclear',
      statement: budgetStatement(match.text, affordable?.statementTemplate),
      span: match,
    });
  }

  // ── Sign-off: who approves. The client's clause is the statement. ──
  for (const match of inScope(lex.patterns.approval)) {
    const clause = clauseOf(match);
    add({
      kind: 'other',
      slotId: 'sign_off',
      status: 'confirmed',
      statement: capitalize(text.slice(clause.start, clause.end)),
      span: clause,
    });
  }

  // ── Deadlines and start dates; festivals make the deadline unclear. ──
  const datedSentences: Span[] = [];
  for (const scope of scopes) {
    for (const date of findDates(text, lex, scope)) {
      datedSentences.push(sentenceOf(date));
      const phrase = text.slice(date.start, date.end);
      const clause = clauseOf(date);
      if (lex.festivalSet.has(phrase.toLowerCase())) {
        add({
          kind: 'deadline',
          slotId: 'deadline',
          status: 'unclear',
          statement: `Deadline linked to ${capitalize(phrase)} (exact date not given)`,
          span: clause,
        });
        continue;
      }
      const isStart =
        ctx.relevantSlots.has('start_date') &&
        findAll(lex.startWords, text.slice(clause.start, clause.end)).length > 0;
      add({
        kind: 'deadline',
        slotId: isStart ? 'start_date' : 'deadline',
        status: 'confirmed',
        statement: `${isStart ? 'Start' : 'Deadline'}: ${phrase.replace(/\s+/g, ' ')}`,
        span: clause,
      });
    }
  }

  // ── Urgency with no date in the same sentence. ──
  for (const match of inScope(lex.urgency)) {
    if (datedSentences.some((sentence) => contains(sentence, match))) continue;
    add({
      kind: 'deadline',
      slotId: 'deadline',
      status: 'unclear',
      statement: urgencyStatement(match.text),
      span: match,
    });
  }

  // ── Platforms (how it's built, or which phones). ──
  // Named inside a "like X" ("like a Shopify store"), a platform is a reference: built on it, or only like it?
  const likeNames = scopes.flatMap((scope) =>
    findLikeRefs(text, lex, scope).map((ref) => ref.refSpan),
  );
  const seenPlatforms = new Set<string>();
  for (const match of inScope(lex.platforms)) {
    const lower = match.text.toLowerCase();
    if (NOT_BUILD_PLATFORMS.has(lower) || seenPlatforms.has(lower)) continue;
    if (!isPlatformMention(match.text)) continue;
    seenPlatforms.add(lower);
    const name = lex.platformByLower.get(lower) ?? match.text;
    const phone = PHONE_PLATFORMS.has(lower) && ctx.relevantSlots.has('app_platforms');
    const likened = likeNames.some((span) => overlaps(span, match));
    add({
      kind: 'platform',
      slotId: phone ? 'app_platforms' : 'platform',
      status: likened ? 'unclear' : 'confirmed',
      statement: likened
        ? `Whether it should be built on ${name}, or only be like it, isn't said yet`
        : `Platform: ${name}`,
      span: clauseOf(match),
    });
  }

  // ── "Like X" references. ──
  for (const scope of scopes) {
    for (const ref of findLikeRefs(text, lex, scope)) {
      add({
        kind: 'reference',
        slotId: 'reference_sites',
        status: 'unclear',
        statement: `Wants it like ${ref.reference} (which part isn't said)`,
        span: ref.span,
      });
    }
  }

  // ── Style words ("modern", "premium"): one unclear point per loaded word. ──
  const seenStyles = new Set<string>();
  for (const match of inScope(lex.loaded)) {
    const word = lex.loadedByTerm.get(match.text.toLowerCase().replace(/\s+/g, ' '));
    if (!word || word.category !== 'style' || seenStyles.has(word.id) || isIdiomatic(text, match))
      continue;
    seenStyles.add(word.id);
    add({
      kind: 'style',
      slotId: word.slotHint ?? 'visual_style',
      status: 'unclear',
      statement: vagueStatement(match.text, word.statementTemplate),
      span: match,
    });
  }

  // ── Included or not (later mention wins). ──
  const catalogue = inclusionCatalogue(ctx.types, lex, maps);
  for (const match of matchInclusions(text, scopes, catalogue, lex, blocked)) {
    const slotId = match.item.slotIds.find((slot) => ctx.relevantSlots.has(slot)) ?? 'other';
    add({
      kind: match.state === 'included' ? 'inclusion' : 'exclusion',
      slotId,
      status: 'confirmed',
      statement: inclusionStatement(match.item, match.state),
      span: clauseOf(match.span),
    });
  }

  // Build points, dropping exact duplicates (same slot, statement and quote).
  const seen = new Set<string>();
  const points: Point[] = [];
  for (const spec of specs) {
    const key = `${spec.slotId}|${spec.statement.toLowerCase()}|${spec.quote.span.start}|${spec.quote.span.end}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const point = makeRulePoint(spec, maps);
    if (points.some((existing) => existing.id === point.id)) point.id += `-${points.length}`;
    points.push(point);
  }
  return points;
}
