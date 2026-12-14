/* eslint-disable react-refresh/only-export-components */
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { formatDate, formatDateTime, formatDelta, formatNumber } from '../lib/dates';
import type { Lang } from '../types';
import { en } from './en';
import { type Dictionary, id } from './id';

export const LANG_STORAGE_KEY = 'ezunfollow.lang';

export const DICTIONARIES: Record<Lang, Dictionary> = { id, en };

type Vars = Record<string, string | number>;

/** Mengganti `{nama}` pada templat dengan nilai yang diberikan. */
export function interpolate(template: string, vars: Vars): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => (key in vars ? String(vars[key]) : match));
}

/** Memilih bentuk tunggal/jamak dari templat `satu|banyak`. Tanpa `|`, templat dipakai apa adanya. */
export function pluralForm(template: string, count: number): string {
  const forms = template.split('|');
  if (forms.length === 1) return template;
  return (count === 1 ? forms[0] : forms[forms.length - 1]) ?? template;
}

export interface I18n {
  lang: Lang;
  setLang: (lang: Lang) => void;
  /** Kamus bahasa aktif. */
  t: Dictionary;
  /** Interpolasi: `f('Halo {nama}', { nama: 'A' })`. */
  f: (template: string, vars: Vars) => string;
  /** Jamak + interpolasi; `{count}` otomatis terisi angka terformat. */
  p: (template: string, count: number, vars?: Vars) => string;
  num: (value: number) => string;
  delta: (value: number) => string;
  date: (ms: number | null | undefined) => string;
  dateTime: (ms: number | null | undefined) => string;
}

function readStoredLang(): Lang {
  try {
    const stored = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (stored === 'id' || stored === 'en') return stored;
  } catch {
    // localStorage diblokir — pakai bawaan.
  }
  return 'id';
}

const I18nContext = createContext<I18n | null>(null);

export function I18nProvider({ children, initialLang }: { children: ReactNode; initialLang?: Lang }) {
  const [lang, setLangState] = useState<Lang>(() => initialLang ?? readStoredLang());

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, next);
    } catch {
      // Preferensi tidak tersimpan; bahasa tetap berganti untuk sesi ini.
    }
  }, []);

  const value = useMemo<I18n>(
    () => ({
      lang,
      setLang,
      t: DICTIONARIES[lang],
      f: interpolate,
      p: (template, count, vars) =>
        interpolate(pluralForm(template, count), { count: formatNumber(count, lang), ...vars }),
      num: (number) => formatNumber(number, lang),
      delta: (number) => formatDelta(number, lang),
      date: (ms) => formatDate(ms, lang),
      dateTime: (ms) => formatDateTime(ms, lang),
    }),
    [lang, setLang],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18n {
  const value = useContext(I18nContext);
  if (!value) throw new Error('useI18n harus dipakai di dalam I18nProvider');
  return value;
}
