export const PAGE_SIZES = [25, 50, 100] as const;
export type PageSize = (typeof PAGE_SIZES)[number];

export function pageCountOf(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(total / pageSize));
}

/** Memotong daftar untuk satu halaman; nomor halaman dijepit ke rentang yang valid. */
export function paginate<T>(
  items: readonly T[],
  page: number,
  pageSize: number,
): { slice: T[]; page: number; pages: number } {
  const pages = pageCountOf(items.length, pageSize);
  const safePage = Math.min(Math.max(1, page), pages);
  const start = (safePage - 1) * pageSize;
  return { slice: items.slice(start, start + pageSize), page: safePage, pages };
}
