/* eslint-disable react-refresh/only-export-components */
import { X } from 'lucide-react';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useI18n } from '../../i18n';

interface ToastItem {
  id: number;
  message: string;
}

const TOAST_DURATION_MS = 4500;
const MAX_VISIBLE = 3;

const ToastContext = createContext<((message: string) => void) | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const [items, setItems] = useState<ToastItem[]>([]);
  const counter = useRef(0);
  const timers = useRef(new Map<number, number>());

  const dismiss = useCallback((id: number) => {
    setItems((list) => list.filter((item) => item.id !== id));
    const timer = timers.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timers.current.delete(id);
    }
  }, []);

  const push = useCallback(
    (message: string) => {
      counter.current += 1;
      const id = counter.current;
      setItems((list) => [...list.slice(-(MAX_VISIBLE - 1)), { id, message }]);
      timers.current.set(
        id,
        window.setTimeout(() => dismiss(id), TOAST_DURATION_MS),
      );
    },
    [dismiss],
  );

  useEffect(() => {
    const pending = timers.current;
    return () => {
      for (const timer of pending.values()) window.clearTimeout(timer);
      pending.clear();
    };
  }, []);

  return (
    <ToastContext.Provider value={push}>
      {children}
      <div
        role="status"
        aria-live="polite"
        aria-label={t.common.notifications}
        className="pointer-events-none fixed inset-x-4 bottom-4 z-[60] flex flex-col items-center gap-2 sm:inset-x-auto sm:right-6 sm:bottom-6 sm:items-end"
      >
        {items.map((item) => (
          <div
            key={item.id}
            className="pointer-events-auto flex w-full max-w-sm animate-toast-in items-start gap-3 rounded-xl border border-coal-line bg-ink py-3 pr-2 pl-4 text-sm text-white shadow-pop"
          >
            <span aria-hidden="true" className="mt-1.5 h-2 w-2 flex-none rounded-full bg-neon shadow-glow" />
            <p className="min-w-0 flex-1 break-words">{item.message}</p>
            <button
              type="button"
              onClick={() => dismiss(item.id)}
              aria-label={t.common.closeNotification}
              className="-my-1 flex h-8 w-8 flex-none items-center justify-center rounded-lg text-ash transition-colors hover:bg-coal hover:text-white"
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

/** Menampilkan notifikasi singkat di pojok bawah. */
export function useToast(): (message: string) => void {
  const push = useContext(ToastContext);
  if (!push) throw new Error('useToast harus dipakai di dalam ToastProvider');
  return push;
}
