/* A round on/off toggle. Pass aria-pressed: it shows dark while on. */
import type { ButtonHTMLAttributes } from 'react';
import { cn } from '../../utils/cn.ts';

export function Chip({
  small = false,
  className,
  ...props
}: { small?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      className={cn(
        'inline-flex cursor-pointer items-center gap-1 rounded-full border-[1.5px] border-line bg-card px-3.5 text-sm font-bold whitespace-nowrap text-ink hover:border-ink-2 aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-bg',
        small ? 'min-h-8' : 'min-h-9 shadow-card',
        className,
      )}
      {...props}
    />
  );
}
