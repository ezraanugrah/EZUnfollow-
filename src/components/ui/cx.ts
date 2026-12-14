/** Menggabungkan nama kelas, melewati nilai kosong. */
export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}
