import { describe, expect, it } from 'vitest';
import {
  DAY_MS,
  fileStamp,
  formatDate,
  formatDateTime,
  formatDelta,
  formatNumber,
  formatShortDate,
  parseExportDate,
  toMillis,
} from '../../src/lib/dates';

const NOW = Date.UTC(2026, 11, 1, 12, 0, 0);
const local = (year: number, month: number, day: number, hour = 0, minute = 0, second = 0) =>
  new Date(year, month, day, hour, minute, second).getTime();

describe('toMillis', () => {
  it('mengubah detik menjadi milidetik', () => {
    expect(toMillis(1_700_000_000, NOW)).toBe(1_700_000_000_000);
    expect(toMillis(1_700_000_000.5, NOW)).toBe(1_700_000_000_500);
  });

  it('membiarkan nilai yang sudah milidetik', () => {
    expect(toMillis(1_700_000_000_000, NOW)).toBe(1_700_000_000_000);
  });

  it('menerima string angka 9–13 digit', () => {
    expect(toMillis('1700000000', NOW)).toBe(1_700_000_000_000);
    expect(toMillis(' 1700000000000 ', NOW)).toBe(1_700_000_000_000);
    expect(toMillis('17000000', NOW)).toBeNull();
    expect(toMillis('1700000000abc', NOW)).toBeNull();
    expect(toMillis('1.7e9', NOW)).toBeNull();
  });

  it('mengembalikan null untuk nilai yang tidak masuk akal', () => {
    expect(toMillis(0, NOW)).toBeNull();
    expect(toMillis(-1_700_000_000, NOW)).toBeNull();
    expect(toMillis(Number.NaN, NOW)).toBeNull();
    expect(toMillis(Number.POSITIVE_INFINITY, NOW)).toBeNull();
    expect(toMillis(null, NOW)).toBeNull();
    expect(toMillis(undefined, NOW)).toBeNull();
    expect(toMillis({}, NOW)).toBeNull();
    expect(toMillis(true, NOW)).toBeNull();
  });

  it('menolak tanggal sebelum Instagram ada', () => {
    expect(toMillis(Date.UTC(2009, 11, 31) / 1000, NOW)).toBeNull();
    expect(toMillis(Date.UTC(2010, 0, 1) / 1000, NOW)).toBe(Date.UTC(2010, 0, 1));
  });

  it('menolak tanggal di masa depan (toleransi 2 hari)', () => {
    expect(toMillis(NOW + DAY_MS, NOW)).toBe(NOW + DAY_MS);
    expect(toMillis(NOW + 3 * DAY_MS, NOW)).toBeNull();
    expect(toMillis((NOW + 3 * DAY_MS) / 1000, NOW)).toBeNull();
  });

  it('memakai jam sistem bila `now` tidak diberikan', () => {
    expect(toMillis(1_700_000_000)).toBe(1_700_000_000_000);
    expect(toMillis(Date.now() + 30 * DAY_MS)).toBeNull();
  });
});

describe('parseExportDate', () => {
  it('mengurai format ekspor bahasa Inggris (bulan dulu, am/pm)', () => {
    expect(parseExportDate('Jan 05, 2024 3:14 pm', NOW)).toBe(local(2024, 0, 5, 15, 14));
    expect(parseExportDate('Jan 05, 2024 3:14 am', NOW)).toBe(local(2024, 0, 5, 3, 14));
    expect(parseExportDate('Jan 05, 2024, 3:14 PM', NOW)).toBe(local(2024, 0, 5, 15, 14));
    expect(parseExportDate('January 5, 2024', NOW)).toBe(local(2024, 0, 5));
    expect(parseExportDate('Sept. 9, 2023 10:00 a.m.', NOW)).toBe(local(2023, 8, 9, 10, 0));
  });

  it('menangani tengah malam dan tengah hari pada format 12 jam', () => {
    expect(parseExportDate('Mar 3, 2024 12:05 am', NOW)).toBe(local(2024, 2, 3, 0, 5));
    expect(parseExportDate('Mar 3, 2024 12:05 pm', NOW)).toBe(local(2024, 2, 3, 12, 5));
  });

  it('mengurai format tanggal dulu dan nama bulan Indonesia', () => {
    expect(parseExportDate('5 Jan 2024 15.14', NOW)).toBe(local(2024, 0, 5, 15, 14));
    expect(parseExportDate('5 Januari 2024 pukul 15.14', NOW)).toBe(local(2024, 0, 5, 15, 14));
    expect(parseExportDate('17 Agu 2023 09.05.30', NOW)).toBe(local(2023, 7, 17, 9, 5, 30));
    expect(parseExportDate('12 Des 2023', NOW)).toBe(local(2023, 11, 12));
    expect(parseExportDate('1 Mei 2022 08:00', NOW)).toBe(local(2022, 4, 1, 8, 0));
    expect(parseExportDate('30 Okt 2025, 23:59', NOW)).toBe(local(2025, 9, 30, 23, 59));
  });

  it('merapikan spasi berlebih', () => {
    expect(parseExportDate('  Jan   05,\n 2024   3:14 pm ', NOW)).toBe(local(2024, 0, 5, 15, 14));
  });

  it('mengembalikan null untuk teks yang bukan tanggal', () => {
    for (const value of ['', '   ', 'halo', 'ezfx_alya.kopi', 'https://www.instagram.com/p/Cabc/', '2024-01-05', '05/01/2024']) {
      expect(parseExportDate(value, NOW)).toBeNull();
    }
    expect(parseExportDate(null, NOW)).toBeNull();
    expect(parseExportDate(undefined, NOW)).toBeNull();
    expect(parseExportDate(`Jan 05, 2024 ${'x'.repeat(80)}`, NOW)).toBeNull();
  });

  it('menolak tanggal yang tidak ada di kalender', () => {
    expect(parseExportDate('Foo 5, 2024', NOW)).toBeNull();
    expect(parseExportDate('Feb 30, 2024', NOW)).toBeNull();
    expect(parseExportDate('Jan 32, 2024', NOW)).toBeNull();
    expect(parseExportDate('Jan 0, 2024', NOW)).toBeNull();
    expect(parseExportDate('Jan 05, 2024 25:00', NOW)).toBeNull();
    expect(parseExportDate('Jan 05, 2024 3:61 pm', NOW)).toBeNull();
  });

  it('menolak tanggal di luar rentang wajar', () => {
    expect(parseExportDate('Jan 05, 2009', NOW)).toBeNull();
    expect(parseExportDate('Jan 05, 2090', NOW)).toBeNull();
    expect(parseExportDate('Jan 05, 2024', Date.UTC(2023, 0, 1))).toBeNull();
  });
});

describe('format', () => {
  const sample = local(2024, 0, 5, 15, 4);

  it('memformat tanggal sesuai bahasa', () => {
    expect(formatDate(sample, 'id')).toBe('5 Jan 2024');
    expect(formatDate(sample, 'en')).toBe('Jan 5, 2024');
    expect(formatShortDate(sample, 'id')).toBe('5 Jan');
    expect(formatShortDate(sample, 'en')).toBe('Jan 5');
  });

  it('memformat tanggal dan jam', () => {
    expect(formatDateTime(sample, 'id')).toContain('5 Jan 2024');
    expect(formatDateTime(sample, 'id')).toMatch(/15[.:]04/);
    expect(formatDateTime(sample, 'en')).toContain('Jan 5, 2024');
    expect(formatDateTime(sample, 'en')).toMatch(/03:04/);
  });

  it('menampilkan tanda pisah untuk tanggal kosong', () => {
    expect(formatDate(null, 'id')).toBe('—');
    expect(formatDate(undefined, 'en')).toBe('—');
    expect(formatDateTime(null, 'id')).toBe('—');
    expect(formatDateTime(undefined, 'en')).toBe('—');
  });

  it('memformat angka sesuai bahasa', () => {
    expect(formatNumber(12_345, 'id')).toBe('12.345');
    expect(formatNumber(12_345, 'en')).toBe('12,345');
    expect(formatNumber(0, 'id')).toBe('0');
  });

  it('memberi tanda pada selisih', () => {
    expect(formatDelta(12, 'id')).toBe('+12');
    expect(formatDelta(-3, 'id')).toBe('−3');
    expect(formatDelta(0, 'en')).toBe('0');
    expect(formatDelta(1234, 'id')).toBe('+1.234');
    expect(formatDelta(-1234, 'en')).toBe('−1,234');
  });

  it('membuat cap tanggal untuk nama file', () => {
    expect(fileStamp(local(2026, 11, 11, 10))).toBe('2026-12-11');
    expect(fileStamp(local(2024, 0, 5, 23, 59))).toBe('2024-01-05');
    expect(fileStamp()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('DAY_MS adalah satu hari', () => {
    expect(DAY_MS).toBe(86_400_000);
  });
});
