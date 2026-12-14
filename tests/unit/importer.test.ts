import JSZip from 'jszip';
import { afterEach, describe, expect, it } from 'vitest';
import { computeStats } from '../../src/lib/analysis';
import { DAY_MS } from '../../src/lib/dates';
import {
  analyzeFiles,
  type ImportFileReport,
  type ImportIssueCode,
  type ImportProgress,
  type ImportResult,
} from '../../src/lib/importer';
import { PERIODS, summarizeInteractions, topAccounts } from '../../src/lib/interactions';
import { DEFAULT_LIMITS } from '../../src/lib/limits';
import { isValidUsername } from '../../src/lib/username';
import {
  EXPORT_A_JSON,
  EXPORT_B_HTML,
  EXPORT_B_JSON,
  EXPORT_B_RELATIONS_JSON,
  fixtureFile,
  fixtureFiles,
  fixtureText,
  makeFile,
  manifest,
  usernamesOf,
  ZIP_A,
  ZIP_B,
  ZIP_B_HTML,
} from '../helpers/fixtures';

const { exportA, exportB, interactions } = manifest;

async function zipFile(name: string, entries: Record<string, string | Uint8Array>): Promise<File> {
  const zip = new JSZip();
  for (const [path, content] of Object.entries(entries)) zip.file(path, content, { createFolders: false });
  return makeFile(name, new Uint8Array(await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' })));
}

const codes = (issues: ReadonlyArray<{ code: ImportIssueCode }>) => issues.map((issue) => issue.code);
const report = (result: ImportResult, name: string): ImportFileReport | undefined =>
  result.files.find((file) => file.name === name || file.name.endsWith(`/${name}`));

function expectExportBRelations(result: ImportResult): void {
  expect(usernamesOf(result.followers)).toEqual(exportB.followers);
  expect(usernamesOf(result.following)).toEqual(exportB.following);
  expect(result.duplicatesRemoved).toBe(exportB.duplicatesRemoved);
  expect(result.invalidEntries).toBe(exportB.invalidEntries);
  expect(result.canSaveSnapshot).toBe(true);
  expect(result.errors).toEqual([]);
  expect(result.warnings).toEqual([]);
  expect(computeStats(result.followers ?? [], result.following ?? [])).toEqual(exportB.stats);
}

type Pwnable = typeof globalThis & { __ezfx_pwned?: boolean };

afterEach(() => {
  delete (globalThis as Pwnable).__ezfx_pwned;
});

describe('analyzeFiles — ekspor B dalam tiga bentuk', () => {
  it('ZIP (JSON) menghasilkan himpunan akun yang sama dengan kunci jawaban', async () => {
    const result = await analyzeFiles([fixtureFile(ZIP_B)]);
    const zip = manifest.zips['instagram-export-b.zip'];

    expectExportBRelations(result);
    expect(result.skippedInZip).toBe(zip.skipped);
    expect(result.files).toHaveLength(zip.data + zip.ignored);
    expect(result.files.filter((file) => file.status === 'ok')).toHaveLength(zip.data);
    expect(result.files.filter((file) => file.status === 'ignored')).toHaveLength(zip.ignored);
    expect(result.files.every((file) => file.archive === 'instagram-export-b.zip')).toBe(true);
    expect(result.sourceFiles).toEqual(['followers_1.json', 'followers_2.json', 'following.json']);

    const following = report(result, 'following.json');
    expect(following).toMatchObject({
      name: 'connections/followers_and_following/following.json',
      kind: 'following',
      format: 'json',
      status: 'ok',
      count: exportB.stats.following,
      invalid: 0,
    });
    expect(report(result, 'close_friends.json')).toMatchObject({ kind: 'ignored', status: 'ignored', count: 0 });
  });

  it('file JSON lepas menghasilkan data yang identik dengan ZIP', async () => {
    const [loose, zipped] = await Promise.all([
      analyzeFiles(fixtureFiles(EXPORT_B_JSON)),
      analyzeFiles([fixtureFile(ZIP_B)]),
    ]);

    expectExportBRelations(loose);
    expect(loose.skippedInZip).toBe(0);
    expect(loose.files.every((file) => file.archive === null && file.status === 'ok')).toBe(true);
    expect(loose.followers).toEqual(zipped.followers);
    expect(loose.following).toEqual(zipped.following);
    expect(loose.interactions).toEqual(zipped.interactions);
  });

  it('file HTML lepas menghasilkan himpunan akun yang sama', async () => {
    const [html, json] = await Promise.all([
      analyzeFiles(fixtureFiles(EXPORT_B_HTML)),
      analyzeFiles(fixtureFiles(EXPORT_B_RELATIONS_JSON)),
    ]);

    expectExportBRelations(html);
    expect(html.sourceFiles).toEqual(['followers_1.html', 'following.html']);
    expect(report(html, 'followers_1.html')).toMatchObject({ kind: 'followers', format: 'html', status: 'ok' });

    // Tanggal HTML dibaca sebagai waktu lokal, jadi boleh bergeser sebesar selisih zona waktu.
    const jsonTimes = new Map((json.following ?? []).map((entry) => [entry.username, entry.timestamp]));
    for (const entry of html.following ?? []) {
      const expected = jsonTimes.get(entry.username);
      expect(entry.timestamp).not.toBeNull();
      expect(Math.abs((entry.timestamp ?? 0) - (expected ?? 0))).toBeLessThanOrEqual(14 * 60 * 60 * 1000 + 60_000);
    }
  });

  it('ZIP (HTML) menghasilkan himpunan akun yang sama', async () => {
    const result = await analyzeFiles([fixtureFile(ZIP_B_HTML)]);
    const zip = manifest.zips['instagram-export-b-html.zip'];

    expectExportBRelations(result);
    expect(result.skippedInZip).toBe(zip.skipped);
    expect(result.files.filter((file) => file.status === 'ok')).toHaveLength(zip.data);
    expect(result.files.filter((file) => file.status === 'ignored')).toHaveLength(zip.ignored);
    expect(result.interactions?.events.filter((event) => event.kind === 'like')).toHaveLength(
      interactions.files.liked_posts.events,
    );
    expect(result.interactions?.events.filter((event) => event.kind === 'comment')).toHaveLength(
      interactions.files.post_comments_1.events,
    );
  });

  it('ekspor A terbaca bersih dan tanpa data interaksi', async () => {
    const [zipped, loose] = await Promise.all([
      analyzeFiles([fixtureFile(ZIP_A, { lastModified: exportA.createdAt })]),
      analyzeFiles(fixtureFiles(EXPORT_A_JSON)),
    ]);
    for (const result of [zipped, loose]) {
      expect(usernamesOf(result.followers)).toEqual(exportA.followers);
      expect(usernamesOf(result.following)).toEqual(exportA.following);
      expect(computeStats(result.followers ?? [], result.following ?? [])).toEqual(exportA.stats);
      expect(result.duplicatesRemoved).toBe(0);
      expect(result.invalidEntries).toBe(0);
      expect(result.interactions).toBeNull();
      expect(result.canSaveSnapshot).toBe(true);
    }
    expect(zipped.skippedInZip).toBe(manifest.zips['instagram-export-a.zip'].skipped);
  });
});

describe('analyzeFiles — interaksi', () => {
  it('jumlah like dan komentar cocok dengan kunci jawaban', async () => {
    const result = await analyzeFiles([fixtureFile(ZIP_B)]);
    const data = result.interactions;

    expect(data).not.toBeNull();
    expect(data?.hasLikes).toBe(true);
    expect(data?.hasComments).toBe(true);
    expect(data?.events.filter((event) => event.kind === 'like')).toHaveLength(interactions.likes);
    expect(data?.events.filter((event) => event.kind === 'comment')).toHaveLength(interactions.comments);
    expect(data?.events.filter((event) => event.timestamp === null)).toHaveLength(interactions.undated);
    expect(data?.files).toEqual(['liked_posts.json', 'story_likes.json', 'post_comments_1.json', 'reels_comments.json']);
    expect(data?.asOf).toBe(interactions.asOf);

    expect(report(result, 'liked_posts.json')).toMatchObject({
      kind: 'likes',
      count: interactions.files.liked_posts.events,
      invalid: interactions.files.liked_posts.invalid,
    });
    expect(report(result, 'post_comments_1.json')).toMatchObject({
      kind: 'comments',
      count: interactions.files.post_comments_1.events,
      invalid: interactions.files.post_comments_1.invalid,
    });
    // Entri interaksi yang tidak valid tidak dicampur ke hitungan relasi.
    expect(result.invalidEntries).toBe(exportB.invalidEntries);
  });

  it('periode dan akun teratas cocok dengan kunci jawaban', async () => {
    const data = (await analyzeFiles(fixtureFiles(EXPORT_B_JSON))).interactions;
    expect(data).not.toBeNull();
    if (!data) return;

    for (const period of PERIODS) {
      const summaries = summarizeInteractions(data.events, period, data.asOf);
      const total = Array.from(summaries.values()).reduce((sum, summary) => sum + summary.total, 0);
      expect(total, `periode ${period}`).toBe(interactions.periodTotals[`${period}`]);
    }

    const all = summarizeInteractions(data.events, 'all', data.asOf);
    expect(
      topAccounts(all, 'likes')
        .slice(0, 5)
        .map(({ username, likes }) => ({ username, count: likes })),
    ).toEqual(interactions.topLiked);
    expect(
      topAccounts(all, 'comments')
        .slice(0, 5)
        .map(({ username, comments }) => ({ username, count: comments })),
    ).toEqual(interactions.topCommented);
  });

  it('hanya file like → komentar ditandai tidak tersedia, snapshot tidak bisa disimpan', async () => {
    const result = await analyzeFiles([fixtureFile('export-b/liked_posts.json')]);
    expect(result.interactions).toMatchObject({ hasLikes: true, hasComments: false, files: ['liked_posts.json'] });
    expect(result.followers).toBeNull();
    expect(result.following).toBeNull();
    expect(result.warnings).toEqual([]);
    expect(result.canSaveSnapshot).toBe(false);
  });

  it('tanggal acuan tidak pernah melewati "sekarang"', async () => {
    const now = interactions.asOf + 5 * DAY_MS;
    const future = await analyzeFiles(
      [fixtureFile('export-b/liked_posts.json', { lastModified: now + 30 * DAY_MS })],
      { now },
    );
    expect(future.interactions?.asOf).toBe(now);

    const unknownDate = await analyzeFiles([fixtureFile('export-b/liked_posts.json', { lastModified: 0 })], { now });
    expect(unknownDate.interactions?.asOf).toBe(now);
  });
});

describe('analyzeFiles — data tidak lengkap', () => {
  it('hanya followers → peringatan missing_following, snapshot tidak bisa disimpan', async () => {
    const result = await analyzeFiles(
      fixtureFiles(['export-b/followers_1.json', 'export-b/followers_2.json']),
    );
    expect(usernamesOf(result.followers)).toEqual(exportB.followers);
    expect(result.following).toBeNull();
    expect(result.warnings).toEqual([{ code: 'missing_following' }]);
    expect(result.errors).toEqual([]);
    expect(result.canSaveSnapshot).toBe(false);
  });

  it('hanya following → peringatan missing_followers', async () => {
    const result = await analyzeFiles([fixtureFile('export-b/following.json')]);
    expect(result.followers).toBeNull();
    expect(usernamesOf(result.following)).toEqual(exportB.following);
    expect(result.warnings).toEqual([{ code: 'missing_followers' }]);
    expect(result.canSaveSnapshot).toBe(false);
  });

  it('tanpa file sama sekali → hasil kosong', async () => {
    const result = await analyzeFiles([]);
    expect(result).toMatchObject({
      files: [],
      followers: null,
      following: null,
      interactions: null,
      errors: [],
      warnings: [],
      canSaveSnapshot: false,
    });
  });
});

describe('analyzeFiles — deteksi jenis', () => {
  it('struktur JSON lebih dipercaya daripada nama file', async () => {
    const result = await analyzeFiles([
      fixtureFile('export-b/following.json', { name: 'followers_1.json' }),
    ]);
    expect(result.followers).toBeNull();
    expect(usernamesOf(result.following)).toEqual(exportB.following);
    expect(result.files[0]).toMatchObject({ name: 'followers_1.json', kind: 'following', status: 'ok' });
  });

  it('JSON dengan kunci relationships_* dikenali walau namanya diubah', async () => {
    const result = await analyzeFiles([fixtureFile('export-b/following.json', { name: 'daftar-saya.json' })]);
    expect(usernamesOf(result.following)).toEqual(exportB.following);
    expect(result.errors).toEqual([]);
  });

  it('array akar tanpa petunjuk nama ditolak, tidak ditebak', async () => {
    const result = await analyzeFiles([fixtureFile('export-a/followers_1.json', { name: 'daftar.json' })]);
    expect(result.followers).toBeNull();
    expect(result.errors).toEqual([{ code: 'unknown_file', file: 'daftar.json' }]);
    expect(result.files[0]).toMatchObject({ status: 'error', error: 'unknown_file' });
  });

  it('HTML dengan nama asing dikenali dari <title>', async () => {
    const result = await analyzeFiles([
      fixtureFile('html/followers_1.html', { name: 'halaman-a.html' }),
      fixtureFile('html/following.html', { name: 'halaman-b.htm' }),
    ]);
    expectExportBRelations(result);
  });

  it('HTML dengan nama dan judul asing ditolak', async () => {
    const result = await analyzeFiles([fixtureFile('html/liked_posts.html', { name: 'halaman.html' })]);
    expect(result.errors).toEqual([{ code: 'unknown_file', file: 'halaman.html' }]);
    expect(result.interactions).toBeNull();
  });

  it('file ekspor resmi yang tidak dipakai dilewati tanpa galat', async () => {
    const result = await analyzeFiles([
      makeFile('close_friends.json', JSON.stringify({ relationships_close_friends: [] })),
      makeFile('following_hashtags.json', JSON.stringify({ relationships_following_hashtags: [] })),
      makeFile('blocked_profiles.html', '<html><title>Blocked</title></html>'),
    ]);
    expect(result.files.map((file) => file.status)).toEqual(['ignored', 'ignored', 'ignored']);
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
    expect(result.canSaveSnapshot).toBe(false);
  });
});

describe('analyzeFiles — file bermasalah', () => {
  it('melaporkan kode galat yang spesifik per file tanpa melempar', async () => {
    const result = await analyzeFiles([
      fixtureFile('invalid/notes.txt'),
      fixtureFile('invalid/empty.json'),
      fixtureFile('invalid/broken.json'),
      fixtureFile('invalid/not-instagram.json'),
      fixtureFile('invalid/fake.zip'),
      makeFile('followers_1.json', '   \n\t  '),
      makeFile('photo.jpg', new Uint8Array([0xff, 0xd8, 0xff])),
    ]);

    expect(result.errors).toEqual([
      { code: 'unsupported_type', file: 'notes.txt' },
      { code: 'file_empty', file: 'empty.json' },
      { code: 'zip_not_zip', file: 'fake.zip' },
      { code: 'unsupported_type', file: 'photo.jpg' },
      { code: 'invalid_json', file: 'broken.json' },
      { code: 'invalid_structure', file: 'not-instagram.json' },
      { code: 'file_empty', file: 'followers_1.json' },
    ]);
    expect(result.files).toHaveLength(7);
    expect(result.files.every((file) => file.status === 'error' && file.count === 0)).toBe(true);
    expect(report(result, 'fake.zip')).toMatchObject({ format: 'zip', error: 'zip_not_zip' });
    expect(report(result, 'notes.txt')).toMatchObject({ format: null, error: 'unsupported_type' });
    expect(result.followers).toBeNull();
    expect(result.canSaveSnapshot).toBe(false);
  });

  it('file rusak tidak menghalangi file lain yang sah', async () => {
    const result = await analyzeFiles([
      fixtureFile('invalid/broken.json'),
      ...fixtureFiles(EXPORT_B_RELATIONS_JSON),
      fixtureFile('invalid/notes.txt'),
    ]);
    expect(usernamesOf(result.followers)).toEqual(exportB.followers);
    expect(usernamesOf(result.following)).toEqual(exportB.following);
    expect(result.canSaveSnapshot).toBe(true);
    expect(codes(result.errors).sort()).toEqual(['invalid_json', 'unsupported_type']);
  });

  it('file rusak di dalam ZIP dilaporkan dengan nama arsipnya', async () => {
    const file = await zipFile('ekspor-rusak.zip', {
      'connections/followers_and_following/followers_1.json': '{ "rusak": ',
      'connections/followers_and_following/following.json': fixtureText('export-b/following.json'),
    });
    const result = await analyzeFiles([file]);

    expect(result.errors).toEqual([
      { code: 'invalid_json', file: 'connections/followers_and_following/followers_1.json' },
    ]);
    expect(report(result, 'followers_1.json')).toMatchObject({ archive: 'ekspor-rusak.zip', status: 'error' });
    expect(usernamesOf(result.following)).toEqual(exportB.following);
    expect(result.warnings).toEqual([{ code: 'missing_followers' }]);
    expect(result.canSaveSnapshot).toBe(false);
  });

  it('ZIP tanpa file yang relevan ditolak', async () => {
    const file = await zipFile('foto-liburan.zip', { 'foto/a.jpg': new Uint8Array(64), 'catatan.txt': 'halo' });
    const result = await analyzeFiles([file]);
    expect(result.errors).toEqual([{ code: 'zip_no_relevant_files', file: 'foto-liburan.zip' }]);
    expect(result.skippedInZip).toBe(2);
  });

  it('ZIP bersarang, berkas macOS, dan file tersembunyi tidak pernah dibuka', async () => {
    const inner = await zipFile('dalam.zip', { 'followers_1.json': fixtureText('export-a/followers_1.json') });
    const file = await zipFile('ekspor.zip', {
      'connections/followers_and_following/followers_1.json': fixtureText('export-b/followers_1.json'),
      'connections/followers_and_following/followers_2.json': fixtureText('export-b/followers_2.json'),
      'connections/followers_and_following/following.json': fixtureText('export-b/following.json'),
      'cadangan/dalam.zip': new Uint8Array(await inner.arrayBuffer()),
      '__MACOSX/connections/followers_and_following/._followers_1.json': new Uint8Array([0, 5, 22, 7]),
      'connections/followers_and_following/.followers_1.json': '[]',
    });
    const result = await analyzeFiles([file]);

    expectExportBRelations(result);
    expect(result.files).toHaveLength(3);
    expect(result.skippedInZip).toBe(3);
  });

  it('ZIP bomb ditolak dengan kode yang jelas', async () => {
    const bomb = await zipFile('bom.zip', { 'followers_1.json': new Uint8Array(2 * 1024 * 1024) });
    const result = await analyzeFiles([bomb, ...fixtureFiles(EXPORT_B_RELATIONS_JSON)]);
    expect(result.errors).toEqual([{ code: 'zip_suspicious_ratio', file: 'bom.zip' }]);
    // File sah lain tetap diproses.
    expect(result.canSaveSnapshot).toBe(true);
  });

  it('file lepas yang terlalu besar ditolak sebelum dibaca', async () => {
    const result = await analyzeFiles(fixtureFiles(EXPORT_B_RELATIONS_JSON), {
      limits: { ...DEFAULT_LIMITS, maxLooseFileBytes: 7000 },
    });
    expect(result.errors).toEqual([
      { code: 'file_too_large', file: 'followers_1.json' },
      { code: 'file_too_large', file: 'following.json' },
    ]);
    expect(report(result, 'followers_2.json')).toMatchObject({ status: 'ok' });
  });

  it('daftar yang melebihi batas akun ditolak', async () => {
    const result = await analyzeFiles(fixtureFiles(EXPORT_B_JSON), {
      limits: { ...DEFAULT_LIMITS, maxAccountsPerList: 30, maxInteractionEvents: 10 },
    });
    expect(codes(result.errors)).toEqual([
      'too_many_entries', // followers_1.json
      'too_many_entries', // following.json
      'too_many_entries', // liked_posts.json
      'too_many_entries', // story_likes.json
      'too_many_entries', // post_comments_1.json
    ]);
    expect(report(result, 'followers_2.json')).toMatchObject({ status: 'ok' });
    expect(report(result, 'reels_comments.json')).toMatchObject({ status: 'ok' });
  });

  it('terlalu banyak file sekaligus: sisanya tidak diproses', async () => {
    const result = await analyzeFiles(fixtureFiles(EXPORT_B_RELATIONS_JSON), {
      limits: { ...DEFAULT_LIMITS, maxInputFiles: 2 },
    });
    expect(result.errors).toEqual([{ code: 'too_many_files' }]);
    expect(result.files.map((file) => file.name)).toEqual(['followers_1.json', 'followers_2.json']);
    expect(result.following).toBeNull();
  });

  it('kegagalan membaca file dilaporkan sebagai read_failed', async () => {
    const unreadable = {
      name: 'followers_1.json',
      size: 128,
      lastModified: 0,
      text: () => Promise.reject(new Error('gagal baca')),
    } as unknown as File;
    const result = await analyzeFiles([unreadable]);
    expect(result.errors).toEqual([{ code: 'read_failed', file: 'followers_1.json' }]);
  });

  it('file yang sama dua kali hanya dihitung sekali', async () => {
    const result = await analyzeFiles([fixtureFile(ZIP_B), fixtureFile('export-b/followers_1.json')]);

    expect(usernamesOf(result.followers)).toEqual(exportB.followers);
    expect(usernamesOf(result.following)).toEqual(exportB.following);
    expect(result.duplicatesRemoved).toBe(exportB.duplicatesRemoved);
    expect(result.invalidEntries).toBe(exportB.invalidEntries);
    expect(result.warnings).toEqual([{ code: 'duplicate_file', file: 'followers_1.json' }]);
    expect(result.files.at(-1)).toMatchObject({ status: 'ignored', error: 'duplicate_file', archive: null });
    expect(result.errors).toEqual([]);
    expect(result.canSaveSnapshot).toBe(true);
  });
});

describe('analyzeFiles — keamanan', () => {
  it('nilai berbahaya di JSON tidak pernah menjadi akun', async () => {
    const result = await analyzeFiles([fixtureFile('invalid/followers_hostile.json')]);
    expect(usernamesOf(result.followers)).toEqual(manifest.invalid.hostileJson.usernames);
    expect(result.invalidEntries).toBe(manifest.invalid.hostileJson.invalidEntries);
    for (const entry of result.followers ?? []) expect(isValidUsername(entry.username)).toBe(true);
  });

  it('HTML berbahaya hanya menyumbang tautan profil yang sah dan tidak dijalankan', async () => {
    const originalTitle = document.title;
    const result = await analyzeFiles([fixtureFile('invalid/malicious.html', { name: 'followers_1.html' })]);

    expect(usernamesOf(result.followers)).toEqual(manifest.invalid.maliciousHtml.usernames);
    expect(result.invalidEntries).toBe(manifest.invalid.maliciousHtml.invalidLinks);
    expect((globalThis as Pwnable).__ezfx_pwned).toBeUndefined();
    expect(document.title).toBe(originalTitle);
    expect(document.querySelector('script, iframe, img, svg')).toBeNull();
  });

  it('hasil impor tidak membawa apa pun selain username tervalidasi dan angka waktu', async () => {
    const result = await analyzeFiles([fixtureFile(ZIP_B)]);
    for (const entry of [...(result.followers ?? []), ...(result.following ?? [])]) {
      expect(Object.keys(entry).sort()).toEqual(['timestamp', 'username']);
      expect(isValidUsername(entry.username)).toBe(true);
      expect(entry.timestamp === null || Number.isFinite(entry.timestamp)).toBe(true);
    }
    for (const event of result.interactions?.events ?? []) {
      expect(Object.keys(event).sort()).toEqual(['kind', 'timestamp', 'username']);
      expect(isValidUsername(event.username)).toBe(true);
    }
  });
});

describe('analyzeFiles — progres', () => {
  it('melaporkan tahap baca → ekstrak → urai → selesai dengan pecahan 0..1', async () => {
    const progress: ImportProgress[] = [];
    await analyzeFiles([fixtureFile(ZIP_B), fixtureFile('export-a/followers_1.json', { name: 'followers_9.json' })], {
      onProgress: (step) => progress.push({ ...step }),
    });

    const stages = progress.map((step) => step.stage);
    expect(stages[0]).toBe('reading');
    expect(stages).toContain('extracting');
    expect(stages).toContain('parsing');
    expect(progress.at(-1)).toEqual({ stage: 'done', file: '', fraction: 1 });
    expect(stages.indexOf('parsing')).toBeGreaterThan(stages.lastIndexOf('extracting'));
    for (const step of progress) {
      expect(step.fraction).toBeGreaterThanOrEqual(0);
      expect(step.fraction).toBeLessThanOrEqual(1);
    }
    const parsing = progress.filter((step) => step.stage === 'parsing').map((step) => step.fraction);
    expect(parsing).toEqual([...parsing].sort((a, b) => a - b));
  });
});
