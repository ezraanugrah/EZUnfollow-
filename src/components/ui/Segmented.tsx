import { type KeyboardEvent, useRef } from 'react';
import { cx } from './cx';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  /** Angka kecil di samping label (sudah terformat). */
  count?: string;
}

interface SegmentedProps<T extends string> {
  /** `tabs` untuk berpindah panel; `radio` untuk memilih satu nilai filter. */
  kind?: 'tabs' | 'radio';
  label: string;
  options: ReadonlyArray<SegmentOption<T>>;
  value: T;
  onChange: (value: T) => void;
  /** Awalan id untuk menghubungkan tab dengan panelnya (`<prefix>-panel-<value>`). */
  idPrefix?: string;
  className?: string;
}

/** Grup pil: aktif = hitam dengan teks neon. Mendukung panah kiri/kanan, Home, dan End. */
export function Segmented<T extends string>({
  kind = 'radio',
  label,
  options,
  value,
  onChange,
  idPrefix,
  className,
}: SegmentedProps<T>) {
  const container = useRef<HTMLDivElement>(null);
  const isTabs = kind === 'tabs';

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = options.findIndex((option) => option.value === value);
    let next: number;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (index + 1) % options.length;
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (index - 1 + options.length) % options.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = options.length - 1;
    else return;
    event.preventDefault();
    const target = options[next];
    if (!target) return;
    onChange(target.value);
    container.current?.querySelectorAll<HTMLButtonElement>('button')[next]?.focus();
  };

  return (
    <div
      ref={container}
      role={isTabs ? 'tablist' : 'radiogroup'}
      aria-label={label}
      onKeyDown={onKeyDown}
      className={cx('inline-flex max-w-full flex-wrap gap-1 rounded-xl border border-line bg-surface p-1', className)}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role={isTabs ? 'tab' : 'radio'}
            id={isTabs && idPrefix ? `${idPrefix}-tab-${option.value}` : undefined}
            aria-controls={isTabs && idPrefix ? `${idPrefix}-panel-${option.value}` : undefined}
            aria-selected={isTabs ? selected : undefined}
            aria-checked={isTabs ? undefined : selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(option.value)}
            className={cx(
              'inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-small font-medium whitespace-nowrap transition-colors duration-150 ease-soft',
              selected ? 'bg-ink text-neon' : 'text-body hover:bg-line',
            )}
          >
            {option.label}
            {option.count !== undefined ? (
              <span className={cx('tabular text-xs', selected ? 'text-white' : 'text-muted')}>{option.count}</span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
