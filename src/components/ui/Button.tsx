/* Buttons, and links that look like buttons. */
import type { AnchorHTMLAttributes, ButtonHTMLAttributes } from 'react';
import { cn } from '../../utils/cn.ts';

const VARIANT = {
  lane: 'border-transparent bg-lane text-lane-ink',
  crew: 'border-transparent bg-crew text-crew-ink',
  event: 'border-transparent bg-event text-white',
  ghost: 'border-line bg-card text-ink hover:border-ink-2',
};

const SIZE = {
  md: 'min-h-11 px-4 text-base',
  sm: 'min-h-9 px-3 text-sm',
};

interface Style {
  variant: keyof typeof VARIANT;
  size?: keyof typeof SIZE;
  /** Full width, with a gap above */
  block?: boolean;
  className?: string;
}

const buttonClass = ({ variant, size = 'md', block, className }: Style) =>
  cn(
    'inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full border-2 font-bold whitespace-nowrap no-underline hover:brightness-107 active:translate-y-px',
    VARIANT[variant],
    SIZE[size],
    block && 'mt-3 w-full',
    className,
  );

export function Button({
  variant,
  size,
  block,
  className,
  ...props
}: Style & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button className={buttonClass({ variant, size, block, className })} {...props} />;
}

export function ButtonLink({
  variant,
  size,
  block,
  className,
  ...props
}: Style & AnchorHTMLAttributes<HTMLAnchorElement>) {
  return <a className={buttonClass({ variant, size, block, className })} {...props} />;
}
