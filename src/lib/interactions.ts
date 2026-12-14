import type { AccountEntry, InteractionData, InteractionEvent } from '../types';
import { DAY_MS } from './dates';

export const PERIODS = [30, 60, 90, 180, 'all'] as const;
export type Period = (typeof PERIODS)[number];

export interface InteractionSummary {
  username: string;
  likes: number;
  comments: number;
  total: number;
  /** Waktu interaksi terakhir yang tercatat pada periode ini. */
  last: number | null;
}

/**
 * Menghitung interaksi per akun pada periode `[asOf − N hari, asOf]`.
 * Kejadian tanpa tanggal hanya dihitung pada periode `all` — tidak ditebak
 * masuk ke periode mana pun.
 */
export function summarizeInteractions(
  events: readonly InteractionEvent[],
  period: Period,
  asOf: number,
): Map<string, InteractionSummary> {
  const from = period === 'all' ? null : asOf - period * DAY_MS;
  const map = new Map<string, InteractionSummary>();

  for (const event of events) {
    if (from !== null) {
      if (event.timestamp === null) continue;
      if (event.timestamp < from || event.timestamp > asOf) continue;
    }
    let summary = map.get(event.username);
    if (!summary) {
      summary = { username: event.username, likes: 0, comments: 0, total: 0, last: null };
      map.set(event.username, summary);
    }
    if (event.kind === 'like') summary.likes += 1;
    else summary.comments += 1;
    summary.total += 1;
    if (event.timestamp !== null && (summary.last === null || event.timestamp > summary.last)) {
      summary.last = event.timestamp;
    }
  }
  return map;
}

export interface InteractionRange {
  from: number | null;
  to: number | null;
  dated: number;
  undated: number;
  likes: number;
  comments: number;
}

/** Rentang riwayat interaksi yang benar-benar tersedia di data. */
export function interactionRange(events: readonly InteractionEvent[]): InteractionRange {
  const range: InteractionRange = { from: null, to: null, dated: 0, undated: 0, likes: 0, comments: 0 };
  for (const event of events) {
    if (event.kind === 'like') range.likes += 1;
    else range.comments += 1;
    if (event.timestamp === null) {
      range.undated += 1;
      continue;
    }
    range.dated += 1;
    if (range.from === null || event.timestamp < range.from) range.from = event.timestamp;
    if (range.to === null || event.timestamp > range.to) range.to = event.timestamp;
  }
  return range;
}

/** Akun teratas menurut jumlah like, komentar, atau total. */
export function topAccounts(
  summaries: ReadonlyMap<string, InteractionSummary>,
  by: 'likes' | 'comments' | 'total',
): InteractionSummary[] {
  return Array.from(summaries.values())
    .filter((summary) => summary[by] > 0)
    .sort((a, b) => b[by] - a[by] || a.username.localeCompare(b.username));
}

export interface LowInteractionRow {
  username: string;
  followedAt: number | null;
  summary: InteractionSummary | null;
  total: number;
}

/**
 * Akun yang kamu ikuti dengan interaksi tercatat paling sedikit (≤ `threshold`).
 * "0 tercatat" berarti tidak ada di data ekspor — bukan bukti tidak pernah berinteraksi.
 */
export function lowInteractionAccounts(
  following: readonly AccountEntry[],
  summaries: ReadonlyMap<string, InteractionSummary>,
  threshold = 2,
): LowInteractionRow[] {
  const rows: LowInteractionRow[] = [];
  for (const entry of following) {
    const summary = summaries.get(entry.username) ?? null;
    const total = summary?.total ?? 0;
    if (total <= threshold) rows.push({ username: entry.username, followedAt: entry.timestamp, summary, total });
  }
  return rows.sort((a, b) => a.total - b.total || a.username.localeCompare(b.username));
}

/** Jumlah interaksi per username, untuk mesin rekomendasi. */
export function interactionCounts(
  data: InteractionData | null,
  period: Period,
): Map<string, number> | null {
  if (!data || (!data.hasLikes && !data.hasComments)) return null;
  const counts = new Map<string, number>();
  for (const summary of summarizeInteractions(data.events, period, data.asOf).values()) {
    counts.set(summary.username, summary.total);
  }
  return counts;
}

/**
 * Tanggal acuan data interaksi: tanggal file ekspor, tidak lebih awal dari
 * kejadian terbaru dan tidak lebih lambat dari sekarang.
 */
export function resolveAsOf(events: readonly InteractionEvent[], fileDate: number | null, now: number): number {
  let latest: number | null = null;
  for (const event of events) {
    if (event.timestamp !== null && (latest === null || event.timestamp > latest)) latest = event.timestamp;
  }
  let asOf = fileDate !== null && fileDate > 0 ? Math.min(fileDate, now) : now;
  if (latest !== null && asOf < latest) asOf = Math.min(latest, now);
  return asOf;
}
