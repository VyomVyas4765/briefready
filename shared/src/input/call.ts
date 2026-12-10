/**
 * The live call assistant's pure parts: transcribed chunks become lines with their moment in the call, the
 * lines become a masked chat the engine analyses (live, and in full at the end), and the analysis becomes
 * the screen's "Ask next" and topic checklist.
 */
import { getSlot } from '../data';
import { relevantSlots } from '../derive/context';
import type { Lexicon } from '../data';
import type { Analysis, AnalysisInput, MessageRole, Question, TranscriptSegment } from '../types';
import { createMasker } from './mask';
import { formatClock } from './media';

export interface CallLine {
  id: string;
  /** Unmasked, as heard (this device only). */
  text: string;
  /** Who said it: the client unless the user marks the line as theirs. */
  role: Extract<MessageRole, 'client' | 'freelancer'>;
  startMs: number;
  endMs: number;
}

/**
 * Adds one transcribed chunk (its segments timed from the chunk's own start) to the call. Lines stay in time
 * order even when chunks come back out of order; empty parts are dropped.
 */
export function addChunk(
  lines: readonly CallLine[],
  chunk: { index: number; startMs: number; segments: readonly TranscriptSegment[] },
): CallLine[] {
  const added = chunk.segments
    .filter((segment) => segment.text.trim())
    .map((segment, i) => ({
      id: `c${chunk.index}-${i}`,
      text: segment.text.trim().replace(/\s+/g, ' '),
      role: 'client' as const,
      startMs: chunk.startMs + segment.startMs,
      endMs: chunk.startMs + Math.max(segment.endMs, segment.startMs),
    }));
  return [...lines.filter((line) => !line.id.startsWith(`c${chunk.index}-`)), ...added].sort(
    (a, b) => a.startMs - b.startMs || a.id.localeCompare(b.id),
  );
}

/** "Tap a line to mark it as yours": flips a line between the client and you. */
export function toggleRole(lines: readonly CallLine[], id: string): CallLine[] {
  return lines.map((line) =>
    line.id === id ? { ...line, role: line.role === 'client' ? 'freelancer' : 'client' } : line,
  );
}

const LABEL = { client: 'Client', freelancer: 'Freelancer' } as const;

/** The call so far as a masked chat ("[m3] Client: …"), each message with its moment in the recording. */
export function prepareCallInput(
  lines: readonly CallLine[],
  durationMs: number,
  options: { lexicon?: Lexicon } = {},
): AnalysisInput {
  const masker = createMasker(options.lexicon ? { lexicon: options.lexicon } : {});
  let masked = '';
  let raw = '';
  const messages = lines.map((line, i) => {
    const id = `m${i + 1}`;
    const prefix = `[${id}] ${LABEL[line.role]}: `;
    const text = masker.mask(line.text);
    if (masked) {
      masked += '\n';
      raw += '\n';
    }
    const start = masked.length + prefix.length;
    masked += prefix + text;
    raw += prefix + line.text;
    return {
      id,
      sender: LABEL[line.role],
      role: line.role,
      at: formatClock(line.startMs),
      text,
      span: { start, end: start + text.length },
      startMs: line.startMs,
      endMs: line.endMs,
    };
  });
  return {
    kind: 'chat',
    masked,
    raw,
    maskMap: masker.maskMap,
    messages,
    media: { kind: 'audio', count: 1, durationMs },
  };
}

export type TopicState = 'covered' | 'mentioned' | 'open';

export interface CallTopic {
  slotId: string;
  label: string;
  state: TopicState;
}

/**
 * The decisions this kind of project needs (core ones), each covered (confirmed), mentioned (still unclear)
 * or not yet talked about: they tick off as the call goes.
 */
export function callTopics(analysis: Pick<Analysis, 'points' | 'projectTypes'>): CallTopic[] {
  const states = new Map<string, TopicState>();
  for (const point of analysis.points) {
    if (point.status === 'confirmed') states.set(point.slotId, 'covered');
    else if (point.status === 'unclear' && states.get(point.slotId) !== 'covered') {
      states.set(point.slotId, 'mentioned');
    }
  }
  // In the project type's own order, so topics tick off in place instead of moving around.
  const { order: slots, tierOf } = relevantSlots(analysis.projectTypes.map((t) => t.id));
  const order = slots.filter(
    (slotId) => tierOf.get(slotId) === 'core' && slotId !== 'other' && getSlot(slotId),
  );
  return order.map((slotId) => ({
    slotId,
    label: getSlot(slotId)!.label,
    state: states.get(slotId) ?? 'open',
  }));
}

/** The most useful question to ask now: the top-ranked open one (unclear and contradictions come first). */
export function askNext(analysis: Pick<Analysis, 'questions'>): Question | undefined {
  return [...analysis.questions].sort((a, b) => a.rank - b.rank)[0];
}
