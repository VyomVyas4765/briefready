/** Turns an /api/analyze request (already masked in the browser) into the engine's input. */
import {
  ENGINE,
  type AnalysisInput,
  type AnalyzeRequest,
  type SourceMessage,
} from '@briefready/shared';

// Control characters other than tab and newline are stripped.
// eslint-disable-next-line no-control-regex -- matching control characters is the point of this regex
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

const ROLE_LABEL = { client: 'Client', freelancer: 'Freelancer', other: 'Other' } as const;

export function requestToInput(request: AnalyzeRequest): AnalysisInput {
  let text = request.text.replace(/\r\n?/g, '\n').replace(CONTROL_CHARS, '');
  const originalChars = text.length;

  if (request.kind === 'text' || !request.messages?.length) {
    const input: AnalysisInput = { kind: 'text', masked: text.slice(0, ENGINE.MAX_INPUT_CHARS) };
    if (originalChars > ENGINE.MAX_INPUT_CHARS) {
      input.truncated = { originalChars, keptChars: ENGINE.MAX_INPUT_CHARS };
    } else if (request.truncated) {
      input.truncated = request.truncated; // the browser already cut it
    }
    return input;
  }

  // Chats: keep the most recent part of the transcript within the limit, cut at a message boundary.
  if (text.length > ENGINE.MAX_INPUT_CHARS) {
    const tail = text.slice(text.length - ENGINE.MAX_INPUT_CHARS);
    const boundary = tail.search(/(?:^|\n)\[m\d+\] /);
    text = boundary >= 0 ? tail.slice(boundary).replace(/^\n/, '') : tail;
  }

  // Find each message's text inside the transcript ("[m3] Client: …") to know exactly where it sits.
  const messages: SourceMessage[] = [];
  let cursor = 0;
  for (const message of request.messages) {
    const prefix = `[${message.id}] ${ROLE_LABEL[message.role]}: `;
    const at = text.indexOf(prefix, cursor);
    if (at === -1) continue;
    const start = at + prefix.length;
    const end = start + message.text.length;
    if (text.slice(start, end) !== message.text) continue;
    messages.push({
      id: message.id,
      sender: ROLE_LABEL[message.role],
      role: message.role,
      text: message.text,
      span: { start, end },
    });
    cursor = end;
  }

  const input: AnalysisInput = { kind: 'chat', masked: text, messages };
  if (request.mediaSkipped) input.mediaSkipped = request.mediaSkipped;
  if (text.length < originalChars) {
    input.truncated = { originalChars, keptChars: text.length, keptMessages: messages.length };
  } else if (request.truncated) {
    input.truncated = request.truncated;
  }
  return input;
}

/** The client's own words, for the readers: the whole text, or only the client's chat messages. */
export function clientText(input: AnalysisInput): string {
  if (input.kind !== 'chat' || !input.messages?.length) return input.masked;
  return input.messages
    .filter((message) => message.role === 'client')
    .map((message) => message.text)
    .join('\n');
}
