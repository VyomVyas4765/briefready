/**
 * Strings for the screens after Home (Review, Brief, sharing, settings, answers, voice notes): loaded with
 * those screens, so they stay out of Home's first download. Each screen that needs them imports this file.
 */
import i18next from 'i18next';
import extra from './en.extra.json';

i18next.addResourceBundle('en', 'translation', extra, true, false);
