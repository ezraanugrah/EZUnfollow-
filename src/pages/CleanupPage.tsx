import { BadgeCheck, Hourglass, ListChecks, ListPlus, Shield, Sparkles, TriangleAlert, Undo2, X, Zap } from 'lucide-react';
import { useMemo, useState } from 'react';
import { AccountItem, CleanupBadge, ListCard, ProtectButtons } from '../components/AccountRowParts';
import { LinkButton, NoData, PageHeader } from '../components/PageParts';
import { Badge, type BadgeTone } from '../components/ui/Badge';
import { Button, IconButton, ProfileLink } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState, Note, ProgressBar } from '../components/ui/Feedback';
import { Checkbox } from '../components/ui/Field';
import { ConfirmDialog } from '../components/ui/Modal';
import { paginate } from '../components/ui/paginate';
import { Pagination } from '../components/ui/Pagination';
import { Segmented } from '../components/ui/Segmented';
import { useToast } from '../components/ui/Toast';
import { useI18n } from '../i18n';
import type { RecommendationReason } from '../lib/analysis';
import { pendingQueue } from '../lib/quick';
import { useAppStore } from '../store/AppStore';
import { verifyUnfollow } from '../store/selectors';

type Tab = 'recommendations' | 'queue' | 'history';
const PAGE_SIZE = 25;
const TAB_PREFIX = 'cleanup';

const REASON_TONE: Record<RecommendationReason, BadgeTone> = {
  not_following_back: 'dark',
  feed_unfollow_list: 'cyan',
  no_recorded_interaction: 'outline',
};

export function CleanupPage() {
  const { t, f, p, num, date } = useI18n();
  const store = useAppStore();
  const toast = useToast();
  const { latest, relations, cleanup, recommendations } = store;

  const [tab, setTab] = useState<Tab>('recommendations');
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [pages, setPages] = useState<Record<Tab, number>>({ recommendations: 1, queue: 1, history: 1 });
  const [confirming, setConfirming] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const recs = useMemo(
    () =>
      recommendations
        .slice()
        .sort((a, b) => b.reasons.length - a.reasons.length || a.username.localeCompare(b.username)),
    [recommendations],
  );
  const queue = useMemo(() => pendingQueue(cleanup), [cleanup]);
  const history = useMemo(
    () =>
      Array.from(cleanup.values())
        .filter((item) => item.status === 'unfollowed')
        .sort((a, b) => (b.unfollowedAt ?? 0) - (a.unfollowedAt ?? 0) || a.username.localeCompare(b.username)),
    [cleanup],
  );

  if (!latest && cleanup.size === 0) {
    return (
      <>
        <PageHeader title={t.cleanup.title} subtitle={t.cleanup.subtitle} />
        <NoData />
      </>
    );
  }

  const reviewed = queue.filter((item) => item.status === 'reviewed').length;
  const processed = reviewed + history.length;
  const selectedRecs = recs.filter((rec) => selected.has(rec.username));
  const setPage = (target: Tab) => (page: number) => setPages((current) => ({ ...current, [target]: page }));

  const toggle = (username: string, checked: boolean) => {
    const next = new Set(selected);
    if (checked) next.add(username);
    else next.delete(username);
    setSelected(next);
  };

  const queueAccounts = async (usernames: string[]) => {
    const outcome = await store.addToQueue(usernames);
    if (outcome.added > 0) toast(p(t.cleanup.toastQueued, outcome.added));
    else toast(t.lists.toastQueueNone);
    setSelected(new Set());
  };

  const whitelistSelected = async () => {
    const usernames = selectedRecs.map((rec) => rec.username);
    await store.setWhitelist(usernames, true);
    toast(p(t.cleanup.toastWhitelisted, usernames.length));
    setSelected(new Set());
  };

  const confirmUnfollow = async () => {
    if (!confirming) return;
    setBusy(true);
    try {
      await store.markUnfollowed([confirming]);
      toast(f(t.cleanup.toastUnfollowed, { username: confirming }));
    } catch {
      toast(t.common.error);
    } finally {
      setBusy(false);
      setConfirming(null);
    }
  };

  const recPage = paginate(recs, pages.recommendations, PAGE_SIZE);
  const queuePage = paginate(queue, pages.queue, PAGE_SIZE);
  const historyPage = paginate(history, pages.history, PAGE_SIZE);

  return (
    <>
      <PageHeader
        title={t.cleanup.title}
        subtitle={t.cleanup.subtitle}
        actions={
          <LinkButton to="/cleanup/quick" variant="primary" icon={<Zap size={16} aria-hidden="true" />}>
            {t.quick.entry}
          </LinkButton>
        }
      />

      <Card aria-labelledby="cleanup-progress-title">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div className="min-w-0 flex-1 basis-64">
            <h2 id="cleanup-progress-title" className="text-lg font-semibold text-ink">
              {t.cleanup.progressTitle}
            </h2>
            <p className="tabular mt-0.5 mb-3 text-small text-muted">
              {cleanup.size === 0
                ? t.cleanup.progressEmpty
                : f(t.cleanup.progressBody, { done: num(processed), total: num(cleanup.size) })}
            </p>
            <ProgressBar value={cleanup.size === 0 ? 0 : processed / cleanup.size} label={t.cleanup.progressTitle} />
          </div>
          <dl className="grid grid-cols-3 gap-2 text-center">
            {[
              { label: t.cleanup.statQueued, value: queue.length - reviewed },
              { label: t.cleanup.statReviewed, value: reviewed },
              { label: t.cleanup.statUnfollowed, value: history.length },
            ].map((stat) => (
              <div key={stat.label} className="rounded-xl border border-line bg-soft px-3 py-2">
                <dd className="tabular text-lg font-bold text-ink">{num(stat.value)}</dd>
                <dt className="text-xs leading-4 text-muted">{stat.label}</dt>
              </div>
            ))}
          </dl>
        </div>
      </Card>

      <Segmented
        kind="tabs"
        idPrefix={TAB_PREFIX}
        label={t.cleanup.tabsLabel}
        value={tab}
        onChange={setTab}
        className="mt-5 mb-4"
        options={[
          { value: 'recommendations', label: t.cleanup.tabRecommendations, count: num(recs.length) },
          { value: 'queue', label: t.cleanup.tabQueue, count: num(queue.length) },
          { value: 'history', label: t.cleanup.tabHistory, count: num(history.length) },
        ]}
      />

      <div role="tabpanel" id={`${TAB_PREFIX}-panel-${tab}`} aria-labelledby={`${TAB_PREFIX}-tab-${tab}`}>
        {tab === 'recommendations' ? (
          <>
            <Note icon={<Sparkles size={18} />}>{t.cleanup.recommendationsIntro}</Note>
            {recs.length === 0 ? (
              <div className="mt-4">
                <EmptyState
                  icon={<ListChecks size={24} />}
                  title={t.cleanup.recommendationsEmptyTitle}
                  body={t.cleanup.recommendationsEmptyBody}
                />
              </div>
            ) : (
              <>
                <div className="mt-4 mb-3 flex flex-wrap items-center gap-2">
                  <Button size="sm" onClick={() => setSelected(new Set(recs.map((rec) => rec.username)))}>
                    {t.common.selectAll}
                  </Button>
                  <Button size="sm" variant="ghost" disabled={selectedRecs.length === 0} onClick={() => setSelected(new Set())}>
                    {t.common.clearSelection}
                  </Button>
                  <p className="tabular mr-auto px-1 text-small text-muted" aria-live="polite">
                    {f(t.common.selectedCount, { count: num(selectedRecs.length) })}
                  </p>
                  <Button
                    size="sm"
                    disabled={selectedRecs.length === 0}
                    icon={<Shield size={15} aria-hidden="true" />}
                    onClick={() => void whitelistSelected()}
                  >
                    {t.cleanup.whitelistSelected}
                  </Button>
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={selectedRecs.length === 0}
                    icon={<ListPlus size={15} aria-hidden="true" />}
                    onClick={() => void queueAccounts(selectedRecs.map((rec) => rec.username))}
                  >
                    {t.cleanup.addSelected}
                  </Button>
                </div>

                <ListCard label={t.cleanup.tabRecommendations}>
                  {recPage.slice.map((rec) => (
                    <AccountItem
                      key={rec.username}
                      username={rec.username}
                      selected={selected.has(rec.username)}
                      leading={
                        <label className="-ml-2 flex h-10 w-10 flex-none cursor-pointer items-center justify-center">
                          <Checkbox
                            checked={selected.has(rec.username)}
                            aria-label={f(t.common.selectAccount, { username: rec.username })}
                            onChange={(event) => toggle(rec.username, event.target.checked)}
                          />
                        </label>
                      }
                      actions={
                        <>
                          <ProtectButtons row={{ username: rec.username, favorite: false, whitelist: false }} />
                          <ProfileLink username={rec.username} />
                          <Button
                            size="sm"
                            variant="primary"
                            aria-label={`${t.cleanup.addToQueue}: @${rec.username}`}
                            onClick={() => void queueAccounts([rec.username])}
                          >
                            {t.cleanup.addToQueue}
                          </Button>
                        </>
                      }
                    >
                      <ul className="mt-1 flex flex-wrap gap-1">
                        {rec.reasons.map((reason) => (
                          <li key={reason}>
                            <Badge tone={REASON_TONE[reason]}>{t.cleanup.reasons[reason]}</Badge>
                          </li>
                        ))}
                      </ul>
                      <p className="mt-1 text-small text-muted">
                        {rec.followedAt === null
                          ? t.common.noDate
                          : f(t.cleanup.followedSince, { date: date(rec.followedAt) })}
                        {rec.interactions === null
                          ? ` · ${t.cleanup.interactionsUnavailable}`
                          : rec.interactions > 0
                            ? ` · ${p(t.cleanup.interactionsCount, rec.interactions)}`
                            : ''}
                      </p>
                    </AccountItem>
                  ))}
                </ListCard>
                <Pagination
                  total={recs.length}
                  page={recPage.page}
                  pageSize={PAGE_SIZE}
                  onPage={setPage('recommendations')}
                />
              </>
            )}
          </>
        ) : null}

        {tab === 'queue' ? (
          queue.length === 0 ? (
            <EmptyState icon={<ListChecks size={24} />} title={t.cleanup.queueEmptyTitle} body={t.cleanup.queueEmptyBody}>
              <Button variant="primary" onClick={() => setTab('recommendations')}>
                {t.cleanup.tabRecommendations}
              </Button>
            </EmptyState>
          ) : (
            <>
              <p className="mb-3 text-small text-muted">{t.cleanup.queueIntro}</p>
              <ListCard label={t.cleanup.tabQueue}>
                {queuePage.slice.map((item) => (
                  <AccountItem
                    key={item.username}
                    username={item.username}
                    trailing={
                      <IconButton
                        label={`${t.cleanup.removeFromQueue}: @${item.username}`}
                        onClick={() =>
                          void store
                            .removeFromQueue([item.username])
                            .then(() => toast(f(t.cleanup.toastRemoved, { username: item.username })))
                        }
                      >
                        <X size={17} aria-hidden="true" />
                      </IconButton>
                    }
                    actions={
                      <>
                        <ProfileLink username={item.username} mode="button" label={t.common.openInstagramProfile} />
                        {item.status === 'queued' ? (
                          <Button
                            size="sm"
                            aria-label={`${t.cleanup.markReviewed}: @${item.username}`}
                            onClick={() =>
                              void store
                                .markReviewed([item.username])
                                .then(() => toast(f(t.cleanup.toastReviewed, { username: item.username })))
                            }
                          >
                            {t.cleanup.markReviewed}
                          </Button>
                        ) : null}
                        <Button
                          size="sm"
                          variant="primary"
                          aria-label={`${t.cleanup.markUnfollowed}: @${item.username}`}
                          onClick={() => setConfirming(item.username)}
                        >
                          {t.cleanup.markUnfollowed}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={`${t.cleanup.keep}: @${item.username}`}
                          onClick={() =>
                            void store
                              .keepAccounts([item.username])
                              .then(() => toast(f(t.cleanup.toastKept, { username: item.username })))
                          }
                        >
                          {t.cleanup.keep}
                        </Button>
                      </>
                    }
                  >
                    <div className="mt-1 flex flex-wrap gap-1">
                      <CleanupBadge status={item.status} />
                      {latest && !relations.followingSet.has(item.username) ? (
                        <Badge tone="outline">{t.cleanup.noLongerFollowing}</Badge>
                      ) : null}
                    </div>
                  </AccountItem>
                ))}
              </ListCard>
              <Pagination total={queue.length} page={queuePage.page} pageSize={PAGE_SIZE} onPage={setPage('queue')} />
            </>
          )
        ) : null}

        {tab === 'history' ? (
          history.length === 0 ? (
            <EmptyState icon={<BadgeCheck size={24} />} title={t.cleanup.historyEmptyTitle} body={t.cleanup.historyEmptyBody} />
          ) : (
            <>
              <p className="mb-3 text-small text-muted">{t.cleanup.historyIntro}</p>
              <ListCard label={t.cleanup.tabHistory}>
                {historyPage.slice.map((item) => {
                  const verification = verifyUnfollow(item, latest, relations);
                  return (
                    <AccountItem
                      key={item.username}
                      username={item.username}
                      actions={
                        <>
                          <ProfileLink username={item.username} />
                          <Button
                            size="sm"
                            icon={<Undo2 size={15} aria-hidden="true" />}
                            aria-label={`${t.cleanup.undo}: @${item.username}`}
                            onClick={() =>
                              void store
                                .undoCleanup([item.username])
                                .then(() => toast(f(t.cleanup.toastUndone, { username: item.username })))
                            }
                          >
                            {t.cleanup.undo}
                          </Button>
                        </>
                      }
                    >
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="text-small text-muted">
                          {f(t.cleanup.markedOn, { date: date(item.unfollowedAt) })}
                        </span>
                        {verification === 'verified' ? (
                          <span title={t.cleanup.verifiedHint}>
                            <Badge tone="neon" icon={<BadgeCheck size={12} aria-hidden="true" />}>
                              {t.status.verified}
                            </Badge>
                          </span>
                        ) : verification === 'pending' ? (
                          <Badge tone="outline" icon={<Hourglass size={12} aria-hidden="true" />}>
                            {t.cleanup.pendingVerification}
                          </Badge>
                        ) : (
                          <Badge tone="pink" icon={<TriangleAlert size={12} aria-hidden="true" />}>
                            {t.cleanup.stillFollowing}
                          </Badge>
                        )}
                      </div>
                    </AccountItem>
                  );
                })}
              </ListCard>
              <Pagination total={history.length} page={historyPage.page} pageSize={PAGE_SIZE} onPage={setPage('history')} />
            </>
          )
        ) : null}
      </div>

      <ConfirmDialog
        open={confirming !== null}
        title={f(t.cleanup.confirmUnfollowTitle, { username: confirming ?? '' })}
        body={t.cleanup.confirmUnfollowBody}
        confirmLabel={t.cleanup.confirmUnfollowAction}
        busy={busy}
        onConfirm={() => void confirmUnfollow()}
        onCancel={() => setConfirming(null)}
      />
    </>
  );
}
