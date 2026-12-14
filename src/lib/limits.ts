/** Batas keamanan impor. Lihat ARCHITECTURE.md bagian 7. */

const MB = 1024 * 1024;

export interface ImportLimits {
  /** Ukuran maksimum file ZIP. */
  maxZipBytes: number;
  /** Jumlah maksimum entri di dalam ZIP. */
  maxZipEntries: number;
  /** Jumlah maksimum entri relevan yang benar-benar diurai. */
  maxRelevantEntries: number;
  /** Ukuran terurai maksimum per entri. */
  maxEntryBytes: number;
  /** Total ukuran terurai maksimum seluruh entri relevan. */
  maxTotalBytes: number;
  /** Rasio kompresi maksimum untuk entri yang lebih besar dari `ratioCheckFromBytes`. */
  maxCompressionRatio: number;
  ratioCheckFromBytes: number;
  /** Ukuran maksimum file JSON/HTML lepas. */
  maxLooseFileBytes: number;
  /** Jumlah maksimum akun per daftar. */
  maxAccountsPerList: number;
  /** Jumlah maksimum kejadian interaksi. */
  maxInteractionEvents: number;
  /** Jumlah maksimum file yang dipilih sekaligus. */
  maxInputFiles: number;
}

export const DEFAULT_LIMITS: ImportLimits = {
  maxZipBytes: 512 * MB,
  maxZipEntries: 100_000,
  maxRelevantEntries: 500,
  maxEntryBytes: 64 * MB,
  maxTotalBytes: 256 * MB,
  maxCompressionRatio: 200,
  ratioCheckFromBytes: 1 * MB,
  maxLooseFileBytes: 64 * MB,
  maxAccountsPerList: 1_000_000,
  maxInteractionEvents: 2_000_000,
  maxInputFiles: 200,
};
