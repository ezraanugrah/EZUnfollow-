import { Download, FlaskConical, Inbox, Upload } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useI18n } from '../i18n';
import { Link, type RoutePath } from '../router';
import { useAppStore } from '../store/AppStore';
import { Button } from './ui/Button';
import { type ButtonSize, type ButtonVariant, buttonClass } from './ui/button-class';
import { cx } from './ui/cx';
import { EmptyState } from './ui/Feedback';
import { ConfirmDialog } from './ui/Modal';
import { useToast } from './ui/Toast';

interface PageHeaderProps {
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
}

export function PageHeader({ title, subtitle, actions }: PageHeaderProps) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold tracking-tight text-ink">{title}</h1>
        {subtitle ? <p className="mt-1 max-w-2xl text-sm text-muted">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

interface StatCardProps {
  icon: ReactNode;
  label: string;
  /** Angka terformat; `null` bila belum bisa dihitung. */
  value: string | null;
  hint?: string;
  /** Kartu hitam dengan angka neon — untuk angka yang perlu ditindak. */
  highlight?: boolean;
  to?: RoutePath;
}

export function StatCard({ icon, label, value, hint, highlight, to }: StatCardProps) {
  const className = cx(
    'block rounded-2xl border p-4 transition-[border-color,box-shadow] duration-150 ease-soft md:p-5',
    highlight ? 'border-ink bg-ink' : 'border-line bg-surface shadow-card',
    to && (highlight ? 'hover:shadow-glow' : 'hover:border-ink'),
  );
  const body = (
    <>
      <div className="flex items-start justify-between gap-2">
        <span className={cx('text-small font-medium', highlight ? 'text-white' : 'text-muted')}>{label}</span>
        <span
          aria-hidden="true"
          className={cx(
            'flex h-8 w-8 flex-none items-center justify-center rounded-lg',
            highlight ? 'bg-neon text-ink' : 'bg-ink text-neon',
          )}
        >
          {icon}
        </span>
      </div>
      <p className={cx('tabular mt-2 text-3xl font-bold', highlight ? 'text-neon' : 'text-ink')}>{value ?? '—'}</p>
      {hint ? <p className={cx('mt-1 text-small', highlight ? 'text-ash' : 'text-muted')}>{hint}</p> : null}
    </>
  );
  return to ? (
    <Link to={to} className={className}>
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}

interface LinkButtonProps {
  to: RoutePath;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: ReactNode;
  children: ReactNode;
}

/** Tautan internal bergaya tombol. */
export function LinkButton({ to, variant = 'secondary', size = 'md', icon, children }: LinkButtonProps) {
  return (
    <Link to={to} className={buttonClass(variant, size)}>
      {icon}
      {children}
    </Link>
  );
}

/**
 * Tombol "Coba dengan data contoh". Bila sudah ada data asli, pengguna
 * dimintai konfirmasi dulu karena data contoh menggantikannya.
 */
export function DemoButton({ variant = 'secondary', size = 'md' }: { variant?: ButtonVariant; size?: ButtonSize }) {
  const { t } = useI18n();
  const store = useAppStore();
  const toast = useToast();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setBusy(true);
    try {
      await store.loadDemo();
      toast(t.noData.demoLoaded);
    } catch {
      toast(t.common.error);
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  };

  return (
    <>
      <Button
        variant={variant}
        size={size}
        loading={busy && !confirming}
        icon={<FlaskConical size={16} aria-hidden="true" />}
        onClick={() => (store.hasData && !store.isDemo ? setConfirming(true) : void load())}
      >
        {t.common.useDemo}
      </Button>
      <ConfirmDialog
        open={confirming}
        title={t.noData.demoConfirmTitle}
        body={t.noData.demoConfirmBody}
        confirmLabel={t.noData.demoConfirmAction}
        tone="danger"
        busy={busy}
        onConfirm={() => void load()}
        onCancel={() => setConfirming(false)}
      />
    </>
  );
}

/** Keadaan kosong bersama: belum ada data → arahkan ke Import Data atau data contoh. */
export function NoData({ body }: { body?: string }) {
  const { t } = useI18n();
  return (
    <EmptyState icon={<Inbox size={24} />} title={t.noData.title} body={body ?? t.noData.body}>
      <LinkButton to="/import" variant="primary" icon={<Upload size={16} aria-hidden="true" />}>
        {t.common.importData}
      </LinkButton>
      <DemoButton />
    </EmptyState>
  );
}

interface ExportButtonsProps {
  /** Nama aksi, mis. "Ekspor daftar"; menjadi awalan nama aksesibel tiap tombol. */
  label: string;
  onExport: (format: 'csv' | 'json') => void;
  disabled?: boolean;
  showLabel?: boolean;
}

export function ExportButtons({ label, onExport, disabled, showLabel = true }: ExportButtonsProps) {
  return (
    <div role="group" aria-label={label} className="inline-flex flex-wrap items-center gap-2">
      {showLabel ? <span className="text-small text-muted">{label}</span> : null}
      {(['csv', 'json'] as const).map((format) => (
        <Button
          key={format}
          size="sm"
          disabled={disabled}
          aria-label={`${label}: ${format.toUpperCase()}`}
          icon={<Download size={15} aria-hidden="true" />}
          onClick={() => onExport(format)}
        >
          {format.toUpperCase()}
        </Button>
      ))}
    </div>
  );
}
