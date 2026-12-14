import {
  Activity,
  ArrowLeftRight,
  History,
  LayoutDashboard,
  ListChecks,
  type LucideIcon,
  Menu,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  TriangleAlert,
  Upload,
  UserCheck,
  UserMinus,
  Users,
  UserX,
  X,
} from 'lucide-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../i18n';
import { Link, type RoutePath, useRouter } from '../router';
import { useAppStore } from '../store/AppStore';
import { IconButton } from './ui/Button';
import { cx } from './ui/cx';
import { Skeleton } from './ui/Feedback';
import { useDialogBehavior } from './ui/useDialogBehavior';

/** Tanda logo "user-minus": kotak neon dengan ikon hitam, dipakai di atas permukaan hitam. */
export function Logo() {
  return (
    <span className="inline-flex items-center gap-2.5">
      <span
        aria-hidden="true"
        className="flex h-9 w-9 flex-none items-center justify-center rounded-[10px] bg-neon text-ink shadow-glow"
      >
        <UserMinus size={20} strokeWidth={2.5} />
      </span>
      <span className="text-lg font-bold tracking-tight">
        <span className="text-white">EZ</span>
        <span className="text-neon">Unfollow</span>
      </span>
    </span>
  );
}

interface NavItem {
  to: RoutePath;
  label: string;
  icon: LucideIcon;
  count?: number;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

function useNavGroups(): NavGroup[] {
  const { t } = useI18n();
  const store = useAppStore();
  let pending = 0;
  for (const item of store.cleanup.values()) if (item.status !== 'unfollowed') pending += 1;

  return [
    {
      title: t.nav.groupOverview,
      items: [
        { to: '/', label: t.nav.dashboard, icon: LayoutDashboard },
        { to: '/import', label: t.nav.import, icon: Upload },
      ],
    },
    {
      title: t.nav.groupAccounts,
      items: [
        { to: '/followers', label: t.nav.followers, icon: Users },
        { to: '/following', label: t.nav.following, icon: UserCheck },
        {
          to: '/not-following-back',
          label: t.nav.notFollowingBack,
          icon: UserX,
          count: store.relations.notFollowingBack.length,
        },
        { to: '/mutual', label: t.nav.mutual, icon: ArrowLeftRight },
      ],
    },
    {
      title: t.nav.groupTools,
      items: [
        { to: '/interactions', label: t.nav.interactions, icon: Activity },
        { to: '/cleanup', label: t.nav.cleanup, icon: ListChecks, count: pending },
        { to: '/feed', label: t.nav.feed, icon: SlidersHorizontal },
      ],
    },
    {
      title: t.nav.groupData,
      items: [
        { to: '/history', label: t.nav.history, icon: History },
        { to: '/settings', label: t.nav.settings, icon: Settings },
      ],
    },
  ];
}

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const { t, num } = useI18n();
  const { path } = useRouter();
  const groups = useNavGroups();
  const navRef = useRef<HTMLElement>(null);

  // Di layar pendek daftar menu bisa bergulir; pastikan menu aktif tetap terlihat.
  useEffect(() => {
    navRef.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' });
  }, [path]);

  return (
    <nav ref={navRef} aria-label={t.app.mainNav} className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
      {groups.map((group) => (
        <div key={group.title} className="mt-4 first:mt-2">
          <p className="px-3 pb-1.5 text-xs font-semibold tracking-wider text-ash uppercase">{group.title}</p>
          <ul className="space-y-0.5">
            {group.items.map((item) => {
              const exact = item.to === path;
              // Sub-halaman (mis. /cleanup/quick) tetap menyalakan menu induknya.
              const active = exact || (item.to !== '/' && Boolean(path?.startsWith(`${item.to}/`)));
              const Icon = item.icon;
              return (
                <li key={item.to}>
                  <Link
                    to={item.to}
                    onClick={onNavigate}
                    aria-current={exact ? 'page' : active ? 'true' : undefined}
                    className={cx(
                      'flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors duration-150 ease-soft lg:h-9',
                      active ? 'bg-neon text-ink' : 'text-white hover:bg-coal',
                    )}
                  >
                    <Icon size={18} aria-hidden="true" className={active ? 'text-ink' : 'text-ash'} />
                    <span className="min-w-0 flex-1 truncate">{item.label}</span>
                    {item.count ? (
                      <span
                        className={cx(
                          'tabular rounded-full px-1.5 text-xs leading-5 font-semibold',
                          active ? 'bg-ink text-neon' : 'bg-coal-line text-white',
                        )}
                      >
                        {num(item.count)}
                      </span>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function LocalBadge() {
  const { t } = useI18n();
  return (
    <div className="m-3 rounded-xl border border-coal-line bg-coal p-3">
      <p className="flex items-center gap-2 text-small font-semibold text-neon">
        <ShieldCheck size={16} aria-hidden="true" />
        {t.app.localBadge}
      </p>
      <p className="mt-1 text-xs leading-4 text-ash">{t.app.localNote}</p>
    </div>
  );
}

function Drawer({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const ref = useRef<HTMLDivElement>(null);
  useDialogBehavior(ref, onClose);

  return createPortal(
    <div className="fixed inset-0 z-40 lg:hidden">
      <div aria-hidden="true" onClick={onClose} className="absolute inset-0 animate-fade-in bg-ink/70" />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={t.app.mainNav}
        tabIndex={-1}
        className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] animate-drawer-in flex-col bg-ink text-white shadow-pop"
      >
        <div className="flex h-14 flex-none items-center justify-between pr-2 pl-4">
          <Logo />
          <IconButton label={t.app.closeMenu} onDark onClick={onClose} data-autofocus>
            <X size={20} aria-hidden="true" />
          </IconButton>
        </div>
        <NavList onNavigate={onClose} />
        <LocalBadge />
      </div>
    </div>,
    document.body,
  );
}

function LoadingState() {
  const { t } = useI18n();
  return (
    <div role="status" aria-label={t.app.loading}>
      <Skeleton className="h-8 w-56" />
      <Skeleton className="mt-3 h-4 w-80 max-w-full" />
      <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[0, 1, 2, 3].map((index) => (
          <Skeleton key={index} className="h-28 rounded-2xl" />
        ))}
      </div>
      <Skeleton className="mt-4 h-64 rounded-2xl" />
    </div>
  );
}

/** Kerangka aplikasi: sidebar hitam (desktop), top bar + laci (tablet/mobile), dan area konten. */
export function AppShell({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const { path } = useRouter();
  const store = useAppStore();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const mainRef = useRef<HTMLElement>(null);
  const lastPath = useRef(path);

  // Setelah berpindah halaman, fokus pindah ke konten agar pembaca layar mulai dari sana.
  useEffect(() => {
    if (lastPath.current === path) return;
    lastPath.current = path;
    mainRef.current?.focus({ preventScroll: true });
  }, [path]);

  // Laci hanya untuk layar kecil; tutup saat jendela melebar ke tata letak desktop.
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia('(min-width: 1024px)');
    const onChange = (event: MediaQueryListEvent) => {
      if (event.matches) setDrawerOpen(false);
    };
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  return (
    <div className="min-h-dvh lg:pl-64">
      <a
        href="#main"
        className="sr-only z-[70] rounded-lg border border-ink bg-neon px-4 py-2 font-semibold text-ink focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        {t.app.skipToContent}
      </a>

      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col bg-ink text-white lg:flex">
        <div className="flex h-16 flex-none items-center px-5">
          <Link to="/" aria-label={`${t.app.name} — ${t.nav.dashboard}`} className="rounded-lg">
            <Logo />
          </Link>
        </div>
        <NavList />
        <LocalBadge />
      </aside>

      <header className="sticky top-0 z-30 flex h-14 items-center justify-between bg-ink pr-2 pl-4 text-white lg:hidden">
        <Link to="/" aria-label={`${t.app.name} — ${t.nav.dashboard}`} className="rounded-lg">
          <Logo />
        </Link>
        <IconButton
          label={t.app.openMenu}
          onDark
          aria-haspopup="dialog"
          aria-expanded={drawerOpen}
          onClick={() => setDrawerOpen(true)}
        >
          <Menu size={22} aria-hidden="true" />
        </IconButton>
      </header>
      {drawerOpen ? <Drawer onClose={() => setDrawerOpen(false)} /> : null}

      {store.isDemo ? (
        <div className="border-b border-ink bg-neon text-ink">
          <div className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-small font-medium md:px-8">
            <Sparkles size={16} aria-hidden="true" className="flex-none" />
            <span className="min-w-0 flex-1">{t.app.demoBanner}</span>
            <Link to="/import" className="font-semibold underline underline-offset-2">
              {t.app.demoBannerAction}
            </Link>
          </div>
        </div>
      ) : null}

      {store.status === 'error' ? (
        <div role="alert" className="border-b border-ink bg-pink-soft text-ink">
          <div className="mx-auto flex max-w-[1200px] items-start gap-3 px-4 py-3 text-small md:px-8">
            <TriangleAlert size={18} aria-hidden="true" className="mt-0.5 flex-none" />
            <p>
              <strong className="font-semibold">{t.app.storageErrorTitle}.</strong> {t.app.storageErrorBody}
            </p>
          </div>
        </div>
      ) : null}

      <main
        id="main"
        ref={mainRef}
        tabIndex={-1}
        className="mx-auto w-full max-w-[1200px] px-4 py-6 focus-visible:shadow-none focus-visible:outline-0 md:px-8 md:py-8"
      >
        {store.status === 'loading' ? (
          <LoadingState />
        ) : (
          <div key={path ?? 'not-found'} className="animate-page-in">
            {children}
          </div>
        )}
      </main>

      <footer className="mx-auto w-full max-w-[1200px] px-4 pb-8 text-xs leading-5 text-muted md:px-8">
        <p>{t.common.manualNote}</p>
        <p>{t.app.notAffiliated}</p>
      </footer>
    </div>
  );
}
