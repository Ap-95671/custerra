'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { hindi } from './hi';

export type Locale = 'en' | 'hi';
const storageKey = 'custerra.language';
const changeEvent = 'custerra-language';
let fallback: Locale = 'en';

function readLocale(): Locale {
  try {
    const stored = localStorage.getItem(storageKey);
    return stored === 'hi' || stored === 'en' ? stored : fallback;
  } catch {
    return fallback;
  }
}

function subscribe(listener: () => void) {
  window.addEventListener(changeEvent, listener);
  window.addEventListener('storage', listener);
  return () => {
    window.removeEventListener(changeEvent, listener);
    window.removeEventListener('storage', listener);
  };
}

export function setLocale(locale: Locale) {
  fallback = locale;
  try { localStorage.setItem(storageKey, locale); } catch { /* Keep the preference for this page. */ }
  window.dispatchEvent(new Event(changeEvent));
}

export function translate(locale: Locale, message: string) {
  return locale === 'hi' && Object.hasOwn(hindi, message) ? hindi[message] : message;
}

export function useLocale() {
  const locale = useSyncExternalStore(subscribe, readLocale, () => 'en' as const);
  useEffect(() => { document.documentElement.lang = locale; }, [locale]);
  return {
    locale,
    setLocale,
    t: (message: string) => translate(locale, message),
    dateTime: (value: string) => new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)),
  };
}
