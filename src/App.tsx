import { Compass, LayoutDashboard } from 'lucide-react';
import { type ComponentType, useEffect } from 'react';
import { AppShell } from './components/AppShell';
import { LinkButton } from './components/PageParts';
import { EmptyState } from './components/ui/Feedback';
import { ToastProvider } from './components/ui/Toast';
import { I18nProvider, useI18n } from './i18n';
import type { Dictionary } from './i18n/id';
import { FollowersPage, FollowingPage, MutualPage, NotFollowingBackPage } from './pages/AccountPages';
import { CleanupPage } from './pages/CleanupPage';
import { DashboardPage } from './pages/DashboardPage';
import { FeedPage } from './pages/FeedPage';
import { HistoryPage } from './pages/HistoryPage';
import { ImportPage } from './pages/ImportPage';
import { InteractionsPage } from './pages/InteractionsPage';
import { QuickModePage } from './pages/QuickModePage';
import { SettingsPage } from './pages/SettingsPage';
import { type RoutePath, RouterProvider, useRouter } from './router';
import { AppStoreProvider } from './store/AppStore';
import type { Lang } from './types';

/** Peta rute → halaman dan kunci judulnya. */
const ROUTES: Record<RoutePath, { page: ComponentType; title: keyof Dictionary['nav'] }> = {
  '/': { page: DashboardPage, title: 'dashboard' },
  '/import': { page: ImportPage, title: 'import' },
  '/followers': { page: FollowersPage, title: 'followers' },
  '/following': { page: FollowingPage, title: 'following' },
  '/not-following-back': { page: NotFollowingBackPage, title: 'notFollowingBack' },
  '/mutual': { page: MutualPage, title: 'mutual' },
  '/interactions': { page: InteractionsPage, title: 'interactions' },
  '/cleanup': { page: CleanupPage, title: 'cleanup' },
  '/cleanup/quick': { page: QuickModePage, title: 'quick' },
  '/feed': { page: FeedPage, title: 'feed' },
  '/history': { page: HistoryPage, title: 'history' },
  '/settings': { page: SettingsPage, title: 'settings' },
};

function NotFoundPage() {
  const { t } = useI18n();
  return (
    <EmptyState icon={<Compass size={24} />} title={t.app.notFoundTitle} body={t.app.notFoundBody} level="h2">
      <LinkButton to="/" variant="primary" icon={<LayoutDashboard size={16} aria-hidden="true" />}>
        {t.app.backToDashboard}
      </LinkButton>
    </EmptyState>
  );
}

function CurrentPage() {
  const { t } = useI18n();
  const { path } = useRouter();
  const route = path ? ROUTES[path] : null;
  const title = route ? t.nav[route.title] : t.app.notFoundTitle;

  useEffect(() => {
    document.title = `${title} — ${t.app.name}`;
  }, [title, t.app.name]);

  if (!route) return <NotFoundPage />;
  const Page = route.page;
  return <Page />;
}

export function App({ initialLang }: { initialLang?: Lang }) {
  return (
    <I18nProvider initialLang={initialLang}>
      <ToastProvider>
        <AppStoreProvider>
          <RouterProvider>
            <AppShell>
              <CurrentPage />
            </AppShell>
          </RouterProvider>
        </AppStoreProvider>
      </ToastProvider>
    </I18nProvider>
  );
}
