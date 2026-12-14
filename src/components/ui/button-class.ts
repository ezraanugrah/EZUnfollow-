import { cx } from './cx';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'dark';
export type ButtonSize = 'sm' | 'md';

/*
 * Neon selalu berupa isian dengan teks hitam dan garis hitam; saat hover
 * warnanya bertukar (hitam dengan teks neon).
 */
const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'border border-ink bg-neon text-ink hover:bg-ink hover:text-neon',
  secondary: 'border border-ink bg-surface text-ink hover:bg-ink hover:text-white',
  ghost: 'border border-transparent bg-transparent text-ink hover:bg-line',
  danger: 'border border-ink bg-pink text-ink hover:bg-ink hover:text-pink',
  dark: 'border border-ink bg-ink text-neon hover:bg-coal',
};

const SIZES: Record<ButtonSize, string> = {
  sm: 'h-10 gap-1.5 px-3 text-small md:h-9',
  md: 'h-10 gap-2 px-4 text-sm',
};

export function buttonClass(variant: ButtonVariant = 'secondary', size: ButtonSize = 'md', extra?: string): string {
  return cx(
    'inline-flex flex-none items-center justify-center rounded-lg font-semibold whitespace-nowrap',
    'transition-colors duration-150 ease-soft',
    'disabled:pointer-events-none disabled:opacity-45',
    VARIANTS[variant],
    SIZES[size],
    extra,
  );
}
