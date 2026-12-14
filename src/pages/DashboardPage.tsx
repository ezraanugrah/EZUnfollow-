import {
  ArrowLeftRight,
  ArrowRight,
  ListChecks,
  Upload,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  UserX,
} from 'lucide-react';
import { exportAccountRows } from '../components/export-accounts';
import { LineChart } from '../components/LineChart';
import { ExportButtons, LinkButton, NoData, PageHeader, StatCard } from '../components/PageParts';
import { Badge } from '../components/ui/Badge';
import { Card, CardHeader } from '../components/ui/Card';
import { ProgressBar } from '../components/ui/Feedback';
import { useToast } from '../components/ui/Toast';
import { useI18n } from '../i18n';
import { downloadJson, exportFileName } from '../lib/export';
import { Link } from '../router';
import { useAppStore } from '../store/AppStore';
import { toRows, unionAccounts } from '../store/selectors';
import type { AccountEntry } from '../types';

const PREVIEW_LIMIT = 6;

function ChangeList({ title, entries, emptyLabel }: { title: string; entries: readonly AccountEntry[]; emptyLabel: string }) {
  const { t, f, num } = useI18n();
  const shown = entries.slice(0, PREVIEW_LIMIT);
  return (
    <div>
      <h3 className="flex items-center justify-between gap-2 text-small font-semibold text-ink">
        {title}
        <span className="tabular rounded-full bg-ink px-2 text-xs leading-5 text-neon">{num(entries.length)}</span>
      </h3>
      {entries.length === 0 ? (
        <p className="mt-1.5 text-small text-muted">{emptyLabel}</p>
      ) : (
        <ul className="mt-1.5 flex flex-wrap gap-1.5">
          {shown.map((entry) => (
            <li key={entry.username}>
              <Badge tone="soft">@{entry.username}</Badge>
            </li>
          ))}
          {entries.length > shown.length ? (
            <li>
              <Badge tone="outline">{f(t.dashboard.moreAccounts, { count: num(entries.length - shown.length) })}</Badge>
            </li>
          ) : null}
        </ul>
      )}
    </div>
  );
}

export function DashboardPage() {
  const { t, f, p, num, date, dateTime } = useI18n();
  const store = useAppStore();
  const toast = useToast();
  const { latest, previous, relations, diff, snapshots, cleanup, tags, recommendations } = store;

  if (!latest) {
    return (
      <>
        <PageHeader title={t.dashboard.title} subtitle={t.dashboard.subtitle} />
        <NoData />
      </>
    );
  }

  const points = snapshots.map((snapshot) => ({
    at: snapshot.createdAt,
    followers: snapshot.stats.followers,
    following: snapshot.stats.following,
  }));

  let processed = 0;
  for (const item of cleanup.values()) if (item.status !== 'queued') processed += 1;

  const sinceHint = previous ? f(t.dashboard.sinceDate, { date: date(previous.createdAt) }) : t.dashboard.needTwoSnapshots;

  const downloadAnalysis = (format: 'csv' | 'json') => {
    let filename: string;
    if (format === 'csv') {
      filename = exportAccountRows(toRows(unionAccounts(relations), { relations, tags, cleanup }), 'analysis', 'csv');
    } else {
      const usernames = (entries: readonly AccountEntry[]) => entries.map((entry) => entry.username);
      filename = exportFileName('analysis', 'json');
      downloadJson(
        filename,
        JSON.stringify(
          {
            app: 'EZUnfollow',
            exportedAt: new Date().toISOString(),
            snapshot: {
              importedAt: new Date(latest.createdAt).toISOString(),
              source: latest.source,
              stats: latest.stats,
            },
            lists: {
              followers: usernames(relations.followers),
              following: usernames(relations.following),
              mutual: usernames(relations.mutual),
              notFollowingBack: usernames(relations.notFollowingBack),
              notFollowedBack: usernames(relations.notFollowedBack),
            },
            changesSincePrevious:
              diff && previous
                ? {
                    previousImportedAt: new Date(previous.createdAt).toISOString(),
                    newFollowers: usernames(diff.newFollowers),
                    lostFollowers: usernames(diff.lostFollowers),
                    newFollowing: usernames(diff.newFollowing),
                    removedFollowing: usernames(diff.removedFollowing),
                  }
                : null,
          },
          null,
          2,
        ),
      );
    }
    toast(f(t.common.exported, { name: filename }));
  };

  return (
    <>
      <PageHeader
        title={t.dashboard.title}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            {f(t.dashboard.lastImport, { date: dateTime(latest.createdAt) })}
            {latest.source === 'demo' ? <Badge tone="neon">{t.dashboard.demoSource}</Badge> : null}
          </span>
        }
        actions={
          <LinkButton to="/import" variant="primary" icon={<Upload size={16} aria-hidden="true" />}>
            {t.common.importData}
          </LinkButton>
        }
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard
          to="/followers"
          icon={<Users size={17} />}
          label={t.dashboard.followers}
          value={num(latest.stats.followers)}
          hint={t.dashboard.followersHint}
        />
        <StatCard
          to="/following"
          icon={<UserCheck size={17} />}
          label={t.dashboard.following}
          value={num(latest.stats.following)}
          hint={t.dashboard.followingHint}
        />
        <StatCard
          to="/mutual"
          icon={<ArrowLeftRight size={17} />}
          label={t.dashboard.mutual}
          value={num(latest.stats.mutual)}
          hint={t.dashboard.mutualHint}
        />
        <StatCard
          to="/not-following-back"
          highlight
          icon={<UserX size={17} />}
          label={t.dashboard.notFollowingBack}
          value={num(latest.stats.notFollowingBack)}
          hint={t.dashboard.notFollowingBackHint}
        />
        <StatCard
          to="/followers"
          icon={<UserPlus size={17} />}
          label={t.dashboard.notFollowedBack}
          value={num(latest.stats.notFollowedBack)}
          hint={t.dashboard.notFollowedBackHint}
        />
        <StatCard
          to="/history"
          icon={<UserMinus size={17} />}
          label={t.dashboard.recentUnfollowers}
          value={diff ? num(diff.lostFollowers.length) : null}
          hint={sinceHint}
        />
        <StatCard
          to="/history"
          icon={<UserPlus size={17} />}
          label={t.dashboard.newFollowers}
          value={diff ? num(diff.newFollowers.length) : null}
          hint={sinceHint}
        />
        <StatCard
          to="/cleanup"
          icon={<ListChecks size={17} />}
          label={t.nav.cleanup}
          value={num(recommendations.length)}
          hint={p(t.dashboard.cleanupRecommendations, recommendations.length)}
        />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card tone="dark" className="min-w-0 lg:col-span-2">
          <CardHeader tone="dark" title={t.dashboard.chartTitle} description={t.dashboard.chartSubtitle} />
          <LineChart points={points} />
        </Card>

        <Card className="min-w-0">
          <CardHeader title={t.dashboard.changesTitle} />
          {diff ? (
            <div className="space-y-4">
              <ChangeList title={t.dashboard.lostList} entries={diff.lostFollowers} emptyLabel={t.dashboard.noChange} />
              <ChangeList title={t.dashboard.newList} entries={diff.newFollowers} emptyLabel={t.dashboard.noChange} />
              <p className="text-xs leading-4 text-muted">{t.dashboard.lostNote}</p>
              <Link
                to="/history"
                className="inline-flex items-center gap-1 rounded-md text-small font-semibold text-ink underline underline-offset-2"
              >
                {t.dashboard.seeHistory}
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>
          ) : (
            <p className="text-small text-muted">{t.dashboard.needTwoSnapshots}</p>
          )}
        </Card>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader title={t.dashboard.cleanupTitle} />
          {cleanup.size === 0 ? (
            <p className="text-small text-muted">{t.dashboard.cleanupEmpty}</p>
          ) : (
            <>
              <ProgressBar value={processed / cleanup.size} label={t.dashboard.cleanupTitle} />
              <p className="tabular mt-2 text-small text-body">
                {f(t.dashboard.cleanupProgress, { done: num(processed), total: num(cleanup.size) })}
              </p>
            </>
          )}
          <div className="mt-4">
            <LinkButton to="/cleanup" icon={<ListChecks size={16} aria-hidden="true" />}>
              {t.dashboard.openCleanup}
            </LinkButton>
          </div>
        </Card>

        <Card>
          <CardHeader title={t.dashboard.downloadTitle} description={t.dashboard.downloadBody} />
          <ExportButtons label={t.dashboard.downloadTitle} showLabel={false} onExport={downloadAnalysis} />
        </Card>
      </div>
    </>
  );
}
