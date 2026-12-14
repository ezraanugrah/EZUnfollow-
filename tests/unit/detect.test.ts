import { describe, expect, it } from 'vitest';
import {
  baseName,
  extensionOf,
  formatOf,
  kindFromHtmlTitle,
  kindFromJsonStructure,
  kindFromName,
} from '../../src/lib/detect';

describe('baseName / extensionOf / formatOf', () => {
  it('mengambil nama dasar dari path', () => {
    expect(baseName('connections/followers_and_following/followers_1.json')).toBe('followers_1.json');
    expect(baseName('C:\\Users\\x\\following.html')).toBe('following.html');
    expect(baseName('following.json')).toBe('following.json');
  });

  it('mengambil ekstensi tanpa peka huruf besar', () => {
    expect(extensionOf('Followers_1.JSON')).toBe('json');
    expect(extensionOf('a.b/c')).toBe('');
    expect(extensionOf('arsip.tar.zip')).toBe('zip');
    expect(extensionOf('tanpaekstensi')).toBe('');
  });

  it('mengenali format yang didukung', () => {
    expect(formatOf('followers_1.json')).toBe('json');
    expect(formatOf('followers_1.html')).toBe('html');
    expect(formatOf('followers_1.HTM')).toBe('html');
    expect(formatOf('Instagram-Export.ZIP')).toBe('zip');
    expect(formatOf('notes.txt')).toBeNull();
    expect(formatOf('photo.jpg')).toBeNull();
    expect(formatOf('followers')).toBeNull();
  });
});

describe('kindFromName', () => {
  it('mengenali followers dan following beserta akhiran angkanya', () => {
    for (const name of [
      'followers.json',
      'followers_1.json',
      'followers_12.html',
      'followers (1).json',
      'followers_1 (2).json',
      'followers-2.json',
      'FOLLOWERS_1.JSON',
      'connections/followers_and_following/followers_3.json',
    ]) {
      expect(kindFromName(name), name).toBe('followers');
    }
    for (const name of ['following.json', 'following (1).json', 'following-2.html', 'Following.HTML', 'a/b/following.json']) {
      expect(kindFromName(name), name).toBe('following');
    }
  });

  it('mengenali file interaksi', () => {
    expect(kindFromName('liked_posts.json')).toBe('likes');
    expect(kindFromName('liked_posts (1).html')).toBe('likes');
    expect(kindFromName('story_likes.json')).toBe('likes');
    expect(kindFromName('post_comments_1.json')).toBe('comments');
    expect(kindFromName('post_comments_12.html')).toBe('comments');
    expect(kindFromName('reels_comments.json')).toBe('comments');
  });

  it('menandai file ekspor resmi yang tidak dipakai sebagai ignored', () => {
    for (const name of [
      'following_hashtags.json',
      'close_friends.json',
      'blocked_profiles.json',
      'restricted_profiles.json',
      'pending_follow_requests.json',
      'recent_follow_requests.json',
      'recently_unfollowed_profiles.json',
      'removed_suggestions.json',
      "follow_requests_you've_received.json",
      'hide_story_from.json',
      'liked_comments.json',
      'close_friends.html',
    ]) {
      expect(kindFromName(name), name).toBe('ignored');
    }
  });

  it('tidak menebak nama yang hanya mirip', () => {
    for (const name of [
      'followers_and_following.json',
      'my_followers.json',
      'followersx.json',
      'followers_hostile.json',
      'followers_backup.json',
      'following_list.json',
      'personal_information.json',
      'message_1.json',
      'start_here.html',
      'data.json',
    ]) {
      expect(kindFromName(name), name).toBe('unknown');
    }
  });
});

describe('kindFromJsonStructure', () => {
  it('mengenali kunci akar ekspor', () => {
    expect(kindFromJsonStructure({ relationships_following: [] })).toBe('following');
    expect(kindFromJsonStructure({ relationships_followers: [] })).toBe('followers');
    expect(kindFromJsonStructure({ likes_media_likes: [] })).toBe('likes');
    expect(kindFromJsonStructure({ story_activities_story_likes: [] })).toBe('likes');
    expect(kindFromJsonStructure({ comments_media_comments: [] })).toBe('comments');
    expect(kindFromJsonStructure({ comments_reels_comments: [] })).toBe('comments');
  });

  it('mengabaikan relasi dan like lain yang tidak dipakai', () => {
    expect(kindFromJsonStructure({ relationships_close_friends: [] })).toBe('ignored');
    expect(kindFromJsonStructure({ relationships_following_hashtags: [] })).toBe('ignored');
    expect(kindFromJsonStructure({ likes_comment_likes: [] })).toBe('ignored');
  });

  it('mengembalikan unknown untuk struktur lain', () => {
    expect(kindFromJsonStructure([])).toBe('unknown');
    expect(kindFromJsonStructure([{ string_list_data: [] }])).toBe('unknown');
    expect(kindFromJsonStructure(null)).toBe('unknown');
    expect(kindFromJsonStructure('followers')).toBe('unknown');
    expect(kindFromJsonStructure(42)).toBe('unknown');
    expect(kindFromJsonStructure({ name: 'contoh' })).toBe('unknown');
    expect(kindFromJsonStructure({})).toBe('unknown');
  });
});

describe('kindFromHtmlTitle', () => {
  it('mengenali judul halaman dalam bahasa Inggris dan Indonesia', () => {
    expect(kindFromHtmlTitle('Followers')).toBe('followers');
    expect(kindFromHtmlTitle('  following ')).toBe('following');
    expect(kindFromHtmlTitle('Pengikut')).toBe('followers');
    expect(kindFromHtmlTitle('Mengikuti')).toBe('following');
    expect(kindFromHtmlTitle('Diikuti')).toBe('following');
  });

  it('mengembalikan unknown untuk judul lain', () => {
    expect(kindFromHtmlTitle('')).toBe('unknown');
    expect(kindFromHtmlTitle(null)).toBe('unknown');
    expect(kindFromHtmlTitle(undefined)).toBe('unknown');
    expect(kindFromHtmlTitle('Liked posts')).toBe('unknown');
    expect(kindFromHtmlTitle('Followers and following')).toBe('unknown');
  });
});
