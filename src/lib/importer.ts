import type { AccountEntry, InteractionEvent } from '../types';
import { dedupeEntries } from './analysis';
import {
  baseName,
  type FileFormat,
  type FileKind,
  formatOf,
  kindFromHtmlTitle,
  kindFromJsonStructure,
  kindFromName,
} from './detect';
import { resolveAsOf } from './interactions';
import { DEFAULT_LIMITS, type ImportLimits } from './limits';
import { parseCommentsHtml, parseHtmlDocument, parseLikesHtml, parseRelationHtml } from './parse-html';
import {
  ParseError,
  type ParseErrorCode,
  parseCommentsJson,
  parseJsonText,
  parseLikesJson,
  parseRelationJson,
} from './parse-json';
import { readZipSafely, ZipError, type ZipErrorCode } from './zip';

export type ImportIssueCode =
  | ParseErrorCode
  | ZipErrorCode
  | 'unsupported_type'
  | 'file_too_large'
  | 'file_empty'
  | 'read_failed'
  | 'unknown_file'
  | 'duplicate_file'
  | 'too_many_files'
  | 'zip_no_relevant_files'
  | 'missing_followers'
  | 'missing_following';

export interface ImportIssue {
  code: ImportIssueCode;
  file?: string;
}

export interface ImportFileReport {
  /** Nama untuk ditampilkan (path di dalam ZIP atau nama file). */
  name: string;
  /** Nama arsip asal, bila file berasal dari ZIP. */
  archive: string | null;
  kind: FileKind;
  format: FileFormat | 'zip' | null;
  status: 'ok' | 'ignored' | 'error';
  /** Jumlah akun atau kejadian yang terbaca. */
  count: number;
  /** Entri yang ditolak validasi. */
  invalid: number;
  error?: ImportIssueCode;
}

export interface ImportedInteractions {
  hasLikes: boolean;
  hasComments: boolean;
  events: InteractionEvent[];
  files: string[];
  asOf: number;
}

export interface ImportResult {
  files: ImportFileReport[];
  /** `null` bila tidak ada file followers yang terbaca. */
  followers: AccountEntry[] | null;
  /** `null` bila tidak ada file following yang terbaca. */
  following: AccountEntry[] | null;
  duplicatesRemoved: number;
  invalidEntries: number;
  interactions: ImportedInteractions | null;
  /** File di dalam ZIP yang dilewati karena tidak relevan. */
  skippedInZip: number;
  errors: ImportIssue[];
  warnings: ImportIssue[];
  /** Followers dan following sama-sama tersedia sehingga snapshot bisa disimpan. */
  canSaveSnapshot: boolean;
  sourceFiles: string[];
}

export type ImportStage = 'reading' | 'extracting' | 'parsing' | 'done';

export interface ImportProgress {
  stage: ImportStage;
  file: string;
  /** 0..1 */
  fraction: number;
}

export interface ImportOptions {
  limits?: ImportLimits;
  onProgress?: (progress: ImportProgress) => void;
  now?: number;
}

interface VirtualFile {
  path: string;
  archive: string | null;
  text: string;
  modifiedAt: number | null;
}

function isRelevantZipPath(path: string): boolean {
  const format = formatOf(path);
  if (format !== 'json' && format !== 'html') return false;
  // Lewati berkas metadata macOS dan file tersembunyi.
  if (path.startsWith('__MACOSX/') || baseName(path).startsWith('.')) return false;
  return kindFromName(path) !== 'unknown';
}

async function readText(file: Blob): Promise<string> {
  if (typeof file.text === 'function') return file.text();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error ?? new Error('read_failed'));
    reader.readAsText(file);
  });
}

function fingerprint(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `${text.length}:${(hash >>> 0).toString(16)}`;
}

/** Memberi kesempatan browser menggambar ulang di antara pekerjaan berat. */
function yieldToUi(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/**
 * Membaca, memvalidasi, dan mengurai file ekspor Instagram (ZIP/JSON/HTML).
 * Tidak menyimpan apa pun — hasilnya adalah pratinjau untuk dikonfirmasi pengguna.
 * Semua pemrosesan terjadi di browser.
 */
export async function analyzeFiles(inputs: readonly File[], options: ImportOptions = {}): Promise<ImportResult> {
  const limits = options.limits ?? DEFAULT_LIMITS;
  const now = options.now ?? Date.now();
  const report = (stage: ImportStage, file: string, fraction: number) =>
    options.onProgress?.({ stage, file, fraction: Math.max(0, Math.min(1, fraction)) });

  const files: ImportFileReport[] = [];
  const errors: ImportIssue[] = [];
  const warnings: ImportIssue[] = [];
  const virtualFiles: VirtualFile[] = [];
  let skippedInZip = 0;

  const fail = (name: string, archive: string | null, code: ImportIssueCode, format: FileFormat | 'zip' | null) => {
    files.push({ name, archive, kind: 'unknown', format, status: 'error', count: 0, invalid: 0, error: code });
    errors.push({ code, file: name });
  };

  const accepted = inputs.slice(0, limits.maxInputFiles);
  if (inputs.length > limits.maxInputFiles) errors.push({ code: 'too_many_files' });

  // Tahap 1 — baca file dan buka ZIP.
  for (const [index, input] of accepted.entries()) {
    const format = formatOf(input.name);
    report('reading', input.name, (index / Math.max(1, accepted.length)) * 0.5);
    await yieldToUi();

    if (!format) {
      fail(input.name, null, 'unsupported_type', null);
      continue;
    }
    if (input.size === 0) {
      fail(input.name, null, 'file_empty', format);
      continue;
    }

    if (format === 'zip') {
      try {
        const result = await readZipSafely(input, {
          wanted: isRelevantZipPath,
          limits,
          onEntry: (path, entryIndex, total) =>
            report('extracting', path, ((index + entryIndex / Math.max(1, total)) / accepted.length) * 0.5),
        });
        skippedInZip += result.skipped;
        if (result.entries.length === 0) {
          fail(input.name, null, 'zip_no_relevant_files', 'zip');
          continue;
        }
        for (const entry of result.entries) {
          virtualFiles.push({
            path: entry.path,
            archive: input.name,
            text: entry.text,
            modifiedAt: entry.modifiedAt,
          });
        }
      } catch (error) {
        fail(input.name, null, error instanceof ZipError ? error.code : 'zip_corrupt', 'zip');
      }
      continue;
    }

    if (input.size > limits.maxLooseFileBytes) {
      fail(input.name, null, 'file_too_large', format);
      continue;
    }
    try {
      const text = await readText(input);
      const modifiedAt = Number.isFinite(input.lastModified) && input.lastModified > 0 ? input.lastModified : null;
      virtualFiles.push({ path: input.name, archive: null, text, modifiedAt });
    } catch {
      fail(input.name, null, 'read_failed', format);
    }
  }

  // Tahap 2 — deteksi, uraikan, validasi.
  const followerLists: AccountEntry[][] = [];
  const followingLists: AccountEntry[][] = [];
  const likeEvents: InteractionEvent[] = [];
  const commentEvents: InteractionEvent[] = [];
  const interactionFiles: string[] = [];
  const sourceFiles: string[] = [];
  let hasLikes = false;
  let hasComments = false;
  let invalidEntries = 0;
  let interactionFileDate: number | null = null;
  const seen = new Set<string>();

  for (const [index, file] of virtualFiles.entries()) {
    report('parsing', file.path, 0.5 + (index / Math.max(1, virtualFiles.length)) * 0.5);
    await yieldToUi();

    const format = formatOf(file.path) as FileFormat;
    const displayName = file.path;
    const push = (entry: Omit<ImportFileReport, 'name' | 'archive' | 'format'>) =>
      files.push({ name: displayName, archive: file.archive, format, ...entry });

    if (file.text.trim() === '') {
      push({ kind: 'unknown', status: 'error', count: 0, invalid: 0, error: 'file_empty' });
      errors.push({ code: 'file_empty', file: displayName });
      continue;
    }

    const key = `${baseName(file.path).toLowerCase()}|${fingerprint(file.text)}`;
    if (seen.has(key)) {
      push({ kind: kindFromName(file.path), status: 'ignored', count: 0, invalid: 0, error: 'duplicate_file' });
      warnings.push({ code: 'duplicate_file', file: displayName });
      continue;
    }
    seen.add(key);

    try {
      let kind = kindFromName(file.path);

      if (format === 'json') {
        const data = parseJsonText(file.text);
        const structural = kindFromJsonStructure(data);
        // Struktur lebih dipercaya daripada nama file.
        if (structural !== 'unknown') kind = structural;

        if (kind === 'ignored') {
          push({ kind, status: 'ignored', count: 0, invalid: 0 });
          continue;
        }
        if (kind === 'unknown') {
          // Array akar tanpa petunjuk nama: tidak bisa dipastikan followers atau following.
          throw new ParseError(Array.isArray(data) ? 'ambiguous_list' : 'invalid_structure');
        }
        if (kind === 'followers' || kind === 'following') {
          const parsed = parseRelationJson(data, kind, limits.maxAccountsPerList);
          (parsed.kind === 'followers' ? followerLists : followingLists).push(parsed.entries);
          invalidEntries += parsed.invalid;
          sourceFiles.push(baseName(file.path));
          push({ kind: parsed.kind, status: 'ok', count: parsed.entries.length, invalid: parsed.invalid });
        } else {
          const parsed =
            kind === 'likes'
              ? parseLikesJson(data, limits.maxInteractionEvents)
              : parseCommentsJson(data, limits.maxInteractionEvents);
          if (kind === 'likes') {
            likeEvents.push(...parsed.events);
            hasLikes = true;
          } else {
            commentEvents.push(...parsed.events);
            hasComments = true;
          }
          interactionFiles.push(baseName(file.path));
          if (file.modifiedAt !== null) {
            interactionFileDate = Math.max(interactionFileDate ?? 0, file.modifiedAt);
          }
          push({ kind, status: 'ok', count: parsed.events.length, invalid: parsed.invalid });
        }
        continue;
      }

      // HTML
      if (kind === 'ignored') {
        push({ kind, status: 'ignored', count: 0, invalid: 0 });
        continue;
      }
      if (kind === 'unknown') {
        kind = kindFromHtmlTitle(parseHtmlDocument(file.text).title);
        if (kind === 'unknown') throw new ParseError('ambiguous_list');
      }
      if (kind === 'followers' || kind === 'following') {
        const parsed = parseRelationHtml(file.text, limits.maxAccountsPerList);
        (kind === 'followers' ? followerLists : followingLists).push(parsed.entries);
        invalidEntries += parsed.invalid;
        sourceFiles.push(baseName(file.path));
        push({ kind, status: 'ok', count: parsed.entries.length, invalid: parsed.invalid });
      } else {
        const parsed =
          kind === 'likes'
            ? parseLikesHtml(file.text, limits.maxInteractionEvents)
            : parseCommentsHtml(file.text, limits.maxInteractionEvents);
        if (kind === 'likes') {
          likeEvents.push(...parsed.events);
          hasLikes = true;
        } else {
          commentEvents.push(...parsed.events);
          hasComments = true;
        }
        interactionFiles.push(baseName(file.path));
        if (file.modifiedAt !== null) {
          interactionFileDate = Math.max(interactionFileDate ?? 0, file.modifiedAt);
        }
        push({ kind, status: 'ok', count: parsed.events.length, invalid: parsed.invalid });
      }
    } catch (error) {
      const code: ImportIssueCode = error instanceof ParseError ? error.code : 'invalid_structure';
      push({
        kind: kindFromName(file.path),
        status: 'error',
        count: 0,
        invalid: 0,
        error: code === 'ambiguous_list' ? 'unknown_file' : code,
      });
      errors.push({ code: code === 'ambiguous_list' ? 'unknown_file' : code, file: displayName });
    }
  }

  // Tahap 3 — gabung dan deduplikasi.
  let duplicatesRemoved = 0;
  let followers: AccountEntry[] | null = null;
  let following: AccountEntry[] | null = null;
  if (followerLists.length > 0) {
    const merged = dedupeEntries(followerLists);
    followers = merged.entries;
    duplicatesRemoved += merged.duplicates;
  }
  if (followingLists.length > 0) {
    const merged = dedupeEntries(followingLists);
    following = merged.entries;
    duplicatesRemoved += merged.duplicates;
  }

  if (followers !== null && following === null) warnings.push({ code: 'missing_following' });
  if (following !== null && followers === null) warnings.push({ code: 'missing_followers' });

  let interactions: ImportedInteractions | null = null;
  if (hasLikes || hasComments) {
    const events = [...likeEvents, ...commentEvents];
    interactions = {
      hasLikes,
      hasComments,
      events,
      files: interactionFiles,
      asOf: resolveAsOf(events, interactionFileDate, now),
    };
  }

  report('done', '', 1);
  return {
    files,
    followers,
    following,
    duplicatesRemoved,
    invalidEntries,
    interactions,
    skippedInZip,
    errors,
    warnings,
    canSaveSnapshot: followers !== null && following !== null,
    sourceFiles,
  };
}
