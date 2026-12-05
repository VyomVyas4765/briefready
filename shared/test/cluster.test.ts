import { describe, expect, it } from 'vitest';
import {
  applyAmbiguities,
  buildAmbiguity,
  clusterIndices,
  compileLexicon,
  entropy,
  lexicalSimilarity,
  prepareTextInput,
  rulesPipeline,
} from '../src/index';

/** A similarity function from a list of group labels: same label = 0.95, different = 0.2. */
const groups = (labels: string[]) => (i: number, j: number) =>
  labels[i] === labels[j] ? 0.95 : 0.2;

describe('clusterIndices (average-link)', () => {
  it('merges only pairs at or above tau', () => {
    expect(clusterIndices(4, groups(['a', 'a', 'b', 'c']), 0.85)).toEqual([[0, 1], [2], [3]]);
    expect(clusterIndices(4, groups(['a', 'a', 'a', 'a']), 0.85)).toHaveLength(1);
    expect(clusterIndices(4, groups(['a', 'b', 'c', 'd']), 0.85)).toHaveLength(4);
  });
  it('uses the average, not the best pair', () => {
    // 0–1 close, 2 close to 1 but far from 0: average(0.9, 0.5) = 0.7 < tau, so 2 stays apart.
    const matrix = [
      [1, 0.9, 0.5],
      [0.9, 1, 0.9],
      [0.5, 0.9, 1],
    ];
    expect(clusterIndices(3, (i, j) => matrix[i]![j]!, 0.85)).toEqual([[0, 1], [2]]);
  });
});

describe('entropy', () => {
  it.each([
    [[3, 1], 0.41],
    [[2, 2], 0.5],
    [[2, 1, 1], 0.75],
    [[1, 1, 1, 1], 1],
    [[4], 0],
  ])('cluster sizes %j → normalised entropy %d', (sizes, expected) => {
    expect(entropy(sizes).normalized).toBeCloseTo(expected, 2);
  });
});

describe('buildAmbiguity', () => {
  const readers = [
    'Clean, minimal design with lots of white space',
    'Built with the latest web technology',
    'Looks good and works well on phones',
    'Minimal, clean visual style',
  ];
  it('turns the spec example into 3 readings, high severity', () => {
    const ambiguity = buildAmbiguity({
      phrase: 'modern',
      interpretations: readers,
      similarity: groups(['look', 'tech', 'phones', 'look']),
      method: 'embedding',
    });
    expect(ambiguity.clusters).toBe(3);
    expect(ambiguity.readings.map((r) => r.count)).toEqual([2, 1, 1]);
    expect(ambiguity.normalizedEntropy).toBeCloseTo(0.75, 2);
    expect(ambiguity.severity).toBe('high');
    expect(ambiguity.readings[1]?.text).toBe('Built with the latest web technology');
  });
  it('reports agreement as severity none', () => {
    const ambiguity = buildAmbiguity({
      phrase: 'website',
      interpretations: ['A website', 'A website', 'A website', 'A website'],
      similarity: () => 1,
      method: 'embedding',
    });
    expect(ambiguity.severity).toBe('none');
    expect(ambiguity.readings).toEqual([{ text: 'A website', count: 4 }]);
  });
  it('falls back to lexical similarity', () => {
    const stop = compileLexicon().stopwords;
    expect(lexicalSimilarity('Clean minimal design', 'Minimal clean design', stop)).toBe(1);
    expect(lexicalSimilarity('Clean minimal design', 'Latest technology', stop)).toBe(0);
    const ambiguity = buildAmbiguity({
      phrase: 'quickly',
      interpretations: ['Within two weeks', 'In two weeks', 'Within a month'],
      similarity: (i, j) =>
        lexicalSimilarity(
          ['Within two weeks', 'In two weeks', 'Within a month'][i]!,
          ['Within two weeks', 'In two weeks', 'Within a month'][j]!,
          stop,
        ),
      method: 'lexical',
    });
    expect(ambiguity.clusters).toBe(2);
    expect(ambiguity.severity).toBe('medium');
  });
});

describe('applyAmbiguities (Gap Simulator effects)', () => {
  const text = 'Build a modern website quickly';
  const lex = compileLexicon();
  const base = rulesPipeline(prepareTextInput(text));
  const modern = base.points.find((p) => p.quotes[0]?.text === 'modern')!;
  const phrase = {
    id: 'p1',
    phrase: 'modern',
    span: modern.quotes[0]!.span,
    context: text,
    slotId: 'visual_style',
  };

  it('confirms the phrase and records it as agreed when all readers agree', () => {
    const agreed = buildAmbiguity({
      phrase: 'modern',
      interpretations: ['Clean look', 'Clean look'],
      similarity: () => 1,
      method: 'embedding',
    });
    const { points, agreedPhrases } = applyAmbiguities({
      text,
      points: base.points,
      results: [{ phrase, ambiguity: agreed }],
      lex,
    });
    expect(points.find((p) => p.id === modern.id)?.status).toBe('confirmed');
    expect(agreedPhrases).toEqual([{ phrase: 'modern', reading: 'Clean look' }]);
  });

  it('keeps the phrase unclear with its readings when readers disagree', () => {
    const split = buildAmbiguity({
      phrase: 'modern',
      interpretations: ['Clean look', 'Latest tech', 'Works on phones', 'Clean look'],
      similarity: (i, j) => (i === j || (i === 0 && j === 3) || (i === 3 && j === 0) ? 1 : 0),
      method: 'embedding',
    });
    const { points } = applyAmbiguities({
      text,
      points: base.points,
      results: [{ phrase, ambiguity: split }],
      lex,
    });
    const point = points.find((p) => p.id === modern.id)!;
    expect(point.status).toBe('unclear');
    expect(point.ambiguity?.readings.map((r) => r.count)).toEqual([2, 1, 1]);
  });

  it('creates an unclear point for a disputed phrase no point covers', () => {
    const other = {
      id: 'p2',
      phrase: 'website',
      span: { start: 15, end: 22 },
      context: text,
      slotId: 'pages',
    };
    const split = buildAmbiguity({
      phrase: 'website',
      interpretations: ['A', 'B'],
      similarity: (i, j) => (i === j ? 1 : 0),
      method: 'lexical',
    });
    const { points } = applyAmbiguities({
      text,
      points: base.points,
      results: [{ phrase: other, ambiguity: split }],
      lex,
    });
    expect(points).toHaveLength(base.points.length + 1);
    expect(points.at(-1)).toMatchObject({
      status: 'unclear',
      slotId: 'pages',
      quotes: [{ text: 'website' }],
    });
  });
});
