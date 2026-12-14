import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from './cx';

interface CardProps extends HTMLAttributes<HTMLElement> {
  /** `dark`: permukaan hitam untuk sorotan (grafik, angka penting). */
  tone?: 'light' | 'dark';
  padded?: boolean;
  as?: 'section' | 'div' | 'article';
}

export function Card({ tone = 'light', padded = true, as: Tag = 'section', className, children, ...rest }: CardProps) {
  return (
    <Tag
      className={cx(
        'rounded-2xl border',
        tone === 'dark' ? 'border-ink bg-ink text-ash' : 'border-line bg-surface shadow-card',
        padded && 'p-5 md:p-6',
        className,
      )}
      {...rest}
    >
      {children}
    </Tag>
  );
}

interface CardHeaderProps {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  tone?: 'light' | 'dark';
  /** Tingkat judul; bawaan `h2`. */
  level?: 'h2' | 'h3';
  id?: string;
}

export function CardHeader({ title, description, actions, tone = 'light', level: Heading = 'h2', id }: CardHeaderProps) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
      <div className="min-w-0">
        <Heading id={id} className={cx('text-lg font-semibold', tone === 'dark' ? 'text-white' : 'text-ink')}>
          {title}
        </Heading>
        {description ? (
          <p className={cx('mt-0.5 text-small', tone === 'dark' ? 'text-ash' : 'text-muted')}>{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}
