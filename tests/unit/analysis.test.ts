import { describe, expect, it } from 'vitest';
import {
  buildRecommendations,
  compareSnapshots,
  computeRelations,
  computeStats,
  dedupeEntries,
  EMPTY_RELATIONS,
  isProtected,
  isSameAsSnapshot,
  matchesQuery,
  sortEntries,
} from '../../src/lib/analysis';
import type { AccountEntry, AccountTag, CleanupItem } from '../../src/types';
import { manifest, usernamesOf } from '../helpers/fixtures';

const entry = (username: string, timestamp: number | null = null): AccountEntry => ({ username, timestamp });
const entries = (usernames: readonly string[]): AccountEntry[] => usernames.map((username, index) => entry(username, 1000 + index));

const tag = (username: string, overrides: Partial<AccountTag> = {}): AccountTag => ({
  username,
  favorite: false,
  whitelist: false,
  feed: null,
  feedDoneAt: null,
  updatedAt: 1,
  ...overrides,
});

const cleanupItem = (username: string, status: CleanupItem['status'] = 'queued'): CleanupItem => ({
  username,
  status,
  addedAt: 1,
  reviewedAt: null,
  unfollowedAt: null,
});

const { exportA, exportB, diff } = manifest;
const snapshotA = { followers: entries(exportA.followers), following: entries(exportA.following) };
const snapshotB = { followers: entries(exportB.followers), following: entries(exportB.following) };

describe('dedupeEntries', () => {
  it('menggabungkan daftar, mempertahankan entri pertama, dan menghitung duplikat', () => {
    const result = dedupeEntries([
      [entry('a', 10), entry('b', 20)],
      [entry('a', 99), entry('c', 30)],
      [entry('b', 77), entry('b', 88)],
    ]);
    expect(result.entries).toEqual([entry('a', 10), entry('b', 20), entry('c', 30)]);
    expect(result.duplicates).toBe(3);
  });

  it('mengisi tanggal kosong dari duplikatnya', () => {
    const result = dedupeEntries([[entry('a', null)], [entry('a', 55)], [entry('a', 66)]]);
    expect(result.entries).toEqual([entry('a', 55)]);
    expect(result.duplicates).toBe(2);
  });

  it('tidak mengubah daftar masukan', () => {
    const first = [entry('a', null)];
    dedupeEntries([first, [entry('a', 55)]]);
    expect(first).toEqual([entry('a', null)]);
  });

  it('menangani masukan kosong', () => {
    expect(dedupeEntries([])).toEqual({ entries: [], duplicates: 0 });
    expect(dedupeEntries([[], []])).toEqual({ entries: [], duplicates: 0 });
  });
});

describe('computeRelations / computeStats', () => {
  it('menghitung mutual, tidak follow back, dan belum di-follow balik sesuai kunci jawaban', () => {
    const relations = computeRelations(snapshotB.followers, snapshotB.following);
    expect(usernamesOf(relations.mutual)).toEqual(exportB.mutual);
    expect(usernamesOf(relations.notFollowingBack)).toEqual(exportB.notFollowingBack);
    expect(usernamesOf(relations.notFollowedBack)).toEqual(exportB.notFollowedBack);
    expect(relations.followerSet.size).toBe(exportB.stats.followers);
    expect(relations.followingSet.size).toBe(exportB.stats.following);
  });

  it('statistik cocok dengan kunci jawaban untuk kedua ekspor', () => {
    expect(computeStats(snapshotA.followers, snapshotA.following)).toEqual(exportA.stats);
    expect(computeStats(snapshotB.followers, snapshotB.following)).toEqual(exportB.stats);
  });

  it('memenuhi identitas himpunan', () => {
    const stats = computeStats(snapshotB.followers, snapshotB.following);
    expect(stats.mutual + stats.notFollowingBack).toBe(stats.following);
    expect(stats.mutual + stats.notFollowedBack).toBe(stats.followers);
  });

  it('tanggal pada mutual adalah kapan kamu mulai mengikuti', () => {
    const relations = computeRelations([entry('a', 111), entry('b', 222)], [entry('a', 999), entry('c', 333)]);
    expect(relations.mutual).toEqual([entry('a', 999)]);
    expect(relations.notFollowingBack).toEqual([entry('c', 333)]);
    expect(relations.notFollowedBack).toEqual([entry('b', 222)]);
    expect(relations.followerMap.get('a')).toEqual(entry('a', 111));
    expect(relations.followingMap.get('a')).toEqual(entry('a', 999));
  });

  it('duplikat pada masukan tidak dihitung dua kali', () => {
    const stats = computeStats([entry('a'), entry('a'), entry('b')], [entry('a'), entry('c'), entry('c')]);
    expect(stats).toEqual({ followers: 2, following: 2, mutual: 1, notFollowingBack: 1, notFollowedBack: 1 });
  });

  it('daftar kosong menghasilkan nol', () => {
    expect(computeStats([], [])).toEqual({ followers: 0, following: 0, mutual: 0, notFollowingBack: 0, notFollowedBack: 0 });
    expect(EMPTY_RELATIONS.followers).toEqual([]);
    expect(EMPTY_RELATIONS.mutual).toEqual([]);
    expect(EMPTY_RELATIONS.followerSet.size).toBe(0);
    expect(computeStats([entry('a')], [])).toMatchObject({ followers: 1, notFollowedBack: 1, mutual: 0 });
    expect(computeStats([], [entry('a')])).toMatchObject({ following: 1, notFollowingBack: 1, mutual: 0 });
  });
});

describe('compareSnapshots', () => {
  it('menemukan follower baru/hilang dan following baru/dilepas sesuai kunci jawaban', () => {
    const result = compareSnapshots(snapshotA, snapshotB);
    expect(usernamesOf(result.newFollowers)).toEqual(diff.newFollowers);
    expect(usernamesOf(result.lostFollowers)).toEqual(diff.lostFollowers);
    expect(usernamesOf(result.newFollowing)).toEqual(diff.newFollowing);
    expect(usernamesOf(result.removedFollowing)).toEqual(diff.removedFollowing);
  });

  it('urutan argumen menentukan arah', () => {
    const reversed = compareSnapshots(snapshotB, snapshotA);
    expect(usernamesOf(reversed.newFollowers)).toEqual(diff.lostFollowers);
    expect(usernamesOf(reversed.lostFollowers)).toEqual(diff.newFollowers);
    expect(usernamesOf(reversed.newFollowing)).toEqual(diff.removedFollowing);
    expect(usernamesOf(reversed.removedFollowing)).toEqual(diff.newFollowing);
  });

  it('snapshot yang sama tidak punya perubahan', () => {
    expect(compareSnapshots(snapshotB, snapshotB)).toEqual({
      newFollowers: [],
      lostFollowers: [],
      newFollowing: [],
      removedFollowing: [],
    });
  });

  it('entri hasil membawa tanggal dari snapshot asalnya', () => {
    const result = compareSnapshots(
      { followers: [entry('lama', 1)], following: [] },
      { followers: [entry('baru', 2)], following: [] },
    );
    expect(result.newFollowers).toEqual([entry('baru', 2)]);
    expect(result.lostFollowers).toEqual([entry('lama', 1)]);
  });
});

describe('isSameAsSnapshot', () => {
  it('sama bila himpunan akunnya sama, apa pun urutan dan tanggalnya', () => {
    const shuffled = [...snapshotB.followers].reverse().map((item) => entry(item.username, null));
    expect(isSameAsSnapshot(snapshotB, shuffled, snapshotB.following)).toBe(true);
  });

  it('berbeda bila ada satu akun saja yang berubah', () => {
    const changed = [...snapshotB.following.slice(1), entry('ezfx_orang.baru')];
    expect(isSameAsSnapshot(snapshotB, snapshotB.followers, changed)).toBe(false);
    expect(isSameAsSnapshot(snapshotB, snapshotB.followers.slice(1), snapshotB.following)).toBe(false);
    expect(isSameAsSnapshot(snapshotB, snapshotA.followers, snapshotA.following)).toBe(false);
  });
});

describe('isProtected', () => {
  it('favorit atau whitelist berarti terlindungi', () => {
    expect(isProtected(undefined)).toBe(false);
    expect(isProtected(tag('a'))).toBe(false);
    expect(isProtected(tag('a', { feed: 'keep' }))).toBe(false);
    expect(isProtected(tag('a', { favorite: true }))).toBe(true);
    expect(isProtected(tag('a', { whitelist: true }))).toBe(true);
  });
});

describe('buildRecommendations', () => {
  const relations = computeRelations(
    [entry('mutual_biasa'), entry('mutual_daftar')],
    [
      entry('mutual_biasa', 1),
      entry('mutual_daftar', 2),
      entry('nfb_biasa', 3),
      entry('nfb_favorit', 4),
      entry('nfb_whitelist', 5),
      entry('nfb_keep', 6),
      entry('nfb_antre', 7),
      entry('nfb_selesai', 8),
      entry('nfb_daftar', 9),
      entry('nfb_mute', 10),
    ],
  );
  const tags = new Map<string, AccountTag>(
    [
      tag('mutual_daftar', { feed: 'unfollow' }),
      tag('nfb_favorit', { favorite: true }),
      tag('nfb_whitelist', { whitelist: true }),
      tag('nfb_keep', { feed: 'keep' }),
      tag('nfb_daftar', { feed: 'unfollow' }),
      tag('nfb_mute', { feed: 'mute' }),
      tag('bukan_following', { feed: 'unfollow' }),
    ].map((item) => [item.username, item]),
  );
  const cleanup = new Map<string, CleanupItem>(
    [cleanupItem('nfb_antre'), cleanupItem('nfb_selesai', 'unfollowed')].map((item) => [item.username, item]),
  );

  it('= (tidak follow back) ∪ (daftar unfollow), tanpa yang terlindungi, keep, antrean, atau riwayat', () => {
    const result = buildRecommendations({ relations, tags, cleanup, interactionCounts: null });
    expect(result.map((item) => item.username)).toEqual(['mutual_daftar', 'nfb_biasa', 'nfb_daftar', 'nfb_mute']);
  });

  it('setiap rekomendasi membawa alasan yang bisa diverifikasi', () => {
    const result = buildRecommendations({ relations, tags, cleanup, interactionCounts: null });
    const byName = new Map(result.map((item) => [item.username, item]));

    expect(byName.get('mutual_daftar')).toEqual({
      username: 'mutual_daftar',
      followedAt: 2,
      followsYou: true,
      reasons: ['feed_unfollow_list'],
      interactions: null,
    });
    expect(byName.get('nfb_biasa')).toMatchObject({ followsYou: false, reasons: ['not_following_back'], followedAt: 3 });
    expect(byName.get('nfb_daftar')?.reasons).toEqual(['not_following_back', 'feed_unfollow_list']);
  });

  it('tanpa data interaksi tidak pernah menyebut "tidak ada interaksi"', () => {
    const result = buildRecommendations({ relations, tags, cleanup, interactionCounts: null });
    for (const item of result) {
      expect(item.interactions).toBeNull();
      expect(item.reasons).not.toContain('no_recorded_interaction');
    }
  });

  it('dengan data interaksi, alasan "tidak ada interaksi tercatat" hanya untuk yang nol', () => {
    const interactionCounts = new Map([
      ['nfb_biasa', 4],
      ['mutual_biasa', 9],
    ]);
    const result = buildRecommendations({ relations, tags, cleanup, interactionCounts });
    const byName = new Map(result.map((item) => [item.username, item]));

    expect(byName.get('nfb_biasa')).toMatchObject({ interactions: 4, reasons: ['not_following_back'] });
    expect(byName.get('nfb_daftar')).toMatchObject({
      interactions: 0,
      reasons: ['not_following_back', 'feed_unfollow_list', 'no_recorded_interaction'],
    });
    expect(byName.get('mutual_daftar')?.reasons).toEqual(['feed_unfollow_list', 'no_recorded_interaction']);
  });

  it('interaksi sedikit saja tidak membuat akun mutual direkomendasikan', () => {
    const result = buildRecommendations({ relations, tags: new Map(), cleanup: new Map(), interactionCounts: new Map() });
    expect(result.map((item) => item.username)).not.toContain('mutual_biasa');
    expect(result.every((item) => !item.followsYou)).toBe(true);
  });

  it('akun terlindungi tidak pernah direkomendasikan walau ada di daftar unfollow', () => {
    const protectedTags = new Map<string, AccountTag>([
      ['nfb_biasa', tag('nfb_biasa', { favorite: true, feed: 'unfollow' })],
      ['nfb_daftar', tag('nfb_daftar', { whitelist: true, feed: 'unfollow' })],
    ]);
    const result = buildRecommendations({ relations, tags: protectedTags, cleanup: new Map(), interactionCounts: null });
    expect(result.map((item) => item.username)).not.toContain('nfb_biasa');
    expect(result.map((item) => item.username)).not.toContain('nfb_daftar');
  });

  it('tidak ada data → tidak ada rekomendasi', () => {
    expect(
      buildRecommendations({ relations: EMPTY_RELATIONS, tags: new Map(), cleanup: new Map(), interactionCounts: null }),
    ).toEqual([]);
  });

  it('pada fixture: tanpa tag, rekomendasi = semua yang tidak follow back', () => {
    const fixtureRelations = computeRelations(snapshotB.followers, snapshotB.following);
    const result = buildRecommendations({
      relations: fixtureRelations,
      tags: new Map(),
      cleanup: new Map(),
      interactionCounts: null,
    });
    expect(usernamesOf(result)).toEqual(exportB.notFollowingBack);
  });
});

describe('sortEntries', () => {
  const list = [entry('citra', 300), entry('alya', null), entry('bima', 100), entry('dimas', 300), entry('eka', null)];

  it('mengurutkan menurut username', () => {
    expect(sortEntries(list, 'username_asc').map((item) => item.username)).toEqual(['alya', 'bima', 'citra', 'dimas', 'eka']);
    expect(sortEntries(list, 'username_desc').map((item) => item.username)).toEqual(['eka', 'dimas', 'citra', 'bima', 'alya']);
  });

  it('mengurutkan menurut tanggal; yang tanpa tanggal selalu di akhir', () => {
    expect(sortEntries(list, 'date_desc').map((item) => item.username)).toEqual(['citra', 'dimas', 'bima', 'alya', 'eka']);
    expect(sortEntries(list, 'date_asc').map((item) => item.username)).toEqual(['bima', 'citra', 'dimas', 'alya', 'eka']);
  });

  it('tidak mengubah daftar asli dan mempertahankan kolom tambahan', () => {
    const original = [
      { username: 'b', timestamp: 1, catatan: 'x' },
      { username: 'a', timestamp: 2, catatan: 'y' },
    ];
    const result = sortEntries(original, 'username_asc');
    expect(result).toEqual([
      { username: 'a', timestamp: 2, catatan: 'y' },
      { username: 'b', timestamp: 1, catatan: 'x' },
    ]);
    expect(original.map((item) => item.username)).toEqual(['b', 'a']);
  });
});

describe('matchesQuery', () => {
  it('mencari potongan username tanpa peka huruf besar, @, dan spasi', () => {
    expect(matchesQuery('ezfx_alya.kopi', 'alya')).toBe(true);
    expect(matchesQuery('ezfx_alya.kopi', '  @ALYA ')).toBe(true);
    expect(matchesQuery('ezfx_alya.kopi', '.kopi')).toBe(true);
    expect(matchesQuery('ezfx_alya.kopi', 'bima')).toBe(false);
  });

  it('kueri kosong cocok dengan semua', () => {
    expect(matchesQuery('ezfx_alya.kopi', '')).toBe(true);
    expect(matchesQuery('ezfx_alya.kopi', '   ')).toBe(true);
    expect(matchesQuery('ezfx_alya.kopi', '@')).toBe(true);
  });
});
