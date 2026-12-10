/**
 * Voice notes and screenshots become a chat the engine already understands ("[m3] Client: …"), masked on the
 * device. Each message keeps where it came from (its moment in the recording, or its bubble in a
 * screenshot), so a quote can play that moment or show that bubble.
 */
import { ENGINE } from '../config';
import type { Lexicon } from '../data';
import type {
  Analysis,
  AnalysisInput,
  Box,
  MessageRole,
  ScreenshotMessage,
  SourceMessage,
  TranscriptSegment,
} from '../types';
import { createMasker } from './mask';

interface MediaLine {
  role: MessageRole;
  text: string;
  /** Shown beside the message ("0:12", "4:05 pm"). */
  at?: string;
  startMs?: number;
  endMs?: number;
  image?: number;
  box?: Box;
}

const LABEL: Record<MessageRole, string> = {
  client: 'Client',
  freelancer: 'Freelancer',
  other: 'Other',
};

/** "0:07", "1:42": a moment in a recording. */
export function formatClock(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** The lines as a chat transcript, masked (contact details and names never leave the device). */
function toInput(
  lines: readonly MediaLine[],
  media: NonNullable<AnalysisInput['media']>,
  lexicon?: Lexicon,
): AnalysisInput {
  const masker = createMasker(lexicon ? { lexicon } : {});
  let kept = lines.filter((line) => line.text.trim()).slice(-ENGINE.MAX_CHAT_MESSAGES);
  const lineLength = (line: MediaLine, i: number) =>
    `[m${i + 1}] ${LABEL[line.role]}: ${line.text}`.length + 1;
  // Over the limit: drop the oldest of the freelancer's own messages first, then the oldest of all.
  while (
    kept.length > 1 &&
    kept.reduce((sum, line, i) => sum + lineLength(line, i), 0) > ENGINE.MAX_INPUT_CHARS
  ) {
    const drop = kept.findIndex((line) => line.role !== 'client');
    kept = kept.filter((_, i) => i !== (drop >= 0 ? drop : 0));
  }
  let masked = '';
  let raw = '';
  const messages: SourceMessage[] = kept.map((line, i) => {
    const id = `m${i + 1}`;
    const prefix = `[${id}] ${LABEL[line.role]}: `;
    const text = line.text.trim().replace(/\s+/g, ' ');
    const maskedText = masker.mask(text);
    if (masked) {
      masked += '\n';
      raw += '\n';
    }
    const start = masked.length + prefix.length;
    masked += prefix + maskedText;
    raw += prefix + text;
    const message: SourceMessage = {
      id,
      sender: LABEL[line.role],
      role: line.role,
      text: maskedText,
      span: { start, end: start + maskedText.length },
    };
    if (line.at) message.at = line.at;
    if (line.startMs !== undefined) message.startMs = line.startMs;
    if (line.endMs !== undefined) message.endMs = line.endMs;
    if (line.image !== undefined) message.image = line.image;
    if (line.box) message.box = line.box;
    return message;
  });
  const input: AnalysisInput = {
    kind: 'chat',
    masked,
    raw,
    maskMap: masker.maskMap,
    messages,
    media,
  };
  const all = lines.filter((line) => line.text.trim()).length;
  if (kept.length < all) {
    input.truncated = {
      originalChars: lines.reduce((sum, line, i) => sum + lineLength(line, i), 0),
      keptChars: masked.length,
      keptMessages: kept.length,
    };
  }
  return input;
}

/** A client's voice note: each spoken part is one of their messages, with its moment in the recording. */
export function prepareVoiceInput(
  segments: readonly TranscriptSegment[],
  durationMs: number,
  options: { lexicon?: Lexicon } = {},
): AnalysisInput {
  return toInput(
    segments.map((segment) => ({
      role: 'client',
      text: segment.text,
      at: formatClock(segment.startMs),
      startMs: segment.startMs,
      endMs: segment.endMs,
    })),
    { kind: 'audio', count: 1, durationMs },
    options.lexicon,
  );
}

const sameBubble = (a: ScreenshotMessage, b: ScreenshotMessage) =>
  a.side === b.side &&
  a.text.toLowerCase().replace(/\W+/g, '') === b.text.toLowerCase().replace(/\W+/g, '');

/**
 * Screenshots of one conversation, in order, as one list. Consecutive screenshots usually overlap (the last
 * bubbles of one are the first of the next): the repeated bubbles are kept once, from the earlier image.
 */
export function mergeScreenshots(
  images: readonly (readonly ScreenshotMessage[])[],
): { message: ScreenshotMessage; image: number }[] {
  const merged: { message: ScreenshotMessage; image: number }[] = [];
  images.forEach((messages, image) => {
    const fresh = messages.filter((message) => message.text.trim());
    // The longest run at the start of this image that repeats the end of what we have.
    let overlap = 0;
    for (let k = Math.min(fresh.length, merged.length); k > 0; k--) {
      const tail = merged.slice(merged.length - k).map((entry) => entry.message);
      if (tail.every((message, i) => sameBubble(message, fresh[i]!))) {
        overlap = k;
        break;
      }
    }
    for (const message of fresh.slice(overlap)) merged.push({ message, image });
  });
  return merged;
}

/**
 * Chat screenshots: bubbles on the client's side are the client's messages, the others the freelancer's.
 * The phone's owner is usually on the right, so the client is on the left unless the user says otherwise.
 */
export function prepareScreenshotInput(
  images: readonly (readonly ScreenshotMessage[])[],
  options: { clientSide?: 'left' | 'right'; lexicon?: Lexicon } = {},
): AnalysisInput {
  const clientSide = options.clientSide ?? 'left';
  return toInput(
    mergeScreenshots(images).map(({ message, image }) => ({
      role: message.side === clientSide ? 'client' : 'freelancer',
      text: message.text,
      ...(message.time ? { at: message.time } : {}),
      image,
      ...(message.box ? { box: message.box } : {}),
    })),
    { kind: 'images', count: images.length },
    options.lexicon,
  );
}

/** The message a quote's words are in (to play its moment or show its bubble). */
export function messageAt(
  input: Pick<AnalysisInput, 'messages'>,
  span: { start: number; end: number },
): SourceMessage | undefined {
  return input.messages?.find(
    (message) => message.span && message.span.start <= span.start && span.start < message.span.end,
  );
}

/**
 * Puts the device-only parts back onto a result from the server: the original text, the mask map, and what
 * only the browser knows about each message (its time, its moment in a voice note, its bubble in a
 * screenshot).
 */
export function withLocalInput(analysis: Analysis, local: AnalysisInput): Analysis {
  const byId = new Map((local.messages ?? []).map((m) => [m.id, m]));
  const messages = analysis.input.messages?.map((message) => {
    const mine = byId.get(message.id);
    if (!mine) return message;
    const { at, startMs, endMs, image, box } = mine;
    return {
      ...message,
      ...(at !== undefined ? { at } : {}),
      ...(startMs !== undefined ? { startMs } : {}),
      ...(endMs !== undefined ? { endMs } : {}),
      ...(image !== undefined ? { image } : {}),
      ...(box ? { box } : {}),
    };
  });
  return {
    ...analysis,
    input: {
      ...analysis.input,
      ...(local.raw !== undefined ? { raw: local.raw } : {}),
      ...(local.maskMap ? { maskMap: local.maskMap } : {}),
      ...(messages ? { messages } : {}),
      ...(local.media ? { media: local.media } : {}),
    },
  };
}
