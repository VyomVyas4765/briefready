/**
 * Hindi covers every English string, in both files (core: Home and the shell; extra: later screens), with the
 * same {{placeholders}}. A string left in English must be listed below as English on purpose.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import i18next from 'i18next';
import { describe, expect, it } from 'vitest';
import { loadHindi, setLanguage } from '../src/i18n';

type Tree = { [key: string]: string | Tree };

// Read from disk: i18next merges later bundles into the objects it was given, so imports can hold more keys.
const read = (name: string) =>
  JSON.parse(readFileSync(resolve(__dirname, '../src/i18n', name), 'utf8')) as Tree;
const [en, enExtra, hi, hiExtra] = ['en.json', 'en.extra.json', 'hi.json', 'hi.extra.json'].map(
  read,
);

function flatten(tree: Tree, prefix = ''): Map<string, string> {
  const out = new Map<string, string>();
  for (const [key, value] of Object.entries(tree)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'string') out.set(path, value);
    else for (const [k, v] of flatten(value, path)) out.set(k, v);
  }
  return out;
}

const placeholders = (text: string) => [...text.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort();

/** Names, formats and examples that read the same in Hindi. */
const SAME_ON_PURPOSE = new Set([
  'app.name',
  'app.titleSuffix',
  'nav.github',
  'footer.credit',
  'highlight.count',
  'settings.profile.namePlaceholder',
  'settings.profile.businessNamePlaceholder',
  'settings.profile.emailPlaceholder',
  'settings.profile.phonePlaceholder',
  'settings.prefs.whatsapp',
  'settings.prefs.markdown',
]);

describe.each([
  ['en.json → hi.json', en!, hi!],
  ['en.extra.json → hi.extra.json', enExtra!, hiExtra!],
])('%s', (_name, english, hindi) => {
  const enKeys = flatten(english);
  const hiKeys = flatten(hindi);

  it('has every key, and no others', () => {
    expect([...enKeys.keys()].filter((k) => !hiKeys.has(k))).toEqual([]);
    expect([...hiKeys.keys()].filter((k) => !enKeys.has(k))).toEqual([]);
  });

  it('keeps the same placeholders', () => {
    const mismatched = [...enKeys]
      .filter(([key]) => hiKeys.has(key))
      .filter(([key, text]) => placeholders(text).join() !== placeholders(hiKeys.get(key)!).join())
      .map(([key]) => key);
    expect(mismatched).toEqual([]);
  });

  it('translates every string (or lists it as English on purpose)', () => {
    const untranslated = [...hiKeys]
      .filter(
        ([key, text]) => !text.trim() || (text === enKeys.get(key) && !SAME_ON_PURPOSE.has(key)),
      )
      .map(([key]) => key);
    expect(untranslated).toEqual([]);
  });
});

describe('switching language', () => {
  it('loads Hindi on demand, sets <html lang> and switches back', async () => {
    await loadHindi();
    expect(i18next.hasResourceBundle('hi', 'translation')).toBe(true);
    await setLanguage('hi');
    expect(document.documentElement.lang).toBe('hi');
    expect(i18next.t('nav.newBrief')).toBe('नया ब्रीफ़');
    // A later-screen string and a plural, from the extra file.
    expect(i18next.t('replies.applied', { count: 3 })).toBe('3 जवाब लागू किए');
    await setLanguage('en');
    expect(document.documentElement.lang).toBe('en');
    expect(i18next.t('nav.newBrief')).toBe('New brief');
  });
});
