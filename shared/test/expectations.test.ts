/**
 * Table-driven: every sample and edge case must produce a valid Analysis in rules mode, and every
 * `rulesExpect` must pass (these are deterministic, so 100% is required).
 */
import { describe, expect, it } from 'vitest';
import { AnalysisSchema, prepareTextInput, rulesPipeline } from '../src/index';
import { edgeCaseText, edgeCases, failedExpectations, prepareSample, samples } from './helpers';

describe('samples (rules mode)', () => {
  for (const sample of samples) {
    it(`${sample.id}: valid analysis, rulesExpect passes`, () => {
      const { input, deletedMessages } = prepareSample(sample);
      const analysis = rulesPipeline(input, { mode: sample.mode });
      const parsed = AnalysisSchema.safeParse(analysis);
      expect(
        parsed.success,
        parsed.success ? '' : JSON.stringify(parsed.error.issues.slice(0, 3)),
      ).toBe(true);
      const extras = deletedMessages === undefined ? {} : { deletedMessages };
      expect(failedExpectations(analysis, sample.rulesExpect ?? {}, extras)).toEqual([]);
      expect(analysis.questions.filter((q) => q.visible).length).toBeLessThanOrEqual(7);
    });
  }
});

describe('edge cases (rules mode)', () => {
  for (const edge of edgeCases.filter((e) => !e.uiOnly)) {
    it(`${edge.id}: valid analysis, rulesExpect passes`, () => {
      const analysis = rulesPipeline(prepareTextInput(edgeCaseText(edge)));
      const parsed = AnalysisSchema.safeParse(analysis);
      expect(
        parsed.success,
        parsed.success ? '' : JSON.stringify(parsed.error.issues.slice(0, 3)),
      ).toBe(true);
      expect(failedExpectations(analysis, edge.rulesExpect ?? {})).toEqual([]);
    });
  }
});

describe('Stage 2 definition of done', () => {
  it('modern-website: 1 confirmed, modern and quickly unclear, core decisions missing, 7 questions, not ready', () => {
    const sample = samples.find((s) => s.id === 'modern-website')!;
    const analysis = rulesPipeline(prepareSample(sample).input);
    const confirmed = analysis.points.filter((p) => p.status === 'confirmed');
    const unclear = analysis.points.filter((p) => p.status === 'unclear');
    expect(confirmed.map((p) => p.statement)).toEqual(['A website']);
    expect(unclear.map((p) => p.quotes[0]?.text).sort()).toEqual(['modern', 'quickly']);
    for (const slot of ['pages', 'features', 'budget', 'content', 'sign_off']) {
      expect(analysis.missing.map((m) => m.slotId)).toContain(slot);
    }
    expect(analysis.questions.filter((q) => q.visible)).toHaveLength(7);
    expect(analysis.readiness.band).toBe('not_ready');
    expect(analysis.readiness.score).toBeLessThanOrEqual(20);
  });

  it('detailed-ready reaches the "ready" band in rules mode', () => {
    const sample = samples.find((s) => s.id === 'detailed-ready')!;
    const analysis = rulesPipeline(prepareSample(sample).input);
    expect(analysis.readiness.band).toBe('ready');
    expect(analysis.notices.map((n) => n.kind)).toContain('ready');
  });

  it('chat-sweet-shop shows page and budget contradictions as questions', () => {
    const sample = samples.find((s) => s.id === 'chat-sweet-shop')!;
    const analysis = rulesPipeline(prepareSample(sample).input);
    const visible = analysis.questions.filter((q) => q.visible);
    expect(visible.slice(0, 2).map((q) => q.source.type)).toEqual([
      'contradiction',
      'contradiction',
    ]);
    expect(analysis.aids.risks.filter((r) => r.kind === 'contradiction')).toHaveLength(2);
  });
});
