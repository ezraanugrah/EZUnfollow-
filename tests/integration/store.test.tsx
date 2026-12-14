/**
 * Tes integrasi App Store: importer → store → IndexedDB (tiruan) → muat ulang.
 * Semua data berasal dari fixture sintetis; `manifest.json` adalah kunci jawabannya.
 */
import { act, renderHook, type RenderHookResult, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as db from '../../src/lib/db';
import { analyzeFiles } from '../../src/lib/importer';
import { type AppStore, AppStoreProvider, type SaveImportOutcome, useAppStore } from '../../src/store/AppStore';
import { verifyUnfollow } from '../../src/store/selectors';
import type { AccountTag, CleanupItem, Snapshot } from '../../src/types';
import { resetDatabase } from '../helpers/db';
import { EXPORT_A_JSON, EXPORT_B_JSON, fixtureFiles, manifest, usernamesOf, ZIP_A, ZIP_B } from '../helpers/fixtures';

type StoreView = RenderHookResult<AppStore, unknown>;

const DAY = 24 * 60 * 60 * 1000;
const wrapper = ({ children }: { children: ReactNode }) => <AppStoreProvider>{children}</AppStoreProvider>;
const sorted = (values: readonly string[]) => values.slice().sort();

async function mountStore(expected: AppStore['status'] = 'ready'): Promise<StoreView> {
  const view = renderHook(() => useAppStore(), { wrapper });
  await waitFor(() => expect(view.result.current.status).toBe(expected));
  return view;
}

async function importFixtures(view: StoreView, relatives: readonly string[]): Promise<SaveImportOutcome> {
  const result = await analyzeFiles(fixtureFiles(relatives));
  let outcome: SaveImportOutcome | undefined;
  await act(async () => {
    outcome = await view.result.current.saveImport(result);
  });
  if (!outcome) throw new Error('saveImport tidak mengembalikan hasil');
  return outcome;
}

/** Menjalankan aksi store di dalam `act` dan mengembalikan hasilnya. */
async function run<T>(action: () => Promise<T>): Promise<T> {
  let value: T | undefined;
  await act(async () => {
    value = await action();
  });
  return value as T;
}

beforeEach(async () => {
  await resetDatabase();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('keadaan awal', () => {
  it('siap dipakai dan kosong', async () => {
    const { result } = await mountStore();
    expect(result.current.hasData).toBe(false);
    expect(result.current.isDemo).toBe(false);
    expect(result.current.latest).toBeNull();
    expect(result.current.diff).toBeNull();
    expect(result.current.interactionCounts).toBeNull();
    expect(result.current.recommendations).toEqual([]);
    expect(result.current.settings).toEqual({ keepHistory: true, maxSnapshots: 20 });
  });

  it('menolak dipakai di luar provider', () => {
    const silence = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => renderHook(() => useAppStore())).toThrow();
    silence.mockRestore();
  });
});

describe('impor', () => {
  it('menyimpan snapshot dan menghitung relasi sesuai manifest', async () => {
    const view = await mountStore();
    const outcome = await importFixtures(view, EXPORT_A_JSON);

    expect(outcome).toEqual({
      snapshot: 'saved',
      followers: manifest.exportA.stats.followers,
      following: manifest.exportA.stats.following,
      interactionsSaved: false,
      replacedDemo: false,
    });
    const store = view.result.current;
    expect(store.hasData).toBe(true);
    expect(store.latest?.source).toBe('import');
    expect(store.latest?.stats).toEqual(manifest.exportA.stats);
    expect(usernamesOf(store.relations.followers)).toEqual(sorted(manifest.exportA.followers));
    expect(usernamesOf(store.relations.following)).toEqual(sorted(manifest.exportA.following));
    expect(store.activity[0]).toMatchObject({ type: 'import', count: 2 });
    // Tanpa data like/komentar, interaksi tetap "tidak tersedia" — bukan nol.
    expect(store.interactions).toBeNull();
    expect(store.interactionCounts).toBeNull();
  });

  it('impor kedua menghasilkan perbandingan snapshot yang cocok dengan manifest', async () => {
    const view = await mountStore();
    await importFixtures(view, [ZIP_A]);
    const outcome = await importFixtures(view, [ZIP_B]);

    expect(outcome.snapshot).toBe('saved');
    expect(outcome.interactionsSaved).toBe(true);
    const store = view.result.current;
    expect(store.snapshots).toHaveLength(2);
    expect(store.previous?.stats).toEqual(manifest.exportA.stats);
    expect(store.latest?.stats).toEqual(manifest.exportB.stats);

    expect(usernamesOf(store.relations.mutual)).toEqual(sorted(manifest.exportB.mutual));
    expect(usernamesOf(store.relations.notFollowingBack)).toEqual(sorted(manifest.exportB.notFollowingBack));
    expect(usernamesOf(store.relations.notFollowedBack)).toEqual(sorted(manifest.exportB.notFollowedBack));

    expect(usernamesOf(store.diff?.newFollowers)).toEqual(sorted(manifest.diff.newFollowers));
    expect(usernamesOf(store.diff?.lostFollowers)).toEqual(sorted(manifest.diff.lostFollowers));
    expect(usernamesOf(store.diff?.newFollowing)).toEqual(sorted(manifest.diff.newFollowing));
    expect(usernamesOf(store.diff?.removedFollowing)).toEqual(sorted(manifest.diff.removedFollowing));

    const events = store.interactions?.events ?? [];
    expect(events.filter((event) => event.kind === 'like')).toHaveLength(manifest.interactions.likes);
    expect(events.filter((event) => event.kind === 'comment')).toHaveLength(manifest.interactions.comments);
    expect(store.interactions?.asOf).toBe(manifest.interactions.asOf);
    expect(store.interactionCounts).not.toBeNull();
  });

  it('ZIP dan JSON lepas dari ekspor yang sama menghasilkan snapshot yang sama', async () => {
    const view = await mountStore();
    await importFixtures(view, [ZIP_B]);
    const outcome = await importFixtures(view, EXPORT_B_JSON);

    expect(outcome.snapshot).toBe('unchanged');
    expect(view.result.current.snapshots).toHaveLength(1);
    // Impor tetap tercatat di log walau snapshot tidak bertambah.
    expect(view.result.current.activity.filter((entry) => entry.type === 'import')).toHaveLength(2);
  });

  it('hanya menyimpan interaksi bila snapshot tidak lengkap', async () => {
    const view = await mountStore();
    const outcome = await importFixtures(view, ['export-b/liked_posts.json']);

    expect(outcome.snapshot).toBe('skipped');
    expect(outcome.interactionsSaved).toBe(true);
    const store = view.result.current;
    expect(store.snapshots).toHaveLength(0);
    expect(store.interactions?.hasLikes).toBe(true);
    expect(store.interactions?.hasComments).toBe(false);
    expect(store.hasData).toBe(true);
  });

  it('tidak menyimpan apa pun dari file yang tidak dikenali', async () => {
    const view = await mountStore();
    const outcome = await importFixtures(view, ['invalid/not-instagram.json', 'invalid/broken.json']);

    expect(outcome.snapshot).toBe('skipped');
    expect(outcome.interactionsSaved).toBe(false);
    expect(view.result.current.hasData).toBe(false);
    expect(view.result.current.activity).toEqual([]);
    expect(await db.getAll('snapshots')).toEqual([]);
  });
});

describe('persistensi IndexedDB', () => {
  it('memuat kembali seluruh data setelah aplikasi dibuka ulang', async () => {
    const first = await mountStore();
    await importFixtures(first, [ZIP_A]);
    await importFixtures(first, [ZIP_B]);
    const [queued, favorite, whitelisted] = manifest.exportB.notFollowingBack as [string, string, string];
    await run(() => first.result.current.addToQueue([queued]));
    await run(() => first.result.current.setFavorite([favorite], true));
    await run(() => first.result.current.setWhitelist([whitelisted], true));
    await run(() => first.result.current.updateSettings({ maxSnapshots: 10 }));
    const before = first.result.current;
    first.unmount();
    await db.closeDatabase();

    const second = await mountStore();
    const after = second.result.current;
    expect(after.snapshots.map((snapshot) => snapshot.id)).toEqual(before.snapshots.map((snapshot) => snapshot.id));
    expect(after.latest?.stats).toEqual(manifest.exportB.stats);
    expect(after.cleanup.get(queued)?.status).toBe('queued');
    expect(after.tags.get(favorite)?.favorite).toBe(true);
    expect(after.tags.get(whitelisted)?.whitelist).toBe(true);
    expect(after.settings.maxSnapshots).toBe(10);
    expect(after.interactions?.events).toHaveLength(before.interactions?.events.length ?? -1);
    expect(after.activity.map((entry) => entry.id).sort()).toEqual(before.activity.map((entry) => entry.id).sort());
  });

  it('tetap berjalan di memori saat IndexedDB diblokir', async () => {
    vi.stubGlobal('indexedDB', {
      open() {
        throw new Error('IndexedDB diblokir');
      },
    });
    const view = await mountStore('error');
    const outcome = await importFixtures(view, [ZIP_B]);

    expect(outcome.snapshot).toBe('saved');
    expect(view.result.current.latest?.stats).toEqual(manifest.exportB.stats);
    const target = manifest.exportB.notFollowingBack[0] as string;
    expect(await run(() => view.result.current.addToQueue([target]))).toEqual({ added: 1, skipped: 0 });
    expect(view.result.current.cleanup.get(target)?.status).toBe('queued');
  });
});

describe('data contoh', () => {
  it('dimuat sebagai data sintetis dan diganti seluruhnya oleh impor asli', async () => {
    const view = await mountStore();
    await run(() => view.result.current.loadDemo());

    let store = view.result.current;
    expect(store.isDemo).toBe(true);
    expect(store.snapshots).toHaveLength(3);
    expect(store.snapshots.every((snapshot) => snapshot.source === 'demo')).toBe(true);
    expect(store.latest?.followers.every((entry) => entry.username.startsWith('ezdemo_'))).toBe(true);
    const demoAccount = store.relations.notFollowingBack[0]?.username as string;
    await run(() => view.result.current.addToQueue([demoAccount]));
    await run(() => view.result.current.setFavorite([store.relations.mutual[0]?.username as string], true));

    const outcome = await importFixtures(view, [ZIP_A]);
    store = view.result.current;
    expect(outcome.replacedDemo).toBe(true);
    expect(store.isDemo).toBe(false);
    expect(store.snapshots).toHaveLength(1);
    expect(store.latest?.stats).toEqual(manifest.exportA.stats);
    // Tanda, antrean, dan interaksi milik data contoh tidak boleh tersisa.
    expect(store.tags.size).toBe(0);
    expect(store.cleanup.size).toBe(0);
    expect(store.interactions).toBeNull();
    expect((await db.getAll<Snapshot>('snapshots')).map((snapshot) => snapshot.source)).toEqual(['import']);
    expect(await db.getAll<CleanupItem>('cleanup')).toEqual([]);
    expect(await db.getAll<AccountTag>('tags')).toEqual([]);
  });
});

describe('antrean cleanup', () => {
  it('hanya menerima akun yang diikuti, tidak terlindungi, dan belum ada di antrean', async () => {
    const view = await mountStore();
    await importFixtures(view, [ZIP_B]);
    const [target, whitelisted, favorite] = manifest.exportB.notFollowingBack as [string, string, string];
    const notFollowed = manifest.exportB.notFollowedBack[0] as string;
    await run(() => view.result.current.setWhitelist([whitelisted], true));
    await run(() => view.result.current.setFavorite([favorite], true));

    const outcome = await run(() =>
      view.result.current.addToQueue([target, target, whitelisted, favorite, notFollowed, 'ezfx_tidak_ada']),
    );
    expect(outcome).toEqual({ added: 1, skipped: 4 });
    expect(Array.from(view.result.current.cleanup.keys())).toEqual([target]);

    expect(await run(() => view.result.current.addToQueue([target]))).toEqual({ added: 0, skipped: 1 });
    expect(view.result.current.activity.filter((entry) => entry.type === 'queue_added')).toHaveLength(1);
  });

  it('menjalani siklus antre → ditinjau → di-unfollow → dibatalkan', async () => {
    const view = await mountStore();
    await importFixtures(view, [ZIP_B]);
    const target = manifest.exportB.notFollowingBack[0] as string;
    await run(() => view.result.current.addToQueue([target]));

    await run(() => view.result.current.markReviewed([target]));
    expect(view.result.current.cleanup.get(target)).toMatchObject({ status: 'reviewed', unfollowedAt: null });
    expect(view.result.current.cleanup.get(target)?.reviewedAt).not.toBeNull();

    await run(() => view.result.current.markUnfollowed([target]));
    expect(view.result.current.cleanup.get(target)?.status).toBe('unfollowed');
    expect(view.result.current.cleanup.get(target)?.unfollowedAt).not.toBeNull();
    // Akun yang sudah ditandai tidak direkomendasikan lagi.
    expect(view.result.current.recommendations.some((rec) => rec.username === target)).toBe(false);

    await run(() => view.result.current.undoCleanup([target]));
    expect(view.result.current.cleanup.get(target)).toMatchObject({
      status: 'queued',
      reviewedAt: null,
      unfollowedAt: null,
    });
    expect((await db.getAll<CleanupItem>('cleanup'))[0]).toMatchObject({ username: target, status: 'queued' });
    expect(view.result.current.activity.map((entry) => entry.type).slice(0, 4)).toEqual([
      'undone',
      'unfollowed',
      'reviewed',
      'queue_added',
    ]);
  });

  it('"Pertahankan" mengeluarkan akun dari antrean dan dari rekomendasi', async () => {
    const view = await mountStore();
    await importFixtures(view, [ZIP_B]);
    const target = manifest.exportB.notFollowingBack[0] as string;
    expect(view.result.current.recommendations.some((rec) => rec.username === target)).toBe(true);
    await run(() => view.result.current.addToQueue([target]));

    await run(() => view.result.current.keepAccounts([target]));
    const store = view.result.current;
    expect(store.cleanup.has(target)).toBe(false);
    expect(store.tags.get(target)?.feed).toBe('keep');
    expect(store.recommendations.some((rec) => rec.username === target)).toBe(false);
    expect(store.activity[0]).toMatchObject({ type: 'kept', username: target });
    // "Pertahankan" hanya menyaring rekomendasi; pengguna tetap boleh mengantrekannya sendiri.
    expect(await run(() => view.result.current.addToQueue([target]))).toEqual({ added: 1, skipped: 0 });
  });

  it('mengeluarkan akun dari antrean tanpa menandainya', async () => {
    const view = await mountStore();
    await importFixtures(view, [ZIP_B]);
    const target = manifest.exportB.notFollowingBack[0] as string;
    await run(() => view.result.current.addToQueue([target]));
    await run(() => view.result.current.removeFromQueue([target]));

    expect(view.result.current.cleanup.size).toBe(0);
    expect(view.result.current.tags.has(target)).toBe(false);
    expect(view.result.current.recommendations.some((rec) => rec.username === target)).toBe(true);
    expect(await db.getAll('cleanup')).toEqual([]);
  });

  it('memverifikasi unfollow hanya dari impor yang dilakukan sesudahnya', async () => {
    const clock = vi.spyOn(Date, 'now');
    const start = manifest.exportA.createdAt;
    clock.mockReturnValue(start);
    const view = await mountStore();
    await importFixtures(view, [ZIP_A]);

    const gone = manifest.diff.removedFollowing[0] as string;
    const stillThere = manifest.exportA.following.find(
      (username) => manifest.exportB.following.includes(username) && !manifest.exportA.followers.includes(username),
    ) as string;
    clock.mockReturnValue(start + DAY);
    await run(() => view.result.current.addToQueue([gone, stillThere]));
    await run(() => view.result.current.markUnfollowed([gone, stillThere]));

    let store = view.result.current;
    const verdict = (username: string) =>
      verifyUnfollow(store.cleanup.get(username) as CleanupItem, store.latest, store.relations);
    expect(verdict(gone)).toBe('pending');
    expect(verdict(stillThere)).toBe('pending');

    clock.mockReturnValue(start + 2 * DAY);
    await importFixtures(view, [ZIP_B]);
    store = view.result.current;
    expect(verdict(gone)).toBe('verified');
    expect(verdict(stillThere)).toBe('still_following');
  });
});

describe('tanda akun', () => {
  it('favorit dan whitelist melindungi akun dari rekomendasi', async () => {
    const view = await mountStore();
    await importFixtures(view, [ZIP_B]);
    const [favorite, whitelisted] = manifest.exportB.notFollowingBack as [string, string];
    const before = view.result.current.recommendations.length;

    await run(() => view.result.current.setFavorite([favorite], true));
    await run(() => view.result.current.setWhitelist([whitelisted], true));
    let usernames = view.result.current.recommendations.map((rec) => rec.username);
    expect(usernames).not.toContain(favorite);
    expect(usernames).not.toContain(whitelisted);
    expect(usernames).toHaveLength(before - 2);

    // Tanda yang kembali kosong dihapus dari penyimpanan, dan akunnya direkomendasikan lagi.
    await run(() => view.result.current.setFavorite([favorite], false));
    usernames = view.result.current.recommendations.map((rec) => rec.username);
    expect(usernames).toContain(favorite);
    expect(view.result.current.tags.has(favorite)).toBe(false);
    expect((await db.getAll<AccountTag>('tags')).map((tag) => tag.username)).toEqual([whitelisted]);
  });

  it('daftar Feed Manager menambah alasan rekomendasi dan bisa ditandai selesai', async () => {
    const view = await mountStore();
    await importFixtures(view, [ZIP_B]);
    const target = manifest.exportB.mutual[0] as string;

    await run(() => view.result.current.setFeed([target], 'unfollow'));
    const rec = view.result.current.recommendations.find((item) => item.username === target);
    expect(rec?.reasons).toContain('feed_unfollow_list');

    await run(() => view.result.current.setFeed([target], 'mute'));
    await run(() => view.result.current.setFeedDone([target], true));
    expect(view.result.current.tags.get(target)).toMatchObject({ feed: 'mute' });
    expect(view.result.current.tags.get(target)?.feedDoneAt).not.toBeNull();

    await run(() => view.result.current.setFeed([target], null));
    expect(view.result.current.tags.has(target)).toBe(false);
  });
});

describe('riwayat dan pengaturan', () => {
  it('membatasi jumlah snapshot sesuai pengaturan', async () => {
    const view = await mountStore();
    await run(() => view.result.current.updateSettings({ maxSnapshots: 1 }));
    await importFixtures(view, [ZIP_A]);
    await importFixtures(view, [ZIP_B]);

    expect(view.result.current.snapshots).toHaveLength(1);
    expect(view.result.current.latest?.stats).toEqual(manifest.exportB.stats);
    expect(await db.getAll('snapshots')).toHaveLength(1);
  });

  it('hanya menyimpan snapshot terbaru bila riwayat dimatikan', async () => {
    const view = await mountStore();
    await run(() => view.result.current.updateSettings({ keepHistory: false }));
    await importFixtures(view, [ZIP_A]);
    await importFixtures(view, [ZIP_B]);

    expect(view.result.current.snapshots).toHaveLength(1);
    expect(view.result.current.diff).toBeNull();
    expect(await db.getValue('settings')).toEqual({ keepHistory: false, maxSnapshots: 20 });
  });

  it('menghapus satu snapshot dan membersihkan riwayat', async () => {
    const view = await mountStore();
    await importFixtures(view, [ZIP_A]);
    await importFixtures(view, [ZIP_B]);
    const older = view.result.current.snapshots[0] as Snapshot;

    await run(() => view.result.current.deleteSnapshot(older.id));
    expect(view.result.current.snapshots).toHaveLength(1);
    expect(view.result.current.latest?.stats).toEqual(manifest.exportB.stats);
    expect(view.result.current.activity[0]?.type).toBe('snapshot_deleted');

    await importFixtures(view, [ZIP_A]);
    expect(view.result.current.snapshots).toHaveLength(2);
    await run(() => view.result.current.clearHistory());
    expect(view.result.current.snapshots).toHaveLength(1);
    expect(view.result.current.latest?.stats).toEqual(manifest.exportA.stats);
    expect(view.result.current.activity).toEqual([]);
    expect(await db.getAll('activity')).toEqual([]);
    expect(await db.getAll('snapshots')).toHaveLength(1);
  });

  it('cadangan memuat seluruh data lokal', async () => {
    const view = await mountStore();
    await importFixtures(view, [ZIP_B]);
    const target = manifest.exportB.notFollowingBack[0] as string;
    await run(() => view.result.current.addToQueue([target]));

    const backup = JSON.parse(view.result.current.buildBackup()) as Record<string, unknown>;
    expect(backup.app).toBe('EZUnfollow');
    expect(backup.snapshots).toHaveLength(1);
    expect(backup.cleanup).toEqual([expect.objectContaining({ username: target, status: 'queued' })]);
    expect(backup.interactions).toMatchObject({ source: 'import' });
  });

  it('"Hapus semua data" mengosongkan state dan IndexedDB', async () => {
    const view = await mountStore();
    await importFixtures(view, [ZIP_A]);
    await importFixtures(view, [ZIP_B]);
    const target = manifest.exportB.notFollowingBack[0] as string;
    await run(() => view.result.current.addToQueue([target]));
    await run(() => view.result.current.setFavorite([manifest.exportB.mutual[0] as string], true));
    await run(() => view.result.current.updateSettings({ maxSnapshots: 5 }));

    await run(() => view.result.current.clearAll());
    const store = view.result.current;
    expect(store.hasData).toBe(false);
    expect(store.snapshots).toEqual([]);
    expect(store.tags.size).toBe(0);
    expect(store.cleanup.size).toBe(0);
    expect(store.activity).toEqual([]);
    expect(store.interactions).toBeNull();
    expect(store.settings).toEqual({ keepHistory: true, maxSnapshots: 20 });
    for (const name of ['snapshots', 'tags', 'cleanup', 'activity', 'kv'] as const) {
      expect(await db.getAll(name)).toEqual([]);
    }

    // Setelah dibuka ulang pun tidak ada yang kembali.
    view.unmount();
    await db.closeDatabase();
    const reopened = await mountStore();
    expect(reopened.result.current.hasData).toBe(false);
  });
});
