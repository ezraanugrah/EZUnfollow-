/** Tipe domain EZUnfollow. Semua waktu dalam milidetik epoch. */

export type Lang = 'id' | 'en';

/** Satu akun pada daftar followers atau following. */
export interface AccountEntry {
  username: string;
  /** Kapan relasi terbentuk menurut ekspor; `null` bila tidak tercatat. */
  timestamp: number | null;
}

export interface SnapshotStats {
  followers: number;
  following: number;
  mutual: number;
  /** Kamu ikuti, mereka tidak mengikuti. */
  notFollowingBack: number;
  /** Mereka mengikuti, kamu belum mengikuti. */
  notFollowedBack: number;
}

export type DataSource = 'import' | 'demo';

export interface Snapshot {
  id: string;
  createdAt: number;
  source: DataSource;
  files: string[];
  followers: AccountEntry[];
  following: AccountEntry[];
  stats: SnapshotStats;
}

export type InteractionKind = 'like' | 'comment';

export interface InteractionEvent {
  username: string;
  timestamp: number | null;
  kind: InteractionKind;
}

export interface InteractionData {
  importedAt: number;
  /** Tanggal acuan data (tanggal ekspor); periode dihitung mundur dari sini. */
  asOf: number;
  source: DataSource;
  /** File like ditemukan dan terbaca. */
  hasLikes: boolean;
  /** File komentar ditemukan dan terbaca. */
  hasComments: boolean;
  events: InteractionEvent[];
  files: string[];
}

export type FeedList = 'keep' | 'mute' | 'unfollow';

export interface AccountTag {
  username: string;
  favorite: boolean;
  whitelist: boolean;
  feed: FeedList | null;
  /** Konfirmasi pengguna bahwa tindakan feed (mis. mute) sudah dilakukan di Instagram. */
  feedDoneAt: number | null;
  updatedAt: number;
}

export type CleanupStatus = 'queued' | 'reviewed' | 'unfollowed';

export interface CleanupItem {
  username: string;
  status: CleanupStatus;
  addedAt: number;
  reviewedAt: number | null;
  unfollowedAt: number | null;
}

export type ActivityType =
  | 'import'
  | 'demo_loaded'
  | 'queue_added'
  | 'queue_removed'
  | 'reviewed'
  | 'unfollowed'
  | 'undone'
  | 'kept'
  | 'snapshot_deleted';

export interface ActivityEntry {
  id: string;
  at: number;
  type: ActivityType;
  /** Diisi bila aktivitas menyangkut satu akun. */
  username?: string;
  /** Diisi bila aktivitas menyangkut banyak akun sekaligus. */
  count?: number;
}

export interface AppSettings {
  /** Simpan snapshot setiap impor (riwayat). Bila mati, hanya snapshot terbaru yang disimpan. */
  keepHistory: boolean;
  /** Jumlah snapshot maksimum; yang terlama dibuang otomatis. */
  maxSnapshots: number;
}

export const DEFAULT_SETTINGS: AppSettings = {
  keepHistory: true,
  maxSnapshots: 20,
};
