import type { AccountEntry, InteractionEvent } from '../types';
import { DAY_MS } from './dates';

/**
 * Data contoh SINTETIS untuk mencoba aplikasi tanpa ekspor asli.
 * Semua username dibangkitkan dari daftar kata dan berawalan `ezdemo_`;
 * tidak ada yang berasal dari data Instagram sungguhan.
 */

const FIRST = [
  'alya', 'bima', 'citra', 'dimas', 'eka', 'fajar', 'gita', 'hendra', 'indah', 'joko',
  'kartika', 'lukman', 'mega', 'nanda', 'oki', 'putri', 'qori', 'rama', 'sari', 'tono',
  'umar', 'vina', 'wulan', 'yoga', 'zahra', 'arif', 'bella', 'cahya', 'dewi', 'evan',
];

const SECOND = [
  'kopi', 'senja', 'travel', 'studio', 'foto', 'dapur', 'buku', 'musik', 'sepeda', 'kebun',
  'kreatif', 'official', 'store', 'journal', 'fit', 'art', 'daily', 'project', 'space', 'lab',
];

/** PRNG deterministik agar data contoh selalu sama. */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildUsernames(count: number): string[] {
  const names: string[] = [];
  let index = 0;
  while (names.length < count) {
    const first = FIRST[index % FIRST.length] ?? 'demo';
    const second = SECOND[Math.floor(index / FIRST.length) % SECOND.length] ?? 'akun';
    const separator = index % 3 === 0 ? '.' : '_';
    const suffix = index >= FIRST.length * SECOND.length ? String(index) : '';
    names.push(`ezdemo_${first}${separator}${second}${suffix}`);
    index += 1;
  }
  return names;
}

export interface DemoSnapshotData {
  createdAt: number;
  followers: AccountEntry[];
  following: AccountEntry[];
}

export interface DemoData {
  snapshots: DemoSnapshotData[];
  events: InteractionEvent[];
  asOf: number;
}

/** Membangkitkan tiga snapshot dan riwayat interaksi sintetis. */
export function buildDemoData(now: number = Date.now()): DemoData {
  const random = mulberry32(20261211);
  const pool = buildUsernames(420);
  const pick = (probability: number) => random() < probability;
  const daysAgo = (min: number, max: number) => now - Math.floor(min + random() * (max - min)) * DAY_MS;

  // Snapshot terbaru: 260 followers dan 320 following dengan irisan yang wajar.
  const mutual = pool.slice(0, 170);
  const onlyFollowing = pool.slice(170, 320);
  const onlyFollowers = pool.slice(320, 410);

  const latestFollowers: AccountEntry[] = [...mutual, ...onlyFollowers].map((username) => ({
    username,
    timestamp: daysAgo(5, 900),
  }));
  const latestFollowing: AccountEntry[] = [...mutual, ...onlyFollowing].map((username) => ({
    username,
    timestamp: daysAgo(10, 1100),
  }));

  // Snapshot lebih lama dibentuk dengan "memutar balik" sebagian perubahan.
  const rewind = (
    followers: AccountEntry[],
    following: AccountEntry[],
    age: number,
    extra: string[],
  ): DemoSnapshotData => {
    const createdAt = now - age * DAY_MS;
    const olderFollowers = followers
      .filter((entry) => entry.timestamp !== null && entry.timestamp < createdAt && !pick(0.02))
      .concat(extra.map((username) => ({ username, timestamp: createdAt - 200 * DAY_MS })));
    const olderFollowing = following.filter(
      (entry) => entry.timestamp !== null && entry.timestamp < createdAt,
    );
    return { createdAt, followers: olderFollowers, following: olderFollowing };
  };

  const lostRecently = pool.slice(410, 416);
  const lostEarlier = pool.slice(416, 420);
  const middle = rewind(latestFollowers, latestFollowing, 30, lostRecently);
  const oldest = rewind(middle.followers, middle.following, 60, lostEarlier);
  oldest.createdAt = now - 90 * DAY_MS;

  // Interaksi: sebagian akun sering, sebagian jarang, sisanya tidak tercatat sama sekali.
  const events: InteractionEvent[] = [];
  for (const [index, entry] of latestFollowing.entries()) {
    const frequent = index % 7 === 0;
    const occasional = index % 5 === 0;
    if (!frequent && !occasional) continue;
    const likes = frequent ? 6 + Math.floor(random() * 18) : 1 + Math.floor(random() * 2);
    const comments = frequent ? Math.floor(random() * 6) : 0;
    for (let i = 0; i < likes; i += 1) {
      events.push({ username: entry.username, timestamp: daysAgo(1, frequent ? 170 : 240), kind: 'like' });
    }
    for (let i = 0; i < comments; i += 1) {
      events.push({ username: entry.username, timestamp: daysAgo(1, 170), kind: 'comment' });
    }
  }

  return {
    snapshots: [oldest, middle, { createdAt: now, followers: latestFollowers, following: latestFollowing }],
    events,
    asOf: now,
  };
}
