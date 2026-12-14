import { Search, X } from 'lucide-react';
import { type InputHTMLAttributes, type SelectHTMLAttributes, useEffect, useId, useRef } from 'react';
import { cx } from './cx';

const CONTROL =
  'h-10 w-full rounded-lg border border-line-strong bg-surface text-sm text-ink transition-colors duration-150 ease-soft hover:border-ink focus:border-ink';

interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  label: string;
  placeholder?: string;
  clearLabel: string;
  className?: string;
}

export function SearchInput({ value, onChange, label, placeholder, clearLabel, className }: SearchInputProps) {
  const id = useId();
  return (
    <div className={cx('relative', className)}>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <Search
        size={16}
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted"
      />
      <input
        id={id}
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        className={cx(CONTROL, 'pr-10 pl-9 placeholder:text-muted [&::-webkit-search-cancel-button]:hidden')}
      />
      {value ? (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label={clearLabel}
          className="absolute top-1/2 right-1 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-muted hover:bg-line hover:text-ink"
        >
          <X size={15} aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}

interface SelectOption<T extends string> {
  value: T;
  label: string;
}

interface SelectProps<T extends string> extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'value' | 'onChange'> {
  label: string;
  /** Sembunyikan label secara visual (tetap terbaca pembaca layar). */
  hideLabel?: boolean;
  value: T;
  options: ReadonlyArray<SelectOption<T>>;
  onChange: (value: T) => void;
  wrapperClassName?: string;
}

export function Select<T extends string>({
  label,
  hideLabel,
  value,
  options,
  onChange,
  wrapperClassName,
  className,
  ...rest
}: SelectProps<T>) {
  const id = useId();
  return (
    <div className={wrapperClassName}>
      <label htmlFor={id} className={hideLabel ? 'sr-only' : 'mb-1 block text-small font-medium text-body'}>
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value as T)}
        className={cx(CONTROL, 'pr-8 pl-3', className)}
        {...rest}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  indeterminate?: boolean;
}

/** Kotak centang hitam-neon dengan dukungan keadaan sebagian (indeterminate). */
export function Checkbox({ indeterminate = false, className, ...rest }: CheckboxProps) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate;
  }, [indeterminate]);
  return <input ref={ref} type="checkbox" className={cx('ez-check', className)} {...rest} />;
}
