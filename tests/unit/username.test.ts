import { describe, expect, it } from 'vitest';
import { initialOf, isValidUsername, normalizeUsername, profileUrl, usernameFromUrl } from '../../src/lib/username';

describe('isValidUsername', () => {
  it('menerima huruf kecil, angka, titik, dan garis bawah', () => {
    expect(isValidUsername('ezfx_alya.kopi')).toBe(true);
    expect(isValidUsername('a')).toBe(true);
    expect(isValidUsername('9.9_9')).toBe(true);
    expect(isValidUsername('a'.repeat(30))).toBe(true);
  });

  it('menolak yang di luar pola', () => {
    expect(isValidUsername('')).toBe(false);
    expect(isValidUsername('a'.repeat(31))).toBe(false);
    expect(isValidUsername('Ezfx')).toBe(false);
    expect(isValidUsername('ezfx user')).toBe(false);
    expect(isValidUsername('ezfx-user')).toBe(false);
    expect(isValidUsername('ezfx_ü')).toBe(false);
    expect(isValidUsername('<b>')).toBe(false);
  });

  it('menolak segmen path Instagram yang bukan username', () => {
    for (const reserved of ['p', 'reel', 'reels', 'explore', 'stories', 'accounts', 'direct']) {
      expect(isValidUsername(reserved)).toBe(false);
    }
  });
});

describe('usernameFromUrl', () => {
  it('membaca URL profil biasa', () => {
    expect(usernameFromUrl('https://www.instagram.com/ezfx_alya.kopi')).toBe('ezfx_alya.kopi');
    expect(usernameFromUrl('https://www.instagram.com/ezfx_alya.kopi/')).toBe('ezfx_alya.kopi');
    expect(usernameFromUrl('http://instagram.com/ezfx_alya.kopi')).toBe('ezfx_alya.kopi');
    expect(usernameFromUrl('  https://www.instagram.com/ezfx_alya.kopi  ')).toBe('ezfx_alya.kopi');
  });

  it('membaca bentuk _u/ dan _n/', () => {
    expect(usernameFromUrl('https://www.instagram.com/_u/ezfx_bima_kopi')).toBe('ezfx_bima_kopi');
    expect(usernameFromUrl('https://www.instagram.com/_n/ezfx_bima_kopi/')).toBe('ezfx_bima_kopi');
    expect(usernameFromUrl('https://www.instagram.com/_u/')).toBeNull();
    expect(usernameFromUrl('https://www.instagram.com/_u/ezfx_bima_kopi/extra')).toBeNull();
  });

  it('menormalkan huruf besar, @, query, dan fragmen', () => {
    expect(usernameFromUrl('https://www.instagram.com/EZFX_Citra.Kopi')).toBe('ezfx_citra.kopi');
    expect(usernameFromUrl('https://WWW.INSTAGRAM.COM/ezfx_citra.kopi')).toBe('ezfx_citra.kopi');
    expect(usernameFromUrl('https://www.instagram.com/@ezfx_citra.kopi')).toBe('ezfx_citra.kopi');
    expect(usernameFromUrl('https://www.instagram.com/ezfx_citra.kopi?igshid=abc#top')).toBe('ezfx_citra.kopi');
  });

  it('menerima URL tanpa skema', () => {
    expect(usernameFromUrl('instagram.com/ezfx_dimas_kopi')).toBe('ezfx_dimas_kopi');
    expect(usernameFromUrl('www.instagram.com/ezfx_dimas_kopi')).toBe('ezfx_dimas_kopi');
  });

  it('menolak URL yang bukan profil', () => {
    expect(usernameFromUrl('https://www.instagram.com/p/Cabc123/')).toBeNull();
    expect(usernameFromUrl('https://www.instagram.com/reel/Cabc123/')).toBeNull();
    expect(usernameFromUrl('https://www.instagram.com/explore')).toBeNull();
    expect(usernameFromUrl('https://www.instagram.com/accounts/login/')).toBeNull();
    expect(usernameFromUrl('https://www.instagram.com/')).toBeNull();
  });

  it('menolak host lain, termasuk yang menyamar', () => {
    expect(usernameFromUrl('https://evil.example/ezfx_user')).toBeNull();
    expect(usernameFromUrl('https://www.instagram.com.evil.example/ezfx_user')).toBeNull();
    expect(usernameFromUrl('https://instagram.com@evil.example/ezfx_user')).toBeNull();
    expect(usernameFromUrl('https://m.instagram.com/ezfx_user')).toBeNull();
  });

  it('menolak skema berbahaya', () => {
    expect(usernameFromUrl('javascript:alert(1)')).toBeNull();
    expect(usernameFromUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(usernameFromUrl('ftp://instagram.com/ezfx_user')).toBeNull();
    expect(usernameFromUrl('file:///etc/passwd')).toBeNull();
  });

  it('menolak username yang membawa markup atau encoding rusak', () => {
    expect(usernameFromUrl('https://www.instagram.com/%3Cscript%3E')).toBeNull();
    expect(usernameFromUrl('https://www.instagram.com/%E0%A4%A')).toBeNull();
    expect(usernameFromUrl('https://www.instagram.com/ezfx%20user')).toBeNull();
  });

  it('menolak masukan bukan string, kosong, atau terlalu panjang', () => {
    expect(usernameFromUrl(null)).toBeNull();
    expect(usernameFromUrl(undefined)).toBeNull();
    expect(usernameFromUrl(42)).toBeNull();
    expect(usernameFromUrl({ href: 'https://www.instagram.com/ezfx_user' })).toBeNull();
    expect(usernameFromUrl('   ')).toBeNull();
    expect(usernameFromUrl(`https://www.instagram.com/${'a'.repeat(400)}`)).toBeNull();
  });
});

describe('normalizeUsername', () => {
  it('membuang spasi dan @ lalu mengecilkan huruf', () => {
    expect(normalizeUsername('  @EZFX_Alya.Kopi ')).toBe('ezfx_alya.kopi');
    expect(normalizeUsername('@@ezfx_alya.kopi')).toBe('ezfx_alya.kopi');
    expect(normalizeUsername('ezfx_alya.kopi')).toBe('ezfx_alya.kopi');
  });

  it('menerima bentuk URL profil', () => {
    expect(normalizeUsername('https://www.instagram.com/ezfx_eka.kopi/')).toBe('ezfx_eka.kopi');
    expect(normalizeUsername('HTTPS://www.instagram.com/_u/ezfx_eka.kopi')).toBe('ezfx_eka.kopi');
    expect(normalizeUsername('www.instagram.com/ezfx_eka.kopi')).toBe('ezfx_eka.kopi');
    expect(normalizeUsername('instagram.com/ezfx_eka.kopi')).toBe('ezfx_eka.kopi');
  });

  it('menolak URL yang bukan profil Instagram', () => {
    expect(normalizeUsername('https://evil.example/ezfx_user')).toBeNull();
    expect(normalizeUsername('https://www.instagram.com/p/Cabc/')).toBeNull();
  });

  it('menolak HTML, skrip, dan formula spreadsheet', () => {
    const hostile = [
      '<img src=x onerror=alert(1)>',
      '<script>alert(1)</script>',
      '=HYPERLINK("http://evil.example")',
      "+cmd|' /C calc'!A0",
      '-2+3',
      '@SUM(1+1)',
      'javascript:alert(1)',
      '../../etc/passwd',
      'nama dengan spasi',
      'tab\tdi\ttengah',
      'baris\nbaru',
    ];
    for (const value of hostile) expect(normalizeUsername(value)).toBeNull();
  });

  it('menolak yang kosong, terlalu panjang, bukan string, atau kata cadangan', () => {
    expect(normalizeUsername('')).toBeNull();
    expect(normalizeUsername('   ')).toBeNull();
    expect(normalizeUsername('@')).toBeNull();
    expect(normalizeUsername('a'.repeat(31))).toBeNull();
    expect(normalizeUsername('a'.repeat(301))).toBeNull();
    expect(normalizeUsername(null)).toBeNull();
    expect(normalizeUsername(undefined)).toBeNull();
    expect(normalizeUsername(12345)).toBeNull();
    expect(normalizeUsername(['ezfx_user'])).toBeNull();
    expect(normalizeUsername('explore')).toBeNull();
  });

  it('hasilnya selalu lolos validasi', () => {
    for (const raw of ['@Ezfx.One', 'https://www.instagram.com/EZFX_two', 'ezfx_three']) {
      const username = normalizeUsername(raw);
      expect(username).not.toBeNull();
      expect(isValidUsername(username ?? '')).toBe(true);
    }
  });
});

describe('profileUrl', () => {
  it('selalu dibentuk ulang dari username tervalidasi', () => {
    expect(profileUrl('ezfx_alya.kopi')).toBe('https://www.instagram.com/ezfx_alya.kopi/');
  });

  it('tidak pernah meneruskan nilai yang tidak valid', () => {
    const fallback = 'https://www.instagram.com/';
    expect(profileUrl('javascript:alert(1)')).toBe(fallback);
    expect(profileUrl('<script>')).toBe(fallback);
    expect(profileUrl('evil.example/x')).toBe(fallback);
    expect(profileUrl('EZFX')).toBe(fallback);
    expect(profileUrl('')).toBe(fallback);
    expect(profileUrl('p')).toBe(fallback);
  });
});

describe('initialOf', () => {
  it('mengambil huruf atau angka pertama sebagai inisial', () => {
    expect(initialOf('ezfx_alya')).toBe('E');
    expect(initialOf('_.9a')).toBe('9');
    expect(initialOf('__x')).toBe('X');
  });

  it('memakai ? bila tidak ada huruf atau angka', () => {
    expect(initialOf('...')).toBe('?');
    expect(initialOf('')).toBe('?');
  });
});
