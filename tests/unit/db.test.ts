import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearEverything,
  clearStores,
  closeDatabase,
  DB_NAME,
  DB_VERSION,
  deleteMany,
  deleteValue,
  getAll,
  getValue,
  put,
  putMany,
  setValue,
  STORE_NAMES,
} from '../../src/lib/db';
import { computeStats } from '../../src/lib/analysis';
import type { AccountTag, CleanupItem, Snapshot } from '../../src/types';
import { resetDatabase } from '../helpers/db';

const tag = (username: string, favorite = false): AccountTag => ({
  username,
  favorite,
  whitelist: false,
  feed: null,
  feedDoneAt: null,
  updatedAt: 1,
});

const byUsername = (a: { username: string }, b: { username: string }) => a.username.localeCompare(b.username);

beforeEach(async () => {
  await resetDatabase();
});

afterEach(async () => {
  vi.unstubAllGlobals();
  await closeDatabase();
});

describe('skema', () => {
  it('membuat kelima object store dengan kunci yang benar', async () => {
    await getAll('tags');
    await closeDatabase();

    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(DB_NAME);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      expect(database.version).toBe(DB_VERSION);
      expect(Array.from(database.objectStoreNames).sort()).toEqual([...STORE_NAMES].sort());
      const transaction = database.transaction(Array.from(database.objectStoreNames), 'readonly');
      const keyPaths = Object.fromEntries(STORE_NAMES.map((name) => [name, transaction.objectStore(name).keyPath]));
      expect(keyPaths).toEqual({ snapshots: 'id', tags: 'username', cleanup: 'username', activity: 'id', kv: 'key' });
    } finally {
      database.close();
    }
  });

  it('nama database dan daftar store tetap', () => {
    expect(DB_NAME).toBe('ezunfollow');
    expect(STORE_NAMES).toEqual(['snapshots', 'tags', 'cleanup', 'activity', 'kv']);
  });
});

describe('put / putMany / getAll', () => {
  it('store baru kosong', async () => {
    for (const store of STORE_NAMES) expect(await getAll(store)).toEqual([]);
  });

  it('menyimpan banyak nilai dan membacanya kembali', async () => {
    await putMany('tags', [tag('ezfx_b'), tag('ezfx_a', true)]);
    const stored = await getAll<AccountTag>('tags');
    expect(stored.sort(byUsername)).toEqual([tag('ezfx_a', true), tag('ezfx_b')]);
  });

  it('nilai dengan kunci yang sama ditimpa', async () => {
    await put('tags', tag('ezfx_a'));
    await put('tags', tag('ezfx_a', true));
    expect(await getAll<AccountTag>('tags')).toEqual([tag('ezfx_a', true)]);
  });

  it('snapshot besar bersarang tersimpan utuh', async () => {
    const followers = Array.from({ length: 500 }, (_, index) => ({ username: `ezfx_f${index}`, timestamp: index || null }));
    const following = Array.from({ length: 400 }, (_, index) => ({ username: `ezfx_g${index}`, timestamp: 1000 + index }));
    const snapshot: Snapshot = {
      id: 'snap-1',
      createdAt: 1_795_161_600_000,
      source: 'import',
      files: ['followers_1.json', 'following.json'],
      followers,
      following,
      stats: computeStats(followers, following),
    };
    await put('snapshots', snapshot);
    expect(await getAll<Snapshot>('snapshots')).toEqual([snapshot]);
  });

  it('store saling terpisah', async () => {
    const item: CleanupItem = { username: 'ezfx_a', status: 'queued', addedAt: 1, reviewedAt: null, unfollowedAt: null };
    await put('tags', tag('ezfx_a'));
    await put('cleanup', item);
    expect(await getAll('tags')).toEqual([tag('ezfx_a')]);
    expect(await getAll('cleanup')).toEqual([item]);
    expect(await getAll('activity')).toEqual([]);
  });

  it('data bertahan setelah koneksi ditutup dan dibuka lagi', async () => {
    await put('tags', tag('ezfx_a', true));
    await closeDatabase();
    expect(await getAll<AccountTag>('tags')).toEqual([tag('ezfx_a', true)]);
  });

  it('nilai tanpa kunci ditolak, dan database tetap bisa dipakai', async () => {
    await put('tags', tag('ezfx_a'));
    await expect(put('tags', { favorite: true })).rejects.toBeDefined();
    expect(await getAll<AccountTag>('tags')).toEqual([tag('ezfx_a')]);
    await put('tags', tag('ezfx_b'));
    expect(await getAll('tags')).toHaveLength(2);
  });
});

describe('deleteMany / clearStores / clearEverything', () => {
  beforeEach(async () => {
    await putMany('tags', [tag('ezfx_a'), tag('ezfx_b'), tag('ezfx_c')]);
    await put('activity', { id: 'act-1', at: 1, type: 'import' });
    await setValue('settings', { keepHistory: true, maxSnapshots: 20 });
  });

  it('menghapus hanya kunci yang diminta', async () => {
    await deleteMany('tags', ['ezfx_a', 'ezfx_c', 'tidak_ada']);
    expect(await getAll<AccountTag>('tags')).toEqual([tag('ezfx_b')]);
    expect(await getAll('activity')).toHaveLength(1);
  });

  it('mengosongkan hanya store yang diminta', async () => {
    await clearStores(['tags']);
    expect(await getAll('tags')).toEqual([]);
    expect(await getAll('activity')).toHaveLength(1);
    expect(await getValue('settings')).toEqual({ keepHistory: true, maxSnapshots: 20 });
  });

  it('clearEverything menghapus seluruh data aplikasi', async () => {
    await clearEverything();
    for (const store of STORE_NAMES) expect(await getAll(store)).toEqual([]);
    expect(await getValue('settings')).toBeUndefined();
  });
});

describe('getValue / setValue / deleteValue', () => {
  it('menyimpan dan membaca nilai per kunci', async () => {
    await setValue('settings', { keepHistory: false, maxSnapshots: 5 });
    await setValue('interactions', { events: [{ username: 'ezfx_a', timestamp: null, kind: 'like' }] });
    expect(await getValue('settings')).toEqual({ keepHistory: false, maxSnapshots: 5 });
    expect(await getValue('interactions')).toEqual({ events: [{ username: 'ezfx_a', timestamp: null, kind: 'like' }] });
  });

  it('kunci yang belum ada menghasilkan undefined', async () => {
    expect(await getValue('belum_ada')).toBeUndefined();
  });

  it('menimpa dan menghapus nilai', async () => {
    await setValue('settings', 1);
    await setValue('settings', 2);
    expect(await getValue<number>('settings')).toBe(2);
    await deleteValue('settings');
    expect(await getValue('settings')).toBeUndefined();
  });

  it('nilai falsy tetap tersimpan', async () => {
    await setValue('nol', 0);
    await setValue('salah', false);
    await setValue('kosong', '');
    expect(await getValue('nol')).toBe(0);
    expect(await getValue('salah')).toBe(false);
    expect(await getValue('kosong')).toBe('');
  });
});

describe('IndexedDB tidak tersedia', () => {
  it('menolak dengan pesan yang jelas, lalu pulih saat tersedia lagi', async () => {
    await closeDatabase();
    vi.stubGlobal('indexedDB', undefined);
    await expect(getAll('tags')).rejects.toThrow('indexeddb_unavailable');
    await expect(setValue('settings', 1)).rejects.toThrow('indexeddb_unavailable');

    vi.unstubAllGlobals();
    await put('tags', tag('ezfx_a'));
    expect(await getAll('tags')).toHaveLength(1);
  });

  it('operasi tanpa isi tidak menyentuh database sama sekali', async () => {
    await closeDatabase();
    vi.stubGlobal('indexedDB', undefined);
    await expect(putMany('tags', [])).resolves.toBeUndefined();
    await expect(deleteMany('tags', [])).resolves.toBeUndefined();
    await expect(clearStores([])).resolves.toBeUndefined();
    await expect(closeDatabase()).resolves.toBeUndefined();
  });
});
