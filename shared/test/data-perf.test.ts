import { describe, expect, it } from 'vitest';
import { decisionMaps, lexicon, prepareTextInput, rulesPipeline } from '../src';

describe('data files', () => {
  const slotIds = new Set(Object.keys(decisionMaps.slots));

  it('every slot a project type uses exists, and none is both core and extra', () => {
    for (const type of decisionMaps.projectTypes) {
      for (const slot of [...type.core, ...type.extra])
        expect(slotIds, `${type.id} → ${slot}`).toContain(slot);
      expect(type.core.filter((slot) => type.extra.includes(slot))).toEqual([]);
    }
  });

  it('every inclusion item a type lists exists in the lexicon', () => {
    const items = new Set(lexicon.inclusions.map((item) => item.id));
    for (const type of decisionMaps.projectTypes) {
      for (const item of type.inclusions) expect(items, `${type.id} → ${item}`).toContain(item);
    }
  });

  it('lexicon slot references point at real slots', () => {
    for (const word of lexicon.loadedWords)
      if (word.slotHint) expect(slotIds).toContain(word.slotHint);
    for (const slot of Object.values(lexicon.unitSlots)) expect(slotIds).toContain(slot);
    for (const item of lexicon.inclusions)
      for (const slot of item.slotIds) expect(slotIds).toContain(slot);
  });

  it('every lexicon pattern compiles', () => {
    const { patterns } = lexicon;
    const sources = [
      ...Object.entries(patterns).flatMap(([key, value]) =>
        key.endsWith('Note') ? [] : [value].flat(),
      ),
      ...lexicon.inclusions.flatMap((item) => [...item.included, ...item.excluded]),
      ...Object.values(decisionMaps.slots).flatMap((slot) => slot.coverageHints ?? []),
    ];
    for (const source of sources) expect(() => new RegExp(source, 'giu'), source).not.toThrow();
  });

  it('question templates follow the wording rules (one decision, ≤ 20 words, options ≤ 6 words)', () => {
    for (const slot of Object.values(decisionMaps.slots)) {
      expect(slot.question.split(/\s+/).length, slot.id).toBeLessThanOrEqual(20);
      for (const option of slot.options)
        expect(option.split(/\s+/).length, `${slot.id}: ${option}`).toBeLessThanOrEqual(6);
    }
  });
});

describe('performance', () => {
  it('runs the whole rules pipeline on 12,000 characters in under 50 ms once warm', () => {
    const text = (
      'Hi bhaiya, mujhe apni bakery ke liye ek simple website chahiye. Kuch Zomato jaisa jisme menu dikhe aur log ' +
      'online order kar sakein. Photos main bhej dunga. Diwali se pehle ho jaye toh best hai, budget 15k. '
    )
      .repeat(80)
      .slice(0, 12_000);
    const input = prepareTextInput(text);
    rulesPipeline(input);
    const runs = Array.from({ length: 7 }, () => {
      const start = performance.now();
      rulesPipeline(input);
      return performance.now() - start;
    }).sort((a, b) => a - b);
    // The fastest of 7 runs: parallel test files and coverage can slow any single run.
    expect(runs[0]).toBeLessThan(50);
  });
});
