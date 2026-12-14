import { CircleSlash } from 'lucide-react';
import type { ReactNode } from 'react';
import { useI18n } from '../../i18n';
import { cx } from './cx';

interface ProgressBarProps {
  /** 0..1 */
  value: number;
  label: string;
  /** Dipakai di atas permukaan hitam. */
  onDark?: boolean;
}

/** Batang progres: trek netral, isi neon berbingkai hitam (neon polos di atas permukaan hitam). */
export function ProgressBar({ value, label, onDark }: ProgressBarProps) {
  const percent = Math.round(Math.max(0, Math.min(1, value)) * 100);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      className={cx('h-3 w-full overflow-hidden rounded-full', onDark ? 'bg-coal-line' : 'bg-line')}
    >
      <div
        className={cx(
          'h-full rounded-full bg-neon transition-[width] duration-200 ease-soft',
          !onDark && percent > 0 && 'border-2 border-ink',
        )}
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  body?: ReactNode;
  children?: ReactNode;
  /** Garis putus-putus untuk keadaan "memang tidak ada". */
  dashed?: boolean;
  compact?: boolean;
  /** Tingkat judul; bawaan `h2`. */
  level?: 'h2' | 'h3';
}

export function EmptyState({ icon, title, body, children, dashed, compact, level: Heading = 'h2' }: EmptyStateProps) {
  return (
    <div
      className={cx(
        'flex flex-col items-center rounded-2xl text-center',
        compact ? 'px-4 py-8' : 'px-6 py-12',
        dashed ? 'border border-dashed border-line-strong bg-soft' : 'border border-line bg-surface shadow-card',
      )}
    >
      <span
        aria-hidden="true"
        className="flex h-12 w-12 items-center justify-center rounded-2xl bg-ink text-neon"
      >
        {icon}
      </span>
      <Heading className="mt-4 text-h3 font-semibold text-ink">{title}</Heading>
      {body ? <p className="mt-1 max-w-md text-small text-muted">{body}</p> : null}
      {children ? <div className="mt-5 flex flex-wrap items-center justify-center gap-2">{children}</div> : null}
    </div>
  );
}

/** "Data Tidak Tersedia" — data memang tidak ada di ekspor; tidak pernah diganti angka karangan. */
export function DataUnavailable({ body, children }: { body: ReactNode; children?: ReactNode }) {
  const { t } = useI18n();
  return (
    <EmptyState
      dashed
      compact
      level="h3"
      icon={<CircleSlash size={22} />}
      title={t.common.dataUnavailable}
      body={body}
    >
      {children}
    </EmptyState>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cx('animate-soft-pulse rounded-lg bg-line', className)} />;
}

/** Catatan berlatar lembut dengan ikon, mis. batasan data atau privasi. */
export function Note({ icon, children, tone = 'soft' }: { icon: ReactNode; children: ReactNode; tone?: 'soft' | 'neon' | 'pink' }) {
  return (
    <div
      className={cx(
        'flex items-start gap-3 rounded-xl border px-4 py-3 text-small',
        tone === 'neon' && 'border-ink bg-neon-soft text-ink',
        tone === 'pink' && 'border-ink bg-pink-soft text-ink',
        tone === 'soft' && 'border-line bg-soft text-body',
      )}
    >
      <span aria-hidden="true" className="mt-0.5 flex-none text-ink">
        {icon}
      </span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
