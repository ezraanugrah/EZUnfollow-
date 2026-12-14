import { afterEach, describe, expect, it } from 'vitest';
import { parseCommentsHtml, parseHtmlDocument, parseLikesHtml, parseRelationHtml } from '../../src/lib/parse-html';
import { ParseError, type ParseErrorCode } from '../../src/lib/parse-json';
import { isValidUsername } from '../../src/lib/username';
import { fixtureText, manifest, usernamesOf } from '../helpers/fixtures';

const local = (year: number, month: number, day: number, hour = 0, minute = 0) =>
  new Date(year, month, day, hour, minute).getTime();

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

const page = (title: string, body: string) => `<html><head><title>${title}</title></head><body>${body}</body></html>`;

const relationBlock = (href: string, date = 'Jan 05, 2024 3:14 pm') =>
  `<div class="blok"><div class="isi"><div><div><a target="_blank" href="${href}">teks</a></div><div>${date}</div></div></div></div>`;

type Pwnable = typeof globalThis & { __ezfx_pwned?: boolean };

afterEach(() => {
  delete (globalThis as Pwnable).__ezfx_pwned;
});

describe('parseHtmlDocument', () => {
  it('menghasilkan dokumen inert: skrip dan event handler tidak dijalankan', () => {
    const originalTitle = document.title;
    const doc = parseHtmlDocument(
      '<title>Uji</title><script>window.__ezfx_pwned = true; document.title = "pwned";</script><img src="x" onerror="window.__ezfx_pwned = true"><body onload="window.__ezfx_pwned = true">',
    );
    expect(doc.title).toBe('Uji');
    expect(doc).not.toBe(document);
    expect((globalThis as Pwnable).__ezfx_pwned).toBeUndefined();
    expect(document.title).toBe(originalTitle);
    // Dokumen hasil urai tidak pernah ditempelkan ke halaman.
    expect(document.querySelector('script')).toBeNull();
    expect(document.querySelector('img')).toBeNull();
  });
});

describe('parseRelationHtml', () => {
  it('mengambil semua tautan profil beserta tanggal di sebelahnya', () => {
    const parsed = parseRelationHtml(
      page(
        'Followers',
        [
          relationBlock('https://www.instagram.com/ezfx_alya.kopi'),
          relationBlock('https://www.instagram.com/_u/ezfx_bima_kopi', '5 Jan 2024 15.14'),
          relationBlock('https://www.instagram.com/EZFX_Citra.Kopi/', 'bukan tanggal'),
          relationBlock('//www.instagram.com/ezfx_dimas_kopi', ''),
        ].join(''),
      ),
    );
    expect(parsed.title).toBe('Followers');
    expect(parsed.rawCount).toBe(4);
    expect(parsed.invalid).toBe(0);
    expect(parsed.entries).toEqual([
      { username: 'ezfx_alya.kopi', timestamp: local(2024, 0, 5, 15, 14) },
      { username: 'ezfx_bima_kopi', timestamp: local(2024, 0, 5, 15, 14) },
      { username: 'ezfx_citra.kopi', timestamp: null },
      { username: 'ezfx_dimas_kopi', timestamp: null },
    ]);
  });

  it('menemukan tanggal di elemen saudara yang lebih jauh', () => {
    const parsed = parseRelationHtml(
      page(
        'Following',
        '<table><tr><td><span><a href="https://www.instagram.com/ezfx_eka.kopi">x</a></span><span>catatan</span><div>Mar 3, 2024 12:05 am</div></td></tr></table>',
      ),
    );
    expect(parsed.entries).toEqual([{ username: 'ezfx_eka.kopi', timestamp: local(2024, 2, 3, 0, 5) }]);
  });

  it('mengabaikan tautan ke host lain dan menghitung tautan Instagram yang bukan profil', () => {
    const parsed = parseRelationHtml(
      page(
        'Followers',
        [
          '<a href="https://evil.example/ezfx_evil">a</a>',
          '<a href="https://www.instagram.com.evil.example/ezfx_phish">b</a>',
          '<a href="javascript:alert(1)">c</a>',
          '<a href="#lokal">d</a>',
          '<a>tanpa href</a>',
          '<a href="https://www.instagram.com/p/Cabc123/">postingan</a>',
          '<a href="https://www.instagram.com/explore/">jelajah</a>',
          '<a href="https://www.instagram.com/ezfx_ok">ok</a>',
        ].join(''),
      ),
    );
    expect(usernamesOf(parsed.entries)).toEqual(['ezfx_ok']);
    expect(parsed.rawCount).toBe(3);
    expect(parsed.invalid).toBe(2);
  });

  it('username diambil dari href — bukan dari teks tautan', () => {
    const parsed = parseRelationHtml(
      page('Followers', '<a href="https://www.instagram.com/ezfx_asli">&lt;script&gt;alert(1)&lt;/script&gt;</a>'),
    );
    expect(parsed.entries.map((entry) => entry.username)).toEqual(['ezfx_asli']);
  });

  it('menolak halaman tanpa tautan profil', () => {
    expectParseError(() => parseRelationHtml(page('Followers', '<p>kosong</p>')), 'invalid_structure');
    expectParseError(() => parseRelationHtml(''), 'invalid_structure');
    expectParseError(
      () => parseRelationHtml(page('Followers', '<a href="https://www.instagram.com/p/Cabc/">x</a>')),
      'invalid_structure',
    );
    expectParseError(() => parseRelationHtml('{"relationships_following": []}'), 'invalid_structure');
  });

  it('menolak daftar yang melebihi batas', () => {
    const html = page(
      'Followers',
      ['ezfx_a', 'ezfx_b', 'ezfx_c'].map((u) => relationBlock(`https://www.instagram.com/${u}`)).join(''),
    );
    expectParseError(() => parseRelationHtml(html, 2), 'too_many_entries');
    expect(parseRelationHtml(html, 3).entries).toHaveLength(3);
  });

  it('HTML berbahaya hanya menghasilkan username yang sah dan tidak menjalankan apa pun', () => {
    const originalTitle = document.title;
    const parsed = parseRelationHtml(fixtureText('invalid/malicious.html'));

    expect(usernamesOf(parsed.entries)).toEqual(manifest.invalid.maliciousHtml.usernames);
    expect(parsed.invalid).toBe(manifest.invalid.maliciousHtml.invalidLinks);
    for (const entry of parsed.entries) {
      expect(isValidUsername(entry.username)).toBe(true);
      expect(entry.timestamp).not.toBeNull();
    }
    expect((globalThis as Pwnable).__ezfx_pwned).toBeUndefined();
    expect(document.title).toBe(originalTitle);
    expect(document.querySelector('script, iframe, svg, img')).toBeNull();
  });

  it('mengurai fixture HTML ekspor B persis seperti kunci jawaban', () => {
    const followers = parseRelationHtml(fixtureText('html/followers_1.html'));
    const following = parseRelationHtml(fixtureText('html/following.html'));

    expect(followers.title).toBe('Followers');
    expect(Array.from(new Set(usernamesOf(followers.entries)))).toEqual(manifest.exportB.followers);
    expect(followers.entries.length - new Set(usernamesOf(followers.entries)).size).toBe(
      manifest.exportB.duplicatesRemoved,
    );
    expect(followers.invalid).toBe(manifest.exportB.invalidEntries);
    expect(following.title).toBe('Following');
    expect(usernamesOf(following.entries)).toEqual(manifest.exportB.following);
    expect(following.invalid).toBe(0);
    for (const entry of [...followers.entries, ...following.entries]) expect(entry.timestamp).not.toBeNull();
  });
});

describe('parseLikesHtml', () => {
  const likeBlock = (heading: string, date = 'Jan 05, 2024 3:14 pm') =>
    `<div class="blok"><h2>${heading}</h2><div><div><div><a href="https://www.instagram.com/p/Cabc123/">https://www.instagram.com/p/Cabc123/</a></div><div>&#128077;</div>${date ? `<div>${date}</div>` : ''}</div></div></div>`;

  it('mengambil blok berjudul username yang memuat tautan Instagram', () => {
    const parsed = parseLikesHtml(page('Liked posts', likeBlock('ezfx_alya.kopi') + likeBlock('EZFX_Bima_Kopi', '')));
    expect(parsed.kind).toBe('like');
    expect(parsed.rawCount).toBe(2);
    expect(parsed.events).toEqual([
      { username: 'ezfx_alya.kopi', timestamp: local(2024, 0, 5, 15, 14), kind: 'like' },
      { username: 'ezfx_bima_kopi', timestamp: null, kind: 'like' },
    ]);
  });

  it('judul halaman tidak pernah dihitung sebagai akun', () => {
    const parsed = parseLikesHtml(
      page('Liked posts', `<header><h2>likes</h2></header>${likeBlock('ezfx_alya.kopi')}`),
    );
    expect(parsed.events.map((event) => event.username)).toEqual(['ezfx_alya.kopi']);
    expect(parsed.rawCount).toBe(1);
    expect(parsed.invalid).toBe(0);
  });

  it('menghitung judul blok yang bukan username sebagai tidak valid', () => {
    const parsed = parseLikesHtml(page('Liked posts', likeBlock('Bukan Username!') + likeBlock('ezfx_ok')));
    expect(parsed.events).toHaveLength(1);
    expect(parsed.invalid).toBe(1);
  });

  it('menolak halaman tanpa blok like dan yang melebihi batas', () => {
    expectParseError(() => parseLikesHtml(page('Liked posts', '<h2>ezfx_a</h2><p>tanpa tautan</p>')), 'invalid_structure');
    expectParseError(() => parseLikesHtml(page('Liked posts', likeBlock('Bukan Username!'))), 'invalid_structure');
    expectParseError(() => parseLikesHtml(''), 'invalid_structure');
    expectParseError(() => parseLikesHtml(page('Liked posts', likeBlock('ezfx_a') + likeBlock('ezfx_b')), 1), 'too_many_entries');
  });

  it('mengurai fixture like HTML sesuai kunci jawaban', () => {
    const parsed = parseLikesHtml(fixtureText('html/liked_posts.html'));
    const expected = manifest.interactions.files.liked_posts;
    expect(parsed.events).toHaveLength(expected.events);
    expect(parsed.invalid).toBe(expected.invalid);
    expect(parsed.events.filter((event) => event.timestamp === null)).toHaveLength(expected.undated);
  });
});

describe('parseCommentsHtml', () => {
  const commentTable = (rows: Array<[string, string]>) =>
    `<div><table><tbody>${rows.map(([label, value]) => `<tr><td>${label}</td><td>${value}</td></tr>`).join('')}</tbody></table></div>`;

  it('mengambil Media Owner dan Time dari tiap tabel', () => {
    const parsed = parseCommentsHtml(
      page(
        'Comments',
        commentTable([
          ['Comment', 'Keren'],
          ['Media Owner', 'ezfx_alya.kopi'],
          ['Time', 'Jan 05, 2024 3:14 pm'],
        ]) +
          commentTable([
            ['Comment', 'Mantap'],
            ['Media Owner', '@EZFX_Bima_Kopi'],
          ]),
      ),
    );
    expect(parsed.kind).toBe('comment');
    expect(parsed.events).toEqual([
      { username: 'ezfx_alya.kopi', timestamp: local(2024, 0, 5, 15, 14), kind: 'comment' },
      { username: 'ezfx_bima_kopi', timestamp: null, kind: 'comment' },
    ]);
  });

  it('melewati komentar di postingan sendiri dan tabel yang tidak terkait', () => {
    const parsed = parseCommentsHtml(
      page(
        'Comments',
        commentTable([
          ['Comment', 'Terima kasih'],
          ['Time', 'Jan 05, 2024 3:14 pm'],
        ]) +
          commentTable([['Lainnya', 'bukan komentar']]) +
          commentTable([
            ['Comment', 'Hai'],
            ['Media Owner', 'ezfx_ok'],
          ]),
      ),
    );
    expect(parsed.events.map((event) => event.username)).toEqual(['ezfx_ok']);
    expect(parsed.invalid).toBe(0);
    expect(parsed.rawCount).toBe(3);
  });

  it('menghitung pemilik media yang tidak valid', () => {
    const parsed = parseCommentsHtml(
      page(
        'Comments',
        commentTable([['Media Owner', '<b>bukan username</b>']]) + commentTable([['Media Owner', 'ezfx_ok']]),
      ),
    );
    expect(parsed.events).toHaveLength(1);
    expect(parsed.invalid).toBe(1);
  });

  it('menolak halaman tanpa tabel komentar dan yang melebihi batas', () => {
    expectParseError(() => parseCommentsHtml(page('Comments', '<p>kosong</p>')), 'invalid_structure');
    expectParseError(() => parseCommentsHtml(page('Comments', commentTable([['Lainnya', 'x']]))), 'invalid_structure');
    const two = commentTable([['Media Owner', 'ezfx_a']]) + commentTable([['Media Owner', 'ezfx_b']]);
    expectParseError(() => parseCommentsHtml(page('Comments', two), 1), 'too_many_entries');
  });

  it('mengurai fixture komentar HTML sesuai kunci jawaban', () => {
    const parsed = parseCommentsHtml(fixtureText('html/post_comments_1.html'));
    const expected = manifest.interactions.files.post_comments_1;
    expect(parsed.events).toHaveLength(expected.events);
    expect(parsed.invalid).toBe(expected.invalid);
    expect(parsed.events.filter((event) => event.timestamp === null)).toHaveLength(expected.undated);
    expect(parsed.rawCount).toBe(expected.events + expected.invalid + (expected.skippedOwn ?? 0));
  });
});
