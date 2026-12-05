/** Test helpers: load the data-file samples and edge cases, and check `expect`/`rulesExpect` objects. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  parseWhatsApp,
  prepareChatInput,
  prepareTextInput,
  unmask,
  type Analysis,
  type AnalysisInput,
  type Mode,
} from '../src/index';

const DATA = join(__dirname, '..', '..', 'data');

export interface Expectations {
  isProjectRequest?: boolean;
  injectionDetected?: boolean;
  primaryType?: string;
  types?: string[];
  confirmedCount?: number;
  confirmedContains?: string[];
  unclearPhrases?: string[];
  unclearSlots?: string[];
  missingSlots?: string[];
  contradictionSlots?: string[];
  risks?: string[];
  inclusions?: Record<string, string>;
  likeRefs?: string[];
  notices?: string[];
  band?: string;
  maxVisibleQuestions?: number;
  visibleQuestions?: number;
  pointsMustNotContain?: string[];
  masked?: Partial<Record<'EMAIL' | 'PHONE' | 'UPI' | 'NAME', number>>;
  notMasked?: string[];
  mediaSkipped?: number;
  deletedMessages?: number;
  analyseDisabled?: boolean;
}

export interface Sample {
  id: string;
  title: string;
  mode: Mode;
  kind: 'text' | 'chat';
  text?: string;
  chatFile?: string;
  clientSender?: string;
  expect?: Expectations;
  rulesExpect?: Expectations;
}

export interface EdgeCase {
  id: string;
  input?: string;
  generate?: { repeat: string; times: number };
  uiOnly?: boolean;
  expect?: Expectations;
  rulesExpect?: Expectations;
}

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

const has = (haystack: string, needle: string) =>
  haystack.toLowerCase().includes(needle.toLowerCase());

/** Every expectation that fails, as readable messages (empty = all pass). */
export function failedExpectations(
  analysis: Analysis,
  expectations: Expectations,
  extras: { deletedMessages?: number } = {},
): string[] {
  const failures: string[] = [];
  const u = (text: string) => unmask(text, analysis.input.maskMap);
  const fail = (field: string, detail: string) => failures.push(`${field}: ${detail}`);
  const byStatus = (status: string) => analysis.points.filter((point) => point.status === status);
  const visible = analysis.questions.filter((q) => q.visible).length;
  const e = expectations;

  if (e.isProjectRequest !== undefined && analysis.isProjectRequest !== e.isProjectRequest) {
    fail('isProjectRequest', `expected ${e.isProjectRequest}, got ${analysis.isProjectRequest}`);
  }
  if (e.injectionDetected !== undefined && analysis.injectionDetected !== e.injectionDetected) {
    fail('injectionDetected', `expected ${e.injectionDetected}, got ${analysis.injectionDetected}`);
  }
  if (e.primaryType && analysis.projectTypes[0]?.id !== e.primaryType) {
    fail('primaryType', `expected ${e.primaryType}, got ${analysis.projectTypes[0]?.id}`);
  }
  if (e.types) {
    const got = analysis.projectTypes.map((t) => t.id).sort();
    if (JSON.stringify(got) !== JSON.stringify([...e.types].sort()))
      fail('types', `got ${got.join(',')}`);
  }
  if (e.confirmedCount !== undefined && byStatus('confirmed').length !== e.confirmedCount) {
    fail('confirmedCount', `expected ${e.confirmedCount}, got ${byStatus('confirmed').length}`);
  }
  for (const phrase of e.confirmedContains ?? []) {
    const found = byStatus('confirmed').some(
      (point) =>
        has(u(point.statement), phrase) || point.quotes.some((q) => has(u(q.text), phrase)),
    );
    if (!found) fail('confirmedContains', `"${phrase}" not in any confirmed point`);
  }
  for (const phrase of e.unclearPhrases ?? []) {
    const found = byStatus('unclear').some((point) =>
      point.quotes.some((q) => has(u(q.text), phrase)),
    );
    if (!found) fail('unclearPhrases', `"${phrase}" not quoted by any unclear point`);
  }
  for (const slot of e.unclearSlots ?? []) {
    if (!byStatus('unclear').some((point) => point.slotId === slot))
      fail('unclearSlots', `no unclear ${slot}`);
  }
  for (const slot of e.missingSlots ?? []) {
    if (!analysis.missing.some((item) => item.slotId === slot))
      fail('missingSlots', `${slot} not missing`);
  }
  if (e.contradictionSlots) {
    const got = [...new Set(analysis.aids.contradictions.map((c) => c.slotId ?? ''))].sort();
    if (JSON.stringify(got) !== JSON.stringify([...e.contradictionSlots].sort())) {
      fail('contradictionSlots', `got [${got.join(',')}]`);
    }
  }
  for (const kind of e.risks ?? []) {
    if (!analysis.aids.risks.some((risk) => risk.kind === kind)) fail('risks', `no ${kind} risk`);
  }
  for (const [itemId, state] of Object.entries(e.inclusions ?? {})) {
    const got = analysis.aids.inclusions.find((i) => i.itemId === itemId)?.state;
    if (got !== state) fail('inclusions', `${itemId} expected ${state}, got ${got}`);
  }
  for (const ref of e.likeRefs ?? []) {
    if (!analysis.aids.likeRefs.some((like) => has(like.reference, ref)))
      fail('likeRefs', `no "${ref}"`);
  }
  for (const kind of e.notices ?? []) {
    if (!analysis.notices.some((notice) => notice.kind === kind))
      fail('notices', `no ${kind} notice`);
  }
  if (e.band && analysis.readiness.band !== e.band) {
    fail(
      'band',
      `expected ${e.band}, got ${analysis.readiness.band} (${analysis.readiness.score})`,
    );
  }
  if (e.maxVisibleQuestions !== undefined && visible > e.maxVisibleQuestions) {
    fail('maxVisibleQuestions', `${visible} visible`);
  }
  if (e.visibleQuestions !== undefined && visible !== e.visibleQuestions) {
    fail('visibleQuestions', `expected ${e.visibleQuestions}, got ${visible}`);
  }
  for (const phrase of e.pointsMustNotContain ?? []) {
    const hit = analysis.points.find(
      (point) =>
        has(u(point.statement), phrase) || point.quotes.some((q) => has(u(q.text), phrase)),
    );
    if (hit) fail('pointsMustNotContain', `"${phrase}" appears in "${hit.statement}"`);
  }
  for (const [kind, count] of Object.entries(e.masked ?? {})) {
    const got = Object.keys(analysis.input.maskMap ?? {}).filter((token) =>
      token.startsWith(`[${kind}_`),
    ).length;
    if (got !== count) fail('masked', `${kind} expected ${count}, got ${got}`);
  }
  for (const text of e.notMasked ?? []) {
    if (!analysis.input.masked.includes(text)) fail('notMasked', `"${text}" was masked`);
  }
  if (e.mediaSkipped !== undefined) {
    const skipped = analysis.input.mediaSkipped;
    const total = skipped
      ? skipped.audio + skipped.image + skipped.video + skipped.document + skipped.other
      : 0;
    if (total !== e.mediaSkipped) fail('mediaSkipped', `expected ${e.mediaSkipped}, got ${total}`);
  }
  if (e.deletedMessages !== undefined && extras.deletedMessages !== e.deletedMessages) {
    fail('deletedMessages', `expected ${e.deletedMessages}, got ${extras.deletedMessages}`);
  }
  return failures;
}
