/**
 * Parses WhatsApp "Export chat" text files from Android and iPhone, picks the likely client, and builds the
 * masked transcript that is sent for analysis. Runs in the browser; zip handling lives in the web app.
 */
import { ENGINE } from '../config';
import { decisionMaps, lexicon as defaultLexicon, type Lexicon } from '../data';
import { createMasker } from '../privacy/mask';
import { termsRegex, findAll } from '../text/terms';
import type { AnalysisInput, MediaKind, MessageRole, SourceMessage } from '../types';

const LRM = '\u200E';
const ANDROID_HEADER =
  /^(\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}),?\s(\d{1,2}:\d{2})(?:\s?[ap]\.?m\.?)?\s-\s([^:]{1,60}):\s(.*)$/i;
const ANDROID_SYSTEM =
  /^(\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}),?\s(\d{1,2}:\d{2})(?:\s?[ap]\.?m\.?)?\s-\s(.*)$/i;
const IOS_HEADER =
  /^\[(\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}),\s(\d{1,2}:\d{2}(?::\d{2})?)(?:\s?[AP]M)?\]\s([^:]{1,60}):\s(.*)$/i;
const IOS_SYSTEM =
  /^\[(\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}),\s(\d{1,2}:\d{2}(?::\d{2})?)(?:\s?[AP]M)?\]\s(.*)$/i;
const EDITED = /\s*<This message was edited>/gi;
const DELETED = /^(?:this message was deleted|you deleted this message)\.?$/i;
const KNOWN_SYSTEM = [
  /^messages and calls are end-to-end encrypted/i,
  /^missed (?:voice|video) call/i,
  /^this chat is with a business account/i,
];

const MEDIA: readonly [RegExp, MediaKind][] = [
  [/^<media omitted>$/i, 'other'],
  [/^image omitted$/i, 'image'],
  [/^audio omitted$/i, 'audio'],
  [/^video omitted$/i, 'video'],
  [/^sticker omitted$/i, 'sticker'],
  [/^gif omitted$/i, 'other'],
  [/^document omitted$/i, 'document'],
  [/^<attached: .*>$/i, 'document'],
  [/^voice call$/i, 'other'],
];

export interface ParsedMessage {
  /** "m1", "m2", … in export order. */
  id: string;
  sender: string;
  at: string;
  text: string;
  media?: MediaKind;
  deleted?: boolean;
}

export interface SenderSummary {
  name: string;
  messageCount: number;
  preview: string;
  requestScore: number;
}

export interface ParsedChat {
  messages: ParsedMessage[];
  senders: SenderSummary[];
  /** Encryption notices, "X added Y", missed calls and so on. */
  skippedSystem: number;
  /** The sender most likely to be the client. */
  suggestedClient: string | undefined;
}

export class ChatParseError extends Error {
  constructor(message = "Couldn't find any WhatsApp messages in this file.") {
    super(message);
    this.name = 'ChatParseError';
  }
}

interface Draft {
  sender: string;
  at: string;
  text: string;
  lrmMarked: boolean;
}

export function parseWhatsApp(raw: string, lexicon: Lexicon = defaultLexicon): ParsedChat {
  const lines = raw.replace(/\r\n?/g, '\n').split('\n');
  const drafts: Draft[] = [];
  let skippedSystem = 0;
  let current: Draft | undefined;

  for (const rawLine of lines) {
    const line = rawLine.replace(/^\u200E+/, '');
    const header = ANDROID_HEADER.exec(line) ?? IOS_HEADER.exec(line);
    if (header) {
      const [, date, time, sender = '', body = ''] = header;
      current = {
        sender: sender.trim(),
        at: `${date} ${time}`,
        text: body.startsWith(LRM) ? body.replace(/^\u200E+/, '') : body,
        lrmMarked: body.startsWith(LRM),
      };
      drafts.push(current);
      continue;
    }
    if (ANDROID_SYSTEM.test(line) || IOS_SYSTEM.test(line)) {
      skippedSystem++;
      current = undefined;
      continue;
    }
    if (current) current.text += `\n${rawLine}`;
    else if (line.trim()) skippedSystem++;
  }

  const messages: ParsedMessage[] = [];
  for (const draft of drafts) {
    const text = draft.text.replace(EDITED, '').trim();
    const bare = text.replace(/^\u200E+/, '').trim();
    const media = MEDIA.find(([pattern]) => pattern.test(bare))?.[1];
    const base = { id: `m${messages.length + 1}`, sender: draft.sender, at: draft.at };
    if (media) {
      messages.push({ ...base, text: '', media });
      continue;
    }
    if (DELETED.test(bare)) {
      messages.push({ ...base, text: '', deleted: true });
      continue;
    }
    // iPhone marks the text it generates itself (notices) with U+200E; people practically never type it.
    if (draft.lrmMarked || KNOWN_SYSTEM.some((pattern) => pattern.test(bare))) {
      skippedSystem++;
      continue;
    }
    messages.push({ ...base, text: bare });
  }

  if (messages.length === 0) throw new ChatParseError();

  const senders = summarizeSenders(messages, lexicon);
  return { messages, senders, skippedSystem, suggestedClient: senders[0]?.name };
}

const typeKeywordRegex = termsRegex(decisionMaps.projectTypes.flatMap((type) => type.typeKeywords));
const signalRegexCache = new WeakMap<Lexicon, RegExp>();

function signalRegex(lexicon: Lexicon): RegExp {
  let regex = signalRegexCache.get(lexicon);
  if (!regex) {
    regex = termsRegex(lexicon.requestSignals);
    signalRegexCache.set(lexicon, regex);
  }
  return regex;
}

/**
 * Senders ordered by how request-like their messages are (the default client pick comes first). Project
 * words count double; questions are skipped, since "Do you want…?" usually comes from the freelancer.
 */
function summarizeSenders(messages: readonly ParsedMessage[], lexicon: Lexicon): SenderSummary[] {
  const signals = signalRegex(lexicon);
  const bySender = new Map<string, SenderSummary & { hits: number }>();
  for (const message of messages) {
    let entry = bySender.get(message.sender);
    if (!entry) {
      entry = { name: message.sender, messageCount: 0, preview: '', requestScore: 0, hits: 0 };
      bySender.set(message.sender, entry);
    }
    entry.messageCount++;
    if (!entry.preview && message.text) entry.preview = message.text.slice(0, 120);
    if (message.text.trim().endsWith('?')) continue;
    entry.hits +=
      2 * findAll(typeKeywordRegex, message.text).length + findAll(signals, message.text).length;
  }
  return [...bySender.values()]
    .map(({ hits, ...summary }) => ({
      ...summary,
      requestScore: summary.messageCount ? hits / summary.messageCount : 0,
    }))
    .sort((a, b) => b.requestScore - a.requestScore || b.messageCount - a.messageCount);
}

export interface ChatInputResult {
  input: AnalysisInput;
  deletedMessages: number;
}

/**
 * Builds the analysis input for a chat: masks every message (sender names included), keeps the most recent
 * messages within the limits (preferring the client's), and lays them out as "[m3] Client: …" lines.
 */
export function prepareChatInput(
  chat: ParsedChat,
  clientSender: string,
  options: { lexicon?: Lexicon; maxMessages?: number; maxChars?: number } = {},
): ChatInputResult {
  const maxMessages = options.maxMessages ?? ENGINE.MAX_CHAT_MESSAGES;
  const maxChars = options.maxChars ?? ENGINE.MAX_INPUT_CHARS;
  const senderNames = chat.senders.map((sender) => sender.name);
  const masker = createMasker({
    senderNames,
    ...(options.lexicon ? { lexicon: options.lexicon } : {}),
  });

  const others = chat.senders.filter((sender) => sender.name !== clientSender);
  const freelancer = [...others].sort((a, b) => b.messageCount - a.messageCount)[0]?.name;
  const roleOf = (sender: string): MessageRole =>
    sender === clientSender ? 'client' : sender === freelancer ? 'freelancer' : 'other';

  const mediaSkipped = { audio: 0, image: 0, video: 0, document: 0, other: 0 };
  let deletedMessages = 0;
  const textMessages: ParsedMessage[] = [];
  for (const message of chat.messages) {
    if (message.media) {
      const kind = message.media === 'sticker' ? 'other' : message.media;
      if (roleOf(message.sender) === 'client') mediaSkipped[kind]++;
      continue;
    }
    if (message.deleted) {
      if (roleOf(message.sender) === 'client') deletedMessages++;
      continue;
    }
    textMessages.push(message);
  }

  let kept = textMessages.slice(-maxMessages);
  const lineFor = (message: ParsedMessage) =>
    `[${message.id}] ${label(roleOf(message.sender))}: ${message.text}`;
  const totalChars = (list: readonly ParsedMessage[]) =>
    list.reduce((sum, message) => sum + lineFor(message).length + 1, 0);
  const originalChars = totalChars(textMessages);
  while (kept.length > 1 && totalChars(kept) > maxChars) {
    const dropIndex = kept.findIndex((message) => roleOf(message.sender) !== 'client');
    kept = kept.filter((_, index) => index !== (dropIndex >= 0 ? dropIndex : 0));
  }

  let masked = '';
  let raw = '';
  const messages: SourceMessage[] = [];
  for (const message of kept) {
    const role = roleOf(message.sender);
    const prefix = `[${message.id}] ${label(role)}: `;
    const maskedText = masker.mask(message.text);
    if (masked) {
      masked += '\n';
      raw += '\n';
    }
    const start = masked.length + prefix.length;
    masked += prefix + maskedText;
    raw += prefix + message.text;
    messages.push({
      id: message.id,
      sender: masker.mask(message.sender),
      role,
      at: message.at,
      text: maskedText,
      span: { start, end: start + maskedText.length },
    });
  }

  const input: AnalysisInput = {
    kind: 'chat',
    masked,
    raw,
    maskMap: masker.maskMap,
    messages,
    clientSender: masker.mask(clientSender),
    mediaSkipped,
  };
  if (kept.length < textMessages.length) {
    input.truncated = {
      originalChars,
      keptChars: masked.length,
      keptMessages: kept.length,
    };
  }
  return { input, deletedMessages };
}

function label(role: MessageRole): string {
  switch (role) {
    case 'client':
      return 'Client';
    case 'freelancer':
      return 'Freelancer';
    case 'other':
      return 'Other';
  }
}
