/* eslint-disable react-refresh/only-export-components */
import {
  type AnchorHTMLAttributes,
  createContext,
  type MouseEvent,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

/** Path statis aplikasi: sebelas halaman menu plus sub-halaman Mode Unfollow Cepat. Lihat ARCHITECTURE.md bagian 8. */
export const ROUTE_PATHS = [
  '/',
  '/import',
  '/followers',
  '/following',
  '/not-following-back',
  '/mutual',
  '/interactions',
  '/cleanup',
  '/cleanup/quick',
  '/feed',
  '/history',
  '/settings',
] as const;

export type RoutePath = (typeof ROUTE_PATHS)[number];

/** Mencocokkan pathname dengan rute yang dikenal; `null` bila tidak ada. */
export function matchRoute(pathname: string): RoutePath | null {
  const clean = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return (ROUTE_PATHS as readonly string[]).includes(clean) ? (clean as RoutePath) : null;
}

interface RouterValue {
  /** Rute aktif, atau `null` untuk alamat yang tidak dikenal. */
  path: RoutePath | null;
  navigate: (to: RoutePath, options?: { replace?: boolean }) => void;
}

const RouterContext = createContext<RouterValue | null>(null);

/** Router ringan berbasis History API — tanpa pustaka tambahan. */
export function RouterProvider({ children }: { children: ReactNode }) {
  const [pathname, setPathname] = useState(() => window.location.pathname);

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((to: RoutePath, options?: { replace?: boolean }) => {
    if (to !== window.location.pathname) {
      if (options?.replace) window.history.replaceState(null, '', to);
      else window.history.pushState(null, '', to);
    }
    setPathname(to);
    window.scrollTo(0, 0);
  }, []);

  const value = useMemo<RouterValue>(() => ({ path: matchRoute(pathname), navigate }), [pathname, navigate]);
  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>;
}

export function useRouter(): RouterValue {
  const value = useContext(RouterContext);
  if (!value) throw new Error('useRouter harus dipakai di dalam RouterProvider');
  return value;
}

interface LinkProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> {
  to: RoutePath;
}

/** Tautan internal: tetap `<a href>` sungguhan, navigasinya ditangani router. */
export function Link({ to, onClick, children, ...rest }: LinkProps) {
  const { navigate } = useRouter();
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(to);
  };
  return (
    <a href={to} onClick={handleClick} {...rest}>
      {children}
    </a>
  );
}
