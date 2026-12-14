import { describe, expect, it, vi } from 'vitest';
import {
  ACCOUNT_CSV_HEADERS,
  type AccountExportRow,
  accountsToCsv,
  accountsToJson,
  csvCell,
  downloadCsv,
  downloadJson,
  downloadText,
  exportFileName,
  toCsv,
} from '../../src/lib/export';

const BOM = '\uFEFF';
const DATE = Date.UTC(2026, 10, 5, 15, 14, 0);

const row = (overrides: Partial<AccountExportRow> = {}): AccountExportRow => ({
  username: 'ezfx_alya.kopi',
  date: DATE,
  followsYou: true,
  youFollow: false,
  favorite: false,
  whitelist: true,
  cleanupStatus: 'queued',
  feedList: '',
  ...overrides,
});

/** Mengurai CSV sederhana (semua sel dikutip) kembali menjadi baris-baris sel. */
function parseCsv(csv: string): string[][] {
  const body = csv.startsWith(BOM) ? csv.slice(1) : csv;
  return body
    .split('\r\n')
    .filter((line) => line !== '')
    .map((line) => Array.from(line.matchAll(/"((?:[^"]|"")*)"(?:,|$)/g), (match) => (match[1] ?? '').replace(/""/g, '"')));
}

describe('csvCell', () => {
  it('selalu mengutip sel dan menggandakan tanda kutip', () => {
    expect(csvCell('halo')).toBe('"halo"');
    expect(csvCell('a"b')).toBe('"a""b"');
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('baris\nbaru')).toBe('"baris\nbaru"');
    expect(csvCell(12)).toBe('"12"');
  });

  it('mengubah kosong dan boolean', () => {
    expect(csvCell(null)).toBe('""');
    expect(csvCell(undefined)).toBe('""');
    expect(csvCell('')).toBe('""');
    expect(csvCell(true)).toBe('"yes"');
    expect(csvCell(false)).toBe('"no"');
  });

  it('menetralkan formula (CSV injection) dengan awalan apostrof', () => {
    expect(csvCell('=1+1')).toBe(`"'=1+1"`);
    expect(csvCell('=HYPERLINK("http://evil.example","klik")')).toBe(`"'=HYPERLINK(""http://evil.example"",""klik"")"`);
    expect(csvCell("+cmd|' /C calc'!A0")).toBe(`"'+cmd|' /C calc'!A0"`);
    expect(csvCell('-2+3')).toBe(`"'-2+3"`);
    expect(csvCell('@SUM(A1:A9)')).toBe(`"'@SUM(A1:A9)"`);
    expect(csvCell('\t=1+1')).toBe(`"'\t=1+1"`);
    expect(csvCell('\r=1+1')).toBe(`"'\r=1+1"`);
  });

  it('angka negatif pun dinetralkan; karakter pemicu di tengah dibiarkan', () => {
    expect(csvCell(-5)).toBe(`"'-5"`);
    expect(csvCell('a=b')).toBe('"a=b"');
    expect(csvCell('user@contoh')).toBe('"user@contoh"');
    expect(csvCell('2026-11-05')).toBe('"2026-11-05"');
  });
});

describe('toCsv', () => {
  it('memakai BOM UTF-8 dan akhir baris CRLF', () => {
    const csv = toCsv(['a', 'b'], [[1, 'x'], [2, 'y']]);
    expect(csv).toBe(`${BOM}"a","b"\r\n"1","x"\r\n"2","y"\r\n`);
  });

  it('hanya header bila tidak ada baris', () => {
    expect(toCsv(['a'], [])).toBe(`${BOM}"a"\r\n`);
  });

  it('judul kolom ikut dinetralkan', () => {
    expect(toCsv(['=cmd'], [])).toBe(`${BOM}"'=cmd"\r\n`);
  });
});

describe('accountsToCsv', () => {
  it('menulis header dan satu baris per akun', () => {
    const cells = parseCsv(accountsToCsv([row(), row({ username: 'ezfx_bima_kopi', date: null, followsYou: false, youFollow: true })]));
    expect(cells[0]).toEqual([...ACCOUNT_CSV_HEADERS]);
    expect(cells[1]).toEqual([
      'ezfx_alya.kopi',
      'https://www.instagram.com/ezfx_alya.kopi/',
      '2026-11-05T15:14:00.000Z',
      'yes',
      'no',
      'no',
      'yes',
      'queued',
      '',
    ]);
    expect(cells[2]).toEqual([
      'ezfx_bima_kopi',
      'https://www.instagram.com/ezfx_bima_kopi/',
      '',
      'no',
      'yes',
      'no',
      'yes',
      'queued',
      '',
    ]);
    expect(cells).toHaveLength(3);
  });

  it('URL profil selalu dibentuk ulang; nilai asing tidak bisa menjadi formula atau tautan', () => {
    const csv = accountsToCsv([row({ username: '=HYPERLINK("http://evil.example")', cleanupStatus: '+cmd', feedList: '@x' })]);
    const cells = parseCsv(csv)[1] ?? [];
    expect(cells[0]).toBe(`'=HYPERLINK("http://evil.example")`);
    expect(cells[1]).toBe('https://www.instagram.com/');
    expect(cells[7]).toBe("'+cmd");
    expect(cells[8]).toBe("'@x");
    for (const line of csv.slice(1).split('\r\n').filter(Boolean)) {
      for (const cell of line.split('","')) expect(cell.replace(/^"/, '')).not.toMatch(/^[=+\-@\t\r]/);
    }
  });

  it('daftar kosong tetap menghasilkan header', () => {
    expect(parseCsv(accountsToCsv([]))).toEqual([[...ACCOUNT_CSV_HEADERS]]);
  });
});

describe('accountsToJson', () => {
  it('menghasilkan JSON terstruktur dengan metadata', () => {
    const parsed = JSON.parse(
      accountsToJson([row(), row({ username: 'ezfx_bima_kopi', date: null, cleanupStatus: '', feedList: 'mute' })], {
        list: 'not_following_back',
      }),
    ) as Record<string, unknown>;

    expect(parsed.app).toBe('EZUnfollow');
    expect(parsed.list).toBe('not_following_back');
    expect(parsed.count).toBe(2);
    expect(Number.isNaN(Date.parse(String(parsed.exportedAt)))).toBe(false);
    expect(parsed.accounts).toEqual([
      {
        username: 'ezfx_alya.kopi',
        profileUrl: 'https://www.instagram.com/ezfx_alya.kopi/',
        date: '2026-11-05T15:14:00.000Z',
        followsYou: true,
        youFollow: false,
        favorite: false,
        whitelist: true,
        cleanupStatus: 'queued',
        feedList: null,
      },
      {
        username: 'ezfx_bima_kopi',
        profileUrl: 'https://www.instagram.com/ezfx_bima_kopi/',
        date: null,
        followsYou: true,
        youFollow: false,
        favorite: false,
        whitelist: true,
        cleanupStatus: null,
        feedList: 'mute',
      },
    ]);
  });

  it('metadata tidak bisa menimpa jumlah dan daftar akun', () => {
    const parsed = JSON.parse(accountsToJson([row()], { count: 999, accounts: 'palsu' })) as Record<string, unknown>;
    expect(parsed.count).toBe(1);
    expect(Array.isArray(parsed.accounts)).toBe(true);
  });

  it('daftar kosong sah', () => {
    expect(JSON.parse(accountsToJson([]))).toMatchObject({ app: 'EZUnfollow', count: 0, accounts: [] });
  });
});

describe('exportFileName', () => {
  const now = new Date(2026, 11, 11, 9, 30).getTime();

  it('membuat nama file yang rapi dan bertanggal', () => {
    expect(exportFileName('Not Following Back', 'csv', now)).toBe('ezunfollow-not-following-back-2026-12-11.csv');
    expect(exportFileName('Mutual Followers', 'json', now)).toBe('ezunfollow-mutual-followers-2026-12-11.json');
  });

  it('hanya menyisakan huruf kecil, angka, dan tanda hubung', () => {
    expect(exportFileName('../../etc/passwd', 'csv', now)).toBe('ezunfollow-etc-passwd-2026-12-11.csv');
    expect(exportFileName('<script>alert(1)</script>', 'json', now)).toBe('ezunfollow-script-alert-1-script-2026-12-11.json');
    expect(exportFileName('  Daftar: Favorit & Whitelist!  ', 'csv', now)).toBe(
      'ezunfollow-daftar-favorit-whitelist-2026-12-11.csv',
    );
  });

  it('memakai "data" bila label kosong dan memotong label panjang', () => {
    expect(exportFileName('', 'csv', now)).toBe('ezunfollow-data-2026-12-11.csv');
    expect(exportFileName('!!!', 'csv', now)).toBe('ezunfollow-data-2026-12-11.csv');
    const long = exportFileName('a'.repeat(200), 'csv', now);
    expect(long).toBe(`ezunfollow-${'a'.repeat(60)}-2026-12-11.csv`);
  });

  it('memakai tanggal hari ini bila waktu tidak diberikan', () => {
    expect(exportFileName('x', 'csv')).toMatch(/^ezunfollow-x-\d{4}-\d{2}-\d{2}\.csv$/);
  });
});

describe('downloadText', () => {
  function captureDownload(run: () => void) {
    vi.useFakeTimers();
    try {
      const blobs: Blob[] = [];
      const clicks: Array<{ href: string; download: string; rel: string; attached: boolean }> = [];
      const create = vi.spyOn(URL, 'createObjectURL').mockImplementation((source) => {
        blobs.push(source as Blob);
        return 'blob:ezunfollow-test/unduhan';
      });
      const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
      vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
        clicks.push({
          href: this.getAttribute('href') ?? '',
          download: this.download,
          rel: this.rel,
          attached: document.body.contains(this),
        });
      });
      const xhrOpen = vi.spyOn(XMLHttpRequest.prototype, 'open');
      const fetchSpy = typeof globalThis.fetch === 'function' ? vi.spyOn(globalThis, 'fetch') : null;

      run();
      const revokedBeforeTimeout = revoke.mock.calls.length;
      vi.advanceTimersByTime(1000);

      return { blobs, clicks, create, revoke, revokedBeforeTimeout, xhrOpen, fetchSpy };
    } finally {
      vi.useRealTimers();
    }
  }

  it('mengunduh lewat Blob dan tautan sementara — tanpa jaringan', async () => {
    const result = captureDownload(() => downloadText('ezunfollow-uji.txt', 'isi berkas ✓', 'text/plain'));

    expect(result.clicks).toEqual([
      { href: 'blob:ezunfollow-test/unduhan', download: 'ezunfollow-uji.txt', rel: 'noopener', attached: true },
    ]);
    expect(result.blobs).toHaveLength(1);
    expect(result.blobs[0]?.type).toBe('text/plain;charset=utf-8');
    expect(await result.blobs[0]?.text()).toBe('isi berkas ✓');

    // Tautan sementara dibuang dari halaman, URL blob dicabut setelah jeda.
    expect(document.querySelector('a[download]')).toBeNull();
    expect(result.revokedBeforeTimeout).toBe(0);
    expect(result.revoke).toHaveBeenCalledWith('blob:ezunfollow-test/unduhan');

    expect(result.xhrOpen).not.toHaveBeenCalled();
    if (result.fetchSpy) expect(result.fetchSpy).not.toHaveBeenCalled();
  });

  it('downloadCsv dan downloadJson memakai tipe MIME yang tepat', async () => {
    const csv = captureDownload(() => downloadCsv('a.csv', toCsv(['username'], [['ezfx_alya.kopi']])));
    expect(csv.blobs[0]?.type).toBe('text/csv;charset=utf-8');
    expect(csv.clicks[0]?.download).toBe('a.csv');
    // BOM boleh dibuang oleh dekoder UTF-8; yang diperiksa adalah isi CSV-nya.
    expect((await csv.blobs[0]?.text())?.replace(/^\uFEFF/, '')).toBe('"username"\r\n"ezfx_alya.kopi"\r\n');

    const json = captureDownload(() => downloadJson('a.json', '{"ok":true}'));
    expect(json.blobs[0]?.type).toBe('application/json;charset=utf-8');
    expect(await json.blobs[0]?.text()).toBe('{"ok":true}');
  });
});
