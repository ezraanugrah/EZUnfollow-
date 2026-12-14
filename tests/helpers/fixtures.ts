/**
 * Pembaca fixture sintetis (tests/fixtures) untuk tes unit dan integrasi.
 * Fixture dibuat oleh `npm run fixtures`; `manifest.json` adalah kunci jawabannya.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const FIXTURES_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'fixtures');

export interface ManifestStats {
  followers: number;
  following: number;
  mutual: number;
  notFollowingBack: number;
  notFollowedBack: number;
}

export interface ManifestExport {
  createdAt: number;
  followers: string[];
  following: string[];
  stats: ManifestStats;
  duplicatesRemoved: number;
  invalidEntries: number;
}

export interface ManifestTopAccount {
  username: string;
  count: number;
}

export interface ManifestInteractionFile {
  events: number;
  undated: number;
  invalid: number;
  skippedOwn?: number;
}

export interface ManifestZip {
  totalFiles: number;
  /** File yang dipakai aplikasi. */
  data: number;
  /** File ekspor resmi yang dikenali tetapi tidak dipakai. */
  ignored: number;
  /** File yang tidak relevan dan tidak pernah dibuka. */
  skipped: number;
}

export interface FixtureManifest {
  exportA: ManifestExport;
  exportB: ManifestExport & { mutual: string[]; notFollowingBack: string[]; notFollowedBack: string[] };
  diff: { newFollowers: string[]; lostFollowers: string[]; newFollowing: string[]; removedFollowing: string[] };
  interactions: {
    asOf: number;
    likes: number;
    comments: number;
    undated: number;
    skippedOwnComments: number;
    invalid: number;
    topLiked: ManifestTopAccount[];
    topCommented: ManifestTopAccount[];
    periodTotals: Record<'30' | '60' | '90' | '180' | 'all', number>;
    files: Record<'liked_posts' | 'story_likes' | 'post_comments_1' | 'reels_comments', ManifestInteractionFile>;
  };
  zips: Record<'instagram-export-a.zip' | 'instagram-export-b.zip' | 'instagram-export-b-html.zip', ManifestZip>;
  invalid: {
    maliciousHtml: { usernames: string[]; invalidLinks: number };
    hostileJson: { usernames: string[]; invalidEntries: number };
  };
}

/** Path absolut sebuah fixture, mis. `fixturePath('zip/instagram-export-b.zip')`. */
export function fixturePath(relative: string): string {
  return join(FIXTURES_DIR, relative);
}

export function fixtureText(relative: string): string {
  return readFileSync(fixturePath(relative), 'utf8');
}

export function fixtureBytes(relative: string): Uint8Array<ArrayBuffer> {
  // Salin ke Uint8Array polos agar tidak membawa pool Buffer milik Node.
  return new Uint8Array(readFileSync(fixturePath(relative)));
}

export function fixtureJson(relative: string): unknown {
  return JSON.parse(fixtureText(relative));
}

export const manifest = fixtureJson('manifest.json') as FixtureManifest;

export interface FileOptions {
  /** Nama file yang dilihat aplikasi; bawaan: nama dasar fixture. */
  name?: string;
  /** Bawaan: tanggal ekspor B. */
  lastModified?: number;
}

/** Membungkus fixture sebagai `File`, seperti yang diberikan pemilih file browser. */
export function fixtureFile(relative: string, options: FileOptions = {}): File {
  const name = options.name ?? relative.slice(relative.lastIndexOf('/') + 1);
  return new File([fixtureBytes(relative)], name, {
    lastModified: options.lastModified ?? manifest.exportB.createdAt,
  });
}

/** `File` dari teks atau byte buatan tes. */
export function makeFile(name: string, content: string | Uint8Array<ArrayBuffer>, lastModified?: number): File {
  return new File([content], name, { lastModified: lastModified ?? manifest.exportB.createdAt });
}

export const EXPORT_A_JSON = ['export-a/followers_1.json', 'export-a/following.json'] as const;

export const EXPORT_B_RELATIONS_JSON = [
  'export-b/followers_1.json',
  'export-b/followers_2.json',
  'export-b/following.json',
] as const;

export const EXPORT_B_INTERACTIONS_JSON = [
  'export-b/liked_posts.json',
  'export-b/story_likes.json',
  'export-b/post_comments_1.json',
  'export-b/reels_comments.json',
] as const;

export const EXPORT_B_JSON = [...EXPORT_B_RELATIONS_JSON, ...EXPORT_B_INTERACTIONS_JSON] as const;

export const EXPORT_B_HTML = [
  'html/followers_1.html',
  'html/following.html',
  'html/liked_posts.html',
  'html/post_comments_1.html',
] as const;

export const ZIP_A = 'zip/instagram-export-a.zip';
export const ZIP_B = 'zip/instagram-export-b.zip';
export const ZIP_B_HTML = 'zip/instagram-export-b-html.zip';

export function fixtureFiles(relatives: readonly string[], options: FileOptions = {}): File[] {
  return relatives.map((relative) => fixtureFile(relative, options));
}

/** Username terurut dari daftar entri — untuk dibandingkan dengan manifest. */
export function usernamesOf(entries: ReadonlyArray<{ username: string }> | null | undefined): string[] {
  return (entries ?? []).map((entry) => entry.username).sort();
}
