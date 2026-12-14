/* eslint-disable react-refresh/only-export-components */
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  buildRecommendations,
  compareSnapshots,
  computeRelations,
  computeStats,
  EMPTY_RELATIONS,
  isProtected,
  isSameAsSnapshot,
  type Recommendation,
  type Relations,
  type SnapshotDiff,
} from '../lib/analysis';
import * as db from '../lib/db';
import { buildDemoData } from '../lib/demo';
import type { ImportResult } from '../lib/importer';
import { interactionCounts } from '../lib/interactions';
import {
  type AccountTag,
  type ActivityEntry,
  type ActivityType,
  type AppSettings,
  type CleanupItem,
  DEFAULT_SETTINGS,
  type FeedList,
  type InteractionData,
  type Snapshot,
} from '../types';

/** Periode acuan (hari) untuk alasan "tidak ada interaksi tercatat". */
export const RECOMMENDATION_PERIOD = 90;
const MAX_ACTIVITY = 500;

export interface StoreData {
  /** Urut naik menurut waktu impor; yang terakhir adalah snapshot terbaru. */
  snapshots: Snapshot[];
  tags: ReadonlyMap<string, AccountTag>;
  cleanup: ReadonlyMap<string, CleanupItem>;
  /** Terbaru lebih dulu. */
  activity: ActivityEntry[];
  interactions: InteractionData | null;
  settings: AppSettings;
}

export type StoreStatus = 'loading' | 'ready' | 'error';

export interface SaveImportOutcome {
  snapshot: 'saved' | 'unchanged' | 'skipped';
  followers: number;
  following: number;
  interactionsSaved: boolean;
  replacedDemo: boolean;
}

export interface QueueOutcome {
  added: number;
  skipped: number;
}

export interface AppStore extends StoreData {
  status: StoreStatus;
  latest: Snapshot | null;
  previous: Snapshot | null;
  relations: Relations;
  /** Perbandingan snapshot terbaru dengan sebelumnya; `null` bila belum ada dua snapshot. */
  diff: SnapshotDiff | null;
  recommendations: Recommendation[];
  /** Jumlah interaksi per akun pada periode acuan; `null` bila data tidak tersedia. */
  interactionCounts: ReadonlyMap<string, number> | null;
  hasData: boolean;
  isDemo: boolean;

  saveImport: (result: ImportResult) => Promise<SaveImportOutcome>;
  loadDemo: () => Promise<void>;
  setFavorite: (usernames: readonly string[], value: boolean) => Promise<void>;
  setWhitelist: (usernames: readonly string[], value: boolean) => Promise<void>;
  setFeed: (usernames: readonly string[], list: FeedList | null) => Promise<void>;
  setFeedDone: (usernames: readonly string[], done: boolean) => Promise<void>;
  addToQueue: (usernames: readonly string[]) => Promise<QueueOutcome>;
  removeFromQueue: (usernames: readonly string[]) => Promise<void>;
  keepAccounts: (usernames: readonly string[]) => Promise<void>;
  markReviewed: (usernames: readonly string[]) => Promise<void>;
  /** Hanya dipanggil setelah pengguna mengonfirmasi secara eksplisit. */
  markUnfollowed: (usernames: readonly string[]) => Promise<void>;
  undoCleanup: (usernames: readonly string[]) => Promise<void>;
  deleteSnapshot: (id: string) => Promise<void>;
  clearHistory: () => Promise<void>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  clearAll: () => Promise<void>;
  /** Seluruh data lokal sebagai JSON, untuk cadangan. */
  buildBackup: () => string;
}

const EMPTY_DATA: StoreData = {
  snapshots: [],
  tags: new Map(),
  cleanup: new Map(),
  activity: [],
  interactions: null,
  settings: DEFAULT_SETTINGS,
};

const DATA_STORES: db.StoreName[] = ['snapshots', 'tags', 'cleanup', 'activity'];

function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

function hasDemoData(data: StoreData): boolean {
  return data.snapshots.some((snapshot) => snapshot.source === 'demo') || data.interactions?.source === 'demo';
}

function activityFor(type: ActivityType, usernames: readonly string[], at: number): ActivityEntry {
  const entry: ActivityEntry = { id: newId(), at, type };
  if (usernames.length === 1) entry.username = usernames[0];
  else entry.count = usernames.length;
  return entry;
}

function emptyTag(username: string): AccountTag {
  return { username, favorite: false, whitelist: false, feed: null, feedDoneAt: null, updatedAt: 0 };
}

interface TagPlan {
  tags: Map<string, AccountTag>;
  upserts: AccountTag[];
  removals: string[];
}

/** Menyusun perubahan tag; tag yang menjadi kosong dihapus agar penyimpanan tetap rapi. */
function planTags(
  current: ReadonlyMap<string, AccountTag>,
  usernames: readonly string[],
  patch: (tag: AccountTag) => Partial<AccountTag>,
  now: number,
): TagPlan {
  const tags = new Map(current);
  const upserts: AccountTag[] = [];
  const removals: string[] = [];
  for (const username of new Set(usernames)) {
    const base = tags.get(username) ?? emptyTag(username);
    const updated: AccountTag = { ...base, ...patch(base), username, updatedAt: now };
    if (!updated.favorite && !updated.whitelist && updated.feed === null) {
      if (tags.delete(username)) removals.push(username);
    } else {
      tags.set(username, updated);
      upserts.push(updated);
    }
  }
  return { tags, upserts, removals };
}

const AppStoreContext = createContext<AppStore | null>(null);

export function AppStoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<StoreData>(EMPTY_DATA);
  const [status, setStatus] = useState<StoreStatus>('loading');
  const dataRef = useRef<StoreData>(EMPTY_DATA);
  /** IndexedDB tidak tersedia: aplikasi tetap berjalan, data hanya di memori. */
  const memoryOnly = useRef(false);
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const commit = useCallback((next: StoreData) => {
    dataRef.current = next;
    setData(next);
  }, []);

  /** Menulis ke IndexedDB lebih dulu; dilewati pada mode memori. */
  const write = useCallback(async (operation: () => Promise<void>) => {
    if (memoryOnly.current) return;
    await operation();
  }, []);

  /** Menjalankan aksi satu per satu agar tidak saling menimpa. */
  const run = useCallback(<T,>(task: (current: StoreData) => Promise<T>): Promise<T> => {
    const result = queue.current.then(() => task(dataRef.current));
    queue.current = result.catch(() => undefined);
    return result;
  }, []);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const [snapshots, tags, cleanup, activity, interactions, settings] = await Promise.all([
          db.getAll<Snapshot>('snapshots'),
          db.getAll<AccountTag>('tags'),
          db.getAll<CleanupItem>('cleanup'),
          db.getAll<ActivityEntry>('activity'),
          db.getValue<InteractionData>('interactions'),
          db.getValue<AppSettings>('settings'),
        ]);
        if (cancelled) return;
        commit({
          snapshots: snapshots.sort((a, b) => a.createdAt - b.createdAt),
          tags: new Map(tags.map((tag) => [tag.username, tag])),
          cleanup: new Map(cleanup.map((item) => [item.username, item])),
          activity: activity.sort((a, b) => b.at - a.at),
          interactions: interactions ?? null,
          settings: { ...DEFAULT_SETTINGS, ...settings },
        });
        setStatus('ready');
      } catch {
        if (cancelled) return;
        memoryOnly.current = true;
        setStatus('error');
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [commit]);

  const appendActivity = useCallback(
    async (current: ActivityEntry[], entries: ActivityEntry[]): Promise<ActivityEntry[]> => {
      const merged = [...entries, ...current];
      const overflow = merged.slice(MAX_ACTIVITY);
      await write(async () => {
        await db.putMany('activity', entries);
        await db.deleteMany(
          'activity',
          overflow.map((entry) => entry.id),
        );
      });
      return merged.slice(0, MAX_ACTIVITY);
    },
    [write],
  );

  const saveImport = useCallback(
    (result: ImportResult) =>
      run(async (current): Promise<SaveImportOutcome> => {
        const { followers, following } = result;
        const outcome: SaveImportOutcome = {
          snapshot: 'skipped',
          followers: followers?.length ?? 0,
          following: following?.length ?? 0,
          interactionsSaved: false,
          replacedDemo: false,
        };
        const hasSnapshot = followers !== null && following !== null;
        if (!hasSnapshot && !result.interactions) return outcome;

        const now = Date.now();
        let next = current;
        // Data contoh tidak boleh bercampur dengan data asli.
        if (hasDemoData(current)) {
          await write(async () => {
            await db.clearStores(DATA_STORES);
            await db.deleteValue('interactions');
          });
          next = { ...EMPTY_DATA, settings: current.settings };
          outcome.replacedDemo = true;
        }

        let snapshots = next.snapshots;
        if (followers !== null && following !== null) {
          const last = snapshots[snapshots.length - 1];
          if (last && isSameAsSnapshot(last, followers, following)) {
            outcome.snapshot = 'unchanged';
          } else {
            const snapshot: Snapshot = {
              id: newId(),
              createdAt: now,
              source: 'import',
              files: result.sourceFiles,
              followers,
              following,
              stats: computeStats(followers, following),
            };
            const limit = Math.max(1, next.settings.maxSnapshots);
            const combined = next.settings.keepHistory ? [...snapshots, snapshot] : [snapshot];
            const kept = combined.slice(-limit);
            const keptIds = new Set(kept.map((item) => item.id));
            const dropped = snapshots.filter((item) => !keptIds.has(item.id)).map((item) => item.id);
            await write(async () => {
              await db.put('snapshots', snapshot);
              await db.deleteMany('snapshots', dropped);
            });
            snapshots = kept;
            outcome.snapshot = 'saved';
          }
        }

        let interactions = next.interactions;
        if (result.interactions) {
          const saved: InteractionData = {
            importedAt: now,
            asOf: result.interactions.asOf,
            source: 'import',
            hasLikes: result.interactions.hasLikes,
            hasComments: result.interactions.hasComments,
            events: result.interactions.events,
            files: result.interactions.files,
          };
          await write(() => db.setValue('interactions', saved));
          interactions = saved;
          outcome.interactionsSaved = true;
        }

        const fileCount = result.files.filter((file) => file.status === 'ok').length;
        const activity = await appendActivity(next.activity, [
          { id: newId(), at: now, type: 'import', count: fileCount },
        ]);
        commit({ ...next, snapshots, interactions, activity });
        return outcome;
      }),
    [run, write, commit, appendActivity],
  );

  const loadDemo = useCallback(
    () =>
      run(async (current) => {
        const now = Date.now();
        const demo = buildDemoData(now);
        const snapshots: Snapshot[] = demo.snapshots.map((snapshot) => ({
          id: newId(),
          createdAt: snapshot.createdAt,
          source: 'demo',
          files: [],
          followers: snapshot.followers,
          following: snapshot.following,
          stats: computeStats(snapshot.followers, snapshot.following),
        }));
        const interactions: InteractionData = {
          importedAt: now,
          asOf: demo.asOf,
          source: 'demo',
          hasLikes: true,
          hasComments: true,
          events: demo.events,
          files: [],
        };
        const entry: ActivityEntry = { id: newId(), at: now, type: 'demo_loaded' };
        await write(async () => {
          await db.clearStores(DATA_STORES);
          await db.putMany('snapshots', snapshots);
          await db.setValue('interactions', interactions);
          await db.put('activity', entry);
        });
        commit({ ...EMPTY_DATA, settings: current.settings, snapshots, interactions, activity: [entry] });
      }),
    [run, write, commit],
  );

  const updateTags = useCallback(
    (usernames: readonly string[], patch: (tag: AccountTag) => Partial<AccountTag>) =>
      run(async (current) => {
        if (usernames.length === 0) return;
        const plan = planTags(current.tags, usernames, patch, Date.now());
        await write(async () => {
          await db.putMany('tags', plan.upserts);
          await db.deleteMany('tags', plan.removals);
        });
        commit({ ...current, tags: plan.tags });
      }),
    [run, write, commit],
  );

  const setFavorite = useCallback(
    (usernames: readonly string[], value: boolean) => updateTags(usernames, () => ({ favorite: value })),
    [updateTags],
  );
  const setWhitelist = useCallback(
    (usernames: readonly string[], value: boolean) => updateTags(usernames, () => ({ whitelist: value })),
    [updateTags],
  );
  const setFeed = useCallback(
    (usernames: readonly string[], list: FeedList | null) =>
      updateTags(usernames, () => ({ feed: list, feedDoneAt: null })),
    [updateTags],
  );
  const setFeedDone = useCallback(
    (usernames: readonly string[], done: boolean) =>
      updateTags(usernames, (tag) => (tag.feed === null ? {} : { feedDoneAt: done ? Date.now() : null })),
    [updateTags],
  );

  const addToQueue = useCallback(
    (usernames: readonly string[]) =>
      run(async (current): Promise<QueueOutcome> => {
        const now = Date.now();
        const latest = current.snapshots[current.snapshots.length - 1];
        const followingSet = new Set(latest?.following.map((entry) => entry.username));
        const unique = Array.from(new Set(usernames));
        // Hanya akun yang memang kamu ikuti, tidak terlindungi, dan belum ada di antrean.
        const eligible = unique.filter(
          (username) =>
            followingSet.has(username) && !current.cleanup.has(username) && !isProtected(current.tags.get(username)),
        );
        if (eligible.length === 0) return { added: 0, skipped: unique.length };

        const items: CleanupItem[] = eligible.map((username) => ({
          username,
          status: 'queued',
          addedAt: now,
          reviewedAt: null,
          unfollowedAt: null,
        }));
        await write(() => db.putMany('cleanup', items));
        const cleanup = new Map(current.cleanup);
        for (const item of items) cleanup.set(item.username, item);
        const activity = await appendActivity(current.activity, [activityFor('queue_added', eligible, now)]);
        commit({ ...current, cleanup, activity });
        return { added: eligible.length, skipped: unique.length - eligible.length };
      }),
    [run, write, commit, appendActivity],
  );

  const removeFromQueue = useCallback(
    (usernames: readonly string[]) =>
      run(async (current) => {
        const targets = Array.from(new Set(usernames)).filter((username) => current.cleanup.has(username));
        if (targets.length === 0) return;
        await write(() => db.deleteMany('cleanup', targets));
        const cleanup = new Map(current.cleanup);
        for (const username of targets) cleanup.delete(username);
        const activity = await appendActivity(current.activity, [
          activityFor('queue_removed', targets, Date.now()),
        ]);
        commit({ ...current, cleanup, activity });
      }),
    [run, write, commit, appendActivity],
  );

  const keepAccounts = useCallback(
    (usernames: readonly string[]) =>
      run(async (current) => {
        const targets = Array.from(new Set(usernames));
        if (targets.length === 0) return;
        const now = Date.now();
        const plan = planTags(current.tags, targets, () => ({ feed: 'keep', feedDoneAt: null }), now);
        const queued = targets.filter((username) => current.cleanup.has(username));
        await write(async () => {
          await db.putMany('tags', plan.upserts);
          await db.deleteMany('cleanup', queued);
        });
        const cleanup = new Map(current.cleanup);
        for (const username of queued) cleanup.delete(username);
        const activity = await appendActivity(current.activity, [activityFor('kept', targets, now)]);
        commit({ ...current, tags: plan.tags, cleanup, activity });
      }),
    [run, write, commit, appendActivity],
  );

  const transition = useCallback(
    (
      usernames: readonly string[],
      type: ActivityType,
      change: (item: CleanupItem, now: number) => CleanupItem | null,
    ) =>
      run(async (current) => {
        const now = Date.now();
        const updated: CleanupItem[] = [];
        for (const username of new Set(usernames)) {
          const item = current.cleanup.get(username);
          if (!item) continue;
          const next = change(item, now);
          if (next) updated.push(next);
        }
        if (updated.length === 0) return;
        await write(() => db.putMany('cleanup', updated));
        const cleanup = new Map(current.cleanup);
        for (const item of updated) cleanup.set(item.username, item);
        const activity = await appendActivity(current.activity, [
          activityFor(
            type,
            updated.map((item) => item.username),
            now,
          ),
        ]);
        commit({ ...current, cleanup, activity });
      }),
    [run, write, commit, appendActivity],
  );

  const markReviewed = useCallback(
    (usernames: readonly string[]) =>
      transition(usernames, 'reviewed', (item, now) =>
        item.status === 'queued' ? { ...item, status: 'reviewed', reviewedAt: now } : null,
      ),
    [transition],
  );

  const markUnfollowed = useCallback(
    (usernames: readonly string[]) =>
      transition(usernames, 'unfollowed', (item, now) =>
        item.status === 'unfollowed'
          ? null
          : { ...item, status: 'unfollowed', reviewedAt: item.reviewedAt ?? now, unfollowedAt: now },
      ),
    [transition],
  );

  const undoCleanup = useCallback(
    (usernames: readonly string[]) =>
      transition(usernames, 'undone', (item) =>
        item.status === 'queued' ? null : { ...item, status: 'queued', reviewedAt: null, unfollowedAt: null },
      ),
    [transition],
  );

  const deleteSnapshot = useCallback(
    (id: string) =>
      run(async (current) => {
        if (!current.snapshots.some((snapshot) => snapshot.id === id)) return;
        await write(() => db.deleteMany('snapshots', [id]));
        const activity = await appendActivity(current.activity, [
          { id: newId(), at: Date.now(), type: 'snapshot_deleted' },
        ]);
        commit({ ...current, snapshots: current.snapshots.filter((snapshot) => snapshot.id !== id), activity });
      }),
    [run, write, commit, appendActivity],
  );

  const clearHistory = useCallback(
    () =>
      run(async (current) => {
        const latest = current.snapshots[current.snapshots.length - 1];
        const older = current.snapshots.filter((snapshot) => snapshot !== latest).map((snapshot) => snapshot.id);
        await write(async () => {
          await db.deleteMany('snapshots', older);
          await db.clearStores(['activity']);
        });
        commit({ ...current, snapshots: latest ? [latest] : [], activity: [] });
      }),
    [run, write, commit],
  );

  const updateSettings = useCallback(
    (patch: Partial<AppSettings>) =>
      run(async (current) => {
        const settings = { ...current.settings, ...patch };
        await write(() => db.setValue('settings', settings));
        commit({ ...current, settings });
      }),
    [run, write, commit],
  );

  const clearAll = useCallback(
    () =>
      run(async () => {
        await write(() => db.clearEverything());
        commit(EMPTY_DATA);
      }),
    [run, write, commit],
  );

  const buildBackup = useCallback((): string => {
    const current = dataRef.current;
    return JSON.stringify(
      {
        app: 'EZUnfollow',
        backupVersion: 1,
        exportedAt: new Date().toISOString(),
        settings: current.settings,
        snapshots: current.snapshots,
        tags: Array.from(current.tags.values()),
        cleanup: Array.from(current.cleanup.values()),
        activity: current.activity,
        interactions: current.interactions,
      },
      null,
      2,
    );
  }, []);

  const latest = data.snapshots[data.snapshots.length - 1] ?? null;
  const previous = data.snapshots[data.snapshots.length - 2] ?? null;

  const relations = useMemo(
    () => (latest ? computeRelations(latest.followers, latest.following) : EMPTY_RELATIONS),
    [latest],
  );
  const diff = useMemo(() => (latest && previous ? compareSnapshots(previous, latest) : null), [latest, previous]);
  const counts = useMemo(
    () => interactionCounts(data.interactions, RECOMMENDATION_PERIOD),
    [data.interactions],
  );
  const recommendations = useMemo(
    () => buildRecommendations({ relations, tags: data.tags, cleanup: data.cleanup, interactionCounts: counts }),
    [relations, data.tags, data.cleanup, counts],
  );

  const value = useMemo<AppStore>(
    () => ({
      ...data,
      status,
      latest,
      previous,
      relations,
      diff,
      recommendations,
      interactionCounts: counts,
      hasData: latest !== null || data.interactions !== null,
      isDemo: hasDemoData(data),
      saveImport,
      loadDemo,
      setFavorite,
      setWhitelist,
      setFeed,
      setFeedDone,
      addToQueue,
      removeFromQueue,
      keepAccounts,
      markReviewed,
      markUnfollowed,
      undoCleanup,
      deleteSnapshot,
      clearHistory,
      updateSettings,
      clearAll,
      buildBackup,
    }),
    [
      data,
      status,
      latest,
      previous,
      relations,
      diff,
      recommendations,
      counts,
      saveImport,
      loadDemo,
      setFavorite,
      setWhitelist,
      setFeed,
      setFeedDone,
      addToQueue,
      removeFromQueue,
      keepAccounts,
      markReviewed,
      markUnfollowed,
      undoCleanup,
      deleteSnapshot,
      clearHistory,
      updateSettings,
      clearAll,
      buildBackup,
    ],
  );

  return <AppStoreContext.Provider value={value}>{children}</AppStoreContext.Provider>;
}

export function useAppStore(): AppStore {
  const value = useContext(AppStoreContext);
  if (!value) throw new Error('useAppStore harus dipakai di dalam AppStoreProvider');
  return value;
}
