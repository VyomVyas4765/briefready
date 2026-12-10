import { describe, expect, it } from 'vitest';
import {
  addChunk,
  askNext,
  callTopics,
  messageAt,
  prepareCallInput,
  rulesPipeline,
  toggleRole,
  type CallLine,
} from '../src';

const chunk = (index: number, ...texts: string[]) => ({
  index,
  startMs: index * 10_000,
  segments: texts.map((text, i) => ({ startMs: i * 4000, endMs: i * 4000 + 3500, text })),
});

describe('live call', () => {
  it('times each chunk’s lines from the start of the call, in order even when chunks arrive late', () => {
    let lines: CallLine[] = [];
    lines = addChunk(lines, chunk(1, 'Budget around 30k hai.', '  '));
    lines = addChunk(lines, chunk(0, 'Hi, I need a website for my salon.', 'With online booking.'));
    expect(lines.map((l) => [l.startMs, l.text])).toEqual([
      [0, 'Hi, I need a website for my salon.'],
      [4000, 'With online booking.'],
      [10_000, 'Budget around 30k hai.'],
    ]);
    // A chunk sent again replaces its earlier lines instead of repeating them.
    expect(addChunk(lines, chunk(1, 'Budget around 30k hai.'))).toHaveLength(3);
  });

  it('lets a line be marked as yours, and builds a masked chat with each line’s moment', () => {
    let lines = addChunk(
      [],
      chunk(0, 'I need a website for my salon.', 'Sure, what pages?', 'Call me on 98765 43210.'),
    );
    lines = toggleRole(lines, lines[1]!.id);
    const input = prepareCallInput(lines, 12_000);
    expect(input.messages!.map((m) => m.role)).toEqual(['client', 'freelancer', 'client']);
    expect(input.messages![2]).toMatchObject({ at: '0:08', startMs: 8000 });
    expect(input.masked).toContain('[PHONE_1]');
    expect(input.masked).not.toContain('98765');
    expect(input.media).toEqual({ kind: 'audio', count: 1, durationMs: 12_000 });
  });

  it('ticks topics off as the call covers them, in a fixed order, and says what to ask next', () => {
    const early = rulesPipeline(
      prepareCallInput(addChunk([], chunk(0, 'I need a website for my salon.')), 5000),
      { id: 'call' },
    );
    const before = callTopics(early);
    expect(before.find((t) => t.slotId === 'budget')?.state).toBe('open');
    expect(askNext(early)?.rank).toBe(1);

    const later = rulesPipeline(
      prepareCallInput(
        addChunk(
          addChunk([], chunk(0, 'I need a website for my salon.')),
          chunk(1, 'Budget is 30k. Need it by 15 January.'),
        ),
        20_000,
      ),
      { id: 'call' },
    );
    const after = callTopics(later);
    expect(after.map((t) => t.slotId)).toEqual(before.map((t) => t.slotId));
    expect(after.find((t) => t.slotId === 'budget')?.state).toBe('covered');
    expect(after.find((t) => t.slotId === 'deadline')?.state).toBe('covered');
    // Quotes find their moment in the call.
    const budget = later.points.find((p) => p.slotId === 'budget')!;
    expect(messageAt(later.input, budget.quotes[0]!.span)?.startMs).toBe(10_000);
  });
});
