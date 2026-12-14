import { accountsToCsv, accountsToJson, downloadCsv, downloadJson, exportFileName } from '../lib/export';
import { type AccountRow, toExportRow } from '../store/selectors';

export type ExportFormat = 'csv' | 'json';

/**
 * Mengunduh daftar akun sebagai CSV atau JSON. File dibuat di perangkat
 * (Blob) — tidak ada data yang dikirim ke mana pun. Mengembalikan nama file.
 */
export function exportAccountRows(rows: readonly AccountRow[], name: string, format: ExportFormat): string {
  const exportRows = rows.map(toExportRow);
  const filename = exportFileName(name, format);
  if (format === 'csv') downloadCsv(filename, accountsToCsv(exportRows));
  else downloadJson(filename, accountsToJson(exportRows, { list: name }));
  return filename;
}
