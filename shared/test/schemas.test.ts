import { describe, expect, it } from 'vitest';
import {
  AnalysisSchema,
  AnalyzeEventSchema,
  AnalyzeRequestSchema,
  CreateShareResponseSchema,
  ENGINE_VERSION,
  HealthResponseSchema,
  PointSchema,
  SpanSchema,
  type Analysis,
  type Point,
} from '../src';

const text = 'Build a modern website quickly';
const now = '2026-12-05T10:00:00.000Z';

const confirmedWebsite: Point = {
  id: 'pt1',
  statement: 'A website',
  status: 'confirmed',
  kind: 'deliverable',
  slotId: 'deliverable',
  quotes: [{ text: 'Build a modern website', span: { start: 0, end: 22 }, match: 'exact' }],
  origin: 'rules',
  grounding: 'verified',
  whoDecides: 'client',
  impact: 3,
  flags: [],
};

function makeAnalysis(overrides: Partial<Analysis> = {}): Analysis {
  return {
    id: 'a1',
    createdAt: now,
    updatedAt: now,
    engineVersion: ENGINE_VERSION,
    engineMode: 'rules',
    mode: 'freelancer',
    title: 'Website brief',
    input: { kind: 'text', masked: text },
    projectTypes: [{ id: 'website', confidence: 0.95, source: 'rules' }],
    isProjectRequest: true,
    injectionDetected: false,
    highlights: [{ span: { start: 8, end: 14 }, kind: 'loaded', termId: 'modern' }],
    points: [confirmedWebsite],
    missing: [
      {
        id: 'm1',
        slotId: 'pages',
        label: 'Pages',
        why: 'Which pages or sections are needed.',
        whoDecides: 'both',
        impact: 5,
        tier: 'core',
      },
    ],
    questions: [
      {
        id: 'q1',
        text: 'Which pages do you need?',
        options: ['Just one page', '6–10 pages'],
        allowOther: true,
        source: { type: 'missing', refId: 'm1' },
        slotId: 'pages',
        impact: 5,
        rank: 1,
        visible: true,
      },
    ],
    aids: {
      loadedWords: [],
      inclusions: [],
      likeRefs: [],
      contradictions: [],
      risks: [],
      agreedPhrases: [],
    },
    materials: [],
    readiness: { score: 12, band: 'not_ready', drivers: [] },
    sitemap: {
      id: 'home',
      label: 'Home',
      status: 'suggested',
      children: [{ id: 'about', label: 'About', status: 'suggested', children: [] }],
    },
    checklist: [
      { id: 'c1', label: 'Website', status: 'confirmed', done: false, origin: 'rules' },
      {
        id: 'c2',
        label: 'Design preview for approval',
        status: 'to_be_confirmed',
        done: false,
        origin: 'rules',
      },
    ],
    notices: [],
    ...overrides,
  };
}

describe('AnalysisSchema', () => {
  it('accepts a complete analysis', () => {
    expect(AnalysisSchema.safeParse(makeAnalysis()).success).toBe(true);
  });

  it('rejects an analysis with a missing required section', () => {
    const { aids: _aids, ...withoutAids } = makeAnalysis();
    expect(AnalysisSchema.safeParse(withoutAids).success).toBe(false);
  });

  it('rejects a non-ISO timestamp', () => {
    expect(AnalysisSchema.safeParse(makeAnalysis({ createdAt: '5 Dec 2026' })).success).toBe(false);
  });
});

describe('PointSchema', () => {
  it('requires a quote for confirmed and unclear points', () => {
    expect(PointSchema.safeParse({ ...confirmedWebsite, quotes: [] }).success).toBe(false);
    expect(
      PointSchema.safeParse({ ...confirmedWebsite, status: 'unclear', quotes: [] }).success,
    ).toBe(false);
  });

  it('allows an assumption without a quote', () => {
    const assumption = {
      ...confirmedWebsite,
      status: 'assumption',
      grounding: 'unsupported',
      origin: 'user',
      quotes: [],
    };
    expect(PointSchema.safeParse(assumption).success).toBe(true);
  });

  it('only accepts impact 1 to 5', () => {
    expect(PointSchema.safeParse({ ...confirmedWebsite, impact: 6 }).success).toBe(false);
    expect(PointSchema.safeParse({ ...confirmedWebsite, impact: 0 }).success).toBe(false);
  });
});

describe('SpanSchema', () => {
  it('rejects a span that ends before it starts', () => {
    expect(SpanSchema.safeParse({ start: 5, end: 2 }).success).toBe(false);
    expect(SpanSchema.safeParse({ start: 2, end: 2 }).success).toBe(true);
  });
});

describe('AnalyzeRequestSchema', () => {
  it('rejects empty or whitespace-only text', () => {
    expect(
      AnalyzeRequestSchema.safeParse({ kind: 'text', text: '   ', mode: 'freelancer' }).success,
    ).toBe(false);
  });

  it('caps chat messages at 300', () => {
    const messages = Array.from({ length: 301 }, (_, i) => ({
      id: `m${i + 1}`,
      role: 'client' as const,
      text: 'hi',
    }));
    expect(
      AnalyzeRequestSchema.safeParse({ kind: 'chat', text: 'x', messages, mode: 'freelancer' })
        .success,
    ).toBe(false);
  });
});

describe('AnalyzeEventSchema', () => {
  it('accepts every event type', () => {
    const events = [
      { type: 'accepted', analysisId: 'a1', engineVersion: ENGINE_VERSION, cached: false },
      { type: 'stage', stage: 'extract', status: 'started' },
      { type: 'patch', data: { points: [confirmedWebsite] } },
      { type: 'notice', notice: { id: 'n1', kind: 'rules_mode', message: 'Quick mode' } },
      { type: 'done', analysis: makeAnalysis() },
      { type: 'error', code: 'bad_request', message: 'Invalid body', fallback: 'rules' },
    ];
    for (const event of events) {
      expect(AnalyzeEventSchema.safeParse(event).success, event.type).toBe(true);
    }
  });

  it('rejects an unknown event type', () => {
    expect(AnalyzeEventSchema.safeParse({ type: 'progress', value: 3 }).success).toBe(false);
  });
});

describe('API responses', () => {
  it('validates the health response', () => {
    expect(
      HealthResponseSchema.safeParse({
        ok: true,
        engineVersion: ENGINE_VERSION,
        llm: 'missing',
        time: now,
      }).success,
    ).toBe(true);
  });

  it('validates a share link response', () => {
    expect(
      CreateShareResponseSchema.safeParse({
        id: 'V1StGXR8_Z5j',
        url: 'https://example.com/s/V1StGXR8_Z5j',
        deleteToken: 'a'.repeat(24),
        expiresAt: now,
      }).success,
    ).toBe(true);
  });
});

// The engine reads its data without validating it at load time (src/data/index.ts), so the data files are
// checked here instead: a malformed decision map or lexicon fails the build, not a user's analysis.
describe('engine data', () => {
  it('the decision maps and lexicon match their schemas', async () => {
    const { DecisionMapsSchema, LexiconSchema } = await import('../src/data/schemas');
    const maps = (await import('../../data/decision-maps.json', { with: { type: 'json' } }))
      .default;
    const lexicon = (await import('../../data/lexicon.json', { with: { type: 'json' } })).default;
    expect(DecisionMapsSchema.safeParse(maps).success).toBe(true);
    expect(LexiconSchema.safeParse(lexicon).success).toBe(true);
  });

  it('the schemas entry point exposes the same schemas as the main one', async () => {
    const schemas = await import('../src/schemas');
    expect(schemas.AnalysisSchema).toBe(AnalysisSchema);
    expect(schemas.AnalyzeEventSchema).toBe(AnalyzeEventSchema);
  });
});

describe('coaching', () => {
  it('has a tip for every kind of flag, with why it matters and what to ask next time', async () => {
    const { FLAG_TYPES, coaching } = await import('../src');
    for (const flag of FLAG_TYPES) {
      const tip = coaching.tips[flag];
      expect(tip, flag).toBeDefined();
      expect(tip.title.length, flag).toBeGreaterThan(3);
      expect(tip.why.length, flag).toBeGreaterThan(40);
      expect(tip.nextTime.length, flag).toBeGreaterThan(20);
    }
    // No tips for flags that don't exist.
    expect(Object.keys(coaching.tips).sort()).toEqual([...FLAG_TYPES].sort());
  });

  it('covers every risk the engine can raise', async () => {
    const { RiskFlagSchema, FLAG_TYPES } = await import('../src');
    for (const kind of RiskFlagSchema.shape.kind.options) {
      expect(FLAG_TYPES as readonly string[], kind).toContain(kind);
    }
  });
});
