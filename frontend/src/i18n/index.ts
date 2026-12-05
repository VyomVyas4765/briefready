import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './en.json';

// English only in Round 2; every UI string still goes through i18next.
void i18next.use(initReactI18next).init({
  resources: { en: { translation: en } },
  lng: 'en',
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
});

export default i18next;
