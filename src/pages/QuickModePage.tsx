import {
  ArrowLeft,
  BadgeCheck,
  ExternalLink,
  ListChecks,
  Shield,
  ShieldCheck,
  SkipForward,
  TriangleAlert,
  Undo2,
  Upload,
  UserMinus,
  Zap,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CleanupBadge, RelationBadge } from '../components/AccountRowParts';
import { LinkButton, NoData, PageHeader } from '../components/PageParts';
import { Avatar } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { buttonClass } from '../components/ui/button-class';
import { Card } from '../components/ui/Card';
import { EmptyState, Note, ProgressBar } from '../components/ui/Feedback';
import { Checkbox } from '../components/ui/Field';
import { useToast } from '../components/ui/Toast';
import { useI18n } from '../i18n';
import { openProfileTab, pendingQueue, quickCandidates, sessionOrder } from '../lib/quick';
import { initialOf, profileUrl } from '../lib/username';
import { useAppStore } from '../store/AppStore';
import type { FeedList } from '../types';

/**
 * Jeda singkat setelah "Sudah di-unfollow": tombol yang sama langsung berlaku
 * untuk akun berikutnya, jadi klik ganda tidak boleh ikut menandainya.
 */
const MARK_COOLDOWN_MS = 400;
const pause = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

/** Tindakan pada sesi ini, disimpan agar yang terakhir bisa diurungkan. */
type SessionAction =
  | { kind: 'unfollowed'; username: string }
  | { kind: 'kept'; username: string; feed: FeedList | null; feedDone: boolean }
  | { kind: 'skipped'; username: string };

/**
 * Mode Unfollow Cepat: antrean terpandu satu akun per layar.
 *
 * Aplikasi hanya membuka profil dan mencatat; tombol Unfollow selalu diketuk
 * pengguna sendiri di Instagram. "Sudah di-unfollow" baru aktif setelah profil
 * akun itu dibuka, dan selalu berupa satu tekanan eksplisit per akun.
 */
export function QuickModePage() {
  const { t, f, p, num, date } = useI18n();
  const store = useAppStore();
  const toast = useToast();
  const { latest, relations, tags, cleanup } = store;

  const [started, setStarted] = useState(false);
  const [skipped, setSkipped] = useState<readonly string[]>([]);
  const [front, setFront] = useState<string | null>(null);
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  const [log, setLog] = useState<readonly SessionAction[]>([]);
  const [autoOpen, setAutoOpen] = useState(true);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const focusRef = useRef<HTMLHeadingElement>(null);

  const queue = useMemo(() => pendingQueue(cleanup), [cleanup]);
  const candidates = useMemo(() => quickCandidates(relations, tags, cleanup), [relations, tags, cleanup]);
  const order = useMemo(() => sessionOrder(queue, skipped, front), [queue, skipped, front]);
  const current = order[0] ?? null;
  const next = order[1] ?? null;

  // Setiap berganti akun, fokus pindah ke namanya agar pembaca layar mengumumkannya.
  useEffect(() => {
    if (started) focusRef.current?.focus({ preventScroll: true });
  }, [started, current]);

  const begin = () => {
    setStarted(true);
    window.scrollTo(0, 0);
  };

  if (!latest && cleanup.size === 0) {
    return (
      <>
        <PageHeader title={t.quick.title} subtitle={t.quick.subtitle} />
        <NoData />
      </>
    );
  }

  /** Menjalankan satu tindakan; klik berikutnya diabaikan sampai yang ini selesai. */
  const run = (task: () => Promise<void>) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    void task()
      .catch(() => toast(t.common.error))
      .finally(() => {
        busyRef.current = false;
        setBusy(false);
      });
  };

  const markOpened = (username: string) => setOpened((set) => new Set(set).add(username));

  /**
   * Dipanggil sinkron dari klik: bila profil akun ini tadi dibuka, profil akun
   * berikutnya ikut dibuka selagi masih di dalam gestur pengguna.
   */
  const openNextFrom = (username: string) => {
    if (!autoOpen || !next || !opened.has(username)) return;
    openProfileTab(next);
    markOpened(next);
  };

  const startAll = () =>
    run(async () => {
      const outcome = await store.addToQueue(candidates);
      if (outcome.added === 0 && queue.length === 0) {
        toast(t.quick.toastNothing);
        return;
      }
      if (outcome.added > 0) toast(p(t.cleanup.toastQueued, outcome.added));
      begin();
    });

  const markUnfollowed = () => {
    if (!current || !opened.has(current) || busyRef.current) return;
    const username = current;
    openNextFrom(username);
    run(async () => {
      await store.markUnfollowed([username]);
      setFront(null);
      setLog((entries) => [...entries, { kind: 'unfollowed', username }]);
      toast(f(t.cleanup.toastUnfollowed, { username }));
      await pause(MARK_COOLDOWN_MS);
    });
  };

  const keep = () => {
    if (!current || busyRef.current) return;
    const username = current;
    const tag = tags.get(username);
    openNextFrom(username);
    run(async () => {
      await store.keepAccounts([username]);
      setFront(null);
      setLog((entries) => [
        ...entries,
        { kind: 'kept', username, feed: tag?.feed ?? null, feedDone: (tag?.feedDoneAt ?? null) !== null },
      ]);
      toast(f(t.cleanup.toastKept, { username }));
    });
  };

  const skip = () => {
    if (!current || busyRef.current) return;
    const username = current;
    openNextFrom(username);
    const nextSkipped = [...skipped.filter((name) => name !== username), username];
    // Semua sisa akun sudah dilewati → mulai putaran baru dari urutan antrean.
    const everyoneSkipped = queue.every((item) => nextSkipped.includes(item.username));
    setSkipped(everyoneSkipped ? [] : nextSkipped);
    setFront(null);
    setLog((entries) => [...entries, { kind: 'skipped', username }]);
    toast(everyoneSkipped && queue.length > 1 ? t.quick.toastSecondRound : f(t.quick.toastSkipped, { username }));
  };

  const undo = () => {
    const last = log[log.length - 1];
    if (!last) return;
    run(async () => {
      if (last.kind === 'unfollowed') {
        await store.undoCleanup([last.username]);
      } else if (last.kind === 'kept') {
        await store.setFeed([last.username], last.feed);
        if (last.feedDone) await store.setFeedDone([last.username], true);
        await store.addToQueue([last.username]);
      } else {
        setSkipped((names) => names.filter((name) => name !== last.username));
      }
      setLog((entries) => entries.slice(0, -1));
      setFront(last.username);
      toast(f(t.quick.toastUndone, { username: last.username }));
    });
  };

  const unfollowedCount = log.filter((entry) => entry.kind === 'unfollowed').length;
  const keptCount = log.filter((entry) => entry.kind === 'kept').length;
  const doneCount = unfollowedCount + keptCount;
  const total = doneCount + queue.length;

  const header = (
    <PageHeader
      title={t.quick.title}
      subtitle={started ? undefined : t.quick.subtitle}
      actions={
        <>
          {started && current ? (
            <Button variant="ghost" onClick={() => setStarted(false)}>
              {t.quick.end}
            </Button>
          ) : null}
          <LinkButton to="/cleanup" icon={<ArrowLeft size={16} aria-hidden="true" />}>
            {t.quick.backToCleanup}
          </LinkButton>
        </>
      }
    />
  );

  if (!started) {
    const steps = [t.quick.step1, t.quick.step2, t.quick.step3];
    return (
      <>
        {header}
        <Card aria-labelledby="quick-intro-title">
          <h2 id="quick-intro-title" className="text-lg font-semibold text-ink">
            {t.quick.introTitle}
          </h2>
          <ol className="mt-3 space-y-2.5">
            {steps.map((step, index) => (
              <li key={step} className="flex items-start gap-3 text-sm text-body">
                <span
                  aria-hidden="true"
                  className="tabular flex h-6 w-6 flex-none items-center justify-center rounded-full bg-ink text-xs font-bold text-neon"
                >
                  {index + 1}
                </span>
                <span className="min-w-0 flex-1">{step}</span>
              </li>
            ))}
          </ol>

          <dl className="mt-5 grid gap-2 sm:grid-cols-2">
            <div className="rounded-xl border border-line bg-soft px-4 py-3">
              <dt className="text-small text-muted">{t.quick.queueLabel}</dt>
              <dd className="tabular text-2xl font-bold text-ink">{num(queue.length)}</dd>
            </div>
            <div className="rounded-xl border border-line bg-soft px-4 py-3">
              <dt className="text-small text-muted">{t.quick.candidatesLabel}</dt>
              <dd className="tabular text-2xl font-bold text-ink">{num(candidates.length)}</dd>
              <dd className="text-xs leading-4 text-muted">{t.quick.candidatesHint}</dd>
            </div>
          </dl>

          {candidates.length === 0 && queue.length === 0 ? (
            <div className="mt-5">
              <EmptyState
                icon={<ListChecks size={24} />}
                title={t.quick.nothingTitle}
                body={t.quick.nothingBody}
                level="h3"
                dashed
                compact
              />
            </div>
          ) : (
            <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              {candidates.length > 0 ? (
                <Button variant="primary" loading={busy} icon={<Zap size={16} aria-hidden="true" />} onClick={startAll}>
                  {p(t.quick.startAll, candidates.length)}
                </Button>
              ) : null}
              {queue.length > 0 ? (
                <Button
                  variant={candidates.length > 0 ? 'secondary' : 'primary'}
                  disabled={busy}
                  onClick={begin}
                >
                  {p(t.quick.startQueue, queue.length)}
                </Button>
              ) : null}
            </div>
          )}
        </Card>

        <div className="mt-4 space-y-3">
          <Note tone="neon" icon={<UserMinus size={18} />}>
            {t.quick.noConfirmNote}
          </Note>
          <Note tone="pink" icon={<TriangleAlert size={18} />}>
            {t.quick.paceNote}
          </Note>
          <Note icon={<ShieldCheck size={18} />}>{t.common.manualNote}</Note>
        </div>
      </>
    );
  }

  if (!current) {
    return (
      <>
        {header}
        <Card className="text-center" aria-labelledby="quick-done-title">
          <span
            aria-hidden="true"
            className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-ink text-neon"
          >
            <BadgeCheck size={24} />
          </span>
          <h2 id="quick-done-title" ref={focusRef} tabIndex={-1} className="mt-3 text-lg font-semibold text-ink">
            {t.quick.doneTitle}
          </h2>
          <p className="tabular mx-auto mt-1 max-w-md text-sm text-muted">
            {f(t.quick.doneBody, { unfollowed: num(unfollowedCount), kept: num(keptCount) })}
          </p>
          <div className="mt-5 flex flex-col items-stretch justify-center gap-2 sm:flex-row sm:items-center">
            <LinkButton to="/cleanup" variant="primary">
              {t.quick.viewCleanup}
            </LinkButton>
            <LinkButton to="/import" icon={<Upload size={16} aria-hidden="true" />}>
              {t.common.importData}
            </LinkButton>
            {log.length > 0 ? (
              <Button variant="ghost" disabled={busy} icon={<Undo2 size={16} aria-hidden="true" />} onClick={undo}>
                {t.quick.undo}
              </Button>
            ) : null}
          </div>
        </Card>
      </>
    );
  }

  const isOpened = opened.has(current);
  const item = cleanup.get(current);
  const followedAt = relations.followingMap.get(current)?.timestamp ?? null;

  return (
    <>
      {header}

      <Card aria-labelledby="quick-progress-title">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <div className="min-w-0">
            <h2 id="quick-progress-title" className="text-lg font-semibold text-ink">
              {t.quick.progressTitle}
            </h2>
            <p className="tabular text-small text-muted" aria-live="polite">
              {f(t.quick.progress, { done: num(doneCount), left: num(queue.length) })}
            </p>
          </div>
          <label className="flex min-h-10 cursor-pointer items-center gap-2 text-small text-body">
            <Checkbox checked={autoOpen} onChange={(event) => setAutoOpen(event.target.checked)} />
            {t.quick.autoOpen}
          </label>
        </div>
        <div className="mt-3">
          <ProgressBar value={total === 0 ? 0 : doneCount / total} label={t.quick.progressTitle} />
        </div>
      </Card>

      <Card className="mt-4" aria-label={t.quick.currentLabel}>
        <div className="flex items-center gap-4">
          <Avatar initial={initialOf(current)} size="lg" />
          <div className="min-w-0 flex-1">
            <h2 ref={focusRef} tabIndex={-1} className="text-xl leading-6 font-bold break-all text-ink">
              @{current}
            </h2>
            <p className="text-small text-muted">
              {followedAt === null ? t.common.noDate : f(t.cleanup.followedSince, { date: date(followedAt) })}
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1">
              <RelationBadge
                followsYou={relations.followerSet.has(current)}
                youFollow={relations.followingSet.has(current)}
              />
              {item ? <CleanupBadge status={item.status} /> : null}
            </div>
          </div>
        </div>

        <div className="mt-5 grid gap-2 sm:grid-cols-2">
          <a
            href={profileUrl(current)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => markOpened(current)}
            onAuxClick={() => markOpened(current)}
            className={buttonClass(isOpened ? 'secondary' : 'primary', 'md', 'w-full')}
          >
            <ExternalLink size={16} aria-hidden="true" />
            {isOpened ? t.quick.openAgain : t.common.openInstagramProfile}
            <span className="sr-only">
              : @{current} ({t.common.newTab})
            </span>
          </a>
          <Button
            variant={isOpened ? 'primary' : 'secondary'}
            className="w-full"
            disabled={!isOpened || busy}
            aria-describedby="quick-mark-hint"
            icon={<UserMinus size={16} aria-hidden="true" />}
            onClick={markUnfollowed}
          >
            {t.quick.markUnfollowed}
            <span className="sr-only">: @{current}</span>
          </Button>
        </div>
        <p id="quick-mark-hint" className="mt-2 text-small text-muted">
          {isOpened ? t.quick.markHintOpened : t.quick.markHint}
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
          <Button
            size="sm"
            disabled={busy}
            aria-label={`${t.quick.skip}: @${current}`}
            icon={<SkipForward size={15} aria-hidden="true" />}
            onClick={skip}
          >
            {t.quick.skip}
          </Button>
          <Button
            size="sm"
            disabled={busy}
            aria-label={`${t.quick.keep}: @${current}`}
            icon={<Shield size={15} aria-hidden="true" />}
            onClick={keep}
          >
            {t.quick.keep}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="sm:ml-auto"
            disabled={busy || log.length === 0}
            icon={<Undo2 size={15} aria-hidden="true" />}
            onClick={undo}
          >
            {t.quick.undo}
          </Button>
        </div>

        <p className="mt-3 truncate text-small text-muted">
          {next ? f(t.quick.upNext, { username: next }) : t.quick.lastOne}
        </p>
      </Card>

      <div className="mt-4">
        <Note tone="pink" icon={<TriangleAlert size={18} />}>
          {t.quick.paceNote}
        </Note>
      </div>
    </>
  );
}
