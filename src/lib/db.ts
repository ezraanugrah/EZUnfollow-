/**
 * Pembungkus tipis IndexedDB. Seluruh data EZUnfollow hidup di sini —
 * di perangkat pengguna, tidak pernah dikirim ke server.
 */

export const DB_NAME = 'ezunfollow';
export const DB_VERSION = 1;

export type StoreName = 'snapshots' | 'tags' | 'cleanup' | 'activity' | 'kv';

const STORES: Record<StoreName, string> = {
  snapshots: 'id',
  tags: 'username',
  cleanup: 'username',
  activity: 'id',
  kv: 'key',
};

export const STORE_NAMES = Object.keys(STORES) as StoreName[];

let connection: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (connection) return connection;
  connection = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('indexeddb_unavailable'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      for (const [name, keyPath] of Object.entries(STORES)) {
        if (!database.objectStoreNames.contains(name)) database.createObjectStore(name, { keyPath });
      }
    };
    request.onsuccess = () => {
      const database = request.result;
      database.onversionchange = () => {
        database.close();
        connection = null;
      };
      resolve(database);
    };
    request.onerror = () => reject(request.error ?? new Error('indexeddb_open_failed'));
    request.onblocked = () => reject(new Error('indexeddb_blocked'));
  });
  connection.catch(() => {
    connection = null;
  });
  return connection;
}

function done(transaction: IDBTransaction): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error('indexeddb_tx_failed'));
    transaction.onabort = () => reject(transaction.error ?? new Error('indexeddb_tx_aborted'));
  });
}

function result<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('indexeddb_request_failed'));
  });
}

export async function getAll<T>(store: StoreName): Promise<T[]> {
  const database = await openDatabase();
  const transaction = database.transaction(store, 'readonly');
  return result(transaction.objectStore(store).getAll() as IDBRequest<T[]>);
}

export async function putMany<T>(store: StoreName, values: readonly T[]): Promise<void> {
  if (values.length === 0) return;
  const database = await openDatabase();
  const transaction = database.transaction(store, 'readwrite');
  const objectStore = transaction.objectStore(store);
  for (const value of values) objectStore.put(value);
  await done(transaction);
}

export function put<T>(store: StoreName, value: T): Promise<void> {
  return putMany(store, [value]);
}

export async function deleteMany(store: StoreName, keys: readonly string[]): Promise<void> {
  if (keys.length === 0) return;
  const database = await openDatabase();
  const transaction = database.transaction(store, 'readwrite');
  const objectStore = transaction.objectStore(store);
  for (const key of keys) objectStore.delete(key);
  await done(transaction);
}

export async function clearStores(stores: readonly StoreName[]): Promise<void> {
  if (stores.length === 0) return;
  const database = await openDatabase();
  const transaction = database.transaction(stores as StoreName[], 'readwrite');
  for (const store of stores) transaction.objectStore(store).clear();
  await done(transaction);
}

interface KeyValue<T> {
  key: string;
  value: T;
}

export async function getValue<T>(key: string): Promise<T | undefined> {
  const database = await openDatabase();
  const transaction = database.transaction('kv', 'readonly');
  const record = await result(transaction.objectStore('kv').get(key) as IDBRequest<KeyValue<T> | undefined>);
  return record?.value;
}

export function setValue<T>(key: string, value: T): Promise<void> {
  return put<KeyValue<T>>('kv', { key, value });
}

export function deleteValue(key: string): Promise<void> {
  return deleteMany('kv', [key]);
}

/** Menghapus seluruh data aplikasi dari perangkat. */
export function clearEverything(): Promise<void> {
  return clearStores(STORE_NAMES);
}

/** Menutup koneksi (dipakai tes agar setiap tes mulai dari database bersih). */
export async function closeDatabase(): Promise<void> {
  if (!connection) return;
  try {
    (await connection).close();
  } catch {
    // Koneksi memang gagal dibuka; tidak ada yang perlu ditutup.
  }
  connection = null;
}
