/** Google Gemini: the primary provider (structured JSON output and embeddings). */
import { ApiError, GoogleGenAI, ThinkingLevel } from '@google/genai';
import {
  classifyStatus,
  isAbortError,
  LlmError,
  normalizeVector,
  parseJsonText,
  withTimeout,
  type EmbedArgs,
  type GenerateJsonArgs,
  type GenerateJsonResult,
  type LlmAdapter,
  withoutLengthLimits,
} from './LlmAdapter';

export interface GeminiConfig {
  apiKey: string;
  models: { extract: string; reader: string; embedding: string };
  embeddingDimensions?: number;
}

export class GeminiAdapter implements LlmAdapter {
  readonly name = 'gemini';
  readonly embeddingModel: string;
  private readonly client: GoogleGenAI;
  private readonly config: GeminiConfig;

  constructor(config: GeminiConfig) {
    this.config = config;
    this.embeddingModel = config.models.embedding;
    this.client = new GoogleGenAI({ apiKey: config.apiKey });
  }

  private toError(error: unknown): LlmError {
    if (error instanceof LlmError) return error;
    if (isAbortError(error)) return new LlmError('timeout', this.name, 'Gemini request timed out');
    if (error instanceof ApiError) {
      // Google's message describes the request problem (e.g. an unsupported schema keyword), never our text.
      const detail = error.message.replace(/\s+/g, ' ').slice(0, 300);
      return new LlmError(
        classifyStatus(error.status),
        this.name,
        `Gemini error ${error.status}: ${detail}`,
        error.status,
      );
    }
    return new LlmError('network', this.name, 'Gemini request failed');
  }

  async generateJson(args: GenerateJsonArgs): Promise<GenerateJsonResult> {
    const model = args.role === 'extract' ? this.config.models.extract : this.config.models.reader;
    try {
      const response = await this.client.models.generateContent({
        model,
        contents: [
          { role: 'user', parts: [{ text: args.user }] },
          ...(args.followUp ?? []).map((turn) => ({
            role: turn.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: turn.content }],
          })),
        ],
        config: {
          systemInstruction: args.system,
          temperature: args.temperature,
          ...(args.topP !== undefined ? { topP: args.topP } : {}),
          maxOutputTokens: args.maxOutputTokens,
          responseMimeType: 'application/json',
          responseJsonSchema: withoutLengthLimits(args.schema),
          // Keep thinking short: extraction gets a little, the readers none to speak of (speed matters).
          thinkingConfig: {
            thinkingLevel: args.role === 'extract' ? ThinkingLevel.LOW : ThinkingLevel.MINIMAL,
          },
          abortSignal: withTimeout(args.timeoutMs, args.signal),
        },
      });
      const text = response.text;
      if (!text) throw new LlmError('invalid_output', this.name, 'Gemini returned no text');
      const usage = response.usageMetadata;
      return {
        data: parseJsonText(text, this.name),
        provider: this.name,
        model,
        ...(usage
          ? {
              usage: {
                inputTokens: usage.promptTokenCount ?? 0,
                outputTokens: usage.candidatesTokenCount ?? 0,
              },
            }
          : {}),
      };
    } catch (error) {
      throw this.toError(error);
    }
  }

  async embed(args: EmbedArgs): Promise<number[][]> {
    try {
      const response = await this.client.models.embedContent({
        model: this.embeddingModel,
        contents: args.texts,
        config: {
          taskType: 'SEMANTIC_SIMILARITY',
          outputDimensionality: this.config.embeddingDimensions ?? 768,
          abortSignal: withTimeout(args.timeoutMs, args.signal),
        },
      });
      const vectors = (response.embeddings ?? []).map((embedding) => embedding.values ?? []);
      if (vectors.length !== args.texts.length || vectors.some((vector) => vector.length === 0)) {
        throw new LlmError(
          'invalid_output',
          this.name,
          'Gemini returned the wrong number of embeddings',
        );
      }
      return vectors.map(normalizeVector);
    } catch (error) {
      throw this.toError(error);
    }
  }
}
