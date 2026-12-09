/**
 * Small wording helpers shared by the checklist and the brief: turning a confirmed statement into a short
 * deliverable label, and spotting statements that only float a possibility ("maybe an app later").
 */

/** Words that make a statement a possibility rather than an agreed piece of work. */
const HEDGED = /\b(?:might|maybe|perhaps|possibly|later|someday|eventually|in (?:the )?future)\b/i;
// Lower-case only, so the month ("by May") is not a hedge.
const MAY = /\bmay\b/;

/** True when the statement (or the client's own words for it) only floats a possibility. */
export function isHedged(statement: string, quote?: string): boolean {
  const hedged = (text: string) => HEDGED.test(text) || MAY.test(text);
  return hedged(statement) || (quote !== undefined && hedged(quote));
}

// "The website needs …", "The client wants …", "The app should have …"
const LEAD =
  /^(?:the\s+)?(?:client|customer|website|site|web\s?app|app|application|store|shop|logo|brand|project|platform|system)?\s*(?:also\s+)?(?:(?:might|may|could|would)\s+(?:also\s+)?(?:want|need|like|have)|needs?|wants?|requires?|should (?:have|include|offer|support|show|allow)|must (?:have|include|offer|support|show|allow)|will (?:have|include|need)|has to (?:have|include)|includes?)\s+(?:to have\s+)?/i;
// "Create an app for …", "Include online booking …"
const VERB = /^(?:include|create|build|make|design|develop|add|set up|get)\s+/i;
const ARTICLE = /^(?:an?|the)\s+/i;
const TAIL =
  /\s+(?:features?|functionality|designed|built|created|made|later|in (?:the )?future|someday|eventually)$/i;
const MAYBE = /^(?:maybe|perhaps|possibly)\s+/i;

/**
 * A short label for a deliverable, from a confirmed statement: "The website needs online booking." becomes
 * "Online booking", "A website" becomes "Website". Statements that don't follow these shapes are kept as
 * they are (minus the full stop), so a label never says more than the statement did.
 */
export function deliverableLabel(statement: string): string {
  const trimmed = statement.trim().replace(/[.!\s]+$/, '');
  if (/^pages:/i.test(trimmed)) return trimmed;
  const short = trimmed
    .replace(MAYBE, '')
    .replace(LEAD, '')
    .replace(VERB, '')
    .replace(ARTICLE, '')
    .replace(TAIL, '')
    .trim();
  const label = short.length >= 3 ? short : trimmed.replace(ARTICLE, '');
  return label.charAt(0).toUpperCase() + label.slice(1);
}

const YOU_VERBS: Record<string, string> = {
  has: 'have',
  is: 'are',
  was: 'were',
  does: 'do',
  wants: 'want',
  needs: 'need',
  prefers: 'prefer',
  plans: 'plan',
  expects: 'expect',
  likes: 'like',
  requires: 'require',
  runs: 'run',
  sells: 'sell',
  owns: 'own',
};

/** Statements are written about "the client"; the client version speaks to them ("You will provide photos"). */
export function toClient(text: string): string {
  const out = text
    .replace(/\bthe client's\b/gi, 'your')
    .replace(
      /\bthe client (\w+)/gi,
      (_, verb: string) => `you ${YOU_VERBS[verb.toLowerCase()] ?? verb}`,
    )
    .replace(/\bthe client\b/gi, 'you');
  return out.charAt(0).toUpperCase() + out.slice(1);
}
