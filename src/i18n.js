import en from './locales/en.js';
import tr from './locales/tr.js';
import { readValue, saveValue } from './storage.js';

const locales = { en, tr };
const listeners = [];
const known = (tag) => tag in locales;
export const languages = Object.entries(locales).map(([tag, texts]) => ({ tag, name: texts.languageName }));
export let language = [readValue('language', ''), ...navigator.languages.map((tag) => tag.split('-')[0])].find(known) ?? 'en';

export function t(key, values = {}) {
  const text = locales[language][key] ?? en[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (match, name) => values[name] ?? match);
}

export const formatNumber = (value) => new Intl.NumberFormat(language, { maximumFractionDigits: 0 }).format(value);
export const formatSeconds = (value) => new Intl.NumberFormat(language, { style: 'unit', unit: 'second', maximumFractionDigits: 1, minimumFractionDigits: 1 }).format(value);
export const formatClock = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
export const formatDate = (time) => new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' }).format(time);

export function translatePage() {
  document.documentElement.lang = language;
  document.title = t('title');
  for (const element of document.querySelectorAll('[data-i18n]')) element.textContent = t(element.dataset.i18n);
  for (const element of document.querySelectorAll('[data-i18n-label]')) element.ariaLabel = element.title = t(element.dataset.i18nLabel);
}

// For texts that are written by code.
export const onLanguageChange = (listener) => listeners.push(listener);

export function setLanguage(next) {
  language = next;
  saveValue('language', next);
  translatePage();
  for (const listener of listeners) listener();
}
