import type { AccountTag, CleanupItem } from '../types';
import { isProtected, type Relations } from './analysis';
import { isValidUsername, profileUrl } from './username';

/** Antrean yang belum selesai (belum ditandai di-unfollow), urut menurut waktu masuk. */
export function pendingQueue(cleanup: ReadonlyMap<string, CleanupItem>): CleanupItem[] {
  return Array.from(cleanup.values())
    .filter((item) => item.status !== 'unfollowed')
    .sort((a, b) => a.addedAt - b.addedAt || a.username.localeCompare(b.username));
}

/**
 * Akun yang ikut saat pengguna memilih "masukkan semua" di Mode Unfollow Cepat:
 * tidak follow back, tidak terlindungi (favorit/whitelist), tidak ada di daftar
 * "Pertahankan", dan belum pernah masuk antrean maupun riwayat cleanup.
 *
 * Akun yang sudah ditandai di-unfollow tetap ada di snapshot sampai impor
 * berikutnya, jadi wajib disaring di sini agar tidak masuk antrean dua kali.
 */
export function quickCandidates(
  relations: Relations,
  tags: ReadonlyMap<string, AccountTag>,
  cleanup: ReadonlyMap<string, CleanupItem>,
): string[] {
  return relations.notFollowingBack
    .map((entry) => entry.username)
    .filter((username) => {
      if (cleanup.has(username)) return false;
      const tag = tags.get(username);
      return !isProtected(tag) && tag?.feed !== 'keep';
    });
}

/**
 * Urutan sesi: akun yang baru saja diurungkan (bila ada) paling depan, lalu
 * antrean menurut waktu masuk, lalu akun yang dilewati pada sesi ini — dalam
 * urutan dilewatinya.
 */
export function sessionOrder(
  queue: readonly CleanupItem[],
  skipped: readonly string[],
  front: string | null,
): string[] {
  const names = queue.map((item) => item.username);
  const inQueue = new Set(names);
  const head = front !== null && inQueue.has(front) ? front : null;
  const later = skipped.filter((name, index) => inQueue.has(name) && name !== head && skipped.indexOf(name) === index);
  const laterSet = new Set(later);
  const first = names.filter((name) => name !== head && !laterSet.has(name));
  return head === null ? [...first, ...later] : [head, ...first, ...later];
}

/**
 * Membuka profil Instagram di tab baru. Harus dipanggil langsung dari klik
 * pengguna (bukan setelah `await`) agar tidak dianggap pop-up.
 *
 * `noopener,noreferrer` memutus hubungan tab itu dengan EZUnfollow: Instagram
 * tidak menerima alamat asal dan tidak bisa menyentuh tab aplikasi. Karena itu
 * pula browser selalu memakai tab baru — tab lama tidak bisa dipakai ulang.
 */
export function openProfileTab(username: string): void {
  if (!isValidUsername(username)) return;
  window.open(profileUrl(username), '_blank', 'noopener,noreferrer');
}
