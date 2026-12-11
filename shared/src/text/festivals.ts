/**
 * Dates of festivals clients use as deadlines ("before Navratri"), so the question can name the date instead
 * of asking "by when?" again. Only dates that published calendars agree on are listed (lunar festivals can
 * differ by a day between regional calendars); festivals without a reliable date keep the general question.
 * "Navratri" means Sharad Navratri, the autumn one most people mean. Extend the table each year.
 */
const FESTIVALS: { names: string[]; label: string; dates: string[] }[] = [
  { names: ['navratri', 'नवरात्रि'], label: 'Navratri', dates: ['2027-09-30', '2028-09-19'] },
  {
    names: ['dussehra', 'dasara', 'दशहरा'],
    label: 'Dussehra',
    dates: ['2027-10-09', '2028-09-27'],
  },
  {
    names: ['diwali', 'deepavali', 'दिवाली', 'दीपावली'],
    label: 'Diwali',
    dates: ['2027-10-29', '2028-10-17'],
  },
  { names: ['holi', 'होली'], label: 'Holi', dates: ['2027-03-22', '2028-03-11'] },
  { names: ['karva chauth'], label: 'Karva Chauth', dates: ['2027-10-18'] },
  { names: ['bhai dooj'], label: 'Bhai Dooj', dates: ['2027-10-31'] },
  {
    names: ['raksha bandhan', 'rakhi', 'रक्षाबंधन', 'रक्षा बंधन'],
    label: 'Raksha Bandhan',
    dates: ['2027-08-17'],
  },
  { names: ['janmashtami'], label: 'Janmashtami', dates: ['2027-08-25'] },
  // Fixed dates: every year.
  { names: ['christmas', 'क्रिसमस'], label: 'Christmas', dates: ['*-12-25'] },
  { names: ['new year', 'नया साल'], label: 'New Year', dates: ['*-01-01'] },
  { names: ['republic day'], label: 'Republic Day', dates: ['*-01-26'] },
  { names: ['independence day'], label: 'Independence Day', dates: ['*-08-15'] },
];

/** Every festival's name as the questions write it (translations must cover each). */
export const FESTIVAL_LABELS: readonly string[] = FESTIVALS.map((festival) => festival.label);

export interface FestivalDate {
  label: string;
  date: Date;
}

/**
 * The next date of a festival named in the text, on or after `asOf` (when the request was made). Undefined
 * when no listed festival is named or its next date isn't known.
 */
export function nextFestival(text: string, asOf: Date): FestivalDate | undefined {
  // Whole words only ("holi" is not "holiday"); letters in any script count as word characters.
  const named = (name: string) =>
    new RegExp(`(?<!\\p{L})${name.replace(/ /g, '\\s+')}(?!\\p{L})`, 'iu').test(text);
  const day = (iso: string) => new Date(`${iso}T00:00:00`);
  const from = new Date(asOf.getFullYear(), asOf.getMonth(), asOf.getDate());
  for (const festival of FESTIVALS) {
    if (!festival.names.some(named)) continue;
    const candidates = festival.dates.flatMap((iso) =>
      iso.startsWith('*')
        ? [from.getFullYear(), from.getFullYear() + 1].map((year) => day(`${year}${iso.slice(1)}`))
        : [day(iso)],
    );
    const next = candidates.filter((date) => date >= from).sort((a, b) => +a - +b)[0];
    return next ? { label: festival.label, date: next } : undefined;
  }
  return undefined;
}

/** "30 September 2027". */
export function formatDay(date: Date): string {
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}
