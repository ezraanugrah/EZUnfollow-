import { ListPlus, SearchX, Shield, Star, Users, X } from 'lucide-react';
import { type ReactNode, useMemo, useState } from 'react';
import { useI18n } from '../i18n';
import { type AccountSort, matchesQuery, sortEntries } from '../lib/analysis';
import { initialOf } from '../lib/username';
import { useAppStore } from '../store/AppStore';
import { type AccountRow, toRows } from '../store/selectors';
import type { AccountEntry, CleanupStatus } from '../types';
import { CleanupBadge, ProtectButtons, RelationBadge } from './AccountRowParts';
import { type ExportFormat, exportAccountRows } from './export-accounts';
import { ExportButtons } from './PageParts';
import { Avatar } from './ui/Badge';
import { Button, ProfileLink } from './ui/Button';
import { cx } from './ui/cx';
import { EmptyState } from './ui/Feedback';
import { Checkbox, SearchInput, Select } from './ui/Field';
import { type PageSize, paginate } from './ui/paginate';
import { Pagination } from './ui/Pagination';
import { Segmented } from './ui/Segmented';
import { useToast } from './ui/Toast';

export type RelationFilter = 'all' | 'mutual' | 'not_following_back' | 'not_followed_back';
type ProtectionFilter = 'all' | 'favorite' | 'whitelist' | 'none';
type CleanupFilter = 'all' | 'none' | CleanupStatus;

interface AccountListProps {
  entries: readonly AccountEntry[];
  /** Nama daftar untuk nama file ekspor, mis. `not-following-back`. */
  exportName: string;
  /** Keterangan tanggal, mis. "Kamu ikuti sejak". */
  dateLabel: string;
  /** Segmen relasi yang ditawarkan; kosongkan untuk daftar yang relasinya sudah pasti. */
  relationOptions?: readonly RelationFilter[];
  emptyBody: string;
}

function matchesRelation(row: AccountRow, filter: RelationFilter): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'mutual':
      return row.followsYou && row.youFollow;
    case 'not_following_back':
      return row.youFollow && !row.followsYou;
    case 'not_followed_back':
      return row.followsYou && !row.youFollow;
  }
}

function matchesProtection(row: AccountRow, filter: ProtectionFilter): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'favorite':
      return row.favorite;
    case 'whitelist':
      return row.whitelist;
    case 'none':
      return !row.favorite && !row.whitelist;
  }
}

function matchesCleanup(row: AccountRow, filter: CleanupFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'none') return row.cleanup === null;
  return row.cleanup === filter;
}

/**
 * Daftar akun dengan pencarian, filter, pengurutan, paginasi, pilihan ganda,
 * aksi massal, dan ekspor. Dipakai halaman Followers, Following,
 * Not Following Back, dan Mutual Followers.
 */
export function AccountList({ entries, exportName, dateLabel, relationOptions, emptyBody }: AccountListProps) {
  const { t, f, p, num, date } = useI18n();
  const store = useAppStore();
  const toast = useToast();

  const [query, setQuery] = useState('');
  const [relation, setRelation] = useState<RelationFilter>('all');
  const [protection, setProtection] = useState<ProtectionFilter>('all');
  const [cleanupFilter, setCleanupFilter] = useState<CleanupFilter>('all');
  const [sort, setSort] = useState<AccountSort>('date_desc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSize>(25);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());

  const { relations, tags, cleanup } = store;
  const rows = useMemo(() => toRows(entries, { relations, tags, cleanup }), [entries, relations, tags, cleanup]);

  const relationCounts = useMemo(() => {
    const counts: Record<RelationFilter, number> = { all: rows.length, mutual: 0, not_following_back: 0, not_followed_back: 0 };
    for (const row of rows) {
      if (row.followsYou && row.youFollow) counts.mutual += 1;
      else if (row.youFollow) counts.not_following_back += 1;
      else if (row.followsYou) counts.not_followed_back += 1;
    }
    return counts;
  }, [rows]);

  const visible = useMemo(() => {
    const filtered = rows.filter(
      (row) =>
        matchesQuery(row.username, query) &&
        matchesRelation(row, relation) &&
        matchesProtection(row, protection) &&
        matchesCleanup(row, cleanupFilter),
    );
    return sortEntries(filtered, sort);
  }, [rows, query, relation, protection, cleanupFilter, sort]);

  const paged = paginate(visible, page, pageSize);
  const selectedRows = useMemo(() => rows.filter((row) => selected.has(row.username)), [rows, selected]);
  const pageSelected = paged.slice.filter((row) => selected.has(row.username)).length;
  const allOnPage = paged.slice.length > 0 && pageSelected === paged.slice.length;
  const filtersActive = query !== '' || relation !== 'all' || protection !== 'all' || cleanupFilter !== 'all';

  /** Setiap perubahan filter kembali ke halaman pertama. */
  const withReset =
    <T,>(setter: (value: T) => void) =>
    (value: T) => {
      setter(value);
      setPage(1);
    };

  const resetFilters = () => {
    setQuery('');
    setRelation('all');
    setProtection('all');
    setCleanupFilter('all');
    setPage(1);
  };

  const toggleOne = (username: string, checked: boolean) => {
    const next = new Set(selected);
    if (checked) next.add(username);
    else next.delete(username);
    setSelected(next);
  };

  const togglePage = (checked: boolean) => {
    const next = new Set(selected);
    for (const row of paged.slice) {
      if (checked) next.add(row.username);
      else next.delete(row.username);
    }
    setSelected(next);
  };

  const exportRows = (target: readonly AccountRow[], name: string) => (format: ExportFormat) => {
    toast(f(t.common.exported, { name: exportAccountRows(target, name, format) }));
  };

  const bulkFavorite = async () => {
    const usernames = selectedRows.map((row) => row.username);
    const value = !selectedRows.every((row) => row.favorite);
    await store.setFavorite(usernames, value);
    if (value) toast(p(t.lists.toastFavorite, usernames.length));
  };

  const bulkWhitelist = async () => {
    const usernames = selectedRows.map((row) => row.username);
    const value = !selectedRows.every((row) => row.whitelist);
    await store.setWhitelist(usernames, value);
    if (value) toast(p(t.lists.toastWhitelist, usernames.length));
  };

  const bulkQueue = async () => {
    const outcome = await store.addToQueue(selectedRows.map((row) => row.username));
    if (outcome.added === 0) {
      toast(t.lists.toastQueueNone);
      return;
    }
    const message = p(t.lists.toastQueued, outcome.added);
    toast(outcome.skipped > 0 ? `${message} ${p(t.lists.toastQueueSkipped, outcome.skipped)}` : message);
    setSelected(new Set());
  };

  if (entries.length === 0) {
    return <EmptyState icon={<Users size={24} />} title={t.lists.emptyTitle} body={emptyBody} />;
  }

  const relationLabels: Record<RelationFilter, string> = {
    all: t.common.all,
    mutual: t.relation.mutual,
    not_following_back: t.relation.notFollowingBack,
    not_followed_back: t.relation.notFollowedBack,
  };

  return (
    <div>
      {relationOptions && relationOptions.length > 0 ? (
        <Segmented
          label={t.lists.filterRelation}
          value={relation}
          onChange={withReset(setRelation)}
          options={relationOptions.map((option) => ({
            value: option,
            label: relationLabels[option],
            count: num(relationCounts[option]),
          }))}
          className="mb-3"
        />
      ) : null}

      <div className="grid gap-2 sm:grid-cols-3 xl:grid-cols-[minmax(0,1fr)_auto_auto_auto]">
        <div className="min-w-0 sm:col-span-3 xl:col-span-1">
          <SearchInput
            value={query}
            onChange={withReset(setQuery)}
            label={t.lists.searchLabel}
            placeholder={t.lists.searchPlaceholder}
            clearLabel={t.common.clearSearch}
          />
        </div>
        <Select
          label={t.lists.filterProtection}
          hideLabel
          value={protection}
          onChange={withReset(setProtection)}
          options={[
            { value: 'all', label: t.lists.protectionAll },
            { value: 'favorite', label: t.lists.protectionFavorite },
            { value: 'whitelist', label: t.lists.protectionWhitelist },
            { value: 'none', label: t.lists.protectionNone },
          ]}
        />
        <Select
          label={t.lists.filterCleanup}
          hideLabel
          value={cleanupFilter}
          onChange={withReset(setCleanupFilter)}
          options={[
            { value: 'all', label: t.lists.cleanupAll },
            { value: 'none', label: t.lists.cleanupNone },
            { value: 'queued', label: t.status.queued },
            { value: 'reviewed', label: t.status.reviewed },
            { value: 'unfollowed', label: t.status.unfollowed },
          ]}
        />
        <Select
          label={t.lists.sortLabel}
          hideLabel
          value={sort}
          onChange={withReset(setSort)}
          options={[
            { value: 'date_desc', label: t.lists.sortDateDesc },
            { value: 'date_asc', label: t.lists.sortDateAsc },
            { value: 'username_asc', label: t.lists.sortUsernameAsc },
            { value: 'username_desc', label: t.lists.sortUsernameDesc },
          ]}
        />
      </div>

      <div className="mt-4 overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line px-3 py-2 md:px-4">
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
            <label className="-ml-2 flex h-10 cursor-pointer items-center gap-2 rounded-lg px-2 text-small font-medium text-body">
              <Checkbox
                checked={allOnPage}
                indeterminate={pageSelected > 0 && !allOnPage}
                disabled={paged.slice.length === 0}
                onChange={(event) => togglePage(event.target.checked)}
              />
              {t.lists.selectPage}
            </label>
            <p className="tabular text-small text-muted" aria-live="polite">
              {filtersActive
                ? f(t.lists.resultFiltered, { count: num(visible.length), total: num(rows.length) })
                : p(t.lists.resultCount, rows.length)}
            </p>
            {allOnPage && visible.length > paged.slice.length && selectedRows.length < visible.length ? (
              <button
                type="button"
                onClick={() => setSelected(new Set(visible.map((row) => row.username)))}
                className="rounded-md px-1 text-small font-semibold text-ink underline underline-offset-2"
              >
                {f(t.lists.selectAllResults, { count: num(visible.length) })}
              </button>
            ) : null}
          </div>
          <ExportButtons
            label={t.lists.exportList}
            disabled={visible.length === 0}
            onExport={exportRows(visible, exportName)}
          />
        </div>

        {visible.length === 0 ? (
          <div className="p-4">
            <EmptyState
              compact
              dashed
              level="h3"
              icon={<SearchX size={22} />}
              title={t.lists.noResultsTitle}
              body={t.lists.noResultsBody}
            >
              <Button onClick={resetFilters}>{t.lists.resetFilters}</Button>
            </EmptyState>
          </div>
        ) : (
          <ul aria-label={t.lists.listLabel} className="divide-y divide-line">
            {paged.slice.map((row) => {
              const isSelected = selected.has(row.username);
              return (
                <li
                  key={row.username}
                  className={cx(
                    'flex items-center gap-2 px-3 py-2 transition-colors duration-150 ease-soft md:gap-3 md:px-4',
                    isSelected ? 'bg-neon-soft' : 'hover:bg-soft',
                  )}
                >
                  <label className="-ml-2 flex h-10 w-10 flex-none cursor-pointer items-center justify-center">
                    <Checkbox
                      checked={isSelected}
                      aria-label={f(t.common.selectAccount, { username: row.username })}
                      onChange={(event) => toggleOne(row.username, event.target.checked)}
                    />
                  </label>
                  <span className="hidden sm:inline-flex">
                    <Avatar initial={initialOf(row.username)} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-ink">@{row.username}</p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="text-small text-muted">
                        {row.timestamp === null ? t.common.noDate : `${dateLabel} ${date(row.timestamp)}`}
                      </span>
                      <RelationBadge followsYou={row.followsYou} youFollow={row.youFollow} />
                      {row.cleanup ? <CleanupBadge status={row.cleanup} /> : null}
                    </div>
                  </div>
                  <div className="flex flex-none items-center">
                    <ProtectButtons row={row} />
                    <ProfileLink username={row.username} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        <div className="border-t border-line px-3 pb-3 md:px-4">
          <Pagination
            total={visible.length}
            page={paged.page}
            pageSize={pageSize}
            onPage={setPage}
            onPageSize={(size) => {
              setPageSize(size);
              setPage(1);
            }}
          />
        </div>
      </div>

      {selectedRows.length > 0 ? (
        <div
          role="region"
          aria-label={t.lists.bulkLabel}
          className="sticky bottom-3 z-20 mt-3 flex animate-toast-in flex-wrap items-center gap-2 rounded-2xl border border-ink bg-ink px-3 py-2 text-white shadow-pop"
        >
          <p className="tabular mr-auto px-1 text-small font-semibold text-neon" aria-live="polite">
            {f(t.common.selectedCount, { count: num(selectedRows.length) })}
          </p>
          <BulkButton onClick={() => void bulkFavorite()} icon={<Star size={15} aria-hidden="true" />}>
            {t.lists.bulkFavorite}
          </BulkButton>
          <BulkButton onClick={() => void bulkWhitelist()} icon={<Shield size={15} aria-hidden="true" />}>
            {t.lists.bulkWhitelist}
          </BulkButton>
          <BulkButton onClick={() => void bulkQueue()} icon={<ListPlus size={15} aria-hidden="true" />} primary>
            {t.lists.bulkQueue}
          </BulkButton>
          <BulkButton
            onClick={() => exportRows(selectedRows, `${exportName}-selection`)('csv')}
            label={`${t.lists.exportSelection}: CSV`}
          >
            CSV
          </BulkButton>
          <BulkButton
            onClick={() => exportRows(selectedRows, `${exportName}-selection`)('json')}
            label={`${t.lists.exportSelection}: JSON`}
          >
            JSON
          </BulkButton>
          <BulkButton
            onClick={() => setSelected(new Set())}
            label={t.common.clearSelection}
            icon={<X size={16} aria-hidden="true" />}
          />
        </div>
      ) : null}
    </div>
  );
}

interface BulkButtonProps {
  onClick: () => void;
  icon?: ReactNode;
  label?: string;
  primary?: boolean;
  children?: ReactNode;
}

/** Tombol pada batang aksi massal (permukaan hitam). */
function BulkButton({ onClick, icon, label, primary, children }: BulkButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={cx(
        'inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border text-small font-semibold whitespace-nowrap transition-colors duration-150 ease-soft md:h-9',
        children ? 'px-3' : 'w-10 md:w-9',
        primary
          ? 'border-neon bg-neon text-ink hover:bg-ink hover:text-neon'
          : 'border-coal-line text-white hover:bg-coal',
      )}
    >
      {icon}
      {children}
    </button>
  );
}
