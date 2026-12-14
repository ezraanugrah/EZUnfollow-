import type { Lang } from '../types';

export const DAY_MS = 24 * 60 * 60 * 1000;

/** Instagram diluncurkan Oktober 2010; tanggal sebelum itu dianggap tidak valid. */
const MIN_VALID_MS = Date.UTC(2010, 0, 1);

/**
 * Mengubah timestamp ekspor (detik atau milidetik) menjadi milidetik.
 * Mengembalikan `null` untuk nilai yang tidak masuk akal — tidak pernah menebak.
 */
export function toMillis(value: unknown, now: number = Date.now()): number | null {
  let numeric: number;
  if (typeof value === 'number') numeric = value;
  else if (typeof value === 'string' && /^\d{9,13}$/.test(value.trim())) numeric = Number(value.trim());
  else return null;

  if (!Number.isFinite(numeric) || numeric <= 0) return null;
  const ms = numeric < 1e11 ? Math.round(numeric * 1000) : Math.round(numeric);
  if (ms < MIN_VALID_MS || ms > now + 2 * DAY_MS) return null;
  return ms;
}

const MONTHS: Record<string, number> = {
  jan: 0,
  januari: 0,
  january: 0,
  feb: 1,
  februari: 1,
  february: 1,
  mar: 2,
  maret: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  mei: 4,
  jun: 5,
  juni: 5,
  june: 5,
  jul: 6,
  juli: 6,
  july: 6,
  aug: 7,
  agu: 7,
  agt: 7,
  agustus: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  okt: 9,
  oktober: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  des: 11,
  desember: 11,
  december: 11,
};

const TIME_PART = '(?:,?\\s+(?:pukul\\s+)?(\\d{1,2})[:.](\\d{2})(?:[:.](\\d{2}))?\\s*([ap])?\\.?m?\\.?)?';
const MONTH_FIRST = new RegExp(`^([a-z]{3,9})\\.?\\s+(\\d{1,2}),?\\s+(\\d{4})${TIME_PART}$`, 'i');
const DAY_FIRST = new RegExp(`^(\\d{1,2})\\s+([a-z]{3,9})\\.?,?\\s+(\\d{4})${TIME_PART}$`, 'i');

/**
 * Mengurai tanggal pada ekspor HTML, mis. `Jan 05, 2024 3:14 pm`
 * atau `5 Jan 2024 15.14`. Mengembalikan `null` bila tidak dikenali.
 */
export function parseExportDate(text: string | null | undefined, now: number = Date.now()): number | null {
  if (!text) return null;
  const value = text.replace(/\s+/g, ' ').trim();
  if (!value || value.length > 60) return null;

  let monthName: string | undefined;
  let day: string | undefined;
  let year: string | undefined;
  let rest: Array<string | undefined>;

  const monthFirst = MONTH_FIRST.exec(value);
  if (monthFirst) {
    [, monthName, day, year, ...rest] = monthFirst;
  } else {
    const dayFirst = DAY_FIRST.exec(value);
    if (!dayFirst) return null;
    [, day, monthName, year, ...rest] = dayFirst;
  }
  if (!monthName || !day || !year) return null;

  const month = MONTHS[monthName.toLowerCase()];
  if (month === undefined) return null;

  const [hourText, minuteText, secondText, meridiem] = rest;
  let hour = hourText ? Number(hourText) : 0;
  const minute = minuteText ? Number(minuteText) : 0;
  const second = secondText ? Number(secondText) : 0;
  if (meridiem) {
    const pm = meridiem.toLowerCase() === 'p';
    if (hour === 12) hour = pm ? 12 : 0;
    else if (pm) hour += 12;
  }
  const dayNumber = Number(day);
  if (dayNumber < 1 || dayNumber > 31 || hour > 23 || minute > 59 || second > 59) return null;

  const date = new Date(Number(year), month, dayNumber, hour, minute, second);
  if (date.getMonth() !== month || date.getDate() !== dayNumber) return null;
  const ms = date.getTime();
  if (Number.isNaN(ms) || ms < MIN_VALID_MS || ms > now + 2 * DAY_MS) return null;
  return ms;
}

function localeOf(lang: Lang): string {
  return lang === 'id' ? 'id-ID' : 'en-US';
}

export function formatDate(ms: number | null | undefined, lang: Lang): string {
  if (ms === null || ms === undefined) return '—';
  return new Intl.DateTimeFormat(localeOf(lang), { day: 'numeric', month: 'short', year: 'numeric' }).format(ms);
}

export function formatDateTime(ms: number | null | undefined, lang: Lang): string {
  if (ms === null || ms === undefined) return '—';
  return new Intl.DateTimeFormat(localeOf(lang), {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(ms);
}

export function formatShortDate(ms: number, lang: Lang): string {
  return new Intl.DateTimeFormat(localeOf(lang), { day: 'numeric', month: 'short' }).format(ms);
}

export function formatNumber(value: number, lang: Lang): string {
  return new Intl.NumberFormat(localeOf(lang)).format(value);
}

/** Angka bertanda untuk selisih: `+12`, `−3`, `0`. */
export function formatDelta(value: number, lang: Lang): string {
  if (value === 0) return '0';
  const formatted = formatNumber(Math.abs(value), lang);
  return value > 0 ? `+${formatted}` : `−${formatted}`;
}

/** Cap waktu untuk nama file unduhan, mis. `2026-12-11`. */
export function fileStamp(ms: number = Date.now()): string {
  const date = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
