import i18next from 'i18next';
import { useEffect, useReducer } from 'react';
import { initReactI18next } from 'react-i18next';
import en from './en.json';

export type Language = 'en' | 'hi';
export const LANGUAGES: readonly Language[] = ['en', 'hi'];

// English ships with Home; Hindi (both string files) downloads only when someone chooses it.
void i18next.use(initReactI18next).init({
  resources: { en: { translation: en } },
  lng: 'en',
  fallbackLng: 'en',
  supportedLngs: ['en', 'hi'],
  interpolation: { escapeValue: false },
});

let hindi: Promise<void> | undefined;

/** Downloads the Hindi strings (all screens at once) the first time they're needed. */
export function loadHindi(): Promise<void> {
  hindi ??= Promise.all([import('./hi.json'), import('./hi.extra.json')]).then(
    ([core, extra]) => {
      i18next.addResourceBundle('hi', 'translation', core.default, true, true);
      i18next.addResourceBundle('hi', 'translation', extra.default, true, true);
    },
    (error: unknown) => {
      // Offline or a stale release: let the next try download it again.
      hindi = undefined;
      throw error;
    },
  );
  return hindi;
}

/** Switches the interface language, with `<html lang>` (screen readers, fonts, hyphenation) to match. */
export async function setLanguage(language: Language): Promise<void> {
  if (language === 'hi') await loadHindi();
  await i18next.changeLanguage(language);
  document.documentElement.lang = language;
}

/** True once a language's strings are here (Hindi loads on first use: e.g. a Hindi client copy). */
export function useLanguageReady(language: Language | undefined): boolean {
  const [, loaded] = useReducer((n: number) => n + 1, 0);
  const ready = !language || i18next.hasResourceBundle(language, 'translation');
  useEffect(() => {
    if (ready) return;
    let alive = true;
    void loadHindi().then(
      () => alive && loaded(),
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, [ready]);
  return ready;
}

export default i18next;
