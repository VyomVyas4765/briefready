import { Languages } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Language } from '../i18n';
import { cx } from '../lib/cx';
import { useSettings } from '../state/settings';

/** Each language named in itself, so anyone can find their own. */
const NATIVE: Record<Language, string> = { en: 'English', hi: 'हिन्दी' };

/**
 * The header's language switch: one tap to the other language, named in that language. The choice is kept
 * on this device (the same setting as Settings → Preferences).
 */
export function LanguageSwitch({ className }: { className?: string }) {
  const { t } = useTranslation();
  const language = useSettings((s) => s.language);
  const set = useSettings((s) => s.set);
  const other: Language = language === 'hi' ? 'en' : 'hi';
  return (
    <button
      type="button"
      onClick={() => set({ language: other })}
      className={cx(
        'inline-flex min-h-11 items-center gap-1.5 rounded-md px-3 text-control font-medium text-text-muted transition-colors duration-150 hover:bg-text/5 hover:text-text',
        className,
      )}
    >
      <Languages aria-hidden="true" className="size-4" />
      <span className="sr-only">{t('nav.switchTo')} </span>
      <span lang={other}>{NATIVE[other]}</span>
    </button>
  );
}

export { NATIVE as LANGUAGE_NAMES };
