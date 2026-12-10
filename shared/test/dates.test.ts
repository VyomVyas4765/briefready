import { describe, expect, it } from 'vitest';
import {
  applyReplies,
  deriveAll,
  prepareTextInput,
  rulesPipeline,
  type Analysis,
  type Reply,
} from '../src';
import { describeRelativeDate, resolveRelativeDate } from '../src/text/relativeDates';

// Wednesday, 9 December 2026.
const asOf = new Date(2026, 11, 9, 15, 30);
const read = (text: string) => {
  const date = resolveRelativeDate(text, asOf);
  return date && { phrase: date.phrase, when: describeRelativeDate(date) };
};

describe('relative dates', () => {
  it('reads days, weeks and months from when the request was made', () => {
    expect(read('Need it by tomorrow')).toEqual({
      phrase: 'tomorrow',
      when: 'Thursday, 10 December 2026',
    });
    expect(read('kal tak ho jaye toh best')).toEqual({
      phrase: 'kal tak',
      when: 'Thursday, 10 December 2026',
    });
    expect(read('parso tak')?.when).toBe('Friday, 11 December 2026');
    expect(read('by Friday')?.when).toBe('Friday, 11 December 2026');
    expect(read('by next Friday')?.when).toBe('Friday, 18 December 2026');
    expect(read('agle shukravar tak')?.when).toBe('Friday, 18 December 2026');
    expect(read('in 2 weeks')?.when).toBe('Wednesday, 23 December 2026');
    expect(read('do hafte mein chahiye')?.when).toBe('Wednesday, 23 December 2026');
    expect(read('within a month')?.when).toBe('Saturday, 9 January 2027');
    expect(read('next week please')?.when).toBe('the week of 14 December 2026');
    expect(read('agle hafte tak')?.when).toBe('the week of 14 December 2026');
    expect(read('by end of the month')?.when).toBe('Thursday, 31 December 2026');
    expect(read('mahine ke end tak')?.when).toBe('Thursday, 31 December 2026');
    expect(read('next month')?.when).toBe('January 2027');
    expect(read('Can you finish by March?')).toEqual({ phrase: 'by March', when: 'March 2027' });
    expect(read('by December')?.when).toBe('December 2026');
    expect(read('end of Feb')?.when).toBe('Sunday, 28 February 2027');
  });

  it('leaves explicit dates, durations of service and ordinary words alone', () => {
    expect(read('Need it by 15 Jan')).toBeUndefined();
    expect(read('by March 15')).toBeUndefined();
    expect(read('kal maine message kiya tha')).toBeUndefined();
    expect(read('a wedding photographer')).toBeUndefined();
    expect(read('we may need it')).toBeUndefined();
    expect(read('menu and orders')).toBeUndefined();
  });

  it('takes the first relative phrase in the text', () => {
    expect(read('next week ideally, latest by end of the month')?.phrase).toBe('next week');
  });
});

describe('relative deadlines in the brief', () => {
  const brief = (text: string) => rulesPipeline(prepareTextInput(text), { now: asOf, id: 'dates' });

  it('asks the client to confirm the date a relative deadline reads as', () => {
    const analysis = brief('Need a website for my salon by next Friday. Budget 20k.');
    expect(analysis.points.find((p) => p.slotId === 'deadline')).toMatchObject({
      status: 'unclear',
      statement: 'Deadline: next Friday',
    });
    expect(analysis.questions.find((q) => q.slotId === 'deadline')).toMatchObject({
      text: '“Next Friday” would be Friday, 18 December 2026. Is that when you need it live?',
      options: ['Yes, by then', 'Around then is fine', 'A different date'],
    });
    const hinglish = brief('Salon ki website chahiye, agle hafte tak ho jaye');
    expect(hinglish.questions.find((q) => q.slotId === 'deadline')?.text).toBe(
      '“Agle hafte tak” would be the week of 14 December 2026. Is that when you need it live?',
    );
  });

  it('confirms the date only when the client says so', () => {
    const analysis = brief('Need a website for my salon by next Friday.');
    const question = analysis.questions.find((q) => q.slotId === 'deadline')!;
    const answer = (choice: number): Reply => ({
      id: `r-${choice}`,
      questionId: question.id,
      question: question.text,
      text: question.options[choice]!,
      choice,
      at: '2026-12-10T10:00:00.000Z',
    });
    const deadline = (a: Analysis) => a.points.find((p) => p.slotId === 'deadline')!;
    expect(deadline(applyReplies(analysis, [answer(0)]).analysis)).toMatchObject({
      status: 'confirmed',
      statement: 'Live by Friday, 18 December 2026 (“next Friday”)',
    });
    expect(deadline(applyReplies(analysis, [answer(1)]).analysis).statement).toBe(
      'Live around Friday, 18 December 2026 (“next Friday”)',
    );
    const different = applyReplies(analysis, [answer(2)]).analysis;
    expect(deadline(different).status).toBe('unclear');
    expect(different.questions.some((q) => q.id === question.id)).toBe(true);
    // Once confirmed, re-deriving never makes it unclear again.
    const confirmed = applyReplies(analysis, [answer(0)]).analysis;
    expect(confirmed.questions.some((q) => q.slotId === 'deadline')).toBe(false);
  });

  it('keeps a deadline the user marked confirmed', () => {
    const analysis = brief('Need a website by next Friday.');
    const point = analysis.points.find((p) => p.slotId === 'deadline')!;
    expect(point.status).toBe('unclear');
    const marked = deriveAll({
      ...analysis,
      points: analysis.points.map((p) =>
        p.id === point.id ? { ...p, status: 'confirmed', edited: true } : p,
      ),
    });
    expect(marked.points.find((p) => p.id === point.id)?.status).toBe('confirmed');
  });
});
