import { ExternalLink, LoaderCircle } from 'lucide-react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { useI18n } from '../../i18n';
import { profileUrl } from '../../lib/username';
import { type ButtonSize, type ButtonVariant, buttonClass } from './button-class';
import { cx } from './cx';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: ReactNode;
}

export function Button({
  variant = 'secondary',
  size = 'md',
  loading = false,
  icon,
  className,
  children,
  disabled,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonClass(variant, size, className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <LoaderCircle size={16} className="animate-spin" aria-hidden="true" /> : icon}
      {children}
    </button>
  );
}

interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label'> {
  label: string;
  /** Keadaan aktif (mis. favorit terisi); mengisi `aria-pressed`. */
  active?: boolean;
  /** Dipakai di atas permukaan hitam. */
  onDark?: boolean;
}

export function IconButton({ label, active, onDark, className, children, type = 'button', ...rest }: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      aria-pressed={active}
      className={cx(
        'inline-flex h-10 w-10 flex-none items-center justify-center rounded-lg transition-colors duration-150 ease-soft',
        'disabled:pointer-events-none disabled:opacity-45',
        active
          ? 'bg-ink text-neon hover:bg-coal'
          : onDark
            ? 'text-ash hover:bg-coal hover:text-white'
            : 'text-muted hover:bg-line hover:text-ink',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

interface ProfileLinkProps {
  username: string;
  /** `icon`: tombol ikon ringkas. `button`: tombol berlabel. */
  mode?: 'icon' | 'button';
  variant?: ButtonVariant;
  size?: ButtonSize;
  label?: string;
}

/**
 * Tautan ke profil Instagram. URL selalu dibentuk ulang dari username yang
 * sudah tervalidasi dan dibuka di tab baru tanpa referrer.
 */
export function ProfileLink({ username, mode = 'icon', variant = 'secondary', size = 'sm', label }: ProfileLinkProps) {
  const { t, f } = useI18n();
  const accessibleName = f(t.common.openProfileOf, { username });
  if (mode === 'button') {
    return (
      <a
        href={profileUrl(username)}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={accessibleName}
        className={buttonClass(variant, size)}
      >
        <ExternalLink size={15} aria-hidden="true" />
        {label ?? t.common.openProfile}
      </a>
    );
  }
  return (
    <a
      href={profileUrl(username)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={accessibleName}
      title={accessibleName}
      className="inline-flex h-10 w-10 flex-none items-center justify-center rounded-lg text-muted transition-colors duration-150 ease-soft hover:bg-line hover:text-ink"
    >
      <ExternalLink size={17} aria-hidden="true" />
    </a>
  );
}
