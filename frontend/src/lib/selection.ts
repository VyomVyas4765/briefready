import type { AnalysisInput, Span } from '@briefready/shared';

/**
 * Text selection in the original request → a span of the masked text the analysis works on.
 *
 * OriginalRequest renders the text as runs, each carrying its masked position (`data-start`, `data-len`).
 * A run shows unmasked text; when that differs from the masked text (it holds a phone number or a name),
 * offsets inside it don't line up, so a selection edge inside such a run snaps to the run's edge
 * (`data-exact="0"`).
 */
function runOf(node: Node): HTMLElement | null {
  const el = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement;
  return el?.closest<HTMLElement>('[data-start]') ?? null;
}

function runsIn(node: Node): HTMLElement[] {
  if (node.nodeType !== Node.ELEMENT_NODE) return [];
  const el = node as Element;
  if (el.matches('[data-start]')) return [el as HTMLElement];
  return [...el.querySelectorAll<HTMLElement>('[data-start]')];
}

const startOf = (run: HTMLElement) => Number(run.dataset.start);
const endOf = (run: HTMLElement) => Number(run.dataset.start) + Number(run.dataset.len);

function edge(node: Node, offset: number, side: 'start' | 'end'): number | null {
  const run = runOf(node);
  if (run) {
    if (node.nodeType === Node.TEXT_NODE && run.dataset.exact === '1') {
      return startOf(run) + Math.min(offset, Number(run.dataset.len));
    }
    return side === 'start' ? startOf(run) : endOf(run);
  }
  // The edge sits between runs (on a container): use the nearest run on the inside of the selection.
  const children = [...node.childNodes];
  if (side === 'start') {
    for (const child of children.slice(offset)) {
      const first = runsIn(child)[0];
      if (first) return startOf(first);
    }
  } else {
    for (const child of children.slice(0, offset).reverse()) {
      const last = runsIn(child).at(-1);
      if (last) return endOf(last);
    }
  }
  return null;
}

/** The current selection inside `root` as a masked-text span, with its on-screen box (for a toolbar). */
export function selectedSpan(root: HTMLElement): { span: Span; rect: DOMRect } | null {
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  if (!root.contains(range.commonAncestorContainer)) return null;
  const start = edge(range.startContainer, range.startOffset, 'start');
  const end = edge(range.endContainer, range.endOffset, 'end');
  if (start === null || end === null || end <= start) return null;
  return { span: { start, end }, rect: range.getBoundingClientRect() };
}

export type WordsProblem = 'too_short' | 'not_client' | 'several_messages';

/**
 * Checks a selection can stand as the client's words: trimmed of spaces, at least two letters, and in a
 * chat inside one message the client sent (the rest of a chat is context, never a quote).
 */
export function clientWords(
  input: AnalysisInput,
  span: Span,
): { span: Span; text: string; messageId?: string } | { problem: WordsProblem } {
  let { start, end } = span;
  const text = input.masked;
  while (start < end && /\s/.test(text[start]!)) start += 1;
  while (end > start && /\s/.test(text[end - 1]!)) end -= 1;
  const words = text.slice(start, end);
  if ((words.match(/\p{L}/gu) ?? []).length < 2) return { problem: 'too_short' };
  if (input.kind === 'chat' && input.messages) {
    const message = input.messages.find(
      (m) => m.span && m.span.start <= start && end <= m.span.end,
    );
    if (!message) return { problem: 'several_messages' };
    if (message.role !== 'client') return { problem: 'not_client' };
    return { span: { start, end }, text: words, messageId: message.id };
  }
  return { span: { start, end }, text: words };
}

/** "Masked: 1 phone, 1 email": distinct contact details hidden before analysis, by kind. */
export function maskedCounts(
  input: AnalysisInput,
): Record<'PHONE' | 'EMAIL' | 'UPI' | 'NAME', number> {
  const counts = { PHONE: 0, EMAIL: 0, UPI: 0, NAME: 0 };
  const tokens = new Set(input.masked.match(/\[(?:PHONE|EMAIL|UPI|NAME)_\d+\]/g) ?? []);
  for (const token of tokens)
    counts[token.slice(1, token.indexOf('_')) as keyof typeof counts] += 1;
  return counts;
}
