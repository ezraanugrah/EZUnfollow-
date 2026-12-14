/**
 * Normalisasi dan validasi username Instagram.
 *
 * Pola yang diterima sengaja ketat (huruf kecil, angka, titik, garis bawah,
 * maksimal 30 karakter). Apa pun di luar pola ditolak, sehingga username yang
 * lolos tidak mungkin membawa HTML, skrip, atau formula spreadsheet.
 */

const USERNAME_PATTERN = /^[a-z0-9._]{1,30}$/;

const INSTAGRAM_HOSTS = new Set(['instagram.com', 'www.instagram.com']);

/** Segmen path Instagram yang bukan username. */
const RESERVED_SEGMENTS = new Set([
  'p',
  'reel',
  'reels',
  'tv',
  'explore',
  'stories',
  'accounts',
  'direct',
  'about',
  'developer',
  'legal',
  'privacy',
  'web',
  'api',
  'challenge',
  'oauth',
  'graphql',
  'static',
  'share',
  'tags',
  'locations',
  'emails',
  'session',
]);

const MAX_RAW_LENGTH = 300;

export function isValidUsername(value: string): boolean {
  return USERNAME_PATTERN.test(value) && !RESERVED_SEGMENTS.has(value);
}

/**
 * Mengambil username dari URL profil Instagram
 * (`instagram.com/<username>` atau `instagram.com/_u/<username>`).
 * Mengembalikan `null` untuk URL lain, termasuk URL postingan.
 */
export function usernameFromUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_RAW_LENGTH) return null;

  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (!INSTAGRAM_HOSTS.has(url.hostname.toLowerCase())) return null;

  const segments = url.pathname.split('/').filter(Boolean);
  let candidate: string | undefined;
  if (segments[0] === '_u' || segments[0] === '_n') {
    if (segments.length !== 2) return null;
    candidate = segments[1];
  } else {
    if (segments.length !== 1) return null;
    candidate = segments[0];
  }
  if (!candidate) return null;

  let decoded: string;
  try {
    decoded = decodeURIComponent(candidate);
  } catch {
    return null;
  }
  const username = decoded.replace(/^@+/, '').toLowerCase();
  return isValidUsername(username) ? username : null;
}

/**
 * Menormalkan username mentah: buang spasi dan `@`, ubah ke huruf kecil,
 * dan terima juga bentuk URL profil. `null` bila tidak valid.
 */
export function normalizeUsername(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_RAW_LENGTH) return null;

  if (/^https?:\/\//i.test(trimmed) || /^(www\.)?instagram\.com\//i.test(trimmed)) {
    return usernameFromUrl(trimmed);
  }
  const username = trimmed.replace(/^@+/, '').toLowerCase();
  return isValidUsername(username) ? username : null;
}

/**
 * URL profil yang selalu dibentuk ulang dari username tervalidasi —
 * tautan dari file impor tidak pernah dipakai langsung.
 */
export function profileUrl(username: string): string {
  if (!isValidUsername(username)) return 'https://www.instagram.com/';
  return `https://www.instagram.com/${username}/`;
}

/** Inisial untuk avatar (aplikasi tidak pernah memuat foto profil). */
export function initialOf(username: string): string {
  const match = /[a-z0-9]/i.exec(username);
  return (match?.[0] ?? '?').toUpperCase();
}
