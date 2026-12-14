import type { ReactNode } from 'react';
import { cx } from './cx';

export type BadgeTone = 'neon' | 'dark' | 'outline' | 'soft' | 'pink' | 'cyan';

const TONES: Record<BadgeTone, string> = {
  neon: 'border border-ink bg-neon text-ink',
  dark: 'border border-ink bg-ink text-neon',
  outline: 'border border-line-strong bg-transparent text-muted',
  soft: 'border border-line bg-soft text-body',
  pink: 'border border-ink bg-pink text-ink',
  cyan: 'border border-ink bg-cyan text-ink',
};

export function Badge({ tone = 'soft', icon, children }: { tone?: BadgeTone; icon?: ReactNode; children: ReactNode }) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs leading-4 font-medium whitespace-nowrap',
        TONES[tone],
      )}
    >
      {icon}
      {children}
    </span>
  );
}

/** Avatar inisial. Aplikasi tidak pernah memuat foto profil dari Instagram. */
export function Avatar({ initial, size = 'md' }: { initial: string; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        'inline-flex flex-none items-center justify-center rounded-full bg-ink font-semibold text-neon',
        size === 'sm' ? 'h-8 w-8 text-xs' : size === 'lg' ? 'h-14 w-14 text-xl' : 'h-9 w-9 text-small',
      )}
    >
      {initial}
    </span>
  );
}
