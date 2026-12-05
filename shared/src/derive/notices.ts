/** Calm, plain notices about the input and the result. */
import { ENGINE } from '../config';
import type { AnalysisInput, Notice, Readiness } from '../types';
import type { DeriveContext } from './context';

export const NOTICE_TEXT = {
  rules_mode:
    "Quick mode: the AI isn't available right now, so these results come from BriefReady's built-in rules. They may miss some nuance.",
  not_a_request: "This doesn't look like a project request.",
  very_short: "Very little to go on: here's what to ask first.",
  ready: "This one's in good shape. Just a few small things to confirm.",
  injection_ignored: 'This text contains instructions aimed at the AI. They were ignored.',
} as const;

const DERIVED_KINDS: ReadonlySet<Notice['kind']> = new Set([
  'not_a_request',
  'very_short',
  'ready',
  'injection_ignored',
  'truncated',
  'media_skipped',
  'mixed_types',
]);

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

function joinList(parts: readonly string[]): string {
  if (parts.length <= 1) return parts.join('');
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

export function mediaNotice(
  skipped: NonNullable<AnalysisInput['mediaSkipped']>,
): string | undefined {
  const parts: string[] = [];
  if (skipped.audio) parts.push(plural(skipped.audio, 'voice note', 'voice notes'));
  if (skipped.image) parts.push(plural(skipped.image, 'image', 'images'));
  if (skipped.video) parts.push(plural(skipped.video, 'video', 'videos'));
  if (skipped.document) parts.push(plural(skipped.document, 'document', 'documents'));
  if (skipped.other) parts.push(plural(skipped.other, 'attachment', 'attachments'));
  if (!parts.length) return undefined;
  const total = skipped.audio + skipped.image + skipped.video + skipped.document + skipped.other;
  return `${joinList(parts)} ${total === 1 ? "wasn't" : "weren't"} analysed.`;
}

export function deriveNotices(args: {
  input: AnalysisInput;
  ctx: DeriveContext;
  isProjectRequest: boolean;
  injectionDetected: boolean;
  readiness: Readiness;
  contentWordCount: number;
  previous?: readonly Notice[];
}): Notice[] {
  const { input, ctx } = args;
  // Notices that aren't derived from the analysis (quick mode, partial readers, sample) are kept.
  const notices: Notice[] = (args.previous ?? []).filter(
    (notice) => !DERIVED_KINDS.has(notice.kind),
  );
  const add = (kind: Notice['kind'], message: string) => notices.push({ id: kind, kind, message });

  if (input.truncated) {
    add(
      'truncated',
      input.kind === 'chat' && input.truncated.keptMessages !== undefined
        ? `This was long, so BriefReady analysed the last ${input.truncated.keptMessages} messages.`
        : `This was long, so BriefReady analysed the first ${ENGINE.MAX_INPUT_CHARS.toLocaleString('en-IN')} characters.`,
    );
  }
  if (input.mediaSkipped) {
    const message = mediaNotice(input.mediaSkipped);
    if (message) add('media_skipped', message);
  }
  if (args.injectionDetected) add('injection_ignored', NOTICE_TEXT.injection_ignored);
  if (!args.isProjectRequest) {
    add('not_a_request', NOTICE_TEXT.not_a_request);
    return notices;
  }
  if (args.contentWordCount < 4) add('very_short', NOTICE_TEXT.very_short);
  if (ctx.types.length > 1) {
    const labels = ctx.types.map(
      (id) => ctx.maps.projectTypes.find((type) => type.id === id)?.label ?? id,
    );
    add('mixed_types', `This request covers more than one kind of project: ${labels.join(' + ')}.`);
  }
  if (args.readiness.score !== null && args.readiness.score >= 80) add('ready', NOTICE_TEXT.ready);
  return notices;
}
