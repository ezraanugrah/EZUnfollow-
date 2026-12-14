import { describe, expect, it } from 'vitest';
import { DAY_MS } from '../../src/lib/dates';
import {
  interactionCounts,
  interactionRange,
  lowInteractionAccounts,
  PERIODS,
  resolveAsOf,
  summarizeInteractions,
  topAccounts,
} from '../../src/lib/interactions';
import type { InteractionData, InteractionEvent, InteractionKind } from '../../src/types';

const AS_OF = Date.UTC(2026, 10, 20, 8, 0, 0);

/** Kejadian `daysAgo` hari sebelum tanggal acuan; `null` = tanpa tanggal. */
const event = (username: string, daysAgo: number | null, kind: InteractionKind = 'like'): InteractionEvent => ({
  username,
  timestamp: daysAgo === null ? null : AS_OF - daysAgo * DAY_MS,
  kind,
});

const EVENTS: InteractionEvent[] = [
  event('sering', 1),
  event('sering', 10, 'comment'),
  event('sering', 45),
  event('sering', 100),
  event('sering', 400),
  event('batas', 30),
  event('lewat', 31),
  event('lama', 200, 'comment'),
  event('tanpa_tanggal', null),
  event('tanpa_tanggal', null, 'comment'),
  event('masa_depan', -3),
];

const totalOf = (map: ReadonlyMap<string, { total: number }>) =>
  Array.from(map.values()).reduce((sum, summary) => sum + summary.total, 0);

describe('PERIODS', () => {
  it('menyediakan 30/60/90/180 hari dan semua', () => {
    expect(PERIODS).toEqual([30, 60, 90, 180, 'all']);
  });
});

describe('summarizeInteractions', () => {
  it('menghitung per akun dalam jendela [acuan − N hari, acuan]', () => {
    const summary = summarizeInteractions(EVENTS, 30, AS_OF);
    expect(Array.from(summary.keys()).sort()).toEqual(['batas', 'sering']);
    expect(summary.get('sering')).toEqual({
      username: 'sering',
      likes: 1,
      comments: 1,
      total: 2,
      last: AS_OF - DAY_MS,
    });
    // Tepat di batas 30 hari masih ikut; 31 hari tidak.
    expect(summary.get('batas')?.total).toBe(1);
    expect(summary.has('lewat')).toBe(false);
  });

  it('jendela yang lebih lebar memuat lebih banyak kejadian', () => {
    expect(totalOf(summarizeInteractions(EVENTS, 30, AS_OF))).toBe(3);
    expect(totalOf(summarizeInteractions(EVENTS, 60, AS_OF))).toBe(5);
    expect(totalOf(summarizeInteractions(EVENTS, 90, AS_OF))).toBe(5);
    expect(totalOf(summarizeInteractions(EVENTS, 180, AS_OF))).toBe(6);
    expect(totalOf(summarizeInteractions(EVENTS, 'all', AS_OF))).toBe(EVENTS.length);
  });

  it('kejadian tanpa tanggal hanya dihitung pada periode "all"', () => {
    for (const period of [30, 60, 90, 180] as const) {
      expect(summarizeInteractions(EVENTS, period, AS_OF).has('tanpa_tanggal')).toBe(false);
    }
    expect(summarizeInteractions(EVENTS, 'all', AS_OF).get('tanpa_tanggal')).toEqual({
      username: 'tanpa_tanggal',
      likes: 1,
      comments: 1,
      total: 2,
      last: null,
    });
  });

  it('kejadian setelah tanggal acuan tidak masuk periode berbatas', () => {
    expect(summarizeInteractions(EVENTS, 180, AS_OF).has('masa_depan')).toBe(false);
    expect(summarizeInteractions(EVENTS, 'all', AS_OF).has('masa_depan')).toBe(true);
  });

  it('mencatat waktu interaksi terakhir pada periode itu', () => {
    expect(summarizeInteractions(EVENTS, 'all', AS_OF).get('sering')?.last).toBe(AS_OF - DAY_MS);
    expect(summarizeInteractions([event('a', 50), event('a', 20), event('a', 70)], 90, AS_OF).get('a')?.last).toBe(
      AS_OF - 20 * DAY_MS,
    );
  });

  it('tanpa kejadian → peta kosong', () => {
    expect(summarizeInteractions([], 'all', AS_OF).size).toBe(0);
  });
});

describe('interactionRange', () => {
  it('melaporkan rentang yang benar-benar tersedia di data', () => {
    expect(interactionRange(EVENTS)).toEqual({
      from: AS_OF - 400 * DAY_MS,
      to: AS_OF + 3 * DAY_MS,
      dated: 9,
      undated: 2,
      likes: 8,
      comments: 3,
    });
  });

  it('data kosong atau tanpa tanggal tidak punya rentang', () => {
    expect(interactionRange([])).toEqual({ from: null, to: null, dated: 0, undated: 0, likes: 0, comments: 0 });
    expect(interactionRange([event('a', null)])).toMatchObject({ from: null, to: null, dated: 0, undated: 1 });
  });
});

describe('topAccounts', () => {
  const summaries = summarizeInteractions(
    [
      event('alya', 1),
      event('alya', 2),
      event('alya', 3, 'comment'),
      event('bima', 1),
      event('bima', 2),
      event('citra', 1, 'comment'),
      event('citra', 2, 'comment'),
      event('citra', 3, 'comment'),
    ],
    'all',
    AS_OF,
  );

  it('mengurutkan menurut like, komentar, atau total', () => {
    expect(topAccounts(summaries, 'likes').map((item) => item.username)).toEqual(['alya', 'bima']);
    expect(topAccounts(summaries, 'comments').map((item) => item.username)).toEqual(['citra', 'alya']);
    expect(topAccounts(summaries, 'total').map((item) => item.username)).toEqual(['alya', 'citra', 'bima']);
  });

  it('akun dengan nilai nol tidak ditampilkan; seri diurutkan menurut username', () => {
    expect(topAccounts(summaries, 'likes').some((item) => item.username === 'citra')).toBe(false);
    const tie = summarizeInteractions([event('zeta', 1), event('alfa', 1)], 'all', AS_OF);
    expect(topAccounts(tie, 'likes').map((item) => item.username)).toEqual(['alfa', 'zeta']);
  });
});

describe('lowInteractionAccounts', () => {
  const following = [
    { username: 'ramai', timestamp: 1 },
    { username: 'sedikit', timestamp: 2 },
    { username: 'nol_b', timestamp: null },
    { username: 'nol_a', timestamp: 4 },
    { username: 'pas_batas', timestamp: 5 },
  ];
  const summaries = summarizeInteractions(
    [
      event('ramai', 1),
      event('ramai', 2),
      event('ramai', 3),
      event('sedikit', 1),
      event('pas_batas', 1),
      event('pas_batas', 2),
      event('bukan_following', 1),
    ],
    'all',
    AS_OF,
  );

  it('memuat akun yang diikuti dengan interaksi tercatat ≤ ambang, paling sedikit dulu', () => {
    const rows = lowInteractionAccounts(following, summaries);
    expect(rows.map((row) => [row.username, row.total])).toEqual([
      ['nol_a', 0],
      ['nol_b', 0],
      ['sedikit', 1],
      ['pas_batas', 2],
    ]);
  });

  it('"0 tercatat" tidak punya ringkasan — bukan bukti tidak pernah berinteraksi', () => {
    const rows = lowInteractionAccounts(following, summaries);
    expect(rows[0]).toEqual({ username: 'nol_a', followedAt: 4, summary: null, total: 0 });
    expect(rows[2]?.summary).toMatchObject({ username: 'sedikit', total: 1 });
  });

  it('ambang bisa diatur dan hanya menilai akun yang diikuti', () => {
    expect(lowInteractionAccounts(following, summaries, 0).map((row) => row.username)).toEqual(['nol_a', 'nol_b']);
    expect(lowInteractionAccounts(following, summaries, 10)).toHaveLength(following.length);
    expect(lowInteractionAccounts(following, summaries, 10).some((row) => row.username === 'bukan_following')).toBe(false);
  });
});

describe('interactionCounts', () => {
  const data = (overrides: Partial<InteractionData> = {}): InteractionData => ({
    importedAt: AS_OF,
    asOf: AS_OF,
    source: 'import',
    hasLikes: true,
    hasComments: true,
    events: EVENTS,
    files: ['liked_posts.json'],
    ...overrides,
  });

  it('null bila data interaksi tidak tersedia', () => {
    expect(interactionCounts(null, 90)).toBeNull();
    expect(interactionCounts(data({ hasLikes: false, hasComments: false }), 90)).toBeNull();
  });

  it('jumlah per username pada periode acuan', () => {
    const counts = interactionCounts(data(), 90);
    expect(counts).not.toBeNull();
    expect(Object.fromEntries(counts ?? [])).toEqual({ sering: 3, batas: 1, lewat: 1 });
  });

  it('tersedia walau hanya salah satu jenis data yang ada', () => {
    expect(interactionCounts(data({ hasComments: false }), 'all')?.get('sering')).toBe(5);
    expect(interactionCounts(data({ hasLikes: false, events: [] }), 'all')?.size).toBe(0);
  });
});

describe('resolveAsOf', () => {
  const now = AS_OF + 10 * DAY_MS;

  it('memakai tanggal file bila masuk akal', () => {
    expect(resolveAsOf([event('a', 5)], AS_OF, now)).toBe(AS_OF);
  });

  it('memakai "sekarang" bila tanggal file tidak ada atau nol', () => {
    expect(resolveAsOf([event('a', 5)], null, now)).toBe(now);
    expect(resolveAsOf([event('a', 5)], 0, now)).toBe(now);
    expect(resolveAsOf([], null, now)).toBe(now);
  });

  it('tidak lebih lambat dari sekarang', () => {
    expect(resolveAsOf([], now + 50 * DAY_MS, now)).toBe(now);
  });

  it('tidak lebih awal dari kejadian terbaru', () => {
    expect(resolveAsOf([event('a', -2), event('a', 9)], AS_OF, now)).toBe(AS_OF + 2 * DAY_MS);
  });

  it('kejadian "masa depan" tidak mendorong tanggal acuan melewati sekarang', () => {
    expect(resolveAsOf([event('a', -30)], AS_OF, now)).toBe(now);
  });

  it('kejadian tanpa tanggal diabaikan', () => {
    expect(resolveAsOf([event('a', null)], AS_OF, now)).toBe(AS_OF);
  });
});
