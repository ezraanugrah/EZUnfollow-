import JSZip from 'jszip';
import { DEFAULT_LIMITS, type ImportLimits } from './limits';

export type ZipErrorCode =
  | 'zip_too_large'
  | 'zip_not_zip'
  | 'zip_corrupt'
  | 'zip_encrypted'
  | 'zip_too_many_entries'
  | 'zip_too_many_relevant'
  | 'zip_entry_too_large'
  | 'zip_total_too_large'
  | 'zip_suspicious_ratio';

export class ZipError extends Error {
  readonly code: ZipErrorCode;
  readonly entry?: string;

  constructor(code: ZipErrorCode, entry?: string) {
    super(code);
    this.name = 'ZipError';
    this.code = code;
    this.entry = entry;
  }
}

export interface ZipTextEntry {
  path: string;
  text: string;
  /** Waktu modifikasi entri; pada ekspor Instagram ini mendekati tanggal ekspor. */
  modifiedAt: number | null;
}

export interface ZipReadResult {
  entries: ZipTextEntry[];
  /** Jumlah seluruh file di dalam arsip. */
  totalFiles: number;
  /** File yang dilewati karena tidak relevan. */
  skipped: number;
}

export interface ZipReadOptions {
  /** Menentukan entri mana yang perlu diurai; sisanya tidak pernah dibuka. */
  wanted: (path: string) => boolean;
  limits?: ImportLimits;
  onEntry?: (path: string, index: number, total: number) => void;
}

interface DeclaredSizes {
  uncompressedSize?: number;
  compressedSize?: number;
}

/** `internalStream` ada di JSZip saat runtime tetapi tidak ikut dalam deklarasi tipenya. */
interface StreamableZipObject {
  internalStream(type: 'uint8array'): JSZip.JSZipStreamHelper<Uint8Array>;
}

export async function readBlobBytes(blob: Blob): Promise<ArrayBuffer> {
  if (typeof blob.arrayBuffer === 'function') return blob.arrayBuffer();
  return new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error ?? new Error('read_failed'));
    reader.readAsArrayBuffer(blob);
  });
}

function hasZipSignature(bytes: Uint8Array): boolean {
  if (bytes.length < 4) return false;
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) return false;
  const pair = `${bytes[2]},${bytes[3]}`;
  return pair === '3,4' || pair === '5,6' || pair === '7,8';
}

/**
 * Mengurai satu entri sambil MENGHITUNG ukuran sebenarnya. Header ZIP bisa
 * berbohong soal ukuran, jadi penguraian dihentikan begitu batas terlampaui.
 */
function inflateWithCap(file: JSZip.JSZipObject, cap: number): Promise<Uint8Array> {
  return new Promise<Uint8Array>((resolve, reject) => {
    const chunks: Uint8Array[] = [];
    let total = 0;
    let settled = false;
    const stream = (file as unknown as StreamableZipObject).internalStream('uint8array');

    stream
      .on('data', (chunk: Uint8Array) => {
        if (settled) return;
        total += chunk.length;
        if (total > cap) {
          settled = true;
          stream.pause();
          reject(new ZipError('zip_entry_too_large', file.name));
          return;
        }
        chunks.push(chunk);
      })
      .on('error', () => {
        if (settled) return;
        settled = true;
        reject(new ZipError('zip_corrupt', file.name));
      })
      .on('end', () => {
        if (settled) return;
        settled = true;
        const merged = new Uint8Array(total);
        let offset = 0;
        for (const chunk of chunks) {
          merged.set(chunk, offset);
          offset += chunk.length;
        }
        resolve(merged);
      })
      .resume();
  });
}

/**
 * Membaca ZIP dengan perlindungan ZIP bomb:
 * batas ukuran arsip, jumlah entri, ukuran per entri, total ukuran terurai,
 * dan rasio kompresi. ZIP bersarang tidak pernah dibuka, dan hanya entri
 * yang `wanted` yang diurai.
 */
export async function readZipSafely(blob: Blob, options: ZipReadOptions): Promise<ZipReadResult> {
  const limits = options.limits ?? DEFAULT_LIMITS;
  if (blob.size > limits.maxZipBytes) throw new ZipError('zip_too_large');

  const buffer = await readBlobBytes(blob);
  if (!hasZipSignature(new Uint8Array(buffer, 0, Math.min(4, buffer.byteLength)))) {
    throw new ZipError('zip_not_zip');
  }

  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(buffer, { createFolders: false });
  } catch (error) {
    const message = error instanceof Error ? error.message.toLowerCase() : '';
    throw new ZipError(message.includes('encrypt') ? 'zip_encrypted' : 'zip_corrupt');
  }

  const files = Object.values(zip.files).filter((file) => !file.dir);
  if (files.length > limits.maxZipEntries) throw new ZipError('zip_too_many_entries');

  const relevant = files.filter((file) => options.wanted(file.name));
  if (relevant.length > limits.maxRelevantEntries) throw new ZipError('zip_too_many_relevant');

  // Pemeriksaan awal dari ukuran yang dideklarasikan — murah, sebelum mengurai apa pun.
  let declaredTotal = 0;
  for (const file of relevant) {
    const sizes = (file as unknown as { _data?: DeclaredSizes })._data;
    const declared = sizes?.uncompressedSize ?? 0;
    const compressed = sizes?.compressedSize ?? 0;
    if (declared > limits.maxEntryBytes) throw new ZipError('zip_entry_too_large', file.name);
    if (
      declared > limits.ratioCheckFromBytes &&
      compressed > 0 &&
      declared / compressed > limits.maxCompressionRatio
    ) {
      throw new ZipError('zip_suspicious_ratio', file.name);
    }
    declaredTotal += declared;
    if (declaredTotal > limits.maxTotalBytes) throw new ZipError('zip_total_too_large');
  }

  const decoder = new TextDecoder('utf-8');
  const entries: ZipTextEntry[] = [];
  let actualTotal = 0;

  for (const [index, file] of relevant.entries()) {
    options.onEntry?.(file.name, index, relevant.length);
    const remaining = limits.maxTotalBytes - actualTotal;
    if (remaining <= 0) throw new ZipError('zip_total_too_large');

    let bytes: Uint8Array;
    try {
      bytes = await inflateWithCap(file, Math.min(limits.maxEntryBytes, remaining));
    } catch (error) {
      if (error instanceof ZipError && error.code === 'zip_entry_too_large' && remaining < limits.maxEntryBytes) {
        throw new ZipError('zip_total_too_large');
      }
      throw error;
    }

    const compressed = (file as unknown as { _data?: DeclaredSizes })._data?.compressedSize ?? 0;
    if (
      bytes.length > limits.ratioCheckFromBytes &&
      compressed > 0 &&
      bytes.length / compressed > limits.maxCompressionRatio
    ) {
      throw new ZipError('zip_suspicious_ratio', file.name);
    }

    actualTotal += bytes.length;
    const modified = file.date instanceof Date ? file.date.getTime() : Number.NaN;
    entries.push({
      path: file.name,
      text: decoder.decode(bytes),
      modifiedAt: Number.isFinite(modified) ? modified : null,
    });
  }

  return { entries, totalFiles: files.length, skipped: files.length - relevant.length };
}
