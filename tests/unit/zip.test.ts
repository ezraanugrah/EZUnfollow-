import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { DEFAULT_LIMITS, type ImportLimits } from '../../src/lib/limits';
import { readBlobBytes, readZipSafely, ZipError, type ZipErrorCode } from '../../src/lib/zip';
import { fixtureBytes, fixtureText, manifest, ZIP_A, ZIP_B, ZIP_B_HTML } from '../helpers/fixtures';

const KB = 1024;

const limitsWith = (overrides: Partial<ImportLimits>): ImportLimits => ({ ...DEFAULT_LIMITS, ...overrides });
const wantAll = () => true;
const wantJson = (path: string) => path.endsWith('.json');

type ZipContent = string | Uint8Array;

async function buildZip(
  entries: Record<string, ZipContent>,
  compression: 'STORE' | 'DEFLATE' = 'DEFLATE',
): Promise<Uint8Array<ArrayBuffer>> {
  const zip = new JSZip();
  for (const [path, content] of Object.entries(entries)) zip.file(path, content, { createFolders: false });
  return new Uint8Array(await zip.generateAsync({ type: 'uint8array', compression }));
}

const blobOf = (bytes: Uint8Array<ArrayBuffer>) => new Blob([bytes]);

async function expectZipError(run: Promise<unknown>, code: ZipErrorCode): Promise<ZipError> {
  const error: unknown = await run.then(
    () => null,
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(ZipError);
  expect((error as ZipError).code).toBe(code);
  return error as ZipError;
}

/** Posisi semua kemunculan tanda tangan header (mis. PK\x01\x02) di dalam arsip. */
function findSignatures(bytes: Uint8Array, third: number, fourth: number): number[] {
  const positions: number[] = [];
  for (let i = 0; i + 3 < bytes.length; i += 1) {
    if (bytes[i] === 0x50 && bytes[i + 1] === 0x4b && bytes[i + 2] === third && bytes[i + 3] === fourth) {
      positions.push(i);
    }
  }
  return positions;
}

/**
 * Memalsukan ukuran terurai yang DIDEKLARASIKAN pada direktori pusat entri ke-`index`,
 * seperti yang dilakukan ZIP bomb agar lolos pemeriksaan header.
 */
function forgeDeclaredSize(bytes: Uint8Array<ArrayBuffer>, index: number, declared: number): Uint8Array<ArrayBuffer> {
  const forged = new Uint8Array(bytes);
  const position = findSignatures(forged, 0x01, 0x02)[index];
  if (position === undefined) throw new Error('entri direktori pusat tidak ditemukan');
  new DataView(forged.buffer).setUint32(position + 24, declared, true);
  return forged;
}

/** Menyalakan bit "terenkripsi" pada semua entri. */
function markEncrypted(bytes: Uint8Array<ArrayBuffer>): Uint8Array<ArrayBuffer> {
  const forged = new Uint8Array(bytes);
  for (const position of findSignatures(forged, 0x01, 0x02)) forged[position + 8] = (forged[position + 8] ?? 0) | 0x01;
  for (const position of findSignatures(forged, 0x03, 0x04)) forged[position + 6] = (forged[position + 6] ?? 0) | 0x01;
  return forged;
}

describe('readBlobBytes', () => {
  it('membaca isi Blob apa adanya', async () => {
    const bytes = new Uint8Array([0, 1, 2, 253, 254, 255]);
    expect(Array.from(new Uint8Array(await readBlobBytes(new Blob([bytes]))))).toEqual(Array.from(bytes));
  });

  it('memakai FileReader bila Blob.arrayBuffer tidak tersedia', async () => {
    const blob = new Blob([new Uint8Array([80, 75, 3, 4])]);
    Object.defineProperty(blob, 'arrayBuffer', { value: undefined });
    expect(Array.from(new Uint8Array(await readBlobBytes(blob)))).toEqual([80, 75, 3, 4]);
  });
});

describe('readZipSafely — arsip sah', () => {
  it('membaca fixture ZIP dan hanya mengurai entri yang diminta', async () => {
    const result = await readZipSafely(blobOf(fixtureBytes(ZIP_B)), { wanted: wantJson });
    const expected = manifest.zips['instagram-export-b.zip'];

    expect(result.totalFiles).toBe(expected.totalFiles);
    expect(result.entries.every((entry) => entry.path.endsWith('.json'))).toBe(true);
    expect(result.skipped).toBe(result.totalFiles - result.entries.length);
    expect(result.skipped).toBe(2); // dua foto .jpg

    const followers = result.entries.find((entry) => entry.path.endsWith('/followers_1.json'));
    expect(followers?.text).toBe(fixtureText('export-b/followers_1.json'));
    expect(followers?.path).toBe('connections/followers_and_following/followers_1.json');
  });

  it('membawa tanggal entri sebagai perkiraan tanggal ekspor', async () => {
    const a = await readZipSafely(blobOf(fixtureBytes(ZIP_A)), { wanted: wantJson });
    const b = await readZipSafely(blobOf(fixtureBytes(ZIP_B_HTML)), { wanted: (path) => path.endsWith('.html') });
    expect(a.entries.length).toBeGreaterThan(0);
    for (const entry of a.entries) expect(entry.modifiedAt).toBe(manifest.exportA.createdAt);
    for (const entry of b.entries) expect(entry.modifiedAt).toBe(manifest.exportB.createdAt);
  });

  it('melaporkan progres per entri yang diurai', async () => {
    const seen: Array<[string, number, number]> = [];
    const result = await readZipSafely(blobOf(fixtureBytes(ZIP_A)), {
      wanted: wantJson,
      onEntry: (path, index, total) => seen.push([path, index, total]),
    });
    expect(seen.map(([path]) => path)).toEqual(result.entries.map((entry) => entry.path));
    expect(seen.map(([, index]) => index)).toEqual(result.entries.map((_, index) => index));
    expect(new Set(seen.map(([, , total]) => total))).toEqual(new Set([result.entries.length]));
  });

  it('mendekode UTF-8 dan mengabaikan entri folder', async () => {
    const zip = new JSZip();
    zip.folder('kosong');
    zip.file('data/teks.json', '{"nama":"héllo ✓ 👍"}');
    const bytes = new Uint8Array(await zip.generateAsync({ type: 'uint8array' }));
    const result = await readZipSafely(blobOf(bytes), { wanted: wantAll });
    expect(result.totalFiles).toBe(1);
    expect(result.entries).toHaveLength(1);
    expect(result.entries[0]?.text).toBe('{"nama":"héllo ✓ 👍"}');
  });

  it('tidak pernah membuka entri yang tidak diminta, sebesar apa pun', async () => {
    const bytes = await buildZip({
      'followers_1.json': '[]',
      'media/video.mp4': new Uint8Array(300 * KB),
      'nested.zip': await buildZip({ 'inner.json': '[]' }),
    });
    const limits = limitsWith({ maxEntryBytes: KB, maxTotalBytes: 2 * KB, ratioCheckFromBytes: 10, maxCompressionRatio: 2 });
    const result = await readZipSafely(blobOf(bytes), { wanted: (path) => path === 'followers_1.json', limits });

    expect(result.entries.map((entry) => entry.path)).toEqual(['followers_1.json']);
    expect(result.totalFiles).toBe(3);
    expect(result.skipped).toBe(2);
  });

  it('arsip tanpa entri yang diminta menghasilkan daftar kosong', async () => {
    const result = await readZipSafely(blobOf(fixtureBytes(ZIP_B)), { wanted: () => false });
    expect(result.entries).toEqual([]);
    expect(result.skipped).toBe(result.totalFiles);
  });

  it('entri kecil yang sangat mampat tidak dicurigai', async () => {
    const bytes = await buildZip({ 'followers_1.json': ' '.repeat(100 * KB) });
    const result = await readZipSafely(blobOf(bytes), { wanted: wantAll });
    expect(result.entries[0]?.text).toHaveLength(100 * KB);
  });
});

describe('readZipSafely — penolakan', () => {
  it('menolak arsip yang melebihi batas ukuran sebelum membacanya', async () => {
    const bytes = fixtureBytes(ZIP_B);
    await expectZipError(
      readZipSafely(blobOf(bytes), { wanted: wantAll, limits: limitsWith({ maxZipBytes: bytes.length - 1 }) }),
      'zip_too_large',
    );
  });

  it('menolak file yang bukan ZIP walau berakhiran .zip', async () => {
    await expectZipError(readZipSafely(blobOf(fixtureBytes('invalid/fake.zip')), { wanted: wantAll }), 'zip_not_zip');
    await expectZipError(readZipSafely(new Blob([]), { wanted: wantAll }), 'zip_not_zip');
    await expectZipError(readZipSafely(new Blob(['PK']), { wanted: wantAll }), 'zip_not_zip');
    await expectZipError(
      readZipSafely(new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a])]), { wanted: wantAll }),
      'zip_not_zip',
    );
  });

  it('menolak arsip rusak atau terpotong', async () => {
    const garbage = new Uint8Array(256).fill(0x41);
    garbage.set([0x50, 0x4b, 0x03, 0x04]);
    await expectZipError(readZipSafely(blobOf(garbage), { wanted: wantAll }), 'zip_corrupt');

    const whole = fixtureBytes(ZIP_B);
    const truncated = new Uint8Array(whole.subarray(0, Math.floor(whole.length / 2)));
    await expectZipError(readZipSafely(blobOf(truncated), { wanted: wantAll }), 'zip_corrupt');
  });

  it('menolak arsip terenkripsi', async () => {
    const bytes = markEncrypted(await buildZip({ 'followers_1.json': '[]' }));
    await expectZipError(readZipSafely(blobOf(bytes), { wanted: wantAll }), 'zip_encrypted');
  });

  it('menolak arsip dengan terlalu banyak entri', async () => {
    const bytes = await buildZip({ 'a.json': '1', 'b.json': '2', 'c.txt': '3', 'd.jpg': '4' });
    await expectZipError(
      readZipSafely(blobOf(bytes), { wanted: wantJson, limits: limitsWith({ maxZipEntries: 3 }) }),
      'zip_too_many_entries',
    );
    const ok = await readZipSafely(blobOf(bytes), { wanted: wantJson, limits: limitsWith({ maxZipEntries: 4 }) });
    expect(ok.entries).toHaveLength(2);
  });

  it('menolak arsip dengan terlalu banyak entri relevan', async () => {
    const bytes = await buildZip({ 'a.json': '1', 'b.json': '2', 'c.json': '3' });
    await expectZipError(
      readZipSafely(blobOf(bytes), { wanted: wantJson, limits: limitsWith({ maxRelevantEntries: 2 }) }),
      'zip_too_many_relevant',
    );
  });

  it('menolak entri yang terlalu besar dan menyebutkan namanya', async () => {
    const bytes = await buildZip({ 'kecil.json': '[]', 'besar.json': 'x'.repeat(10 * KB) }, 'STORE');
    const error = await expectZipError(
      readZipSafely(blobOf(bytes), { wanted: wantAll, limits: limitsWith({ maxEntryBytes: KB }) }),
      'zip_entry_too_large',
    );
    expect(error.entry).toBe('besar.json');
  });

  it('menolak bila total ukuran terurai melebihi batas', async () => {
    const chunk = 'y'.repeat(600);
    const bytes = await buildZip({ 'a.json': chunk, 'b.json': chunk, 'c.json': chunk }, 'STORE');
    await expectZipError(
      readZipSafely(blobOf(bytes), { wanted: wantAll, limits: limitsWith({ maxEntryBytes: 1000, maxTotalBytes: 1500 }) }),
      'zip_total_too_large',
    );
    const ok = await readZipSafely(blobOf(bytes), {
      wanted: wantAll,
      limits: limitsWith({ maxEntryBytes: 1000, maxTotalBytes: 1800 }),
    });
    expect(ok.entries).toHaveLength(3);
  });

  it('menolak rasio kompresi yang mencurigakan (ZIP bomb)', async () => {
    const bytes = await buildZip({ 'followers_1.json': new Uint8Array(200 * KB) });
    expect(bytes.length).toBeLessThan(2 * KB);
    const error = await expectZipError(
      readZipSafely(blobOf(bytes), {
        wanted: wantAll,
        limits: limitsWith({ ratioCheckFromBytes: KB, maxCompressionRatio: 50 }),
      }),
      'zip_suspicious_ratio',
    );
    expect(error.entry).toBe('followers_1.json');
  });

  it('bom dengan batas bawaan: 2 MB nol yang mampat lebih dari 200×', async () => {
    const bytes = await buildZip({ 'followers_1.json': new Uint8Array(2 * KB * KB) });
    await expectZipError(readZipSafely(blobOf(bytes), { wanted: wantAll }), 'zip_suspicious_ratio');
  });

  it('header yang berbohong soal ukuran tidak lolos: penguraian dihentikan di batas', async () => {
    const honest = await buildZip({ 'followers_1.json': new Uint8Array(50 * KB) });
    const forged = forgeDeclaredSize(honest, 0, 10);
    const error = await expectZipError(
      readZipSafely(blobOf(forged), { wanted: wantAll, limits: limitsWith({ maxEntryBytes: KB }) }),
      'zip_entry_too_large',
    );
    expect(error.entry).toBe('followers_1.json');
  });

  it('header palsu yang masih di bawah batas tetap ditolak sebagai arsip rusak', async () => {
    const honest = await buildZip({ 'followers_1.json': 'z'.repeat(5 * KB) }, 'STORE');
    const forged = forgeDeclaredSize(honest, 0, 10);
    await expectZipError(readZipSafely(blobOf(forged), { wanted: wantAll }), 'zip_corrupt');
  });

  it('total ukuran sebenarnya dihitung saat mengurai, bukan dari header', async () => {
    const honest = await buildZip({ 'a.json': 'a'.repeat(50 * KB), 'b.json': new Uint8Array(50 * KB) });
    const forged = forgeDeclaredSize(honest, 1, 10);
    await expectZipError(
      readZipSafely(blobOf(forged), {
        wanted: wantAll,
        limits: limitsWith({ maxEntryBytes: 100 * KB, maxTotalBytes: 60 * KB, ratioCheckFromBytes: 10 * KB * KB }),
      }),
      'zip_total_too_large',
    );
  });
});
