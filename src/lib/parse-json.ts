import type { AccountEntry, InteractionEvent, InteractionKind } from '../types';
import { toMillis } from './dates';
import { normalizeUsername, usernameFromUrl } from './username';

export type ParseErrorCode = 'invalid_json' | 'invalid_structure' | 'ambiguous_list' | 'too_many_entries';

export class ParseError extends Error {
  readonly code: ParseErrorCode;

  constructor(code: ParseErrorCode) {
    super(code);
    this.name = 'ParseError';
    this.code = code;
  }
}

export interface RelationParse {
  kind: 'followers' | 'following';
  entries: AccountEntry[];
  /** Jumlah item mentah sebelum validasi. */
  rawCount: number;
  /** Item yang tidak menghasilkan username valid. */
  invalid: number;
}

export interface InteractionParse {
  kind: InteractionKind;
  events: InteractionEvent[];
  rawCount: number;
  invalid: number;
}

type JsonObject = Record<string, unknown>;

function isObject(value: unknown): value is JsonObject {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function asArray(value: unknown): unknown[] | null {
  return Array.isArray(value) ? value : null;
}

/** `JSON.parse` yang melempar ParseError — termasuk untuk JSON bersarang terlalu dalam. */
export function parseJsonText(text: string): unknown {
  try {
    return JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text);
  } catch {
    throw new ParseError('invalid_json');
  }
}

/**
 * Mengurai daftar followers/following dari ekspor JSON.
 *
 * Varian yang didukung:
 * - array akar: `[{ string_list_data: [{ value, href, timestamp }] }]`
 * - objek: `{ relationships_following: [...] }` / `{ relationships_followers: [...] }`
 * - ekspor terbaru: username di `title`, `string_list_data` hanya berisi `href` + `timestamp`
 */
export function parseRelationJson(
  data: unknown,
  hint: 'followers' | 'following' | null,
  maxEntries: number = Number.POSITIVE_INFINITY,
): RelationParse {
  let items: unknown[] | null = null;
  let kind: 'followers' | 'following' | null = hint;

  if (Array.isArray(data)) {
    items = data;
  } else if (isObject(data)) {
    if (Array.isArray(data.relationships_following)) {
      items = data.relationships_following;
      kind = 'following';
    } else if (Array.isArray(data.relationships_followers)) {
      items = data.relationships_followers;
      kind = 'followers';
    }
  }
  if (!items) throw new ParseError('invalid_structure');
  if (!kind) throw new ParseError('ambiguous_list');
  if (items.length > maxEntries) throw new ParseError('too_many_entries');

  const entries: AccountEntry[] = [];
  let invalid = 0;
  const now = Date.now();

  for (const item of items) {
    if (!isObject(item)) {
      invalid += 1;
      continue;
    }
    const list = asArray(item.string_list_data) ?? [];
    let found = false;
    for (const element of list) {
      if (!isObject(element)) continue;
      const username =
        normalizeUsername(element.value) ?? usernameFromUrl(element.href) ?? normalizeUsername(item.title);
      if (username) {
        entries.push({ username, timestamp: toMillis(element.timestamp, now) });
        found = true;
      }
    }
    if (!found) {
      const username = normalizeUsername(item.title);
      if (username) entries.push({ username, timestamp: null });
      else invalid += 1;
    }
  }

  if (items.length > 0 && entries.length === 0) throw new ParseError('invalid_structure');
  return { kind, entries, rawCount: items.length, invalid };
}

const MAX_LABEL_DEPTH = 6;

/** Mencari nilai berlabel tertentu pada struktur `label_values` ekspor terbaru. */
function findLabelValue(node: unknown, labels: readonly string[], depth = 0): string | null {
  if (depth > MAX_LABEL_DEPTH) return null;
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findLabelValue(child, labels, depth + 1);
      if (found) return found;
    }
    return null;
  }
  if (!isObject(node)) return null;
  if (typeof node.label === 'string' && labels.includes(node.label) && typeof node.value === 'string') {
    return node.value;
  }
  return findLabelValue(node.dict, labels, depth + 1) ?? findLabelValue(node.label_values, labels, depth + 1);
}

function firstArray(data: unknown, keys: readonly string[]): unknown[] | null {
  if (Array.isArray(data)) return data;
  if (!isObject(data)) return null;
  for (const key of keys) {
    const value = data[key];
    if (Array.isArray(value)) return value;
  }
  return null;
}

/**
 * Mengurai like (`liked_posts.json`, `story_likes.json`).
 * Hanya pemilik konten (username) dan waktunya yang diambil.
 */
export function parseLikesJson(data: unknown, maxEvents: number = Number.POSITIVE_INFINITY): InteractionParse {
  const items = firstArray(data, ['likes_media_likes', 'story_activities_story_likes']);
  if (!items) throw new ParseError('invalid_structure');
  if (items.length > maxEvents) throw new ParseError('too_many_entries');

  const events: InteractionEvent[] = [];
  let invalid = 0;
  const now = Date.now();

  for (const item of items) {
    if (!isObject(item)) {
      invalid += 1;
      continue;
    }
    const username =
      normalizeUsername(item.title) ?? normalizeUsername(findLabelValue(item.label_values, ['Username']));
    if (!username) {
      invalid += 1;
      continue;
    }
    const list = (asArray(item.string_list_data) ?? []).filter(isObject);
    if (list.length === 0) {
      events.push({ username, timestamp: toMillis(item.timestamp, now), kind: 'like' });
    } else {
      for (const element of list) {
        events.push({ username, timestamp: toMillis(element.timestamp, now), kind: 'like' });
      }
    }
  }

  if (items.length > 0 && events.length === 0) throw new ParseError('invalid_structure');
  return { kind: 'like', events, rawCount: items.length, invalid };
}

/**
 * Mengurai komentar (`post_comments_*.json`, `reels_comments.json`).
 * Komentar tanpa "Media Owner" (umumnya di postingan sendiri) dilewati,
 * bukan dianggap salah.
 */
export function parseCommentsJson(data: unknown, maxEvents: number = Number.POSITIVE_INFINITY): InteractionParse {
  const items = firstArray(data, ['comments_media_comments', 'comments_reels_comments']);
  if (!items) throw new ParseError('invalid_structure');
  if (items.length > maxEvents) throw new ParseError('too_many_entries');

  const events: InteractionEvent[] = [];
  let invalid = 0;
  let recognized = 0;
  const now = Date.now();

  for (const item of items) {
    if (!isObject(item)) {
      invalid += 1;
      continue;
    }
    const map = isObject(item.string_map_data) ? item.string_map_data : null;
    const hasLabels = Array.isArray(item.label_values);
    if (!map && !hasLabels) {
      invalid += 1;
      continue;
    }
    recognized += 1;

    const ownerNode = map && isObject(map['Media Owner']) ? map['Media Owner'] : null;
    const ownerRaw = ownerNode?.value ?? findLabelValue(item.label_values, ['Media Owner']);
    if (ownerRaw === undefined || ownerRaw === null || ownerRaw === '') continue;

    const username = normalizeUsername(ownerRaw);
    if (!username) {
      invalid += 1;
      continue;
    }
    const timeNode = map && isObject(map.Time) ? map.Time : null;
    events.push({
      username,
      timestamp: toMillis(timeNode?.timestamp ?? item.timestamp, now),
      kind: 'comment',
    });
  }

  if (items.length > 0 && recognized === 0) throw new ParseError('invalid_structure');
  return { kind: 'comment', events, rawCount: items.length, invalid };
}
