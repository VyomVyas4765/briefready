import { describe, expect, it } from 'vitest';
import {
  AnalysisSchema,
  messageAt,
  mergeScreenshots,
  prepareScreenshotInput,
  prepareVoiceInput,
  rulesPipeline,
  type ScreenshotMessage,
} from '../src';

const bubble = (side: 'left' | 'right', text: string, top = 100): ScreenshotMessage => ({
  side,
  text,
  box: [top, side === 'left' ? 40 : 400, top + 80, side === 'left' ? 600 : 960],
});

describe('voice notes', () => {
  const segments = [
    { startMs: 0, endMs: 6200, text: 'Hi, main ek bakery chalati hoon Indore mein.' },
    {
      startMs: 6200,
      endMs: 13_900,
      text: 'Mujhe ek website chahiye jisme menu ho aur log cake order kar sakein.',
    },
    {
      startMs: 13_900,
      endMs: 19_400,
      text: 'Agle hafte tak ho jaye toh best. Mera number 98765 43210 hai.',
    },
    { startMs: 19_400, endMs: 20_000, text: '   ' },
  ];

  it('makes each spoken part a client message with its moment in the recording', () => {
    const input = prepareVoiceInput(segments, 20_000);
    expect(input.kind).toBe('chat');
    expect(input.media).toEqual({ kind: 'audio', count: 1, durationMs: 20_000 });
    expect(input.messages).toHaveLength(3);
    expect(input.messages![1]).toMatchObject({
      role: 'client',
      at: '0:06',
      startMs: 6200,
      endMs: 13_900,
    });
    // Masked on the device; the original stays in `raw` and the mask map.
    expect(input.masked).not.toContain('98765');
    expect(input.masked).toContain('[PHONE_1]');
    expect(input.raw).toContain('98765 43210');
    for (const message of input.messages!) {
      expect(input.masked.slice(message.span!.start, message.span!.end)).toBe(message.text);
    }
  });

  it('analyses like a chat, and every quote finds its moment', () => {
    const analysis = rulesPipeline(prepareVoiceInput(segments, 20_000), {
      now: new Date(2026, 11, 9),
      id: 'voice',
    });
    expect(AnalysisSchema.safeParse(analysis).success).toBe(true);
    const deadline = analysis.points.find((p) => p.slotId === 'deadline')!;
    expect(messageAt(analysis.input, deadline.quotes[0]!.span)?.startMs).toBe(13_900);
    expect(analysis.questions.find((q) => q.slotId === 'deadline')?.text).toMatch(
      /^“Agle hafte tak” would be the week of 14 December 2026/,
    );
  });
});

describe('screenshots', () => {
  const first = [
    bubble('left', 'Hi! Need a logo for my cafe', 100),
    bubble('right', 'Sure, what style?', 200),
    bubble('left', 'Something modern, like Starbucks', 300),
  ];
  const second = [
    bubble('right', 'Sure, what style?', 50),
    bubble('left', 'Something modern, like Starbucks', 150),
    bubble('left', 'Budget around 5k', 250),
  ];

  it('joins overlapping screenshots, keeping each bubble once', () => {
    const merged = mergeScreenshots([first, second]);
    expect(merged.map((m) => [m.image, m.message.text])).toEqual([
      [0, 'Hi! Need a logo for my cafe'],
      [0, 'Sure, what style?'],
      [0, 'Something modern, like Starbucks'],
      [1, 'Budget around 5k'],
    ]);
    // A bubble that only looks like an earlier one in the middle is not an overlap.
    expect(
      mergeScreenshots([[bubble('left', 'ok')], [bubble('right', 'ok'), bubble('left', 'ok')]]),
    ).toHaveLength(3);
  });

  it('makes left bubbles the client’s (or right ones, if the user says so), with their boxes', () => {
    const input = prepareScreenshotInput([first, second]);
    expect(input.media).toEqual({ kind: 'images', count: 2 });
    expect(input.messages!.map((m) => m.role)).toEqual([
      'client',
      'freelancer',
      'client',
      'client',
    ]);
    expect(input.messages![3]).toMatchObject({ image: 1, box: [250, 40, 330, 600] });
    const flipped = prepareScreenshotInput([first], { clientSide: 'right' });
    expect(flipped.messages!.map((m) => m.role)).toEqual(['freelancer', 'client', 'freelancer']);
  });

  it('analyses like a chat, quoting only the client', () => {
    const analysis = rulesPipeline(prepareScreenshotInput([first, second]), { id: 'shots' });
    const budget = analysis.points.find((p) => p.slotId === 'budget')!;
    const message = messageAt(analysis.input, budget.quotes[0]!.span)!;
    expect(message).toMatchObject({ role: 'client', image: 1 });
    expect(
      analysis.points.every((p) =>
        p.quotes.every((q) => messageAt(analysis.input, q.span)?.role !== 'freelancer'),
      ),
    ).toBe(true);
  });
});
