/**
 * Groq: the fallback provider, through its OpenAI-compatible chat completions API. Uses best-effort JSON-schema
 * output. Groq has no embedding models, so embed() reports "unsupported" and clustering falls back to words.
 */
import {
  classifyStatus,
  isAbortError,
  LlmError,
  parseJsonText,
  withTimeout,
  type EmbedArgs,
  type GenerateJsonArgs,
  type GenerateJsonResult,
  type LlmAdapter,
  withoutLengthLimits,
} from './LlmAdapter';

export interface GroqConfig {
  apiKey: string;
  baseUrl: string;
  models: { extract: string; reader: string };
  fetch?: typeof fetch;
}

interface ChatCompletion {
  choices?: { message?: { content?: string | null } }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number };
}

export class GroqAdapter implements LlmAdapter {
  readonly name = 'groq';
  private readonly config: GroqConfig;
  private readonly fetchImpl: typeof fetch;

  constructor(config: GroqConfig) {
    this.config = config;
    this.fetchImpl = config.fetch ?? fetch;
  }

  async generateJson(args: GenerateJsonArgs): Promise<GenerateJsonResult> {
    const model = args.role === 'extract' ? this.config.models.extract : this.config.models.reader;
    const body = {
      model,
      messages: [
        { role: 'system', content: args.system },
        { role: 'user', content: args.user },
        ...(args.followUp ?? []),
      ],
      temperature: args.temperature,
      ...(args.topP !== undefined ? { top_p: args.topP } : {}),
      max_completion_tokens: args.maxOutputTokens,
      // gpt-oss models reason before answering; keep that short for speed.
      reasoning_effort: 'low',
      response_format: {
        type: 'json_schema',
        // Best-effort schema mode: Groq's strict mode rejects valid gpt-oss output (json_validate_failed).
        // Our Zod parsers check every answer anyway.
        json_schema: {
          name: args.schemaName,
          strict: false,
          schema: withoutLengthLimits(args.schema),
        },
      },
    };
    let response: Response;
    try {
      response = await this.fetchImpl(
        `${this.config.baseUrl.replace(/\/+$/, '')}/chat/completions`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${this.config.apiKey}`,
          },
          body: JSON.stringify(body),
          signal: withTimeout(args.timeoutMs, args.signal),
        },
      );
    } catch (error) {
      if (isAbortError(error)) throw new LlmError('timeout', this.name, 'Groq request timed out');
      throw new LlmError('network', this.name, 'Groq request failed');
    }
    if (!response.ok) {
      // Only the error code and message: Groq's `failed_generation` field can contain the model's output.
      let detail = '';
      try {
        const body = (await response.json()) as { error?: { code?: string; message?: string } };
        detail = `${body.error?.code ?? ''} ${body.error?.message ?? ''}`
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 200);
      } catch {
        // No JSON body.
      }
      const kind = classifyStatus(response.status);
      // A generation that failed schema validation is an output problem worth one more try, not a bad request.
      const failedGeneration = /json_validate_failed|failed_generation|output_parse_failed/i.test(
        detail,
      );
      throw new LlmError(
        failedGeneration ? 'server' : kind,
        this.name,
        `Groq error ${response.status}${detail ? `: ${detail}` : ''}`,
        response.status,
      );
    }
    const completion = (await response.json()) as ChatCompletion;
    const text = completion.choices?.[0]?.message?.content;
    if (!text) throw new LlmError('invalid_output', this.name, 'Groq returned no content');
    return {
      data: parseJsonText(text, this.name),
      provider: this.name,
      model,
      usage: {
        inputTokens: completion.usage?.prompt_tokens ?? 0,
        outputTokens: completion.usage?.completion_tokens ?? 0,
      },
    };
  }

  async embed(_args: EmbedArgs): Promise<number[][]> {
    throw new LlmError('unsupported', this.name, 'Groq has no embedding models');
  }
}
