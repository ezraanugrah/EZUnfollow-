import type { AccountEntry, AccountTag, CleanupItem, Snapshot, SnapshotStats } from '../types';

/**
 * Menggabungkan beberapa daftar dan membuang duplikat username.
 * Entri pertama dipertahankan; timestamp yang kosong diisi dari duplikatnya.
 */
export function dedupeEntries(lists: AccountEntry[][]): { entries: AccountEntry[]; duplicates: number } {
  const map = new Map<string, AccountEntry>();
  let duplicates = 0;
  for (const list of lists) {
    for (const entry of list) {
      const existing = map.get(entry.username);
      if (!existing) {
        map.set(entry.username, { username: entry.username, timestamp: entry.timestamp });
      } else {
        duplicates += 1;
        if (existing.timestamp === null && entry.timestamp !== null) existing.timestamp = entry.timestamp;
      }
    }
  }
  return { entries: Array.from(map.values()), duplicates };
}

export interface Relations {
  followers: AccountEntry[];
  following: AccountEntry[];
  followerSet: ReadonlySet<string>;
  followingSet: ReadonlySet<string>;
  followerMap: ReadonlyMap<string, AccountEntry>;
  followingMap: ReadonlyMap<string, AccountEntry>;
  /** Saling mengikuti (tanggal = kapan kamu mulai mengikuti). */
  mutual: AccountEntry[];
  /** Kamu ikuti, mereka tidak mengikuti. */
  notFollowingBack: AccountEntry[];
  /** Mereka mengikuti, kamu belum mengikuti. */
  notFollowedBack: AccountEntry[];
}

export const EMPTY_RELATIONS: Relations = computeRelations([], []);

export function computeRelations(followers: AccountEntry[], following: AccountEntry[]): Relations {
  const followerMap = new Map(followers.map((entry) => [entry.username, entry]));
  const followingMap = new Map(following.map((entry) => [entry.username, entry]));
  const followerSet = new Set(followerMap.keys());
  const followingSet = new Set(followingMap.keys());

  const mutual: AccountEntry[] = [];
  const notFollowingBack: AccountEntry[] = [];
  for (const entry of followingMap.values()) {
    if (followerSet.has(entry.username)) mutual.push(entry);
    else notFollowingBack.push(entry);
  }
  const notFollowedBack: AccountEntry[] = [];
  for (const entry of followerMap.values()) {
    if (!followingSet.has(entry.username)) notFollowedBack.push(entry);
  }

  return {
    followers: Array.from(followerMap.values()),
    following: Array.from(followingMap.values()),
    followerSet,
    followingSet,
    followerMap,
    followingMap,
    mutual,
    notFollowingBack,
    notFollowedBack,
  };
}

export function computeStats(followers: AccountEntry[], following: AccountEntry[]): SnapshotStats {
  const relations = computeRelations(followers, following);
  return {
    followers: relations.followers.length,
    following: relations.following.length,
    mutual: relations.mutual.length,
    notFollowingBack: relations.notFollowingBack.length,
    notFollowedBack: relations.notFollowedBack.length,
  };
}

export interface SnapshotDiff {
  /** Ada di followers baru, tidak ada di followers lama. */
  newFollowers: AccountEntry[];
  /** Ada di followers lama, tidak ada di followers baru (unfollower). */
  lostFollowers: AccountEntry[];
  /** Akun yang baru kamu ikuti. */
  newFollowing: AccountEntry[];
  /** Akun yang tidak lagi kamu ikuti. */
  removedFollowing: AccountEntry[];
}

function difference(source: AccountEntry[], exclude: AccountEntry[]): AccountEntry[] {
  const excluded = new Set(exclude.map((entry) => entry.username));
  return source.filter((entry) => !excluded.has(entry.username));
}

/** Membandingkan dua snapshot; urutan argumen: lama, lalu baru. */
export function compareSnapshots(
  older: Pick<Snapshot, 'followers' | 'following'>,
  newer: Pick<Snapshot, 'followers' | 'following'>,
): SnapshotDiff {
  return {
    newFollowers: difference(newer.followers, older.followers),
    lostFollowers: difference(older.followers, newer.followers),
    newFollowing: difference(newer.following, older.following),
    removedFollowing: difference(older.following, newer.following),
  };
}

function sameUsernames(a: AccountEntry[], b: AccountEntry[]): boolean {
  if (a.length !== b.length) return false;
  const set = new Set(a.map((entry) => entry.username));
  return b.every((entry) => set.has(entry.username));
}

/** Apakah data baru identik (himpunan akunnya sama) dengan sebuah snapshot. */
export function isSameAsSnapshot(
  snapshot: Pick<Snapshot, 'followers' | 'following'>,
  followers: AccountEntry[],
  following: AccountEntry[],
): boolean {
  return sameUsernames(snapshot.followers, followers) && sameUsernames(snapshot.following, following);
}

export type RecommendationReason = 'not_following_back' | 'feed_unfollow_list' | 'no_recorded_interaction';

export interface Recommendation {
  username: string;
  /** Kapan kamu mulai mengikuti akun ini, bila tercatat. */
  followedAt: number | null;
  followsYou: boolean;
  /** Alasan yang dapat diverifikasi — bukan skor. */
  reasons: RecommendationReason[];
  /** Jumlah interaksi tercatat pada periode acuan; `null` = data tidak tersedia. */
  interactions: number | null;
}

export interface RecommendationInput {
  relations: Relations;
  tags: ReadonlyMap<string, AccountTag>;
  cleanup: ReadonlyMap<string, CleanupItem>;
  /** Jumlah interaksi per username pada periode acuan; `null` bila data tidak tersedia. */
  interactionCounts: ReadonlyMap<string, number> | null;
}

export function isProtected(tag: AccountTag | undefined): boolean {
  return Boolean(tag && (tag.favorite || tag.whitelist));
}

/**
 * Menyusun rekomendasi cleanup:
 * (tidak follow back) ∪ (daftar feed "unfollow"), dikurangi akun terlindungi,
 * daftar feed "keep", dan akun yang sudah ada di antrean atau riwayat.
 */
export function buildRecommendations(input: RecommendationInput): Recommendation[] {
  const { relations, tags, cleanup, interactionCounts } = input;
  const result: Recommendation[] = [];

  for (const entry of relations.following) {
    const tag = tags.get(entry.username);
    if (isProtected(tag) || tag?.feed === 'keep') continue;
    if (cleanup.has(entry.username)) continue;

    const followsYou = relations.followerSet.has(entry.username);
    const reasons: RecommendationReason[] = [];
    if (!followsYou) reasons.push('not_following_back');
    if (tag?.feed === 'unfollow') reasons.push('feed_unfollow_list');
    if (reasons.length === 0) continue;

    const interactions = interactionCounts ? (interactionCounts.get(entry.username) ?? 0) : null;
    if (interactions === 0) reasons.push('no_recorded_interaction');

    result.push({ username: entry.username, followedAt: entry.timestamp, followsYou, reasons, interactions });
  }
  return result;
}

export type AccountSort = 'username_asc' | 'username_desc' | 'date_desc' | 'date_asc';

/** Mengurutkan salinan daftar; entri tanpa tanggal selalu di akhir pada urutan tanggal. */
export function sortEntries<T extends { username: string; timestamp: number | null }>(
  entries: readonly T[],
  sort: AccountSort,
): T[] {
  const copy = entries.slice();
  switch (sort) {
    case 'username_asc':
      return copy.sort((a, b) => a.username.localeCompare(b.username));
    case 'username_desc':
      return copy.sort((a, b) => b.username.localeCompare(a.username));
    case 'date_desc':
    case 'date_asc': {
      const direction = sort === 'date_desc' ? -1 : 1;
      return copy.sort((a, b) => {
        if (a.timestamp === null && b.timestamp === null) return a.username.localeCompare(b.username);
        if (a.timestamp === null) return 1;
        if (b.timestamp === null) return -1;
        return (a.timestamp - b.timestamp) * direction || a.username.localeCompare(b.username);
      });
    }
  }
}

/** Pencarian username: tidak peka huruf besar/kecil, mengabaikan `@` dan spasi. */
export function matchesQuery(username: string, query: string): boolean {
  const needle = query.trim().replace(/^@+/, '').toLowerCase();
  return needle === '' || username.includes(needle);
}
