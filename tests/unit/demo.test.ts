import { describe, expect, it } from 'vitest';
import { compareSnapshots, computeStats } from '../../src/lib/analysis';
import { DAY_MS } from '../../src/lib/dates';
import { buildDemoData } from '../../src/lib/demo';
import { lowInteractionAccounts, summarizeInteractions, topAccounts } from '../../src/lib/interactions';
import { isValidUsername } from '../../src/lib/username';

const NOW = Date.UTC(2026, 11, 11, 4, 0, 0);
const demo = buildDemoData(NOW);
const [oldest, middle, latest] = demo.snapshots;

describe('buildDemoData', () => {
  it('deterministik: waktu yang sama menghasilkan data yang sama', () => {
    expect(buildDemoData(NOW)).toEqual(demo);
  });

  it('bergeser utuh mengikuti waktu acuan', () => {
    const shifted = buildDemoData(NOW + 7 * DAY_MS);
    expect(shifted.snapshots.map((snapshot) => snapshot.followers.map((entry) => entry.username))).toEqual(
      demo.snapshots.map((snapshot) => snapshot.followers.map((entry) => entry.username)),
    );
    expect(shifted.asOf).toBe(NOW + 7 * DAY_MS);
  });

  it('berisi tiga snapshot berurutan dari lama ke baru', () => {
    expect(demo.snapshots).toHaveLength(3);
    expect(oldest?.createdAt).toBe(NOW - 90 * DAY_MS);
    expect(middle?.createdAt).toBe(NOW - 30 * DAY_MS);
    expect(latest?.createdAt).toBe(NOW);
    expect(demo.asOf).toBe(NOW);
  });

  it('snapshot terbaru: 260 followers, 320 following, dengan irisan yang wajar', () => {
    expect(computeStats(latest?.followers ?? [], latest?.following ?? [])).toEqual({
      followers: 260,
      following: 320,
      mutual: 170,
      notFollowingBack: 150,
      notFollowedBack: 90,
    });
  });

  it('semua username sintetis, valid, dan berawalan ezdemo_', () => {
    const all = new Set<string>();
    for (const snapshot of demo.snapshots) {
      for (const entry of [...snapshot.followers, ...snapshot.following]) all.add(entry.username);
    }
    for (const event of demo.events) all.add(event.username);

    expect(all.size).toBeGreaterThan(400);
    for (const username of all) {
      expect(username.startsWith('ezdemo_'), username).toBe(true);
      expect(isValidUsername(username), username).toBe(true);
    }
  });

  it('tidak ada username ganda di dalam satu daftar', () => {
    for (const snapshot of demo.snapshots) {
      expect(new Set(snapshot.followers.map((entry) => entry.username)).size).toBe(snapshot.followers.length);
      expect(new Set(snapshot.following.map((entry) => entry.username)).size).toBe(snapshot.following.length);
    }
  });

  it('tanggal relasi tidak pernah melewati waktu snapshot-nya', () => {
    for (const snapshot of demo.snapshots) {
      for (const entry of [...snapshot.followers, ...snapshot.following]) {
        expect(entry.timestamp).not.toBeNull();
        expect(entry.timestamp ?? 0).toBeLessThanOrEqual(snapshot.createdAt);
      }
    }
  });

  it('antar-snapshot ada follower baru dan follower hilang', () => {
    if (!oldest || !middle || !latest) throw new Error('snapshot contoh tidak lengkap');
    const recent = compareSnapshots(middle, latest);
    const earlier = compareSnapshots(oldest, middle);

    expect(recent.lostFollowers).toHaveLength(6);
    expect(recent.newFollowers.length).toBeGreaterThan(0);
    expect(recent.newFollowing.length).toBeGreaterThan(0);
    expect(recent.removedFollowing).toEqual([]);
    expect(earlier.lostFollowers.length).toBeGreaterThanOrEqual(4);
    expect(earlier.newFollowers.length).toBeGreaterThan(0);
    // Jumlah following tumbuh dari waktu ke waktu.
    expect(oldest.following.length).toBeLessThan(middle.following.length);
    expect(middle.following.length).toBeLessThan(latest.following.length);
  });

  it('interaksi hanya ke akun yang diikuti, dengan waktu di masa lalu', () => {
    const following = new Set(latest?.following.map((entry) => entry.username));
    expect(demo.events.length).toBeGreaterThan(100);
    for (const event of demo.events) {
      expect(following.has(event.username)).toBe(true);
      expect(['like', 'comment']).toContain(event.kind);
      expect(event.timestamp).not.toBeNull();
      expect(event.timestamp ?? 0).toBeLessThan(NOW);
      expect(event.timestamp ?? 0).toBeGreaterThan(NOW - 241 * DAY_MS);
    }
  });

  it('ada akun yang sering, jarang, dan tidak tercatat sama sekali', () => {
    const summaries = summarizeInteractions(demo.events, 'all', demo.asOf);
    const top = topAccounts(summaries, 'total');
    const low = lowInteractionAccounts(latest?.following ?? [], summaries);

    expect(top[0]?.total ?? 0).toBeGreaterThanOrEqual(6);
    expect(topAccounts(summaries, 'comments').length).toBeGreaterThan(0);
    expect(low.filter((row) => row.total === 0).length).toBeGreaterThan(100);
    expect(low.some((row) => row.total > 0)).toBe(true);
    expect(summarizeInteractions(demo.events, 30, demo.asOf).size).toBeGreaterThan(0);
  });

  it('memakai jam sistem bila waktu tidak diberikan', () => {
    const before = Date.now();
    const live = buildDemoData();
    expect(live.asOf).toBeGreaterThanOrEqual(before);
    expect(live.asOf).toBeLessThanOrEqual(Date.now());
    expect(live.snapshots).toHaveLength(3);
  });
});
