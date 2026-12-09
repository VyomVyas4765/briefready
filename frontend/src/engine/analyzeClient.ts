import type {
  Analysis,
  AnalysisInput,
  AnalyzeEvent,
  AnalyzeRequest,
  Mode,
  ProjectTypeId,
} from '@briefready/shared';
import { ENGINE } from '@briefready/shared';
import { apiUrl } from '../lib/api-url';

/** Why quick mode is showing. `waking`: the server was asleep, so quick results came first (set by the store). */
export type FallbackReason = 'waking' | 'slow' | 'busy' | 'unreachable' | 'error';

export interface AnalyzeHandlers {
  /** Every valid event from the stream, in order. */
  onEvent: (event: AnalyzeEvent) => void;
  /** Show quick-mode results now. The stream may still deliver the full result later (an upgrade). */
  onFallback: (reason: FallbackReason) => void;
  /** The full analysis arrived (possibly after a fallback). */
  onDone: (analysis: Analysis) => void;
  /** Nothing more will arrive: the stream ended, failed or ran out of time. */
  onSettled: () => void;
}

export interface AnalyzeOptions {
  mode: Mode;
  typeHint?: ProjectTypeId;
  forceRequest?: boolean;
  /** Overridable for tests. */
  fetchImpl?: typeof fetch;
  fallbackAfterMs?: number;
  maxWaitMs?: number;
}

/** Builds the API request from the input. Only masked text leaves the device (docs/02 §9). */
export function buildRequest(input: AnalysisInput, options: AnalyzeOptions): AnalyzeRequest {
  const request: AnalyzeRequest = { kind: input.kind, text: input.masked, mode: options.mode };
  if (input.messages) {
    request.messages = input.messages.map((m) => ({ id: m.id, role: m.role, text: m.text }));
  }
  if (options.typeHint) request.typeHint = options.typeHint;
  if (options.forceRequest) request.forceRequest = true;
  if (input.truncated) request.truncated = input.truncated;
  if (input.mediaSkipped) request.mediaSkipped = input.mediaSkipped;
  return request;
}

/**
 * Streams one analysis from POST /api/analyze (NDJSON, one event per line, each checked against its schema).
 *
 * Fallback (docs/02 §3 and §10): if no points have arrived after 8s, or the API is busy, unreachable or
 * sends an error, quick mode starts at once (`onFallback`). If the stream is still alive the client keeps
 * listening until 45s in total, and a full result that arrives in that time upgrades the quick one.
 */
export function analyzeStream(
  input: AnalysisInput,
  options: AnalyzeOptions,
  handlers: AnalyzeHandlers,
): { cancel: () => void } {
  const controller = new AbortController();
  const fetchImpl = options.fetchImpl ?? fetch;
  let fellBack = false;
  let settled = false;
  let gotPoints = false;

  const fallback = (reason: FallbackReason) => {
    if (fellBack || settled) return;
    fellBack = true;
    handlers.onFallback(reason);
  };
  const settle = () => {
    if (settled) return;
    settled = true;
    window.clearTimeout(slowTimer);
    window.clearTimeout(maxTimer);
    handlers.onSettled();
  };
  const slowTimer = window.setTimeout(() => {
    if (!gotPoints) fallback('slow');
  }, options.fallbackAfterMs ?? ENGINE.RULES_FALLBACK_AFTER_MS);
  const maxTimer = window.setTimeout(() => {
    fallback('slow');
    controller.abort();
    settle();
  }, options.maxWaitMs ?? ENGINE.CLIENT_MAX_WAIT_MS);

  void (async () => {
    try {
      // The schema library loads with the first analysis (in parallel with the request), not with the page.
      const schemas = import('@briefready/shared/schemas');
      const response = await fetchImpl(apiUrl('/api/analyze'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/x-ndjson' },
        body: JSON.stringify(buildRequest(input, options)),
        signal: controller.signal,
      });
      if (!response.ok || !response.body) {
        fallback(response.status === 429 ? 'busy' : 'error');
        return;
      }
      const { AnalyzeEventSchema } = await schemas;
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let done = false;
      for (;;) {
        const chunk = await reader.read();
        // Cancelled (or out of time) while waiting: report nothing more.
        if (controller.signal.aborted) return;
        if (chunk.done) break;
        buffer += decoder.decode(chunk.value, { stream: true });
        let newline = buffer.indexOf('\n');
        while (newline >= 0) {
          const line = buffer.slice(0, newline).trim();
          buffer = buffer.slice(newline + 1);
          newline = buffer.indexOf('\n');
          if (!line) continue;
          let json: unknown;
          try {
            json = JSON.parse(line);
          } catch {
            json = undefined;
          }
          const parsed = AnalyzeEventSchema.safeParse(json);
          // A malformed event means something is wrong on the server: don't trust the rest of the stream.
          if (!parsed.success) {
            fallback('error');
            controller.abort();
            return;
          }
          const event = parsed.data;
          handlers.onEvent(event);
          if (event.type === 'patch' && event.data.points?.length) gotPoints = true;
          if (event.type === 'error') fallback(event.code === 'rate_limited' ? 'busy' : 'error');
          if (event.type === 'done') {
            done = true;
            handlers.onDone(event.analysis);
          }
        }
      }
      if (!done) fallback('error');
    } catch {
      // Aborted by cancel() or the 45s limit, or a network failure.
      if (!controller.signal.aborted) fallback('unreachable');
    } finally {
      settle();
    }
  })();

  return {
    cancel: () => {
      settled = true;
      window.clearTimeout(slowTimer);
      window.clearTimeout(maxTimer);
      controller.abort();
    },
  };
}
