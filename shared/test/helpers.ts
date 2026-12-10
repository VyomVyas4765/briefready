/** Test helpers: load the data-file samples and edge cases, and check `expect`/`rulesExpect` objects. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  parseWhatsApp,
  prepareChatInput,
  prepareTextInput,
  prepareVoiceInput,
  type AnalysisInput,
  type TranscriptSegment,
} from '../src';
import type { EdgeCase, Sample } from './expectations-check';

export * from './expectations-check';

const DATA = join(__dirname, '..', '..', 'data');

export const readData = (file: string): string => readFileSync(join(DATA, file), 'utf8');

export const samples: Sample[] = (JSON.parse(readData('samples.json')) as { samples: Sample[] })
  .samples;
export const edgeCases: EdgeCase[] = (
  JSON.parse(readData('edge-cases.json')) as { cases: EdgeCase[] }
).cases;

export interface PreparedInput {
  input: AnalysisInput;
  deletedMessages?: number;
}

export function prepareSample(sample: Sample): PreparedInput {
  if (sample.kind === 'voice' && sample.transcriptFile) {
    const { segments, durationMs } = JSON.parse(readData(sample.transcriptFile)) as {
      segments: TranscriptSegment[];
      durationMs: number;
    };
    return { input: prepareVoiceInput(segments, durationMs) };
  }
  if (sample.kind === 'chat' && sample.chatFile) {
    const chat = parseWhatsApp(readData(sample.chatFile));
    const prepared = prepareChatInput(chat, sample.clientSender ?? chat.suggestedClient ?? '');
    return { input: prepared.input, deletedMessages: prepared.deletedMessages };
  }
  return { input: prepareTextInput(sample.text ?? '') };
}

export function edgeCaseText(edge: EdgeCase): string {
  if (edge.generate) return edge.generate.repeat.repeat(edge.generate.times);
  return edge.input ?? '';
}
