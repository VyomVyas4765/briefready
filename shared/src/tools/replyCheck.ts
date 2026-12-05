/**
 * Reply check: before the freelancer sends their reply, flag vague words in it, promises the brief doesn't
 * back ("done in 2 weeks" with no deadline confirmed), and which of the key questions it actually asks.
 * Runs instantly in the browser.
 */
import { decisionMaps, lexicon as defaultLexicon, type Lexicon } from '../data';
import { compileLexicon } from '../lexicon/compiled';
import { findDates, findMoney, instantScan } from '../scan/instantScan';
import { parseValue } from '../text/numbers';
import { contentWords, findAll, trimSpan } from '../text/terms';
import type { Analysis, Span } from '../types';

export interface ReplyCheckResult {
  vagueWords: { term: string; span: Span }[];
  unbackedPromises: { text: string; span: Span; slotId: string; message: string }[];
  asked: { questionId: string; text: string; asked: boolean }[];
  summary: string;
}

/** Words too generic to show that a reply asks a particular question. */
const GENERIC = new Set([
  'need',
  'want',
  'like',
  'would',
  'should',
  'could',
  'think',
  'mind',
  'kind',
  'thing',
  'people',
]);

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

export function checkReply(
  reply: string,
  analysis: Analysis,
  lexicon: Lexicon = defaultLexicon,
): ReplyCheckResult {
  const lex = compileLexicon(lexicon);
  const vagueWords = instantScan(reply, lex)
    .filter(
      (h) =>
        h.kind === 'loaded' ||
        h.kind === 'urgency' ||
        h.kind === 'open_scope' ||
        h.kind === 'quantity',
    )
    .map((h) => ({ term: reply.slice(h.span.start, h.span.end), span: h.span }));

  // Promises: amounts, dates and durations, and quantities, checked against what is confirmed.
  const confirmed = analysis.points.filter((point) => point.status === 'confirmed');
  const label = (slotId: string) => (decisionMaps.slots[slotId]?.label ?? slotId).toLowerCase();
  const promises: { text: string; span: Span; slotId: string }[] = [
    ...findMoney(reply, lex).map((span) => ({ span, slotId: 'budget' })),
    ...findDates(reply, lex).map((span) => ({ span, slotId: 'deadline' })),
  ].map((entry) => ({ ...entry, text: reply.slice(entry.span.start, entry.span.end) }));
  lex.patterns.quantityUnit.lastIndex = 0;
  for (const m of reply.matchAll(lex.patterns.quantityUnit)) {
    const unit = (m[3] ?? '').toLowerCase().replace(/(?:es|s)$/, '');
    const slotId = lex.unitSlots.get(unit);
    if (!slotId || m.index === undefined) continue;
    const span = trimSpan(reply, { start: m.index, end: m.index + m[0].length });
    promises.push({ span, slotId, text: reply.slice(span.start, span.end) });
  }

  const unbackedPromises: ReplyCheckResult['unbackedPromises'] = [];
  for (const promise of promises) {
    const backing = confirmed.filter((point) => point.slotId === promise.slotId);
    if (!backing.length) {
      unbackedPromises.push({
        ...promise,
        message: `You mention ${promise.text}, but no ${label(promise.slotId)} is confirmed yet.`,
      });
      continue;
    }
    const mine = parseValue(promise.text, lexicon);
    if (!mine) continue;
    const matches = backing.some((point) => {
      const theirs = parseValue(point.statement.replace(/^[^:]*:\s*/, ''), lexicon);
      return !theirs || (mine.high >= theirs.low && theirs.high >= mine.low);
    });
    if (!matches) {
      const confirmedText = backing[0]!.statement.replace(/^[^:]*:\s*/, '');
      unbackedPromises.push({
        ...promise,
        message: `You mention ${promise.text}, but the confirmed ${label(promise.slotId)} is ${confirmedText}.`,
      });
    }
  }

  // Which of the visible questions the reply asks: two shared keywords, or the slot's own coverage hints.
  const replyWords = new Set(contentWords(reply, lex.stopwords));
  const asked = analysis.questions
    .filter((question) => question.visible)
    .map((question) => {
      const keywords = new Set(
        contentWords(question.text, lex.stopwords).filter((word) => !GENERIC.has(word)),
      );
      const shared = [...keywords].filter((word) => replyWords.has(word)).length;
      const hints = decisionMaps.slots[question.slotId]?.coverageHints ?? [];
      const hinted = hints.some((hint) => findAll(new RegExp(hint, 'giu'), reply).length > 0);
      return { questionId: question.id, text: question.text, asked: shared >= 2 || hinted };
    });

  const askedCount = asked.filter((entry) => entry.asked).length;
  const summary = [
    `Asks ${askedCount} of ${asked.length} key questions`,
    plural(vagueWords.length, 'vague word', 'vague words'),
    `${plural(unbackedPromises.length, 'promise', 'promises')} not backed by the brief`,
  ].join(' · ');
  return { vagueWords, unbackedPromises, asked, summary };
}
