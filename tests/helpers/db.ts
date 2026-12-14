import { IDBFactory } from 'fake-indexeddb';
import { closeDatabase } from '../../src/lib/db';

/**
 * Mengganti IndexedDB tiruan dengan yang baru dan kosong.
 * Panggil di `beforeEach` agar setiap tes mulai dari database bersih.
 */
export async function resetDatabase(): Promise<void> {
  await closeDatabase();
  globalThis.indexedDB = new IDBFactory();
}
