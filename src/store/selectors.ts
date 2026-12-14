import type { Relations } from '../lib/analysis';
import type { AccountExportRow } from '../lib/export';
import type { AccountEntry, AccountTag, CleanupItem, CleanupStatus, FeedList, Snapshot } from '../types';

/** Satu akun lengkap dengan relasi, tanda, dan status cleanup — siap ditampilkan. */
export interface AccountRow {
  username: string;
  timestamp: number | null;
  followsYou: boolean;
  youFollow: boolean;
  favorite: boolean;
  whitelist: boolean;
  feed: FeedList | null;
  feedDoneAt: number | null;
  cleanup: CleanupStatus | null;
}

export interface RowContext {
  relations: Relations;
  tags: ReadonlyMap<string, AccountTag>;
  cleanup: ReadonlyMap<string, CleanupItem>;
}

export function toRow(entry: AccountEntry, context: RowContext): AccountRow {
  const tag = context.tags.get(entry.username);
  return {
    username: entry.username,
    timestamp: entry.timestamp,
    followsYou: context.relations.followerSet.has(entry.username),
    youFollow: context.relations.followingSet.has(entry.username),
    favorite: tag?.favorite ?? false,
    whitelist: tag?.whitelist ?? false,
    feed: tag?.feed ?? null,
    feedDoneAt: tag?.feedDoneAt ?? null,
    cleanup: context.cleanup.get(entry.username)?.status ?? null,
  };
}

export function toRows(entries: readonly AccountEntry[], context: RowContext): AccountRow[] {
  return entries.map((entry) => toRow(entry, context));
}

export function toExportRow(row: AccountRow): AccountExportRow {
  return {
    username: row.username,
    date: row.timestamp,
    followsYou: row.followsYou,
    youFollow: row.youFollow,
    favorite: row.favorite,
    whitelist: row.whitelist,
    cleanupStatus: row.cleanup ?? '',
    feedList: row.feed ?? '',
  };
}

/** Gabungan following dan followers tanpa duplikat (entri following didahulukan). */
export function unionAccounts(relations: Relations): AccountEntry[] {
  return [...relations.following, ...relations.notFollowedBack];
}

export type Verification = 'verified' | 'pending' | 'still_following';

/**
 * Verifikasi pasif sebuah "sudah di-unfollow": hanya impor yang dilakukan
 * SETELAH pengguna menandainya yang bisa membuktikan akun itu sudah hilang
 * dari following.
 */
export function verifyUnfollow(item: CleanupItem, latest: Snapshot | null, relations: Relations): Verification {
  if (item.unfollowedAt === null || !latest || latest.createdAt < item.unfollowedAt) return 'pending';
  return relations.followingSet.has(item.username) ? 'still_following' : 'verified';
}
