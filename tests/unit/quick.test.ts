import { describe, expect, it, vi } from 'vitest';
import { computeRelations } from '../../src/lib/analysis';
import { openProfileTab, pendingQueue, quickCandidates, sessionOrder } from '../../src/lib/quick';
import type { AccountEntry, AccountTag, CleanupItem } from '../../src/types';

const entries = (usernames: readonly string[]): AccountEntry[] =>
  usernames.map((username, index) => ({ username, timestamp: 1000 + index }));

const tag = (username: string, overrides: Partial<AccountTag> = {}): AccountTag => ({
  username,
  favorite: false,
  whitelist: false,
  feed: null,
  feedDoneAt: null,
  updatedAt: 1,
  ...overrides,
});

const item = (username: string, addedAt: number, status: CleanupItem['status'] = 'queued'): CleanupItem => ({
  username,
  status,
  addedAt,
  reviewedAt: status === 'queued' ? null : addedAt,
  unfollowedAt: status === 'unfollowed' ? addedAt : null,
});

const mapOf = <T extends { username: string }>(values: readonly T[]) =>
  new Map(values.map((value) => [value.username, value]));

describe('pendingQueue', () => {
  it('hanya memuat akun yang belum ditandai di-unfollow, urut menurut waktu masuk lalu username', () => {
    const cleanup = mapOf([
      item('ezfx_zeta', 10),
      item('ezfx_done', 5, 'unfollowed'),
      item('ezfx_beta', 20, 'reviewed'),
      item('ezfx_alfa', 20),
    ]);
    expect(pendingQueue(cleanup).map((entry) => entry.username)).toEqual(['ezfx_zeta', 'ezfx_alfa', 'ezfx_beta']);
  });

  it('antrean kosong menghasilkan daftar kosong', () => {
    expect(pendingQueue(new Map())).toEqual([]);
  });
});

describe('quickCandidates', () => {
  // ezfx_teman saling follow; sisanya tidak follow back.
  const relations = computeRelations(
    entries(['ezfx_teman', 'ezfx_pengikut']),
    entries(['ezfx_teman', 'ezfx_a', 'ezfx_b', 'ezfx_c', 'ezfx_d', 'ezfx_e', 'ezfx_f']),
  );

  it('memuat semua akun yang tidak follow back bila belum ada tanda apa pun', () => {
    expect(quickCandidates(relations, new Map(), new Map())).toEqual([
      'ezfx_a',
      'ezfx_b',
      'ezfx_c',
      'ezfx_d',
      'ezfx_e',
      'ezfx_f',
    ]);
  });

  it('melewati favorit, whitelist, daftar "Pertahankan", dan akun yang sudah ada di antrean atau riwayat', () => {
    const tags = mapOf([
      tag('ezfx_a', { favorite: true }),
      tag('ezfx_b', { whitelist: true }),
      tag('ezfx_c', { feed: 'keep' }),
      tag('ezfx_f', { feed: 'mute' }),
    ]);
    const cleanup = mapOf([item('ezfx_d', 1), item('ezfx_e', 2, 'unfollowed')]);
    // Hanya ezfx_f yang tersisa: daftar "Mute" tidak melindungi dari cleanup.
    expect(quickCandidates(relations, tags, cleanup)).toEqual(['ezfx_f']);
  });

  it('tidak pernah memuat akun yang saling follow atau yang tidak kamu ikuti', () => {
    const candidates = quickCandidates(relations, new Map(), new Map());
    expect(candidates).not.toContain('ezfx_teman');
    expect(candidates).not.toContain('ezfx_pengikut');
  });
});

describe('sessionOrder', () => {
  const queue = [item('ezfx_a', 1), item('ezfx_b', 2), item('ezfx_c', 3), item('ezfx_d', 4)];

  it('tanpa akun yang dilewati, urutannya sama dengan antrean', () => {
    expect(sessionOrder(queue, [], null)).toEqual(['ezfx_a', 'ezfx_b', 'ezfx_c', 'ezfx_d']);
  });

  it('akun yang dilewati pindah ke belakang, dalam urutan dilewatinya', () => {
    expect(sessionOrder(queue, ['ezfx_c', 'ezfx_a'], null)).toEqual(['ezfx_b', 'ezfx_d', 'ezfx_c', 'ezfx_a']);
  });

  it('akun yang baru diurungkan tampil paling depan, juga bila sebelumnya dilewati', () => {
    expect(sessionOrder(queue, ['ezfx_a'], 'ezfx_c')).toEqual(['ezfx_c', 'ezfx_b', 'ezfx_d', 'ezfx_a']);
    expect(sessionOrder(queue, ['ezfx_a', 'ezfx_d'], 'ezfx_d')).toEqual(['ezfx_d', 'ezfx_b', 'ezfx_c', 'ezfx_a']);
  });

  it('nama yang sudah tidak ada di antrean diabaikan, dan tidak ada akun yang muncul dua kali', () => {
    const order = sessionOrder(queue, ['ezfx_hilang', 'ezfx_b', 'ezfx_b'], 'ezfx_juga_hilang');
    expect(order).toEqual(['ezfx_a', 'ezfx_c', 'ezfx_d', 'ezfx_b']);
    expect(new Set(order).size).toBe(order.length);
  });
});

describe('openProfileTab', () => {
  it('membuka profil di tab baru tanpa opener dan tanpa referrer', () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    openProfileTab('ezfx_alya.kopi');
    expect(open).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenCalledWith('https://www.instagram.com/ezfx_alya.kopi/', '_blank', 'noopener,noreferrer');
  });

  it('tidak membuka apa pun untuk username yang tidak valid', () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    for (const hostile of ['', '../admin', 'a b', 'user?next=https://evil.example', 'javascript:alert(1)']) {
      openProfileTab(hostile);
    }
    expect(open).not.toHaveBeenCalled();
  });
});
