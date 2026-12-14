import { describe, expect, it } from 'vitest';
import {
  ParseError,
  type ParseErrorCode,
  parseCommentsJson,
  parseJsonText,
  parseLikesJson,
  parseRelationJson,
} from '../../src/lib/parse-json';
import { isValidUsername } from '../../src/lib/username';
import { fixtureJson, manifest, usernamesOf } from '../helpers/fixtures';

const TS = 1_700_000_000;
const TS_MS = TS * 1000;

function expectParseError(run: () => unknown, code: ParseErrorCode): void {
  let caught: unknown;
  try {
    run();
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(ParseError);
  expect((caught as ParseError).code).toBe(code);
}

const classic = (username: string, timestamp: number = TS) => ({
  title: '',
  media_list_data: [],
  string_list_data: [{ href: `https://www.instagram.com/${username}`, value: username, timestamp }],
});

describe('parseJsonText', () => {
  it('mengurai JSON biasa dan JSON ber-BOM', () => {
    expect(parseJsonText('{"a":1}')).toEqual({ a: 1 });
    expect(parseJsonText('\uFEFF[1,2]')).toEqual([1, 2]);
  });

  it('melempar ParseError untuk JSON rusak', () => {
    expectParseError(() => parseJsonText('{"a":'), 'invalid_json');
    expectParseError(() => parseJsonText(''), 'invalid_json');
    expectParseError(() => parseJsonText('<html></html>'), 'invalid_json');
  });

  it('JSON bersarang sangat dalam tidak menjatuhkan aplikasi', () => {
    const deep = `${'['.repeat(200_000)}${']'.repeat(200_000)}`;
    let result: unknown;
    try {
      result = parseJsonText(deep);
    } catch (error) {
      result = error;
    }
    // Mesin JS boleh berhasil atau menolak; yang penting kegagalannya berupa ParseError.
    if (result instanceof Error) expect(result).toBeInstanceOf(ParseError);
    else expect(Array.isArray(result)).toBe(true);
  });
});

describe('parseRelationJson', () => {
  it('mengurai array akar dengan petunjuk jenis', () => {
    const parsed = parseRelationJson([classic('ezfx_a'), classic('ezfx_b', TS + 60)], 'followers');
    expect(parsed.kind).toBe('followers');
    expect(parsed.rawCount).toBe(2);
    expect(parsed.invalid).toBe(0);
    expect(parsed.entries).toEqual([
      { username: 'ezfx_a', timestamp: TS_MS },
      { username: 'ezfx_b', timestamp: TS_MS + 60_000 },
    ]);
  });

  it('array akar tanpa petunjuk tidak bisa ditentukan jenisnya', () => {
    expectParseError(() => parseRelationJson([classic('ezfx_a')], null), 'ambiguous_list');
  });

  it('kunci relationships_* menentukan jenis, mengalahkan petunjuk', () => {
    expect(parseRelationJson({ relationships_following: [classic('ezfx_a')] }, 'followers').kind).toBe('following');
    expect(parseRelationJson({ relationships_followers: [classic('ezfx_a')] }, 'following').kind).toBe('followers');
    expect(parseRelationJson({ relationships_following: [classic('ezfx_a')] }, null).kind).toBe('following');
  });

  it('mendukung varian terbaru: username di title, string_list_data hanya href + timestamp', () => {
    const parsed = parseRelationJson(
      {
        relationships_following: [
          { title: 'ezfx_via_href', string_list_data: [{ href: 'https://www.instagram.com/_u/ezfx_via_href', timestamp: TS }] },
          { title: 'ezfx_via_title', string_list_data: [{ timestamp: TS }] },
          { title: 'ezfx_title_only', string_list_data: [] },
          { title: 'ezfx_no_list' },
        ],
      },
      null,
    );
    expect(parsed.entries).toEqual([
      { username: 'ezfx_via_href', timestamp: TS_MS },
      { username: 'ezfx_via_title', timestamp: TS_MS },
      { username: 'ezfx_title_only', timestamp: null },
      { username: 'ezfx_no_list', timestamp: null },
    ]);
    expect(parsed.invalid).toBe(0);
  });

  it('menormalkan huruf besar, @, dan nilai berbentuk URL', () => {
    const parsed = parseRelationJson(
      [
        { string_list_data: [{ value: 'EZFX_Upper', timestamp: TS }] },
        { string_list_data: [{ value: '@ezfx_at', timestamp: TS }] },
        { string_list_data: [{ value: 'https://www.instagram.com/ezfx_url/', timestamp: TS }] },
      ],
      'followers',
    );
    expect(usernamesOf(parsed.entries)).toEqual(['ezfx_at', 'ezfx_upper', 'ezfx_url']);
  });

  it('value yang tidak valid diganti href, lalu title', () => {
    const parsed = parseRelationJson(
      [
        {
          title: 'ezfx_from_title',
          string_list_data: [{ value: 'bukan username!', href: 'https://www.instagram.com/ezfx_from_href', timestamp: TS }],
        },
        { title: 'ezfx_from_title', string_list_data: [{ value: '<b>x</b>', href: 'javascript:alert(1)', timestamp: TS }] },
      ],
      'followers',
    );
    expect(parsed.entries.map((entry) => entry.username)).toEqual(['ezfx_from_href', 'ezfx_from_title']);
  });

  it('menghitung entri yang tidak valid tanpa menggagalkan file', () => {
    const parsed = parseRelationJson(
      [
        classic('ezfx_ok'),
        'bukan objek',
        null,
        42,
        { title: '', string_list_data: [] },
        { title: '', string_list_data: [{ value: 'spasi di tengah', href: 'https://www.instagram.com/p/Cabc/', timestamp: TS }] },
        { string_list_data: 'bukan array' },
      ],
      'followers',
    );
    expect(parsed.entries).toEqual([{ username: 'ezfx_ok', timestamp: TS_MS }]);
    expect(parsed.rawCount).toBe(7);
    expect(parsed.invalid).toBe(6);
  });

  it('timestamp yang tidak masuk akal menjadi null — tidak ditebak', () => {
    const parsed = parseRelationJson(
      [
        classic('ezfx_zero', 0),
        classic('ezfx_old', 1_000_000_000),
        { string_list_data: [{ value: 'ezfx_missing' }] },
        { string_list_data: [{ value: 'ezfx_text', timestamp: 'kemarin' }] },
        { string_list_data: [{ value: 'ezfx_ms', timestamp: TS_MS }] },
      ],
      'following',
    );
    expect(parsed.entries).toEqual([
      { username: 'ezfx_zero', timestamp: null },
      { username: 'ezfx_old', timestamp: null },
      { username: 'ezfx_missing', timestamp: null },
      { username: 'ezfx_text', timestamp: null },
      { username: 'ezfx_ms', timestamp: TS_MS },
    ]);
  });

  it('satu item boleh memuat beberapa akun', () => {
    const parsed = parseRelationJson(
      [{ string_list_data: [{ value: 'ezfx_one', timestamp: TS }, { value: 'ezfx_two', timestamp: TS }, 'sampah'] }],
      'followers',
    );
    expect(usernamesOf(parsed.entries)).toEqual(['ezfx_one', 'ezfx_two']);
    expect(parsed.rawCount).toBe(1);
  });

  it('daftar kosong sah dan menghasilkan nol akun', () => {
    expect(parseRelationJson([], 'followers').entries).toEqual([]);
    expect(parseRelationJson({ relationships_following: [] }, null).entries).toEqual([]);
  });

  it('menolak struktur yang tidak dikenal', () => {
    expectParseError(() => parseRelationJson({ name: 'contoh' }, 'followers'), 'invalid_structure');
    expectParseError(() => parseRelationJson({ relationships_following: {} }, null), 'invalid_structure');
    expectParseError(() => parseRelationJson('teks', 'followers'), 'invalid_structure');
    expectParseError(() => parseRelationJson(null, 'followers'), 'invalid_structure');
    expectParseError(() => parseRelationJson(42, 'following'), 'invalid_structure');
  });

  it('menolak daftar yang seluruh isinya tidak valid', () => {
    expectParseError(() => parseRelationJson([{ foo: 1 }, { bar: 2 }], 'followers'), 'invalid_structure');
  });

  it('menolak daftar yang melebihi batas', () => {
    const items = [classic('ezfx_a'), classic('ezfx_b'), classic('ezfx_c')];
    expectParseError(() => parseRelationJson(items, 'followers', 2), 'too_many_entries');
    expect(parseRelationJson(items, 'followers', 3).entries).toHaveLength(3);
  });

  it('nilai berbahaya tidak pernah lolos sebagai username', () => {
    const data = fixtureJson('invalid/followers_hostile.json');
    const parsed = parseRelationJson(data, null);
    expect(parsed.kind).toBe('followers');
    expect(usernamesOf(parsed.entries)).toEqual(manifest.invalid.hostileJson.usernames);
    expect(parsed.invalid).toBe(manifest.invalid.hostileJson.invalidEntries);
    for (const entry of parsed.entries) expect(isValidUsername(entry.username)).toBe(true);
  });

  it('mengurai fixture ekspor B persis seperti kunci jawaban', () => {
    const first = parseRelationJson(fixtureJson('export-b/followers_1.json'), 'followers');
    const second = parseRelationJson(fixtureJson('export-b/followers_2.json'), 'followers');
    const following = parseRelationJson(fixtureJson('export-b/following.json'), null);

    const followers = new Set([...usernamesOf(first.entries), ...usernamesOf(second.entries)]);
    expect(Array.from(followers).sort()).toEqual(manifest.exportB.followers);
    expect(first.entries.length + second.entries.length - followers.size).toBe(manifest.exportB.duplicatesRemoved);
    expect(first.invalid + second.invalid).toBe(manifest.exportB.invalidEntries);

    expect(following.kind).toBe('following');
    expect(usernamesOf(following.entries)).toEqual(manifest.exportB.following);
    expect(following.invalid).toBe(0);
    for (const entry of [...first.entries, ...second.entries, ...following.entries]) {
      expect(entry.timestamp).not.toBeNull();
      expect(entry.timestamp ?? 0).toBeLessThan(manifest.exportB.createdAt);
    }
  });
});

describe('parseLikesJson', () => {
  it('mengurai format lama (title + string_list_data)', () => {
    const parsed = parseLikesJson({
      likes_media_likes: [
        { title: 'ezfx_a', string_list_data: [{ href: 'https://www.instagram.com/p/C1/', value: 'x', timestamp: TS }] },
        { title: 'EZFX_B', string_list_data: [{ timestamp: TS }, { timestamp: TS + 60 }] },
      ],
    });
    expect(parsed.kind).toBe('like');
    expect(parsed.rawCount).toBe(2);
    expect(parsed.events).toEqual([
      { username: 'ezfx_a', timestamp: TS_MS, kind: 'like' },
      { username: 'ezfx_b', timestamp: TS_MS, kind: 'like' },
      { username: 'ezfx_b', timestamp: TS_MS + 60_000, kind: 'like' },
    ]);
  });

  it('mengurai format baru (label_values berlabel Username)', () => {
    const parsed = parseLikesJson({
      likes_media_likes: [
        {
          timestamp: TS,
          media: [],
          label_values: [
            { label: 'URL', value: 'https://www.instagram.com/p/C1/' },
            { title: 'Owner', dict: [{ title: '', dict: [{ label: 'Name', value: 'Nama' }, { label: 'Username', value: 'ezfx_owner' }] }] },
          ],
        },
        { label_values: [{ label: 'Username', value: 'ezfx_flat' }] },
      ],
    });
    expect(parsed.events).toEqual([
      { username: 'ezfx_owner', timestamp: TS_MS, kind: 'like' },
      { username: 'ezfx_flat', timestamp: null, kind: 'like' },
    ]);
  });

  it('mengurai story_likes dan array akar', () => {
    expect(
      parseLikesJson({ story_activities_story_likes: [{ title: 'ezfx_s', string_list_data: [{ timestamp: TS }] }] }).events,
    ).toEqual([{ username: 'ezfx_s', timestamp: TS_MS, kind: 'like' }]);
    expect(parseLikesJson([{ title: 'ezfx_r', timestamp: TS }]).events).toEqual([
      { username: 'ezfx_r', timestamp: TS_MS, kind: 'like' },
    ]);
  });

  it('menghitung item tanpa pemilik sebagai tidak valid', () => {
    const parsed = parseLikesJson({
      likes_media_likes: [
        { title: 'ezfx_ok', string_list_data: [{ timestamp: TS }] },
        { title: '', string_list_data: [{ timestamp: TS }] },
        { title: 'bukan username!', string_list_data: [{ timestamp: TS }] },
        'sampah',
        { label_values: [{ label: 'Name', value: 'Tanpa username' }] },
      ],
    });
    expect(parsed.events).toHaveLength(1);
    expect(parsed.invalid).toBe(4);
  });

  it('label yang bersarang terlalu dalam tidak ditelusuri', () => {
    let node: unknown = { label: 'Username', value: 'ezfx_deep' };
    for (let depth = 0; depth < 12; depth += 1) node = { dict: [node] };
    expectParseError(() => parseLikesJson({ likes_media_likes: [{ label_values: [node] }] }), 'invalid_structure');
  });

  it('menolak struktur asing, isi yang semuanya tidak valid, dan yang melebihi batas', () => {
    expectParseError(() => parseLikesJson({ foo: [] }), 'invalid_structure');
    expectParseError(() => parseLikesJson(null), 'invalid_structure');
    expectParseError(() => parseLikesJson({ likes_media_likes: [{ title: '' }] }), 'invalid_structure');
    expectParseError(
      () => parseLikesJson({ likes_media_likes: [{ title: 'ezfx_a' }, { title: 'ezfx_b' }] }, 1),
      'too_many_entries',
    );
  });

  it('mengurai fixture like sesuai kunci jawaban', () => {
    const liked = parseLikesJson(fixtureJson('export-b/liked_posts.json'));
    const story = parseLikesJson(fixtureJson('export-b/story_likes.json'));
    const { files } = manifest.interactions;

    expect(liked.events).toHaveLength(files.liked_posts.events);
    expect(liked.invalid).toBe(files.liked_posts.invalid);
    expect(liked.events.filter((event) => event.timestamp === null)).toHaveLength(files.liked_posts.undated);
    expect(story.events).toHaveLength(files.story_likes.events);
    expect(story.invalid).toBe(files.story_likes.invalid);
    expect(story.events.filter((event) => event.timestamp === null)).toHaveLength(files.story_likes.undated);
    expect(liked.events.length + story.events.length).toBe(manifest.interactions.likes);
  });
});

describe('parseCommentsJson', () => {
  const comment = (owner: string | null, timestamp: number = TS) => ({
    media_list_data: [],
    string_map_data: {
      Comment: { value: 'Keren' },
      ...(owner === null ? {} : { 'Media Owner': { value: owner } }),
      Time: { timestamp },
    },
  });

  it('mengurai array akar dan objek ber-kunci', () => {
    expect(parseCommentsJson([comment('ezfx_a')]).events).toEqual([
      { username: 'ezfx_a', timestamp: TS_MS, kind: 'comment' },
    ]);
    expect(parseCommentsJson({ comments_reels_comments: [comment('ezfx_b')] }).events).toEqual([
      { username: 'ezfx_b', timestamp: TS_MS, kind: 'comment' },
    ]);
    expect(parseCommentsJson({ comments_media_comments: [comment('@EZFX_C')] }).events).toEqual([
      { username: 'ezfx_c', timestamp: TS_MS, kind: 'comment' },
    ]);
  });

  it('komentar di postingan sendiri (tanpa Media Owner) dilewati, bukan dianggap salah', () => {
    const parsed = parseCommentsJson([comment(null), comment('ezfx_a'), comment(null), comment('')]);
    expect(parsed.events).toHaveLength(1);
    expect(parsed.invalid).toBe(0);
    expect(parsed.rawCount).toBe(4);
  });

  it('file yang isinya hanya komentar di postingan sendiri tetap sah', () => {
    const parsed = parseCommentsJson([comment(null), comment(null)]);
    expect(parsed.events).toEqual([]);
    expect(parsed.invalid).toBe(0);
  });

  it('menghitung pemilik media yang tidak valid dan item tak dikenal', () => {
    const parsed = parseCommentsJson([comment('ezfx_ok'), comment('bukan username!'), { foo: 1 }, 'sampah']);
    expect(parsed.events).toHaveLength(1);
    expect(parsed.invalid).toBe(3);
  });

  it('mendukung label_values dan waktu di tingkat item', () => {
    const parsed = parseCommentsJson([
      { timestamp: TS, label_values: [{ label: 'Comment', value: 'Hai' }, { label: 'Media Owner', value: 'ezfx_label' }] },
    ]);
    expect(parsed.events).toEqual([{ username: 'ezfx_label', timestamp: TS_MS, kind: 'comment' }]);
  });

  it('waktu yang tidak bisa dipakai menjadi null', () => {
    expect(parseCommentsJson([comment('ezfx_a', 0)]).events).toEqual([
      { username: 'ezfx_a', timestamp: null, kind: 'comment' },
    ]);
  });

  it('menolak struktur asing dan yang melebihi batas', () => {
    expectParseError(() => parseCommentsJson({ foo: [] }), 'invalid_structure');
    expectParseError(() => parseCommentsJson('teks'), 'invalid_structure');
    expectParseError(() => parseCommentsJson([{ foo: 1 }, { bar: 2 }]), 'invalid_structure');
    expectParseError(() => parseCommentsJson([comment('ezfx_a'), comment('ezfx_b')], 1), 'too_many_entries');
  });

  it('mengurai fixture komentar sesuai kunci jawaban', () => {
    const posts = parseCommentsJson(fixtureJson('export-b/post_comments_1.json'));
    const reels = parseCommentsJson(fixtureJson('export-b/reels_comments.json'));
    const { files } = manifest.interactions;

    expect(posts.events).toHaveLength(files.post_comments_1.events);
    expect(posts.invalid).toBe(files.post_comments_1.invalid);
    expect(posts.rawCount).toBe(
      files.post_comments_1.events + files.post_comments_1.invalid + (files.post_comments_1.skippedOwn ?? 0),
    );
    expect(posts.events.filter((event) => event.timestamp === null)).toHaveLength(files.post_comments_1.undated);
    expect(reels.events).toHaveLength(files.reels_comments.events);
    expect(reels.rawCount).toBe(files.reels_comments.events + (files.reels_comments.skippedOwn ?? 0));
    expect(posts.events.length + reels.events.length).toBe(manifest.interactions.comments);
  });
});
