import { AccountList, type RelationFilter } from '../components/AccountList';
import { NoData, PageHeader } from '../components/PageParts';
import { useI18n } from '../i18n';
import { useAppStore } from '../store/AppStore';
import type { AccountEntry } from '../types';

interface ListPageProps {
  title: string;
  subtitle: string;
  entries: readonly AccountEntry[];
  exportName: string;
  dateLabel: string;
  emptyBody: string;
  relationOptions?: readonly RelationFilter[];
}

function ListPage({ title, subtitle, ...list }: ListPageProps) {
  const { latest } = useAppStore();
  return (
    <>
      <PageHeader title={title} subtitle={subtitle} />
      {latest ? <AccountList {...list} /> : <NoData />}
    </>
  );
}

const FOLLOWERS_RELATIONS: readonly RelationFilter[] = ['all', 'not_followed_back', 'mutual'];
const FOLLOWING_RELATIONS: readonly RelationFilter[] = ['all', 'not_following_back', 'mutual'];

export function FollowersPage() {
  const { t } = useI18n();
  const { relations } = useAppStore();
  return (
    <ListPage
      title={t.lists.followersTitle}
      subtitle={t.lists.followersSubtitle}
      entries={relations.followers}
      exportName="followers"
      dateLabel={t.lists.dateFollowers}
      emptyBody={t.lists.emptyFollowers}
      relationOptions={FOLLOWERS_RELATIONS}
    />
  );
}

export function FollowingPage() {
  const { t } = useI18n();
  const { relations } = useAppStore();
  return (
    <ListPage
      title={t.lists.followingTitle}
      subtitle={t.lists.followingSubtitle}
      entries={relations.following}
      exportName="following"
      dateLabel={t.lists.dateFollowing}
      emptyBody={t.lists.emptyFollowing}
      relationOptions={FOLLOWING_RELATIONS}
    />
  );
}

export function NotFollowingBackPage() {
  const { t } = useI18n();
  const { relations } = useAppStore();
  return (
    <ListPage
      title={t.lists.notFollowingBackTitle}
      subtitle={t.lists.notFollowingBackSubtitle}
      entries={relations.notFollowingBack}
      exportName="not-following-back"
      dateLabel={t.lists.dateFollowing}
      emptyBody={t.lists.emptyNotFollowingBack}
    />
  );
}

export function MutualPage() {
  const { t } = useI18n();
  const { relations } = useAppStore();
  return (
    <ListPage
      title={t.lists.mutualTitle}
      subtitle={t.lists.mutualSubtitle}
      entries={relations.mutual}
      exportName="mutual-followers"
      dateLabel={t.lists.dateFollowing}
      emptyBody={t.lists.emptyMutual}
    />
  );
}
