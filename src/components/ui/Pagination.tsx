import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useI18n } from '../../i18n';
import { Button } from './Button';
import { Select } from './Field';
import { PAGE_SIZES, type PageSize, pageCountOf } from './paginate';

interface PaginationProps {
  total: number;
  page: number;
  pageSize: PageSize;
  onPage: (page: number) => void;
  onPageSize?: (size: PageSize) => void;
}

export function Pagination({ total, page, pageSize, onPage, onPageSize }: PaginationProps) {
  const { t, f, num } = useI18n();
  const pages = pageCountOf(total, pageSize);
  if (total === 0) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);

  return (
    <nav
      aria-label={t.common.pagination}
      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 pt-4 text-small text-muted"
    >
      <p className="tabular">{f(t.common.showing, { from: num(from), to: num(to), total: num(total) })}</p>
      <div className="flex flex-wrap items-center gap-2">
        {onPageSize ? (
          <Select
            label={t.common.perPage}
            hideLabel
            value={`${pageSize}`}
            onChange={(value) => onPageSize(Number(value) as PageSize)}
            options={PAGE_SIZES.map((size) => ({ value: `${size}`, label: `${t.common.perPage}: ${size}` }))}
            className="w-auto"
          />
        ) : null}
        <Button
          size="sm"
          onClick={() => onPage(page - 1)}
          disabled={page <= 1}
          icon={<ChevronLeft size={16} aria-hidden="true" />}
        >
          {t.common.previous}
        </Button>
        <span className="tabular px-1 text-body">{f(t.common.pageOf, { page: num(page), total: num(pages) })}</span>
        <Button size="sm" onClick={() => onPage(page + 1)} disabled={page >= pages}>
          {t.common.next}
          <ChevronRight size={16} aria-hidden="true" />
        </Button>
      </div>
    </nav>
  );
}
