/** Deteksi jenis file ekspor Instagram dari nama dan strukturnya. */

export type FileKind = 'followers' | 'following' | 'likes' | 'comments' | 'ignored' | 'unknown';
export type FileFormat = 'json' | 'html';

/** Nama dasar file tanpa folder. */
export function baseName(path: string): string {
  const normalized = path.replace(/\\/g, '/');
  const index = normalized.lastIndexOf('/');
  return index === -1 ? normalized : normalized.slice(index + 1);
}

export function extensionOf(path: string): string {
  const name = baseName(path).toLowerCase();
  const index = name.lastIndexOf('.');
  return index === -1 ? '' : name.slice(index + 1);
}

export function formatOf(path: string): FileFormat | 'zip' | null {
  switch (extensionOf(path)) {
    case 'json':
      return 'json';
    case 'html':
    case 'htm':
      return 'html';
    case 'zip':
      return 'zip';
    default:
      return null;
  }
}

/** Akhiran yang boleh mengikuti nama dasar: `_1`, `-2`, ` (1)`, dan kombinasinya. */
const NUMBER_SUFFIX = '(?:[\\s_\\-]*\\(?\\d+\\)?)*';

const KIND_PATTERNS: ReadonlyArray<readonly [RegExp, FileKind]> = [
  [new RegExp(`^followers${NUMBER_SUFFIX}$`), 'followers'],
  [new RegExp(`^following${NUMBER_SUFFIX}$`), 'following'],
  [new RegExp(`^liked_posts${NUMBER_SUFFIX}$`), 'likes'],
  [new RegExp(`^story_likes${NUMBER_SUFFIX}$`), 'likes'],
  [new RegExp(`^post_comments${NUMBER_SUFFIX}$`), 'comments'],
  [new RegExp(`^reels_comments${NUMBER_SUFFIX}$`), 'comments'],
];

/** File ekspor resmi yang dikenali tetapi tidak dipakai aplikasi. */
const IGNORED_NAMES = [
  'following_hashtags',
  'close_friends',
  'blocked_profiles',
  'restricted_profiles',
  'pending_follow_requests',
  'recent_follow_requests',
  'recently_unfollowed_profiles',
  'removed_suggestions',
  "follow_requests_you've_received",
  'hide_story_from',
  'liked_comments',
];

/** Jenis file menurut nama dasarnya saja. */
export function kindFromName(path: string): FileKind {
  const name = baseName(path).toLowerCase();
  const dot = name.lastIndexOf('.');
  const stem = (dot === -1 ? name : name.slice(0, dot)).trim();

  if (IGNORED_NAMES.some((ignored) => stem.startsWith(ignored))) return 'ignored';
  for (const [pattern, kind] of KIND_PATTERNS) {
    if (pattern.test(stem)) return kind;
  }
  return 'unknown';
}

/** Jenis file JSON menurut kunci akarnya; `unknown` bila tidak dikenali. */
export function kindFromJsonStructure(data: unknown): FileKind {
  if (data === null || typeof data !== 'object' || Array.isArray(data)) return 'unknown';
  const keys = Object.keys(data);
  if (keys.includes('relationships_following')) return 'following';
  if (keys.includes('relationships_followers')) return 'followers';
  if (keys.includes('likes_media_likes') || keys.includes('story_activities_story_likes')) return 'likes';
  if (keys.includes('comments_media_comments') || keys.includes('comments_reels_comments')) return 'comments';
  if (keys.some((key) => key.startsWith('relationships_') || key.startsWith('likes_'))) return 'ignored';
  return 'unknown';
}

const FOLLOWERS_TITLES = ['followers', 'pengikut'];
const FOLLOWING_TITLES = ['following', 'mengikuti', 'diikuti'];

/** Jenis file HTML menurut `<title>`; dipakai bila nama file tidak membantu. */
export function kindFromHtmlTitle(title: string | null | undefined): FileKind {
  const value = (title ?? '').trim().toLowerCase();
  if (!value) return 'unknown';
  if (FOLLOWING_TITLES.includes(value)) return 'following';
  if (FOLLOWERS_TITLES.includes(value)) return 'followers';
  return 'unknown';
}
