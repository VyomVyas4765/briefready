/**
 * Relative deadlines ("next Friday", "kal tak", "in 2 weeks", "end of the month", "by March") read as a date,
 * counted from when the request was made. BriefReady never decides the date: the question puts it to the
 * client ("Next Friday is Friday, 18 December 2026. Is that when you need it live?") and only their answer
 * confirms it. Explicit dates ("15 Jan") are left as written; festivals are in `festivals.ts`.
 */

export interface RelativeDate {
  /** The client's words, e.g. "next Friday". */
  phrase: string;
  date: Date;
  /** How exact the reading is: a day, the week starting on `date`, or the month `date` is in. */
  precision: 'day' | 'week' | 'month';
}

const WEEKDAYS: [RegExp, number][] = [
  [/^(?:sunday|sun|ravivar|itwar)$/i, 0],
  [/^(?:monday|mon|somvar)$/i, 1],
  [/^(?:tuesday|tue|tues|mangalvar)$/i, 2],
  [/^(?:wednesday|wed|budhvar)$/i, 3],
  [/^(?:thursday|thu|thurs|guruvar|brihaspativar)$/i, 4],
  [/^(?:friday|fri|shukravar)$/i, 5],
  [/^(?:saturday|sat|shanivar)$/i, 6],
];
const WEEKDAY =
  'sunday|monday|tuesday|wednesday|thursday|friday|saturday|ravivar|itwar|somvar|mangalvar|budhvar|guruvar|brihaspativar|shukravar|shanivar';

const MONTHS = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
];
const MONTH =
  'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';

const COUNT: Record<string, number> = {
  a: 1,
  an: 1,
  one: 1,
  ek: 1,
  two: 2,
  do: 2,
  three: 3,
  teen: 3,
  four: 4,
  char: 4,
  chaar: 4,
  five: 5,
  paanch: 5,
  six: 6,
  chhe: 6,
};

const day = (from: Date, add: number) =>
  new Date(from.getFullYear(), from.getMonth(), from.getDate() + add);
const lastOfMonth = (year: number, month: number) => new Date(year, month + 1, 0);

/** Whole words in any script ("kal" is not "kalakar"). */
const words = (pattern: string) =>
  new RegExp(`(?<![\\p{L}\\p{N}])(?:${pattern})(?![\\p{L}])`, 'iu');

interface Rule {
  pattern: RegExp;
  read: (match: RegExpExecArray, from: Date) => Omit<RelativeDate, 'phrase'> | undefined;
}

const RULES: Rule[] = [
  {
    pattern: words('day after tomorrow|parso|parson'),
    read: (_m, from) => ({ date: day(from, 2), precision: 'day' }),
  },
  {
    // "kal tak" / "kal se pehle": a deadline "kal" is tomorrow.
    pattern: words(
      'tomorrow|kal\\s+(?:tak|se pehle)|kal(?=\\s+(?:subah|shaam|evening|morning|by))',
    ),
    read: (_m, from) => ({ date: day(from, 1), precision: 'day' }),
  },
  {
    pattern: words(
      'end of (?:the |this )?month|month[- ]end|(?:is )?mahine ke (?:end|aakhir|akhir)',
    ),
    read: (_m, from) => ({
      date: lastOfMonth(from.getFullYear(), from.getMonth()),
      precision: 'day',
    }),
  },
  {
    pattern: words('end of next month|agle mahine ke (?:end|aakhir|akhir)'),
    read: (_m, from) => ({
      date: lastOfMonth(from.getFullYear(), from.getMonth() + 1),
      precision: 'day',
    }),
  },
  {
    pattern: words('next month|agle mahine'),
    read: (_m, from) => ({
      date: new Date(from.getFullYear(), from.getMonth() + 1, 1),
      precision: 'month',
    }),
  },
  {
    pattern: words(`(?:next|agle|agla)\\s+(${WEEKDAY}|fri|mon|tue|wed|thu|sat|sun)`),
    // The day in the coming week (Monday to Sunday) after this one.
    read: (m, from) => {
      const target = weekdayOf(m[1]!);
      if (target === undefined) return undefined;
      const mondayNext = day(from, (8 - from.getDay()) % 7 || 7);
      return { date: day(mondayNext, (target + 6) % 7), precision: 'day' };
    },
  },
  {
    pattern: words('next week|agle (?:hafte|week)|agla (?:hafta|week)'),
    read: (_m, from) => ({ date: day(from, (8 - from.getDay()) % 7 || 7), precision: 'week' }),
  },
  {
    pattern: words(
      '(?:in|within)\\s+(\\d{1,2}|a|an|one|two|three|four|five|six)\\s+(days?|weeks?|months?)|(\\d{1,2}|ek|do|teen|char|chaar|paanch|chhe)\\s+(din|hafte|hafton|mahine|mahino)\\s+(?:mein|me|main)',
    ),
    read: (m, from) => {
      const count = Number(m[1] ?? m[3]) || COUNT[(m[1] ?? m[3])!.toLowerCase()];
      const unit = (m[2] ?? m[4])!.toLowerCase();
      if (!count) return undefined;
      if (/^(?:day|din)/.test(unit)) return { date: day(from, count), precision: 'day' };
      if (/^(?:week|haft)/.test(unit)) return { date: day(from, count * 7), precision: 'day' };
      return {
        date: new Date(from.getFullYear(), from.getMonth() + count, from.getDate()),
        precision: 'day',
      };
    },
  },
  {
    pattern: words(`end of (${MONTH})`),
    read: (m, from) => {
      const month = monthOf(m[1]!);
      const year = from.getMonth() > month ? from.getFullYear() + 1 : from.getFullYear();
      return { date: lastOfMonth(year, month), precision: 'day' };
    },
  },
  {
    // "by March", "before March", "March tak": the next March (this one, if it's March now).
    pattern: words(
      `(?:by|before|in|till|until)\\s+(${MONTH})(?!\\s*\\d)|(${MONTH})\\s+(?:tak|se pehle)`,
    ),
    read: (m, from) => {
      const month = monthOf((m[1] ?? m[2])!);
      const year = from.getMonth() > month ? from.getFullYear() + 1 : from.getFullYear();
      return { date: new Date(year, month, 1), precision: 'month' };
    },
  },
  {
    // "by Friday", "Friday tak", "this Friday": the next one after today.
    pattern: words(
      `(?:by|before|on|this|coming|till|until)\\s+(${WEEKDAY}|fri|mon|tue|wed|thu|sat|sun)|(${WEEKDAY})\\s+(?:tak|se pehle|ko)`,
    ),
    read: (m, from) => {
      const target = weekdayOf((m[1] ?? m[2])!);
      if (target === undefined) return undefined;
      return { date: day(from, (target - from.getDay() + 7) % 7 || 7), precision: 'day' };
    },
  },
];

function weekdayOf(word: string): number | undefined {
  return WEEKDAYS.find(([pattern]) => pattern.test(word))?.[1];
}

function monthOf(word: string): number {
  const lower = word.toLowerCase();
  return MONTHS.findIndex((name) => name.startsWith(lower.slice(0, 3)));
}

/** The first relative deadline in `text`, read from `asOf` (when the request was made). */
export function resolveRelativeDate(text: string, asOf: Date): RelativeDate | undefined {
  const from = new Date(asOf.getFullYear(), asOf.getMonth(), asOf.getDate());
  let best: (RelativeDate & { index: number }) | undefined;
  for (const rule of RULES) {
    const match = rule.pattern.exec(text);
    if (!match) continue;
    const read = rule.read(match, from);
    if (!read) continue;
    // The earliest phrase in the text wins; at the same place, the more specific rule (listed first).
    if (!best || match.index < best.index) {
      // Hinglish closes the phrase after it ("agle hafte tak"): quote it whole.
      const tail = /^\s+(?:tak|se pehle)(?![\p{L}])/iu.exec(
        text.slice(match.index + match[0].length),
      );
      const phrase = (match[0] + (tail?.[0] ?? '')).trim().replace(/\s+/g, ' ');
      best = { ...read, phrase, index: match.index };
    }
  }
  if (!best) return undefined;
  const { index: _index, ...date } = best;
  return date;
}

const FORMAT = {
  day: { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' },
  month: { month: 'long', year: 'numeric' },
} as const;

/** "Friday, 18 December 2026", "the week of 14 December 2026", "March 2027". */
export function describeRelativeDate(date: RelativeDate): string {
  if (date.precision === 'month') {
    return new Intl.DateTimeFormat('en-IN', FORMAT.month).format(date.date);
  }
  const text = new Intl.DateTimeFormat('en-IN', FORMAT.day).format(date.date);
  return date.precision === 'week' ? `the week of ${text.replace(/^\w+, /, '')}` : text;
}
