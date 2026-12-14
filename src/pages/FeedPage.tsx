import { BookOpen, Check, ListPlus, SlidersHorizontal, Star, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { AccountItem, CleanupBadge, ListCard, ProtectButtons } from '../components/AccountRowParts';
import { NoData, PageHeader } from '../components/PageParts';
import { Badge } from '../components/ui/Badge';
import { Button, IconButton, ProfileLink } from '../components/ui/Button';
import { Card, CardHeader } from '../components/ui/Card';
import { EmptyState } from '../components/ui/Feedback';
import { paginate } from '../components/ui/paginate';
import { Pagination } from '../components/ui/Pagination';
import { Segmented } from '../components/ui/Segmented';
import { useToast } from '../components/ui/Toast';
import { useI18n } from '../i18n';
import { useAppStore } from '../store/AppStore';
import type { AccountTag, FeedList } from '../types';

type Tab = 'review' | FeedList | 'favorite';
const PAGE_SIZE = 25;
const TAB_PREFIX = 'feed';

interface ReviewRow {
  username: string;
  followsYou: boolean;
  /** Interaksi tercatat pada periode acuan; `null` = data tidak tersedia. */
  interactions: number | null;
}

export function FeedPage() {
  const { t, f, p, num } = useI18n();
  const store = useAppStore();
  const toast = useToast();
  const { latest, relations, tags, cleanup, interactionCounts } = store;

  const [tab, setTab] = useState<Tab>('review');
  const [pages, setPages] = useState<Record<Tab, number>>({ review: 1, keep: 1, mute: 1, unfollow: 1, favorite: 1 });

  const review = useMemo<ReviewRow[]>(() => {
    const rows: ReviewRow[] = [];
    for (const entry of relations.following) {
      const tag = tags.get(entry.username);
      if (tag?.feed || tag?.favorite) continue;
      rows.push({
        username: entry.username,
        followsYou: relations.followerSet.has(entry.username),
        interactions: interactionCounts ? (interactionCounts.get(entry.username) ?? 0) : null,
      });
    }
    // Yang tidak follow back dan paling sedikit interaksinya tampil lebih dulu.
    return rows.sort(
      (a, b) =>
        Number(a.followsYou) - Number(b.followsYou) ||
        (a.interactions ?? 0) - (b.interactions ?? 0) ||
        a.username.localeCompare(b.username),
    );
  }, [relations, tags, interactionCounts]);

  const lists = useMemo(() => {
    const result: Record<FeedList | 'favorite', AccountTag[]> = { keep: [], mute: [], unfollow: [], favorite: [] };
    for (const tag of tags.values()) {
      if (tag.feed) result[tag.feed].push(tag);
      if (tag.favorite) result.favorite.push(tag);
    }
    for (const list of Object.values(result)) {
      list.sort((a, b) => b.updatedAt - a.updatedAt || a.username.localeCompare(b.username));
    }
    return result;
  }, [tags]);

  if (!latest && tags.size === 0) {
    return (
      <>
        <PageHeader title={t.feed.title} subtitle={t.feed.subtitle} />
        <NoData />
      </>
    );
  }

  const listLabel: Record<FeedList, string> = {
    keep: t.feed.tabKeep,
    mute: t.feed.tabMute,
    unfollow: t.feed.tabUnfollow,
  };
  const intro: Record<Tab, string> = {
    review: t.feed.reviewIntro,
    keep: t.feed.keepIntro,
    mute: t.feed.muteIntro,
    unfollow: t.feed.unfollowIntro,
    favorite: t.feed.favoriteIntro,
  };
  const setPage = (page: number) => setPages((current) => ({ ...current, [tab]: page }));

  const moveTo = async (username: string, list: FeedList) => {
    await store.setFeed([username], list);
    toast(f(t.feed.toastMoved, { username, list: listLabel[list] }));
  };

  const removeFromList = async (username: string) => {
    await store.setFeed([username], null);
    toast(f(t.feed.toastRemoved, { username }));
  };

  const sendToCleanup = async (usernames: string[]) => {
    const outcome = await store.addToQueue(usernames);
    toast(outcome.added > 0 ? p(t.feed.toastSent, outcome.added) : t.feed.toastSentNone);
  };

  const reviewPage = paginate(review, pages.review, PAGE_SIZE);
  const tagged = tab === 'review' ? [] : lists[tab];
  const taggedPage = paginate(tagged, pages[tab], PAGE_SIZE);
  const sendable = lists.unfollow.filter((tag) => !cleanup.has(tag.username)).map((tag) => tag.username);

  return (
    <>
      <PageHeader title={t.feed.title} subtitle={t.feed.subtitle} />

      <Segmented
        kind="tabs"
        idPrefix={TAB_PREFIX}
        label={t.feed.tabsLabel}
        value={tab}
        onChange={setTab}
        className="mb-4"
        options={[
          { value: 'review', label: t.feed.tabReview, count: num(review.length) },
          { value: 'keep', label: t.feed.tabKeep, count: num(lists.keep.length) },
          { value: 'mute', label: t.feed.tabMute, count: num(lists.mute.length) },
          { value: 'unfollow', label: t.feed.tabUnfollow, count: num(lists.unfollow.length) },
          { value: 'favorite', label: t.feed.tabFavorite, count: num(lists.favorite.length) },
        ]}
      />

      <div role="tabpanel" id={`${TAB_PREFIX}-panel-${tab}`} aria-labelledby={`${TAB_PREFIX}-tab-${tab}`}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <p className="max-w-2xl text-small text-muted">{intro[tab]}</p>
          {tab === 'unfollow' && lists.unfollow.length > 0 ? (
            <Button
              size="sm"
              variant="primary"
              disabled={sendable.length === 0}
              icon={<ListPlus size={15} aria-hidden="true" />}
              onClick={() => void sendToCleanup(sendable)}
            >
              {t.feed.sendAllToCleanup}
            </Button>
          ) : null}
        </div>

        {tab === 'review' ? (
          review.length === 0 ? (
            <EmptyState icon={<Check size={24} />} title={t.feed.emptyReview} />
          ) : (
            <>
              <ListCard label={t.feed.tabReview}>
                {reviewPage.slice.map((row) => (
                  <AccountItem
                    key={row.username}
                    username={row.username}
                    actions={
                      <>
                        {(['keep', 'mute', 'unfollow'] as const).map((list) => (
                          <Button
                            key={list}
                            size="sm"
                            aria-label={`${listLabel[list]}: @${row.username}`}
                            onClick={() => void moveTo(row.username, list)}
                          >
                            {listLabel[list]}
                          </Button>
                        ))}
                        <ProtectButtons only="favorite" row={{ username: row.username, favorite: false, whitelist: false }} />
                        <ProfileLink username={row.username} />
                      </>
                    }
                  >
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                      {row.followsYou ? null : <Badge tone="dark">{t.feed.reasonNotFollowingBack}</Badge>}
                      {row.interactions !== null ? (
                        <span className="tabular text-small text-muted">{p(t.feed.reasonInteractions, row.interactions)}</span>
                      ) : null}
                    </div>
                  </AccountItem>
                ))}
              </ListCard>
              <Pagination total={review.length} page={reviewPage.page} pageSize={PAGE_SIZE} onPage={setPage} />
            </>
          )
        ) : tagged.length === 0 ? (
          <EmptyState
            icon={tab === 'favorite' ? <Star size={24} /> : <SlidersHorizontal size={24} />}
            title={t.feed.emptyTitle}
            body={tab === 'favorite' ? t.feed.emptyFavorite : t.feed.emptyBody}
          >
            {tab === 'favorite' ? null : (
              <Button variant="primary" onClick={() => setTab('review')}>
                {t.feed.tabReview}
              </Button>
            )}
          </EmptyState>
        ) : (
          <>
            <ListCard label={tab === 'favorite' ? t.feed.tabFavorite : listLabel[tab]}>
              {taggedPage.slice.map((tag) => {
                const status = cleanup.get(tag.username)?.status;
                const muted = tag.feedDoneAt !== null;
                return (
                  <AccountItem
                    key={tag.username}
                    username={tag.username}
                    actions={
                      <>
                        {tab === 'mute' ? (
                          <Button
                            size="sm"
                            aria-label={`${muted ? t.feed.unmarkMuted : t.feed.markMuted}: @${tag.username}`}
                            onClick={() => void store.setFeedDone([tag.username], !muted)}
                          >
                            {muted ? t.feed.unmarkMuted : t.feed.markMuted}
                          </Button>
                        ) : null}
                        {tab === 'unfollow' && !status ? (
                          <Button
                            size="sm"
                            variant="primary"
                            aria-label={`${t.feed.sendToCleanup}: @${tag.username}`}
                            onClick={() => void sendToCleanup([tag.username])}
                          >
                            {t.feed.sendToCleanup}
                          </Button>
                        ) : null}
                        <ProfileLink username={tag.username} />
                        {tab === 'favorite' ? (
                          <ProtectButtons only="favorite" row={tag} />
                        ) : (
                          <IconButton
                            label={`${t.feed.actionRemove}: @${tag.username}`}
                            onClick={() => void removeFromList(tag.username)}
                          >
                            <X size={17} aria-hidden="true" />
                          </IconButton>
                        )}
                      </>
                    }
                  >
                    {(tab === 'mute' && muted) || (tab === 'unfollow' && status) ? (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {tab === 'mute' && muted ? (
                          <Badge tone="neon" icon={<Check size={12} aria-hidden="true" />}>
                            {t.feed.muted}
                          </Badge>
                        ) : null}
                        {tab === 'unfollow' && status ? <CleanupBadge status={status} /> : null}
                      </div>
                    ) : null}
                  </AccountItem>
                );
              })}
            </ListCard>
            <Pagination total={tagged.length} page={taggedPage.page} pageSize={PAGE_SIZE} onPage={setPage} />
          </>
        )}
      </div>

      <Card className="mt-6" aria-labelledby="feed-guide-title">
        <CardHeader id="feed-guide-title" title={t.feed.guideTitle} description={t.feed.guideIntro} />
        <ol className="grid gap-3 md:grid-cols-2">
          {t.feed.guideSteps.map((step, index) => (
            <li key={step.title} className="flex gap-3 rounded-xl border border-line bg-soft p-3">
              <span
                aria-hidden="true"
                className="tabular flex h-6 w-6 flex-none items-center justify-center rounded-full bg-ink text-xs font-bold text-neon"
              >
                {index + 1}
              </span>
              <div className="min-w-0">
                <h3 className="text-small font-semibold text-ink">{step.title}</h3>
                <p className="mt-0.5 text-small text-body">{step.body}</p>
              </div>
            </li>
          ))}
        </ol>
        <p className="mt-4 flex items-start gap-2 text-xs leading-4 text-muted">
          <BookOpen size={14} aria-hidden="true" className="mt-px flex-none" />
          {t.feed.guideNote}
        </p>
      </Card>
    </>
  );
}
