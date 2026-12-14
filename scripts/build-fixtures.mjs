/**
 * Pembuat fixture SINTETIS untuk tes dan data contoh EZUnfollow.
 *
 *   npm run fixtures
 *
 * Menghasilkan tests/fixtures/** dan public/sample/ezunfollow-sample-export.zip.
 * Semua username dibangkitkan dari daftar kata dan berawalan `ezfx_` — tidak ada
 * data Instagram sungguhan. Hasilnya deterministik: tidak memakai Math.random
 * maupun jam sistem, sehingga menjalankan skrip dua kali menghasilkan byte yang sama.
 *
 * `manifest.json` memuat "kunci jawaban" yang dihitung di sini dengan operasi
 * himpunan biasa, terpisah dari kode di src/lib, agar tes punya pembanding independen.
 */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import JSZip from 'jszip';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURES = join(ROOT, 'tests', 'fixtures');
const SAMPLE_DIR = join(ROOT, 'public', 'sample');

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** Tanggal ekspor A (lama) dan B (baru). */
const EXPORT_A = Date.UTC(2026, 9, 20, 8, 0, 0);
const EXPORT_B = Date.UTC(2026, 10, 20, 8, 0, 0);

// ---------------------------------------------------------------------------
// Akun sintetis
// ---------------------------------------------------------------------------

const FIRST = ['alya', 'bima', 'citra', 'dimas', 'eka', 'fajar', 'gita', 'hendra', 'indah', 'joko'];
const SECOND = ['kopi', 'senja', 'foto', 'buku', 'musik', 'lab', 'art', 'daily', 'studio', 'travel'];

/** 100 username unik: POOL[0] = ezfx_alya.kopi, POOL[1] = ezfx_bima_kopi, … */
const POOL = [];
for (const [s, second] of SECOND.entries()) {
  for (const [f, first] of FIRST.entries()) {
    POOL.push(`ezfx_${first}${(s + f) % 2 === 0 ? '.' : '_'}${second}`);
  }
}
const POOL_INDEX = new Map(POOL.map((username, index) => [username, index]));
const BRAND = 'ezfx_brand.official';

const range = (from, to) => POOL.slice(from, to);
const sorted = (values) => Array.from(values).sort();
const sec = (ms) => Math.round(ms / 1000);

// Ekspor B (terbaru): 60 followers, 75 following.
const MUTUAL_B = range(0, 40);
const ONLY_FOLLOWING_B = range(40, 75);
const ONLY_FOLLOWERS_B = range(75, 95);
const FOLLOWERS_B = [...MUTUAL_B, ...ONLY_FOLLOWERS_B];
const FOLLOWING_B = [...MUTUAL_B, ...ONLY_FOLLOWING_B];

// Perubahan dari A ke B.
const NEW_FOLLOWERS = [POOL[38], POOL[39], POOL[93], POOL[94]];
const LOST_FOLLOWERS = [POOL[40], POOL[95], POOL[96], POOL[97]];
const NEW_FOLLOWING = range(70, 75);
const REMOVED_FOLLOWING = [POOL[75], POOL[98], POOL[99]];

const FOLLOWERS_A = [...FOLLOWERS_B.filter((u) => !NEW_FOLLOWERS.includes(u)), ...LOST_FOLLOWERS];
const FOLLOWING_A = [...FOLLOWING_B.filter((u) => !NEW_FOLLOWING.includes(u)), ...REMOVED_FOLLOWING];

/** Waktu relasi lama: selalu lebih dari 45 hari sebelum ekspor B (jadi sudah ada di ekspor A). */
function oldRelationTime(username, salt) {
  const index = POOL_INDEX.get(username) ?? 0;
  const days = 45 + ((index * 37 + salt * 101) % 700);
  const minutes = (index * 53 + salt * 17) % 1440;
  return EXPORT_B - days * DAY - minutes * MINUTE;
}

/** Waktu relasi baru: di antara ekspor A dan ekspor B. */
function recentRelationTime(position) {
  return EXPORT_B - (3 + position * 5) * DAY - position * 37 * MINUTE;
}

function followerTime(username) {
  const position = NEW_FOLLOWERS.indexOf(username);
  return position === -1 ? oldRelationTime(username, 1) : recentRelationTime(position);
}

function followingTime(username) {
  const position = NEW_FOLLOWING.indexOf(username);
  return position === -1 ? oldRelationTime(username, 2) : recentRelationTime(position);
}

/** Urutan seperti ekspor asli: terbaru di atas. */
function newestFirst(usernames, timeOf) {
  return usernames
    .map((username) => ({ username, time: timeOf(username) }))
    .sort((a, b) => b.time - a.time || a.username.localeCompare(b.username));
}

// ---------------------------------------------------------------------------
// Relasi — JSON
// ---------------------------------------------------------------------------

function classicItem(username, time, value = username) {
  return {
    title: '',
    media_list_data: [],
    string_list_data: [{ href: `https://www.instagram.com/${username}`, value, timestamp: sec(time) }],
  };
}

/** Varian ekspor terbaru: username di `title`, `string_list_data` hanya href + timestamp. */
function titleItem(username, time) {
  return {
    title: username,
    string_list_data: [{ href: `https://www.instagram.com/_u/${username}`, timestamp: sec(time) }],
  };
}

/** Varian paling minim: hanya `title` dan timestamp. */
function titleOnlyItem(username, time) {
  return { title: username, string_list_data: [{ timestamp: sec(time) }] };
}

const followersB = newestFirst(FOLLOWERS_B, followerTime);
const followingB = newestFirst(FOLLOWING_B, followingTime);
const followersA = newestFirst(FOLLOWERS_A, followerTime);
const followingA = newestFirst(FOLLOWING_A, followingTime);

const FOLLOWERS_SPLIT = 35;
const DUPLICATE_POSITIONS = [3, 10];
const DUPLICATES_REMOVED_B = DUPLICATE_POSITIONS.length;
const INVALID_ENTRIES_B = 2;

function buildFollowersB() {
  const first = followersB.slice(0, FOLLOWERS_SPLIT).map(({ username, time }, index) => {
    if (index === 1) return classicItem(username, time, username.toUpperCase());
    if (index === 2) return classicItem(username, time, `@${username}`);
    if (index === 5) return titleItem(username, time);
    return classicItem(username, time);
  });
  // Entri kotor #1: bukan username, dan tautannya mengarah ke postingan.
  first.splice(8, 0, {
    title: '',
    media_list_data: [],
    string_list_data: [
      {
        href: 'https://www.instagram.com/p/Cfx1nv4l1d/',
        value: 'bukan username valid!',
        timestamp: sec(EXPORT_B - 400 * DAY),
      },
    ],
  });

  const second = followersB.slice(FOLLOWERS_SPLIT).map(({ username, time }) => classicItem(username, time));
  // Dua akun yang sudah ada di followers_1.json muncul lagi di followers_2.json.
  for (const position of DUPLICATE_POSITIONS) {
    const duplicate = followersB[position];
    second.push(classicItem(duplicate.username, duplicate.time));
  }
  // Entri kotor #2: kosong sama sekali.
  second.push({ title: '', media_list_data: [], string_list_data: [] });

  return { first, second };
}

function buildFollowingB() {
  return {
    relationships_following: followingB.map(({ username, time }, index) => {
      if (index === 0) return classicItem(username, time, `@${username}`);
      if (index === 4) return classicItem(username, time, username.toUpperCase());
      if (index === 9) return titleOnlyItem(username, time);
      if (index % 4 === 2) return titleItem(username, time);
      return classicItem(username, time);
    }),
  };
}

// ---------------------------------------------------------------------------
// Interaksi (hanya ekspor B)
// ---------------------------------------------------------------------------

/** [username, like di liked_posts, like di story_likes] */
const LIKE_SPEC = [
  [POOL[0], 12, 4],
  [POOL[1], 10, 3],
  [POOL[2], 8, 2],
  [POOL[3], 6, 1],
  [POOL[45], 5, 0],
  [POOL[5], 2, 1],
  [POOL[6], 2, 0],
  [POOL[7], 1, 1],
  [POOL[10], 1, 0],
  [POOL[12], 1, 0],
  [POOL[20], 0, 1],
  [POOL[41], 1, 0],
  [POOL[42], 1, 0],
  [POOL[80], 2, 0],
  [BRAND, 3, 0],
];

/** [username, komentar di post_comments_1, komentar di reels_comments] */
const COMMENT_SPEC = [
  [POOL[1], 6, 2],
  [POOL[0], 4, 1],
  [POOL[3], 3, 1],
  [POOL[46], 3, 0],
  [POOL[2], 1, 1],
  [POOL[8], 1, 0],
  [POOL[50], 0, 1],
];

/** Kejadian tanpa waktu yang bisa dipakai: `${file}:${username}:${urutan}`. */
const UNDATED = new Set([
  `liked_posts:${POOL[6]}:1`,
  `liked_posts:${POOL[10]}:0`,
  `story_likes:${POOL[20]}:0`,
  `post_comments_1:${POOL[8]}:0`,
]);

const OWN_POST_COMMENTS = { post_comments_1: 3, reels_comments: 1 };
const COMMENT_TEXTS = ['Keren banget!', 'Mantap', 'Wah, di mana ini?', 'Suka sekali', 'Semangat terus ya', 'Bagus!'];

function interactionTime(username, order, salt) {
  const index = POOL_INDEX.get(username) ?? 61;
  // Kuadratik terhadap urutan: interaksi pertama tiap akun cenderung baru, sisanya menyebar ~200 hari.
  const days = 1 + ((order * order * 3 + order * 9 + index * 7 + salt * 5) % 200);
  const hours = (order * 5 + index * 3 + salt) % 24;
  const minutes = (order * 11 + index + salt * 7) % 60;
  return EXPORT_B - days * DAY - hours * HOUR - minutes * MINUTE;
}

function buildEvents(spec, column, file, kind, salt) {
  const events = [];
  for (const row of spec) {
    const username = row[0];
    const count = row[column];
    for (let order = 0; order < count; order += 1) {
      const undated = UNDATED.has(`${file}:${username}:${order}`);
      events.push({ username, kind, file, order, time: undated ? null : interactionTime(username, order, salt) });
    }
  }
  // Terbaru di atas; yang tanpa waktu di akhir.
  return events.sort(
    (a, b) => (b.time ?? 0) - (a.time ?? 0) || a.username.localeCompare(b.username) || a.order - b.order,
  );
}

const likedPosts = buildEvents(LIKE_SPEC, 1, 'liked_posts', 'like', 1);
const storyLikes = buildEvents(LIKE_SPEC, 2, 'story_likes', 'like', 2);
const postComments = buildEvents(COMMENT_SPEC, 1, 'post_comments_1', 'comment', 3);
const reelsComments = buildEvents(COMMENT_SPEC, 2, 'reels_comments', 'comment', 4);
const ALL_EVENTS = [...likedPosts, ...storyLikes, ...postComments, ...reelsComments];

const shortcode = (prefix, n) => `${prefix}${String(n).padStart(6, '0')}`;
const THUMBS_UP_MOJIBAKE = '\u00f0\u009f\u0091\u008d';

function buildLikedPostsJson() {
  const items = likedPosts.map((event, index) => {
    const href = `https://www.instagram.com/p/${shortcode('Cfx', index)}/`;
    // Sebagian item memakai struktur `label_values` (ekspor terbaru).
    if (index % 5 === 4 || (event.time === null && event.username === POOL[10])) {
      const item = {
        media: [],
        label_values: [
          { label: 'URL', value: href, href },
          {
            title: 'Owner',
            dict: [
              {
                title: '',
                dict: [
                  { label: 'URL', value: `https://www.instagram.com/${event.username}` },
                  { label: 'Name', value: 'Akun Sintetis' },
                  { label: 'Username', value: event.username },
                ],
              },
            ],
          },
        ],
      };
      // Kejadian tanpa waktu pada varian ini: kolom timestamp tidak ada sama sekali.
      return event.time === null ? item : { timestamp: sec(event.time), ...item };
    }
    return {
      title: event.username,
      string_list_data: [{ href, value: THUMBS_UP_MOJIBAKE, timestamp: event.time === null ? 0 : sec(event.time) }],
    };
  });
  // Item kotor: tidak ada pemilik konten.
  items.splice(6, 0, {
    title: '',
    string_list_data: [
      {
        href: 'https://www.instagram.com/p/Cfx999999/',
        value: THUMBS_UP_MOJIBAKE,
        timestamp: sec(EXPORT_B - 77 * DAY),
      },
    ],
  });
  return { likes_media_likes: items };
}

function buildStoryLikesJson() {
  return {
    story_activities_story_likes: storyLikes.map((event) => ({
      title: event.username,
      string_list_data: [event.time === null ? {} : { timestamp: sec(event.time) }],
    })),
  };
}

function commentItem(event, index) {
  return {
    media_list_data: [],
    string_map_data: {
      Comment: { value: COMMENT_TEXTS[index % COMMENT_TEXTS.length] },
      'Media Owner': { value: event.username },
      Time: { timestamp: event.time === null ? 0 : sec(event.time) },
    },
  };
}

/** Komentar di postingan sendiri: tanpa "Media Owner". */
function ownCommentItem(position, salt) {
  return {
    media_list_data: [],
    string_map_data: {
      Comment: { value: 'Terima kasih ya!' },
      Time: { timestamp: sec(EXPORT_B - (9 + position * 21 + salt) * DAY) },
    },
  };
}

function buildPostCommentsJson() {
  const items = postComments.map(commentItem);
  for (let position = 0; position < OWN_POST_COMMENTS.post_comments_1; position += 1) {
    items.splice(2 + position * 4, 0, ownCommentItem(position, 0));
  }
  // Item kotor: pemilik media bukan username.
  items.push({
    media_list_data: [],
    string_map_data: {
      Comment: { value: 'Halo' },
      'Media Owner': { value: 'bukan username!' },
      Time: { timestamp: sec(EXPORT_B - 120 * DAY) },
    },
  });
  return items;
}

function buildReelsCommentsJson() {
  const items = reelsComments.map(commentItem);
  for (let position = 0; position < OWN_POST_COMMENTS.reels_comments; position += 1) {
    items.splice(1, 0, ownCommentItem(position, 5));
  }
  return { comments_reels_comments: items };
}

// ---------------------------------------------------------------------------
// HTML
// ---------------------------------------------------------------------------

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Format tanggal ekspor HTML, mis. `Nov 05, 2026 3:14 pm` (komponen UTC agar deterministik). */
function htmlDate(ms) {
  const date = new Date(ms);
  const hour24 = date.getUTCHours();
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  const day = String(date.getUTCDate()).padStart(2, '0');
  const minute = String(date.getUTCMinutes()).padStart(2, '0');
  return `${MONTHS[date.getUTCMonth()]} ${day}, ${date.getUTCFullYear()} ${hour12}:${minute} ${hour24 < 12 ? 'am' : 'pm'}`;
}

const BLOCK_CLASS = 'pam _3-95 _2ph- _a6-g uiBoxWhite noborder';

function htmlPage(title, blocks) {
  return [
    '<html><head><meta http-equiv="Content-Type" content="text/html; charset=utf-8">',
    `<title>${title}</title>`,
    '<style>body{font-family:system-ui,sans-serif}._a6-g{margin:8px 0;padding:8px;border:1px solid #ddd}</style>',
    '</head><body class="_5vb_ _2yq _a7o5"><div class="clearfix _ikh"><div class="_4bl9"><div class="_li">',
    `<div class="_a705"><div class="_3-8y _3-95 _a70a"><div class="_a70d"><div class="_a70e">${title}</div></div></div>`,
    '<div class="_a706" role="main">',
    ...blocks,
    '</div></div></div></div></div></body></html>',
    '',
  ].join('\n');
}

function relationBlock(href, label, time) {
  return `<div class="${BLOCK_CLASS}"><div class="_a6-p"><div><div><a target="_blank" href="${href}">${label}</a></div><div>${htmlDate(time)}</div></div></div></div>`;
}

function buildFollowersHtml() {
  const blocks = followersB.map(({ username, time }, index) => {
    if (index === 1) return relationBlock(`https://www.instagram.com/${username.toUpperCase()}`, username, time);
    if (index === 5) return relationBlock(`https://www.instagram.com/_u/${username}`, username, time);
    return relationBlock(`https://www.instagram.com/${username}`, username, time);
  });
  // Kotoran yang sama dengan versi JSON: 2 duplikat dan 2 tautan yang bukan profil.
  for (const position of DUPLICATE_POSITIONS) {
    const duplicate = followersB[position];
    blocks.push(relationBlock(`https://www.instagram.com/${duplicate.username}`, duplicate.username, duplicate.time));
  }
  blocks.splice(8, 0, relationBlock('https://www.instagram.com/p/Cfx1nv4l1d/', 'postingan', EXPORT_B - 400 * DAY));
  blocks.push(relationBlock('https://www.instagram.com/explore/', 'jelajah', EXPORT_B - 300 * DAY));
  return htmlPage('Followers', blocks);
}

function buildFollowingHtml() {
  const blocks = followingB.map(({ username, time }, index) =>
    relationBlock(`https://www.instagram.com/${index % 4 === 2 ? '_u/' : ''}${username}`, username, time),
  );
  return htmlPage('Following', blocks);
}

function buildLikedPostsHtml() {
  const blocks = likedPosts.map((event, index) => {
    const href = `https://www.instagram.com/p/${shortcode('Cfx', index)}/`;
    const date = event.time === null ? '' : `<div>${htmlDate(event.time)}</div>`;
    return `<div class="${BLOCK_CLASS}"><h2 class="_3-95 _2pim _a6-h _a6-i">${event.username}</h2><div class="_a6-p"><div><div><a target="_blank" href="${href}">${href}</a></div><div>&#128077;</div>${date}</div></div></div>`;
  });
  // Blok kotor: judulnya bukan username.
  blocks.splice(
    6,
    0,
    `<div class="${BLOCK_CLASS}"><h2 class="_3-95 _2pim _a6-h _a6-i">Bukan Username!</h2><div class="_a6-p"><div><div><a target="_blank" href="https://www.instagram.com/p/Cfx999999/">https://www.instagram.com/p/Cfx999999/</a></div><div>${htmlDate(EXPORT_B - 77 * DAY)}</div></div></div></div>`,
  );
  return htmlPage('Liked posts', blocks);
}

function commentBlock(rows) {
  const body = rows
    .map(([label, value]) => `<tr><td class="_2pin _a6_q">${label}</td><td class="_2pin _2piu _a6_r">${value}</td></tr>`)
    .join('');
  return `<div class="${BLOCK_CLASS}"><div class="_a6-p"><table style="table-layout: fixed;"><tbody>${body}</tbody></table></div></div>`;
}

function buildPostCommentsHtml() {
  const blocks = postComments.map((event, index) => {
    const rows = [
      ['Comment', COMMENT_TEXTS[index % COMMENT_TEXTS.length]],
      ['Media Owner', event.username],
    ];
    if (event.time !== null) rows.push(['Time', htmlDate(event.time)]);
    return commentBlock(rows);
  });
  for (let position = 0; position < OWN_POST_COMMENTS.post_comments_1; position += 1) {
    blocks.splice(
      2 + position * 4,
      0,
      commentBlock([
        ['Comment', 'Terima kasih ya!'],
        ['Time', htmlDate(EXPORT_B - (9 + position * 21) * DAY)],
      ]),
    );
  }
  blocks.push(
    commentBlock([
      ['Comment', 'Halo'],
      ['Media Owner', 'bukan username!'],
      ['Time', htmlDate(EXPORT_B - 120 * DAY)],
    ]),
  );
  return htmlPage('Comments', blocks);
}

// ---------------------------------------------------------------------------
// File yang tidak relevan (ada di ekspor asli, tidak dipakai aplikasi)
// ---------------------------------------------------------------------------

const json = (value) => `${JSON.stringify(value, null, 2)}\n`;

function fakeJpeg(seed) {
  const bytes = new Uint8Array(1536);
  bytes.set([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00]);
  for (let i = 11; i < bytes.length - 2; i += 1) bytes[i] = (i * 31 + seed * 17) % 251;
  bytes.set([0xff, 0xd9], bytes.length - 2);
  return bytes;
}

const PERSONAL_INFORMATION = json({
  profile_user: [
    {
      title: '',
      media_map_data: {},
      string_map_data: {
        Username: { href: '', value: 'ezfx_pemilik.akun', timestamp: 0 },
        Name: { href: '', value: 'Akun Contoh (sintetis)', timestamp: 0 },
      },
    },
  ],
});

const CLOSE_FRIENDS = json({
  relationships_close_friends: [classicItem(POOL[0], oldRelationTime(POOL[0], 3))],
});

const FOLLOWING_HASHTAGS = json({
  relationships_following_hashtags: [
    {
      title: '',
      media_list_data: [],
      string_list_data: [
        { href: 'https://www.instagram.com/explore/tags/kopi', value: 'kopi', timestamp: sec(EXPORT_B - 500 * DAY) },
      ],
    },
  ],
});

const PENDING_REQUESTS = json({
  relationships_follow_requests_sent: [classicItem(POOL[96], EXPORT_B - 12 * DAY)],
});

const LIKED_COMMENTS = json({
  likes_comment_likes: [
    {
      title: POOL[1],
      string_list_data: [
        {
          href: 'https://www.instagram.com/p/Cfx000001/',
          value: THUMBS_UP_MOJIBAKE,
          timestamp: sec(EXPORT_B - 14 * DAY),
        },
      ],
    },
  ],
});

const MESSAGES = json({
  participants: [{ name: 'Akun Sintetis' }, { name: 'Akun Contoh (sintetis)' }],
  messages: [{ sender_name: 'Akun Sintetis', timestamp_ms: EXPORT_B - 3 * DAY, content: 'Pesan contoh sintetis.' }],
});

const htmlStub = (title) => htmlPage(title, [`<div class="${BLOCK_CLASS}">Data sintetis untuk pengujian.</div>`]);

// ---------------------------------------------------------------------------
// File tidak valid / berbahaya
// ---------------------------------------------------------------------------

const MALICIOUS_SAFE = ['ezfx_safe.one', 'ezfx_safe_two'];
const MALICIOUS_INVALID_LINKS = 3;

const MALICIOUS_HTML = [
  '<html><head><meta charset="utf-8"><title>Followers</title>',
  '<script>window.__ezfx_pwned = true; document.title = "pwned";</script>',
  '</head><body onload="window.__ezfx_pwned = true">',
  '<img src="x" onerror="window.__ezfx_pwned = true">',
  '<svg onload="window.__ezfx_pwned = true"></svg>',
  '<iframe src="https://evil.example/frame"></iframe>',
  '<div><div><a href="javascript:window.__ezfx_pwned=true">ezfx_js_link</a></div><div>Nov 05, 2026 3:14 pm</div></div>',
  '<div><div><a href="https://evil.example/ezfx_evil_host">ezfx_evil_host</a></div><div>Nov 05, 2026 3:14 pm</div></div>',
  '<div><div><a href="https://www.instagram.com.evil.example/ezfx_phish">ezfx_phish</a></div></div>',
  '<div><div><a href="data:text/html,<script>window.__ezfx_pwned=true</script>">ezfx_data_link</a></div></div>',
  // Tiga tautan Instagram yang bukan profil → dihitung tidak valid.
  '<div><div><a href="https://www.instagram.com/p/Cfxabc123/">postingan</a></div></div>',
  '<div><div><a href="https://www.instagram.com/%3Cscript%3Ealert(1)%3C/script%3E">skrip</a></div></div>',
  '<div><div><a href="https://www.instagram.com/accounts/login/?next=/ezfx_login">login</a></div></div>',
  // Dua tautan profil yang sah.
  `<div><div><a href="https://www.instagram.com/${MALICIOUS_SAFE[0]}" onclick="window.__ezfx_pwned = true">${MALICIOUS_SAFE[0]}<img src="x" onerror="window.__ezfx_pwned = true"></a></div><div>Nov 05, 2026 3:14 pm</div></div>`,
  `<div><div><a href="https://www.instagram.com/_u/${MALICIOUS_SAFE[1]}">&lt;b&gt;tebal&lt;/b&gt;</a></div><div>Nov 06, 2026 9:01 am</div></div>`,
  '<script>window.__ezfx_pwned = true;</script>',
  '</body></html>',
  '',
].join('\n');

const HOSTILE_LEGIT = ['ezfx_legit.one', 'ezfx_legit_two'];
const HOSTILE_VALUES = [
  '<img src=x onerror=alert(1)>',
  '=HYPERLINK("http://evil.example","klik")',
  "+cmd|' /C calc'!A0",
  '-2+3+cmd',
  '@SUM(1+1)*cmd',
  'javascript:alert(1)',
  '<script>alert(1)</script>',
  '../../etc/passwd',
];

const HOSTILE_JSON = json({
  relationships_followers: [
    ...HOSTILE_VALUES.map((value, index) => ({
      title: index % 2 === 0 ? '' : value,
      media_list_data: [],
      string_list_data: [{ href: 'javascript:alert(1)', value, timestamp: sec(EXPORT_B - (50 + index) * DAY) }],
    })),
    classicItem(HOSTILE_LEGIT[0], EXPORT_B - 60 * DAY),
    classicItem(HOSTILE_LEGIT[1], EXPORT_B - 61 * DAY),
  ],
});

// ---------------------------------------------------------------------------
// Kunci jawaban (operasi himpunan biasa)
// ---------------------------------------------------------------------------

function stats(followers, following) {
  const followerSet = new Set(followers);
  const followingSet = new Set(following);
  const mutual = following.filter((u) => followerSet.has(u));
  const notFollowingBack = following.filter((u) => !followerSet.has(u));
  const notFollowedBack = followers.filter((u) => !followingSet.has(u));
  return {
    mutual: sorted(mutual),
    notFollowingBack: sorted(notFollowingBack),
    notFollowedBack: sorted(notFollowedBack),
    stats: {
      followers: followerSet.size,
      following: followingSet.size,
      mutual: mutual.length,
      notFollowingBack: notFollowingBack.length,
      notFollowedBack: notFollowedBack.length,
    },
  };
}

const minus = (a, b) => sorted(a.filter((u) => !b.includes(u)));

function topBy(kind) {
  const counts = new Map();
  for (const event of ALL_EVENTS) {
    if (event.kind === kind) counts.set(event.username, (counts.get(event.username) ?? 0) + 1);
  }
  return Array.from(counts, ([username, count]) => ({ username, count }))
    .sort((a, b) => b.count - a.count || a.username.localeCompare(b.username))
    .slice(0, 5);
}

function fileSummary(events, extra = {}) {
  return { events: events.length, undated: events.filter((event) => event.time === null).length, ...extra };
}

function periodTotals() {
  const totals = { all: ALL_EVENTS.length };
  for (const days of [30, 60, 90, 180]) {
    totals[days] = ALL_EVENTS.filter(
      (event) => event.time !== null && event.time >= EXPORT_B - days * DAY && event.time <= EXPORT_B,
    ).length;
  }
  return totals;
}

const answersA = stats(FOLLOWERS_A, FOLLOWING_A);
const answersB = stats(FOLLOWERS_B, FOLLOWING_B);

// ---------------------------------------------------------------------------
// Susun dan tulis
// ---------------------------------------------------------------------------

const followersBFiles = buildFollowersB();

const exportA = {
  'followers_1.json': json(followersA.map(({ username, time }) => classicItem(username, time))),
  'following.json': json({
    relationships_following: followingA.map(({ username, time }) => classicItem(username, time)),
  }),
};

const exportB = {
  'followers_1.json': json(followersBFiles.first),
  'followers_2.json': json(followersBFiles.second),
  'following.json': json(buildFollowingB()),
  'liked_posts.json': json(buildLikedPostsJson()),
  'story_likes.json': json(buildStoryLikesJson()),
  'post_comments_1.json': json(buildPostCommentsJson()),
  'reels_comments.json': json(buildReelsCommentsJson()),
};

const exportHtml = {
  'followers_1.html': buildFollowersHtml(),
  'following.html': buildFollowingHtml(),
  'liked_posts.html': buildLikedPostsHtml(),
  'post_comments_1.html': buildPostCommentsHtml(),
};

const RELATIONS_DIR = 'connections/followers_and_following';
const ACTIVITY_DIR = 'your_instagram_activity';

/** Setiap entri: [path, isi, peran] — peran: data (dipakai), ignored (dikenali, tidak dipakai), skipped (dilewati). */
const zipA = [
  [`${RELATIONS_DIR}/followers_1.json`, exportA['followers_1.json'], 'data'],
  [`${RELATIONS_DIR}/following.json`, exportA['following.json'], 'data'],
  [`${RELATIONS_DIR}/close_friends.json`, CLOSE_FRIENDS, 'ignored'],
  [`${RELATIONS_DIR}/following_hashtags.json`, FOLLOWING_HASHTAGS, 'ignored'],
  ['personal_information/personal_information/personal_information.json', PERSONAL_INFORMATION, 'skipped'],
  ['media/posts/202610/photo_1.jpg', fakeJpeg(1), 'skipped'],
];

const zipB = [
  [`${RELATIONS_DIR}/followers_1.json`, exportB['followers_1.json'], 'data'],
  [`${RELATIONS_DIR}/followers_2.json`, exportB['followers_2.json'], 'data'],
  [`${RELATIONS_DIR}/following.json`, exportB['following.json'], 'data'],
  [`${RELATIONS_DIR}/close_friends.json`, CLOSE_FRIENDS, 'ignored'],
  [`${RELATIONS_DIR}/following_hashtags.json`, FOLLOWING_HASHTAGS, 'ignored'],
  [`${RELATIONS_DIR}/pending_follow_requests.json`, PENDING_REQUESTS, 'ignored'],
  [`${ACTIVITY_DIR}/likes/liked_posts.json`, exportB['liked_posts.json'], 'data'],
  [`${ACTIVITY_DIR}/likes/liked_comments.json`, LIKED_COMMENTS, 'ignored'],
  [`${ACTIVITY_DIR}/story_interactions/story_likes.json`, exportB['story_likes.json'], 'data'],
  [`${ACTIVITY_DIR}/comments/post_comments_1.json`, exportB['post_comments_1.json'], 'data'],
  [`${ACTIVITY_DIR}/comments/reels_comments.json`, exportB['reels_comments.json'], 'data'],
  [`${ACTIVITY_DIR}/messages/inbox/ezfx_chat_1/message_1.json`, MESSAGES, 'skipped'],
  ['personal_information/personal_information/personal_information.json', PERSONAL_INFORMATION, 'skipped'],
  ['media/posts/202611/photo_1.jpg', fakeJpeg(2), 'skipped'],
  ['media/posts/202611/photo_2.jpg', fakeJpeg(3), 'skipped'],
];

const zipBHtml = [
  ['start_here.html', htmlStub('Start here'), 'skipped'],
  [`${RELATIONS_DIR}/followers_1.html`, exportHtml['followers_1.html'], 'data'],
  [`${RELATIONS_DIR}/following.html`, exportHtml['following.html'], 'data'],
  [`${RELATIONS_DIR}/close_friends.html`, htmlStub('Close friends'), 'ignored'],
  [`${ACTIVITY_DIR}/likes/liked_posts.html`, exportHtml['liked_posts.html'], 'data'],
  [`${ACTIVITY_DIR}/comments/post_comments_1.html`, exportHtml['post_comments_1.html'], 'data'],
  ['personal_information/personal_information/personal_information.html', htmlStub('Personal information'), 'skipped'],
  ['media/posts/202611/photo_1.jpg', fakeJpeg(2), 'skipped'],
];

async function buildZip(entries, date) {
  const zip = new JSZip();
  for (const [path, content] of entries) {
    // `createFolders: false` → tidak ada entri folder bertanggal "sekarang"; tanggal tetap → byte stabil.
    zip.file(path, content, { date: new Date(date), createFolders: false });
  }
  return zip.generateAsync({
    type: 'uint8array',
    compression: 'DEFLATE',
    compressionOptions: { level: 9 },
    platform: 'DOS',
  });
}

function zipSummary(entries) {
  const count = (role) => entries.filter((entry) => entry[2] === role).length;
  return {
    totalFiles: entries.length,
    data: count('data'),
    ignored: count('ignored'),
    skipped: count('skipped'),
  };
}

const manifest = {
  generatedBy: 'scripts/build-fixtures.mjs',
  note: 'Data SINTETIS untuk pengujian. Semua username berawalan ezfx_ dan tidak berasal dari Instagram.',
  exportA: {
    createdAt: EXPORT_A,
    followers: sorted(FOLLOWERS_A),
    following: sorted(FOLLOWING_A),
    stats: answersA.stats,
    duplicatesRemoved: 0,
    invalidEntries: 0,
  },
  exportB: {
    createdAt: EXPORT_B,
    followers: sorted(FOLLOWERS_B),
    following: sorted(FOLLOWING_B),
    stats: answersB.stats,
    duplicatesRemoved: DUPLICATES_REMOVED_B,
    invalidEntries: INVALID_ENTRIES_B,
    mutual: answersB.mutual,
    notFollowingBack: answersB.notFollowingBack,
    notFollowedBack: answersB.notFollowedBack,
  },
  diff: {
    newFollowers: minus(FOLLOWERS_B, FOLLOWERS_A),
    lostFollowers: minus(FOLLOWERS_A, FOLLOWERS_B),
    newFollowing: minus(FOLLOWING_B, FOLLOWING_A),
    removedFollowing: minus(FOLLOWING_A, FOLLOWING_B),
  },
  interactions: {
    asOf: EXPORT_B,
    likes: likedPosts.length + storyLikes.length,
    comments: postComments.length + reelsComments.length,
    undated: ALL_EVENTS.filter((event) => event.time === null).length,
    skippedOwnComments: OWN_POST_COMMENTS.post_comments_1 + OWN_POST_COMMENTS.reels_comments,
    invalid: 2,
    topLiked: topBy('like'),
    topCommented: topBy('comment'),
    periodTotals: periodTotals(),
    files: {
      liked_posts: fileSummary(likedPosts, { invalid: 1 }),
      story_likes: fileSummary(storyLikes, { invalid: 0 }),
      post_comments_1: fileSummary(postComments, { invalid: 1, skippedOwn: OWN_POST_COMMENTS.post_comments_1 }),
      reels_comments: fileSummary(reelsComments, { invalid: 0, skippedOwn: OWN_POST_COMMENTS.reels_comments }),
    },
  },
  zips: {
    'instagram-export-a.zip': zipSummary(zipA),
    'instagram-export-b.zip': zipSummary(zipB),
    'instagram-export-b-html.zip': zipSummary(zipBHtml),
  },
  invalid: {
    maliciousHtml: { usernames: sorted(MALICIOUS_SAFE), invalidLinks: MALICIOUS_INVALID_LINKS },
    hostileJson: { usernames: sorted(HOSTILE_LEGIT), invalidEntries: HOSTILE_VALUES.length },
  },
};

function write(path, content) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

function writeAll(folder, files) {
  for (const [name, content] of Object.entries(files)) write(join(FIXTURES, folder, name), content);
}

async function main() {
  rmSync(FIXTURES, { recursive: true, force: true });

  writeAll('export-a', exportA);
  writeAll('export-b', exportB);
  writeAll('html', exportHtml);
  writeAll('invalid', {
    'broken.json': '{\n  "relationships_following": [\n    { "title": "", "string_list_data": [\n',
    'not-instagram.json': json({ name: 'contoh', items: [1, 2, 3], nested: { ok: true } }),
    'empty.json': '',
    'notes.txt': 'Ini catatan biasa, bukan file ekspor Instagram.\n',
    'fake.zip': 'Ini teks biasa yang diberi akhiran .zip, bukan arsip ZIP.\n',
    'malicious.html': MALICIOUS_HTML,
    'followers_hostile.json': HOSTILE_JSON,
  });

  const zipBBytes = await buildZip(zipB, EXPORT_B);
  write(join(FIXTURES, 'zip', 'instagram-export-a.zip'), await buildZip(zipA, EXPORT_A));
  write(join(FIXTURES, 'zip', 'instagram-export-b.zip'), zipBBytes);
  write(join(FIXTURES, 'zip', 'instagram-export-b-html.zip'), await buildZip(zipBHtml, EXPORT_B));
  write(join(SAMPLE_DIR, 'ezunfollow-sample-export.zip'), zipBBytes);

  write(join(FIXTURES, 'manifest.json'), json(manifest));

  const { exportA: a, exportB: b, interactions } = manifest;
  console.log('Fixture sintetis selesai dibuat.');
  console.log(`  Ekspor A: ${a.stats.followers} followers, ${a.stats.following} following`);
  console.log(`  Ekspor B: ${b.stats.followers} followers, ${b.stats.following} following`);
  console.log(`  Interaksi: ${interactions.likes} like, ${interactions.comments} komentar`);
}

await main();
