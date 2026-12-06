/** Stage 4: AI extraction. The output is schema-checked; one repair request is allowed before giving up. */
import {
  ExtractionOutputSchema,
  compileLexicon,
  decisionMaps,
  inclusionCatalogue,
  relevantSlots,
  type AnalysisInput,
  type ExtractionOutput,
  type Mode,
  type ProjectTypeGuess,
} from '@briefready/shared';
import { LlmError, type LlmAdapter } from '../llm/LlmAdapter';
import { EXTRACTION_SCHEMA, buildExtractionPrompt, repairMessage } from './prompts';

export interface ExtractionResult {
  output: ExtractionOutput;
  provider: string;
  repaired: boolean;
  usage: { inputTokens: number; outputTokens: number };
}

function summarizeIssues(error: { issues: { path: PropertyKey[]; message: string }[] }): string {
  return error.issues
    .slice(0, 8)
    .map((issue) => `${issue.path.map(String).join('.') || '(root)'}: ${issue.message}`)
    .join('; ');
}

export async function runExtraction(
  llm: LlmAdapter,
  input: AnalysisInput,
  options: {
    mode: Mode;
    typeCandidates: readonly ProjectTypeGuess[];
    timeoutMs: number;
    signal?: AbortSignal;
  },
): Promise<ExtractionResult> {
  const types = options.typeCandidates.map((type) => type.id);
  const prompt = buildExtractionPrompt({
    mode: options.mode,
    kind: input.kind,
    text: input.masked,
    typeCandidates: options.typeCandidates,
    slotIds: relevantSlots(types).order,
    inclusions: inclusionCatalogue(types, compileLexicon()),
    maps: decisionMaps,
  });
  const call = (followUp?: { role: 'user' | 'assistant'; content: string }[]) =>
    llm.generateJson({
      role: 'extract',
      system: prompt.system,
      user: prompt.user,
      ...(followUp ? { followUp } : {}),
      schema: EXTRACTION_SCHEMA,
      schemaName: 'extraction',
      temperature: 0.2,
      maxOutputTokens: 8192,
      timeoutMs: options.timeoutMs,
      ...(options.signal ? { signal: options.signal } : {}),
    });

  const first = await call();
  const usage = {
    inputTokens: first.usage?.inputTokens ?? 0,
    outputTokens: first.usage?.outputTokens ?? 0,
  };
  const parsed = ExtractionOutputSchema.safeParse(first.data);
  if (parsed.success)
    return { output: parsed.data, provider: first.provider, repaired: false, usage };

  // One repair request: show the model its output and what was wrong with it.
  const second = await call([
    { role: 'assistant', content: JSON.stringify(first.data).slice(0, 8_000) },
    { role: 'user', content: repairMessage(summarizeIssues(parsed.error)) },
  ]);
  usage.inputTokens += second.usage?.inputTokens ?? 0;
  usage.outputTokens += second.usage?.outputTokens ?? 0;
  const repaired = ExtractionOutputSchema.safeParse(second.data);
  if (!repaired.success) {
    throw new LlmError(
      'invalid_output',
      second.provider,
      'Extraction output was invalid after one repair',
    );
  }
  return { output: repaired.data, provider: second.provider, repaired: true, usage };
}
