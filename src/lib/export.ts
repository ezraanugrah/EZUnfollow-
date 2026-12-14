import { fileStamp } from './dates';
import { profileUrl } from './username';

/** Karakter pembuka yang membuat spreadsheet menafsirkan sel sebagai formula. */
const FORMULA_TRIGGER = /^[=+\-@\t\r]/;

/**
 * Menyiapkan satu sel CSV: menetralkan formula (CSV injection) dengan awalan
 * apostrof, lalu selalu mengutip sel dan menggandakan tanda kutip.
 */
export function csvCell(value: unknown): string {
  let text: string;
  if (value === null || value === undefined) text = '';
  else if (typeof value === 'boolean') text = value ? 'yes' : 'no';
  else text = String(value);

  if (FORMULA_TRIGGER.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

/** CSV dengan BOM UTF-8 dan akhir baris CRLF agar terbuka rapi di Excel. */
export function toCsv(headers: readonly string[], rows: ReadonlyArray<readonly unknown[]>): string {
  const lines = [headers.map(csvCell).join(',')];
  for (const row of rows) lines.push(row.map(csvCell).join(','));
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

export interface AccountExportRow {
  username: string;
  /** Tanggal relasi dari ekspor (ms) atau `null`. */
  date: number | null;
  followsYou: boolean;
  youFollow: boolean;
  favorite: boolean;
  whitelist: boolean;
  cleanupStatus: string;
  feedList: string;
}

function isoDate(ms: number | null): string {
  return ms === null ? '' : new Date(ms).toISOString();
}

export const ACCOUNT_CSV_HEADERS = [
  'username',
  'profile_url',
  'date',
  'follows_you',
  'you_follow',
  'favorite',
  'whitelist',
  'cleanup_status',
  'feed_list',
] as const;

export function accountsToCsv(rows: readonly AccountExportRow[]): string {
  return toCsv(
    ACCOUNT_CSV_HEADERS,
    rows.map((row) => [
      row.username,
      profileUrl(row.username),
      isoDate(row.date),
      row.followsYou,
      row.youFollow,
      row.favorite,
      row.whitelist,
      row.cleanupStatus,
      row.feedList,
    ]),
  );
}

export function accountsToJson(rows: readonly AccountExportRow[], meta: Record<string, unknown> = {}): string {
  return JSON.stringify(
    {
      app: 'EZUnfollow',
      exportedAt: new Date().toISOString(),
      ...meta,
      count: rows.length,
      accounts: rows.map((row) => ({
        username: row.username,
        profileUrl: profileUrl(row.username),
        date: row.date === null ? null : isoDate(row.date),
        followsYou: row.followsYou,
        youFollow: row.youFollow,
        favorite: row.favorite,
        whitelist: row.whitelist,
        cleanupStatus: row.cleanupStatus || null,
        feedList: row.feedList || null,
      })),
    },
    null,
    2,
  );
}

/** Nama file unduhan yang aman: huruf kecil, angka, dan tanda hubung saja. */
export function exportFileName(label: string, extension: 'csv' | 'json', now: number = Date.now()): string {
  const slug =
    label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'data';
  return `ezunfollow-${slug}-${fileStamp(now)}.${extension}`;
}

/** Mengunduh teks sebagai file lewat Blob — tanpa jaringan. */
export function downloadText(filename: string, text: string, mime: string): void {
  const blob = new Blob([text], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadCsv(filename: string, csv: string): void {
  downloadText(filename, csv, 'text/csv');
}

export function downloadJson(filename: string, json: string): void {
  downloadText(filename, json, 'application/json');
}
