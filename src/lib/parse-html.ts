import type { AccountEntry, InteractionEvent } from '../types';
import { parseExportDate } from './dates';
import { type InteractionParse, ParseError } from './parse-json';
import { normalizeUsername, usernameFromUrl } from './username';

/**
 * Mengurai HTML menjadi dokumen INERT. `DOMParser` tidak menjalankan skrip
 * dan tidak memuat sumber daya, dan dokumen hasilnya tidak pernah disisipkan
 * ke halaman — hanya teks dan atribut tautan yang dibaca.
 */
export function parseHtmlDocument(html: string): Document {
  return new DOMParser().parseFromString(html, 'text/html');
}

export interface HtmlRelationParse {
  entries: AccountEntry[];
  rawCount: number;
  invalid: number;
  /** Isi `<title>`, untuk membantu deteksi jenis file. */
  title: string;
}

function isInstagramLink(href: string): boolean {
  return /^(https?:)?\/\/(www\.)?instagram\.com\//i.test(href.trim());
}

/** Mencari tanggal pada elemen-elemen di sekitar tautan profil. */
function findDateNear(anchor: Element, now: number): number | null {
  const direct = anchor.parentElement?.nextElementSibling;
  if (direct) {
    const parsed = parseExportDate(direct.textContent, now);
    if (parsed !== null) return parsed;
  }
  const container = anchor.parentElement?.parentElement;
  if (!container) return null;
  for (const child of Array.from(container.children)) {
    if (child.contains(anchor)) continue;
    const parsed = parseExportDate(child.textContent, now);
    if (parsed !== null) return parsed;
  }
  return null;
}

/**
 * Mengurai daftar followers/following dari ekspor HTML: semua tautan profil
 * `instagram.com/<username>` atau `instagram.com/_u/<username>`.
 */
export function parseRelationHtml(html: string, maxEntries: number = Number.POSITIVE_INFINITY): HtmlRelationParse {
  const doc = parseHtmlDocument(html);
  const anchors = Array.from(doc.querySelectorAll('a[href]'));
  const entries: AccountEntry[] = [];
  let invalid = 0;
  let rawCount = 0;
  const now = Date.now();

  for (const anchor of anchors) {
    const href = anchor.getAttribute('href') ?? '';
    if (!isInstagramLink(href)) continue;
    rawCount += 1;
    if (rawCount > maxEntries) throw new ParseError('too_many_entries');
    const username = usernameFromUrl(href);
    if (!username) {
      invalid += 1;
      continue;
    }
    entries.push({ username, timestamp: findDateNear(anchor, now) });
  }

  if (entries.length === 0) throw new ParseError('invalid_structure');
  return { entries, rawCount, invalid, title: doc.title ?? '' };
}

/** Elemen daun (tanpa anak elemen) di dalam sebuah wadah. */
function leafElements(container: Element): Element[] {
  return Array.from(container.querySelectorAll('*')).filter((element) => element.children.length === 0);
}

function firstDateIn(container: Element, now: number): number | null {
  for (const leaf of leafElements(container)) {
    const parsed = parseExportDate(leaf.textContent, now);
    if (parsed !== null) return parsed;
  }
  return null;
}

/**
 * Mengurai like dari ekspor HTML: blok berjudul username (`<h2>`) yang memuat
 * tautan ke konten Instagram. Judul halaman tidak pernah dihitung sebagai akun.
 */
export function parseLikesHtml(html: string, maxEvents: number = Number.POSITIVE_INFINITY): InteractionParse {
  const doc = parseHtmlDocument(html);
  const headings = Array.from(doc.querySelectorAll('h2'));
  const events: InteractionEvent[] = [];
  let invalid = 0;
  let rawCount = 0;
  const now = Date.now();

  for (const heading of headings) {
    const container = heading.parentElement;
    if (!container) continue;
    const link = Array.from(container.querySelectorAll('a[href]')).some((anchor) =>
      isInstagramLink(anchor.getAttribute('href') ?? ''),
    );
    if (!link) continue;
    rawCount += 1;
    if (rawCount > maxEvents) throw new ParseError('too_many_entries');
    const username = normalizeUsername(heading.textContent);
    if (!username) {
      invalid += 1;
      continue;
    }
    events.push({ username, timestamp: firstDateIn(container, now), kind: 'like' });
  }

  if (rawCount === 0 || events.length === 0) throw new ParseError('invalid_structure');
  return { kind: 'like', events, rawCount, invalid };
}

/**
 * Mengurai komentar dari ekspor HTML: tabel berisi baris "Media Owner" dan
 * "Time". Tabel tanpa "Media Owner" (komentar di postingan sendiri) dilewati.
 */
export function parseCommentsHtml(html: string, maxEvents: number = Number.POSITIVE_INFINITY): InteractionParse {
  const doc = parseHtmlDocument(html);
  const tables = Array.from(doc.querySelectorAll('table'));
  if (tables.length === 0) throw new ParseError('invalid_structure');
  if (tables.length > maxEvents) throw new ParseError('too_many_entries');

  const events: InteractionEvent[] = [];
  let invalid = 0;
  let recognized = 0;
  const now = Date.now();

  for (const table of tables) {
    const fields = new Map<string, string>();
    for (const row of Array.from(table.querySelectorAll('tr'))) {
      const cells = Array.from(row.querySelectorAll('td, th'));
      const [labelCell, valueCell] = cells;
      if (!labelCell || !valueCell) continue;
      fields.set((labelCell.textContent ?? '').trim(), (valueCell.textContent ?? '').trim());
    }
    if (!fields.has('Comment') && !fields.has('Media Owner') && !fields.has('Time')) continue;
    recognized += 1;

    const owner = fields.get('Media Owner');
    if (!owner) continue;
    const username = normalizeUsername(owner);
    if (!username) {
      invalid += 1;
      continue;
    }
    events.push({ username, timestamp: parseExportDate(fields.get('Time'), now), kind: 'comment' });
  }

  if (recognized === 0) throw new ParseError('invalid_structure');
  return { kind: 'comment', events, rawCount: tables.length, invalid };
}
