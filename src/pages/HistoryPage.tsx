import {
  ClipboardList,
  History as HistoryIcon,
  Info,
  Trash2,
  UserCheck,
  UserMinus,
  UserPlus,
  UserX,
} from 'lucide-react';
import { type ReactNode, useMemo, useState } from 'react';
import { type ExportFormat, exportAccountRows } from '../components/export-accounts';
import { LineChart } from '../components/LineChart';
import { ExportButtons, NoData, PageHeader } from '../components/PageParts';
import { Badge } from '../components/ui/Badge';
import { Button, IconButton } from '../components/ui/Button';
import { Card, CardHeader } from '../components/ui/Card';
import { Note } from '../components/ui/Feedback';
import { Select } from '../components/ui/Field';
import { ConfirmDialog } from '../components/ui/Modal';
import { paginate } from '../components/ui/paginate';
import { Pagination } from '../components/ui/Pagination';
import { useToast } from '../components/ui/Toast';
import { useI18n } from '../i18n';
import { compareSnapshots } from '../lib/analysis';
import { useAppStore } from '../store/AppStore';
import { toRows } from '../store/selectors';
import type { AccountEntry, ActivityEntry } from '../types';

const ACTIVITY_PAGE_SIZE = 25;

interface DiffGroupProps {
  title: string;
  icon: ReactNode;
  entries: readonly AccountEntry[];
  exportName: string;
  onExport: (entries: readonly AccountEntry[], name: string, format: ExportFormat) => void;
}

function DiffGroup({ title, icon, entries, exportName, onExport }: DiffGroupProps) {
  const { t, num } = useI18n();
  const sorted = useMemo(
    () => entries.slice().sort((a, b) => a.username.localeCompare(b.username)),
    [entries],
  );
  return (
    <div className="min-w-0 rounded-xl border border-line bg-soft p-4">
      <div className="flex items-start justify-between gap-2">
        <h3 className="flex items-center gap-2 text-small font-semibold text-ink">
          <span aria-hidden="true" className="flex h-7 w-7 flex-none items-center justify-center rounded-lg bg-ink text-neon">
            {icon}
          </span>
          {title}
        </h3>
        <p className="tabular text-2xl leading-7 font-bold text-ink">{num(entries.length)}</p>
      </div>
      {sorted.length === 0 ? (
        <p className="mt-3 text-small text-muted">{t.history.none}</p>
      ) : (
        <>
          <ul aria-label={title} className="mt-3 flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">
            {sorted.map((entry) => (
              <li key={entry.username}>
                <Badge tone="soft">@{entry.username}</Badge>
              </li>
            ))}
          </ul>
          <div className="mt-3">
            <ExportButtons
              label={`${t.common.exportLabel} — ${title}`}
              showLabel={false}
              onExport={(format) => onExport(sorted, exportName, format)}
            />
          </div>
        </>
      )}
    </div>
  );
}

export function HistoryPage() {
  const { t, f, num, delta, dateTime } = useI18n();
  const store = useAppStore();
  const toast = useToast();
  const { snapshots, latest, previous, activity, relations, tags, cleanup } = store;

  const [fromId, setFromId] = useState<string | null>(null);
  const [toId, setToId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [clearing, setClearing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [activityPage, setActivityPage] = useState(1);

  // Pilihan yang sudah tidak ada (snapshot terhapus) kembali ke bawaan: sebelumnya → terbaru.
  const from = snapshots.find((snapshot) => snapshot.id === fromId) ?? previous;
  const to = snapshots.find((snapshot) => snapshot.id === toId) ?? latest;
  const diff = useMemo(() => (from && to && from.id !== to.id ? compareSnapshots(from, to) : null), [from, to]);

  if (snapshots.length === 0 && activity.length === 0) {
    return (
      <>
        <PageHeader title={t.history.title} subtitle={t.history.subtitle} />
        <NoData />
      </>
    );
  }

  const points = snapshots.map((snapshot) => ({
    at: snapshot.createdAt,
    followers: snapshot.stats.followers,
    following: snapshot.stats.following,
  }));
  const newestFirst = snapshots.slice().reverse();
  // Jumlah followers/following ikut ditampilkan agar dua impor di menit yang sama tetap bisa dibedakan.
  const snapshotOptions = newestFirst.map((snapshot) => ({
    value: snapshot.id,
    label: `${dateTime(snapshot.createdAt)} · ${num(snapshot.stats.followers)} / ${num(snapshot.stats.following)}`,
  }));
  const deletingSnapshot = snapshots.find((snapshot) => snapshot.id === deleting);
  const activityPaged = paginate(activity, activityPage, ACTIVITY_PAGE_SIZE);

  const exportEntries = (entries: readonly AccountEntry[], name: string, format: ExportFormat) => {
    toast(f(t.common.exported, { name: exportAccountRows(toRows(entries, { relations, tags, cleanup }), name, format) }));
  };

  const describe = (entry: ActivityEntry): string => {
    const templates = t.activity[entry.type];
    if (entry.username) return f(templates.one, { username: entry.username });
    if (entry.count !== undefined) return f(templates.many, { count: num(entry.count) });
    return templates.one;
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await store.deleteSnapshot(deleting);
      toast(t.history.toastDeleted);
    } catch {
      toast(t.common.error);
    } finally {
      setBusy(false);
      setDeleting(null);
    }
  };

  const confirmClear = async () => {
    setBusy(true);
    try {
      await store.clearHistory();
      toast(t.history.toastCleared);
    } catch {
      toast(t.common.error);
    } finally {
      setBusy(false);
      setClearing(false);
    }
  };

  return (
    <>
      <PageHeader title={t.history.title} subtitle={t.history.subtitle} />

      {snapshots.length > 0 ? (
        <Card tone="dark" className="min-w-0">
          <CardHeader tone="dark" title={t.history.growthTitle} description={t.dashboard.chartSubtitle} />
          <LineChart points={points} />
        </Card>
      ) : null}

      <Card className="mt-4 min-w-0" aria-labelledby="history-snapshots-title">
        <CardHeader id="history-snapshots-title" title={t.history.snapshotsTitle} />
        {snapshots.length === 0 ? (
          <p className="text-small text-muted">{t.history.emptyTitle}</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-line">
            <table className="tabular w-full min-w-[560px] text-left text-small">
              <thead className="bg-soft text-muted">
                <tr>
                  <th scope="col" className="px-3 py-2 font-medium">
                    {t.history.colDate}
                  </th>
                  <th scope="col" className="px-3 py-2 font-medium">
                    {t.history.colSource}
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    {t.history.colFollowers}
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    {t.history.colFollowing}
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    {t.history.colMutual}
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    {t.history.colActions}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {newestFirst.map((snapshot, index) => {
                  const older = newestFirst[index + 1];
                  return (
                    <tr key={snapshot.id}>
                      <th scope="row" className="px-3 py-2 font-medium text-ink">
                        <span className="flex flex-wrap items-center gap-2">
                          {dateTime(snapshot.createdAt)}
                          {index === 0 ? <Badge tone="neon">{t.history.latest}</Badge> : null}
                        </span>
                      </th>
                      <td className="px-3 py-2 text-body">
                        {snapshot.source === 'demo' ? t.history.sourceDemo : t.history.sourceImport}
                      </td>
                      <td className="px-3 py-2 text-right text-ink">
                        {num(snapshot.stats.followers)}
                        {older ? (
                          <span className="ml-1.5 text-xs text-muted">
                            {delta(snapshot.stats.followers - older.stats.followers)}
                          </span>
                        ) : null}
                      </td>
                      <td className="px-3 py-2 text-right text-ink">
                        {num(snapshot.stats.following)}
                        {older ? (
                          <span className="ml-1.5 text-xs text-muted">
                            {delta(snapshot.stats.following - older.stats.following)}
                          </span>
                        ) : null}
                      </td>
                      <td className="px-3 py-2 text-right text-ink">{num(snapshot.stats.mutual)}</td>
                      <td className="px-3 py-1 text-right">
                        <IconButton
                          label={f(t.history.deleteSnapshot, { date: dateTime(snapshot.createdAt) })}
                          onClick={() => setDeleting(snapshot.id)}
                        >
                          <Trash2 size={17} aria-hidden="true" />
                        </IconButton>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card className="mt-4 min-w-0" aria-labelledby="history-compare-title">
        <CardHeader id="history-compare-title" title={t.history.compareTitle} />
        {snapshots.length < 2 || !from || !to ? (
          <p className="text-small text-muted">{t.history.compareNeedTwo}</p>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <Select label={t.history.compareFrom} value={from.id} options={snapshotOptions} onChange={setFromId} />
              <Select label={t.history.compareTo} value={to.id} options={snapshotOptions} onChange={setToId} />
            </div>
            {diff ? (
              <>
                <div className="mt-4 grid gap-3 md:grid-cols-2">
                  <DiffGroup
                    title={t.history.newFollowers}
                    icon={<UserPlus size={15} />}
                    entries={diff.newFollowers}
                    exportName="new-followers"
                    onExport={exportEntries}
                  />
                  <DiffGroup
                    title={t.history.lostFollowers}
                    icon={<UserMinus size={15} />}
                    entries={diff.lostFollowers}
                    exportName="lost-followers"
                    onExport={exportEntries}
                  />
                  <DiffGroup
                    title={t.history.newFollowing}
                    icon={<UserCheck size={15} />}
                    entries={diff.newFollowing}
                    exportName="new-following"
                    onExport={exportEntries}
                  />
                  <DiffGroup
                    title={t.history.removedFollowing}
                    icon={<UserX size={15} />}
                    entries={diff.removedFollowing}
                    exportName="removed-following"
                    onExport={exportEntries}
                  />
                </div>
                <div className="mt-3">
                  <Note icon={<Info size={18} />}>{t.history.lostNote}</Note>
                </div>
              </>
            ) : (
              <p className="mt-3 text-small text-muted" role="status">
                {t.history.compareSame}
              </p>
            )}
          </>
        )}
      </Card>

      <Card className="mt-4 min-w-0" aria-labelledby="history-activity-title">
        <CardHeader id="history-activity-title" title={t.history.activityTitle} />
        {activity.length === 0 ? (
          <p className="text-small text-muted">{t.history.activityEmpty}</p>
        ) : (
          <>
            <ul className="divide-y divide-line">
              {activityPaged.slice.map((entry) => (
                <li key={entry.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-2">
                  <span className="flex min-w-0 items-center gap-2 text-sm text-body">
                    <ClipboardList size={15} aria-hidden="true" className="flex-none text-muted" />
                    <span className="min-w-0 break-words">{describe(entry)}</span>
                  </span>
                  <time dateTime={new Date(entry.at).toISOString()} className="tabular text-small text-muted">
                    {dateTime(entry.at)}
                  </time>
                </li>
              ))}
            </ul>
            <Pagination
              total={activity.length}
              page={activityPaged.page}
              pageSize={ACTIVITY_PAGE_SIZE}
              onPage={setActivityPage}
            />
          </>
        )}
      </Card>

      <Card className="mt-4" aria-labelledby="history-clear-title">
        <CardHeader id="history-clear-title" title={t.history.clearTitle} description={t.history.clearBody} />
        <Button
          variant="danger"
          icon={<HistoryIcon size={16} aria-hidden="true" />}
          disabled={snapshots.length <= 1 && activity.length === 0}
          onClick={() => setClearing(true)}
        >
          {t.history.clearAction}
        </Button>
      </Card>

      <ConfirmDialog
        open={deletingSnapshot !== undefined}
        title={t.history.confirmDeleteTitle}
        body={f(t.history.confirmDeleteBody, { date: dateTime(deletingSnapshot?.createdAt) })}
        confirmLabel={t.history.confirmDeleteAction}
        tone="danger"
        busy={busy}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleting(null)}
      />
      <ConfirmDialog
        open={clearing}
        title={t.history.confirmClearTitle}
        body={t.history.confirmClearBody}
        confirmLabel={t.history.clearAction}
        tone="danger"
        busy={busy}
        onConfirm={() => void confirmClear()}
        onCancel={() => setClearing(false)}
      />
    </>
  );
}
