import type { AnchorHTMLAttributes, ButtonHTMLAttributes } from 'react';
import s from './ui.module.css';

type Variant = 'crew' | 'lane' | 'ghost';
interface Style {
  variant?: Variant;
  small?: boolean;
  block?: boolean;
}

const classes = ({ variant = 'ghost', small, block }: Style, extra?: string) =>
  [s.btn, s[variant], small && s.sm, block && s.block, extra].filter(Boolean).join(' ');

export function Button({
  variant,
  small,
  block,
  className,
  type = 'button',
  ...rest
}: Style & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type={type} className={classes({ variant, small, block }, className)} {...rest} />;
}

/** A link styled as a button. Outside links open in a new tab. */
export function LinkButton({
  variant,
  small,
  block,
  className,
  ...rest
}: Style & AnchorHTMLAttributes<HTMLAnchorElement>) {
  const external = rest.href?.startsWith('http');
  return (
    <a
      className={classes({ variant, small, block }, className)}
      {...(external ? { target: '_blank', rel: 'noopener' } : {})}
      {...rest}
    />
  );
}
