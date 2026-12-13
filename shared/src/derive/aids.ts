/** No aids at all: before derivation has run, or for text that isn't a project request. */
export function emptyAids(): Aids {
  return {
    loadedWords: [],
    inclusions: [],
    likeRefs: [],
    contradictions: [],
    risks: [],
    agreedPhrases: [],
  };
}

/**
 * Review aids: loaded words, included-or-not, "like X" references, contradictions and risk flags. Each aid
 * carries its evidence (a quote) or says plainly that something isn't mentioned.
 */
import { makeQuote } from '../rules/points';
import { inclusionCatalogue, matchInclusions } from '../rules/inclusions';
import { findLikeRefs } from '../rules/likeRefs';
import { findAll, overlaps } from '../text/terms';
import type {
  Aids,
  Contradiction,
  Highlight,
  InclusionState,
  LikeRef,
  LoadedWordHit,
  Point,
  Question,
  RiskFlag,
  SourceMessage,
  Span,
} from '../types';
import { slotStates, type DeriveContext } from './context';

const PAYMENT_TERMS = /payment|upi|razorpay|paytm|phonepe|stripe/i;

function inScopes(ctx: DeriveContext, span: Span): boolean {
  return (
    ctx.scopes.some((scope) => scope.start <= span.start && span.end <= scope.end) &&
    !ctx.blocked.some((blocked) => overlaps(blocked, span))
  );
}

function scoped(ctx: DeriveContext, regex: RegExp): Span[] {
  return ctx.scopes.flatMap((scope) =>
    findAll(regex, ctx.text.slice(scope.start, scope.end), scope.start),
  );
}

export function deriveLoadedWords(
  highlights: readonly Highlight[],
  ctx: DeriveContext,
): LoadedWordHit[] {
  const seen = new Set<string>();
  const hits: LoadedWordHit[] = [];
  for (const highlight of highlights) {
    if ((highlight.kind !== 'loaded' && highlight.kind !== 'urgency') || !highlight.termId)
      continue;
    if (!inScopes(ctx, highlight.span)) continue;
    const word = ctx.lex.loadedById.get(highlight.termId);
    const term = ctx.text.slice(highlight.span.start, highlight.span.end);
    if (!word || seen.has(term.toLowerCase())) continue;
    seen.add(term.toLowerCase());
    const hit: LoadedWordHit = {
      id: `lw-${word.id}-${highlight.span.start}`,
      term,
      span: highlight.span,
      why: word.why,
      ask: word.ask,
    };
    if (word.slotHint) hit.slotId = word.slotHint;
    hits.push(hit);
  }
  return hits;
}

export function deriveInclusions(
  ctx: DeriveContext,
  messages: readonly SourceMessage[] | undefined,
  previous: readonly InclusionState[] = [],
): InclusionState[] {
  const catalogue = inclusionCatalogue(ctx.types, ctx.lex, ctx.maps);
  const matches = new Map(
    matchInclusions(ctx.text, ctx.scopes, catalogue, ctx.lex, ctx.blocked).map((m) => [
      m.item.id,
      m,
    ]),
  );
  return catalogue.map((item) => {
    const match = matches.get(item.id);
    if (match) {
      return {
        itemId: item.id,
        label: item.label,
        state: match.state,
        quote: makeQuote(ctx.text, match.span, messages),
      };
    }
    // Keep a stance found earlier (e.g. by the AI, with a verified quote); never infer one.
    const earlier = previous.find(
      (state) => state.itemId === item.id && state.state !== 'not_mentioned',
    );
    return earlier ?? { itemId: item.id, label: item.label, state: 'not_mentioned' };
  });
}

export function deriveLikeRefs(
  ctx: DeriveContext,
  messages: readonly SourceMessage[] | undefined,
  questions: readonly Question[],
): LikeRef[] {
  const refs: LikeRef[] = [];
  for (const scope of ctx.scopes) {
    for (const ref of findLikeRefs(ctx.text, ctx.lex, scope)) {
      if (!inScopes(ctx, ref.span)) continue;
      const like: LikeRef = {
        id: `like-${ref.reference.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-')}`,
        reference: ref.reference,
        quote: makeQuote(ctx.text, ref.span, messages),
        aspects: ctx.lex.lexicon.likeAspects,
      };
      const question = questions.find(
        (q) => q.source.type === 'like' && q.text.includes(ref.reference),
      );
      if (question) like.questionId = question.id;
      if (!refs.some((existing) => existing.id === like.id)) refs.push(like);
    }
  }
  return refs;
}

export function deriveRisks(args: {
  ctx: DeriveContext;
  points: readonly Point[];
  contradictions: readonly Contradiction[];
  injectionDetected: boolean;
  messages: readonly SourceMessage[] | undefined;
}): RiskFlag[] {
  const { ctx, points, messages } = args;
  const risks: RiskFlag[] = [];
  const seen = new Set<string>();
  const push = (risk: Omit<RiskFlag, 'id'>, key: string) => {
    if (seen.has(key)) return;
    seen.add(key);
    risks.push({ id: `risk-${risk.kind}-${risks.length + 1}`, ...risk });
  };
  const quoteOf = (span: Span) => makeQuote(ctx.text, span, messages);
  const termOf = (span: Span) => ctx.text.slice(span.start, span.end);

  for (const contradiction of args.contradictions) {
    push(
      {
        kind: 'contradiction',
        severity: 'high',
        message: contradiction.note,
        why: "The request says both, so it isn't clear which one applies.",
        quote: contradiction.b,
      },
      `contradiction|${contradiction.id}`,
    );
  }

  for (const span of scoped(ctx, ctx.lex.openEnded).filter((s) => inScopes(ctx, s))) {
    push(
      {
        kind: 'open_scope',
        severity: 'medium',
        message: `The scope is open-ended ("${termOf(span)}").`,
        why: 'Open-ended wording lets the scope keep growing after a price is agreed.',
        quote: quoteOf(span),
      },
      `open_scope|${termOf(span).toLowerCase()}`,
    );
  }

  const states = slotStates(points);
  // Scope size: features, each page named in a page list ("Pages: Home, About" counts 2), and each deliverable
  // after the first ("a customer app, a driver app and an admin dashboard" is three things to build).
  // The AI may group things in one point ("a full platform", "live tracking, payments and reports"), so the
  // counts are never lower than the rules' own: one deliverable per project type, and each lexicon feature
  // named in the client's words.
  const confirmed = points.filter((point) => point.status === 'confirmed');
  const deliverables = Math.max(
    confirmed.filter((point) => point.kind === 'deliverable').length,
    ctx.types.filter((type) => type !== 'other').length,
  );
  const featurePoints = confirmed.filter((point) => point.kind === 'feature').length;
  const namedFeatures = new Set(
    scoped(ctx, ctx.lex.features)
      .filter((span) => inScopes(ctx, span))
      .map(
        (span) => ctx.lex.featureByTerm.get(termOf(span).toLowerCase().replace(/\s+/g, ' '))?.id,
      ),
  );
  namedFeatures.delete(undefined);
  const pages = confirmed
    .filter((point) => point.kind === 'page')
    .reduce(
      (size, point) =>
        size + (point.statement.startsWith('Pages:') ? point.statement.split(',').length : 1),
      0,
    );
  const scopeSize =
    Math.max(featurePoints, namedFeatures.size) + pages + Math.max(0, deliverables - 1);
  if (states.get('deadline') !== 'confirmed') {
    const urgent = scoped(ctx, ctx.lex.urgency).find((span) => inScopes(ctx, span));
    if (urgent) {
      push(
        {
          kind: 'urgency_no_date',
          severity: scopeSize >= 3 ? 'high' : 'medium',
          message: `It's wanted soon ("${termOf(urgent)}"), but there's no date.`,
          why: 'Without a date, "soon" can mean very different things to each side.',
          quote: quoteOf(urgent),
        },
        'urgency_no_date',
      );
    }
  }
  if (scopeSize >= 4 && !states.has('budget')) {
    push(
      {
        kind: 'large_scope_no_budget',
        severity: 'medium',
        message: 'Lots of features or pages are mentioned, but no budget yet.',
        why: 'A large scope without a budget makes it hard to quote.',
      },
      'large_scope_no_budget',
    );
  }

  for (const span of scoped(ctx, ctx.lex.thirdParty).filter((s) => inScopes(ctx, s))) {
    const term = termOf(span);
    push(
      {
        kind: 'third_party',
        severity: PAYMENT_TERMS.test(term) ? 'medium' : 'low',
        message: `Needs a connection to another service ("${term}").`,
        why: 'Third-party services can add set-up work, accounts and running costs.',
        quote: quoteOf(span),
      },
      `third_party|${term.toLowerCase()}`,
    );
  }

  for (const span of scoped(ctx, ctx.lex.patterns.clone).filter((s) => inScopes(ctx, s))) {
    push(
      {
        kind: 'clone',
        severity: 'medium',
        message: 'Asks for a copy of something that already exists.',
        why: '"Exactly like" is hard to agree on, and copying another product can raise design and legal questions.',
        quote: quoteOf(span),
      },
      'clone',
    );
  }

  for (const span of scoped(ctx, ctx.lex.patterns.unlimitedRevisions).filter((s) =>
    inScopes(ctx, s),
  )) {
    push(
      {
        kind: 'unlimited_revisions',
        severity: 'medium',
        message: 'Unlimited changes are mentioned.',
        why: 'Without a limit on changes, the work has no clear end.',
        quote: quoteOf(span),
      },
      'unlimited_revisions',
    );
  }

  const injection = ctx.lex.patterns.injection.flatMap((regex) => scoped(ctx, regex))[0];
  if (injection || args.injectionDetected) {
    const risk: Omit<RiskFlag, 'id'> = {
      kind: 'injection',
      severity: 'low',
      message: 'The text contains instructions aimed at the AI.',
      why: 'They were ignored: only the request itself was analysed.',
    };
    if (injection) risk.quote = quoteOf(injection);
    push(risk, 'injection');
  }
  return risks;
}

export function deriveAids(args: {
  ctx: DeriveContext;
  highlights: readonly Highlight[];
  points: readonly Point[];
  contradictions: readonly Contradiction[];
  questions: readonly Question[];
  injectionDetected: boolean;
  messages: readonly SourceMessage[] | undefined;
  previous?: Aids;
}): Aids {
  return {
    loadedWords: deriveLoadedWords(args.highlights, args.ctx),
    inclusions: deriveInclusions(args.ctx, args.messages, args.previous?.inclusions),
    likeRefs: deriveLikeRefs(args.ctx, args.messages, args.questions),
    contradictions: [...args.contradictions],
    risks: deriveRisks(args),
    agreedPhrases: args.previous?.agreedPhrases ?? [],
  };
}
