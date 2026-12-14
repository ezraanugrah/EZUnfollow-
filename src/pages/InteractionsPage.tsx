import { Heart, Info, ListPlus, MessageCircle, Upload } from 'lucide-react';
import { type ReactNode, useMemo, useState } from 'react';
import { AccountItem, CleanupBadge, ListCard } from '../components/AccountRowParts';
import { LinkButton, PageHeader } from '../components/PageParts';
import { Avatar, Badge } from '../components/ui/Badge';
import { Button, ProfileLink } from '../components/ui/Button';
import { Card, CardHeader } from '../components/ui/Card';
import { DataUnavailable, Note } from '../components/ui/Feedback';
import { paginate } from '../components/ui/paginate';
import { Pagination } from '../components/ui/Pagination';
import { Segmented } from '../components/ui/Segmented';
import { useToast } from '../components/ui/Toast';
import { useI18n } from '../i18n';
import { isProtected } from '../lib/analysis';
import {
  type InteractionSummary,
  interactionRange,
  lowInteractionAccounts,
  type Period,
  PERIODS,
  summarizeInteractions,
  topAccounts,
} from '../lib/interactions';
import { initialOf } from '../lib/username';
import { useAppStore } from '../store/AppStore';
import type { InteractionEvent } from '../types';

const TOP_LIMIT = 10;
const PAGE_SIZE = 25;
const NO_EVENTS: InteractionEvent[] = [];

type PeriodKey = `${Period}`;

interface TopListProps {
  title: string;
  icon: ReactNode;
  rows: InteractionSummary[];
  metric: 'likes' | 'comments';
  /** Templat jumlah, mis. "{count} like". */
  countLabel: string;
  available: boolean;
  unavailableBody: string;
}

function TopList({ title, icon, rows, metric, countLabel, available, unavailableBody }: TopListProps) {
  const { t, f, p, date } = useI18n();
  const { latest, relations } = useAppStore();
  const max = rows[0]?.[metric] ?? 1;

  return (
    <Card className="min-w-0">
      <CardHeader title={title} />
      {!available ? (
        <DataUnavailable body={unavailableBody} />
      ) : rows.length === 0 ? (
        <p className="text-small text-muted">{t.interactions.noneInPeriod}</p>
      ) : (
        <ol className="space-y-3">
          {rows.map((row, index) => (
            <li key={row.username} className="flex items-center gap-3">
              <span className="tabular w-5 flex-none text-right text-small font-semibold text-muted">{index + 1}</span>
              <Avatar size="sm" initial={initialOf(row.username)} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                  <p className="min-w-0 truncate font-semibold text-ink">@{row.username}</p>
                  <p className="tabular flex flex-none items-center gap-1 text-small font-semibold text-ink">
                    {icon}
                    {p(countLabel, row[metric])}
                  </p>
                </div>
                <div aria-hidden="true" className="mt-1 h-1.5 rounded-full bg-line">
                  <div className="h-full rounded-full bg-ink" style={{ width: `${Math.max(4, (row[metric] / max) * 100)}%` }} />
                </div>
                <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs leading-4 text-muted">
                  {row.last !== null ? f(t.interactions.lastOn, { date: date(row.last) }) : null}
                  {latest && !relations.followingSet.has(row.username) ? (
                    <Badge tone="outline">{t.interactions.notFollowing}</Badge>
                  ) : null}
                </p>
              </div>
              <ProfileLink username={row.username} />
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

export function InteractionsPage() {
  const { t, f, p, num, date } = useI18n();
  const store = useAppStore();
  const toast = useToast();
  const { interactions: data, latest, relations, cleanup, tags } = store;

  const [period, setPeriod] = useState<Period>(90);
  const [page, setPage] = useState(1);

  const events = data?.events ?? NO_EVENTS;
  const asOf = data?.asOf ?? 0;
  const summaries = useMemo(() => summarizeInteractions(events, period, asOf), [events, period, asOf]);
  const range = useMemo(() => interactionRange(events), [events]);
  const low = useMemo(
    () => (latest ? lowInteractionAccounts(relations.following, summaries) : null),
    [latest, relations, summaries],
  );

  if (!data || (!data.hasLikes && !data.hasComments)) {
    return (
      <>
        <PageHeader title={t.interactions.title} subtitle={t.interactions.subtitle} />
        <DataUnavailable body={t.interactions.unavailableBody}>
          <LinkButton to="/import" variant="primary" icon={<Upload size={16} aria-hidden="true" />}>
            {t.common.importData}
          </LinkButton>
        </DataUnavailable>
      </>
    );
  }

  const topLiked = topAccounts(summaries, 'likes').slice(0, TOP_LIMIT);
  const topCommented = topAccounts(summaries, 'comments').slice(0, TOP_LIMIT);
  const lowPage = paginate(low ?? [], page, PAGE_SIZE);

  const addToQueue = async (username: string) => {
    const outcome = await store.addToQueue([username]);
    toast(outcome.added > 0 ? p(t.lists.toastQueued, outcome.added) : t.lists.toastQueueNone);
  };

  return (
    <>
      <PageHeader title={t.interactions.title} subtitle={t.interactions.subtitle} />

      <Segmented
        label={t.interactions.periodLabel}
        value={`${period}` as PeriodKey}
        onChange={(value) => {
          setPeriod(value === 'all' ? 'all' : (Number(value) as Period));
          setPage(1);
        }}
        options={PERIODS.map((option) => ({
          value: `${option}` as PeriodKey,
          label: option === 'all' ? t.interactions.periodAll : f(t.interactions.periodDays, { count: option }),
        }))}
        className="mb-4"
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="min-w-0">
          <CardHeader title={t.interactions.rangeTitle} />
          <p className="text-h3 font-semibold text-ink">
            {range.from !== null && range.to !== null
              ? f(t.interactions.rangeBody, { from: date(range.from), to: date(range.to) })
              : t.interactions.rangeNoDates}
          </p>
          <ul className="mt-3 flex flex-wrap gap-2">
            <li>
              {data.hasLikes ? (
                <Badge tone="dark" icon={<Heart size={12} aria-hidden="true" />}>
                  {p(t.interactions.totalLikes, range.likes)}
                </Badge>
              ) : (
                <Badge tone="outline" icon={<Heart size={12} aria-hidden="true" />}>
                  {t.common.dataUnavailable}
                </Badge>
              )}
            </li>
            <li>
              {data.hasComments ? (
                <Badge tone="dark" icon={<MessageCircle size={12} aria-hidden="true" />}>
                  {p(t.interactions.totalComments, range.comments)}
                </Badge>
              ) : (
                <Badge tone="outline" icon={<MessageCircle size={12} aria-hidden="true" />}>
                  {t.common.dataUnavailable}
                </Badge>
              )}
            </li>
          </ul>
          <p className="mt-3 text-small text-muted">{f(t.interactions.asOf, { date: date(data.asOf) })}</p>
          {range.undated > 0 ? (
            <p className="mt-1 text-small text-muted">{p(t.interactions.undated, range.undated)}</p>
          ) : null}
        </Card>

        <div className="min-w-0 lg:col-span-2">
          <Note tone="neon" icon={<Info size={18} />}>
            <p className="font-semibold">{t.interactions.limitTitle}</p>
            <p className="mt-0.5">{t.interactions.limitBody}</p>
          </Note>
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <TopList
          title={t.interactions.topLikedTitle}
          icon={<Heart size={13} aria-hidden="true" />}
          rows={topLiked}
          metric="likes"
          countLabel={t.interactions.totalLikes}
          available={data.hasLikes}
          unavailableBody={t.interactions.noLikesData}
        />
        <TopList
          title={t.interactions.topCommentedTitle}
          icon={<MessageCircle size={13} aria-hidden="true" />}
          rows={topCommented}
          metric="comments"
          countLabel={t.interactions.totalComments}
          available={data.hasComments}
          unavailableBody={t.interactions.noCommentsData}
        />
      </div>

      <section aria-labelledby="low-interaction-title" className="mt-6">
        <h2 id="low-interaction-title" className="text-lg font-semibold text-ink">
          {t.interactions.lowTitle}
        </h2>
        <p className="mt-0.5 mb-3 text-small text-muted">{t.interactions.lowBody}</p>
        {low === null ? (
          <DataUnavailable body={t.interactions.lowNeedSnapshot} />
        ) : low.length === 0 ? (
          <p className="text-small text-muted">{t.interactions.lowEmpty}</p>
        ) : (
          <>
            <ListCard label={t.interactions.lowTitle}>
              {lowPage.slice.map((row) => {
                const status = cleanup.get(row.username)?.status;
                return (
                  <AccountItem
                    key={row.username}
                    username={row.username}
                    actions={
                      <>
                        <ProfileLink username={row.username} />
                        {status || isProtected(tags.get(row.username)) ? null : (
                          <Button
                            size="sm"
                            icon={<ListPlus size={15} aria-hidden="true" />}
                            aria-label={`${t.interactions.addToQueue}: @${row.username}`}
                            onClick={() => void addToQueue(row.username)}
                          >
                            {t.interactions.addToQueue}
                          </Button>
                        )}
                      </>
                    }
                  >
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="tabular text-small text-muted">
                        {f(t.interactions.recorded, { count: num(row.total) })}
                        {row.followedAt !== null ? ` · ${t.lists.dateFollowing} ${date(row.followedAt)}` : ''}
                      </span>
                      {status ? <CleanupBadge status={status} /> : null}
                    </div>
                  </AccountItem>
                );
              })}
            </ListCard>
            <Pagination total={low.length} page={lowPage.page} pageSize={PAGE_SIZE} onPage={setPage} />
          </>
        )}
      </section>
    </>
  );
}
