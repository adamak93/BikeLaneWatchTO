/* Buttons and button-styled links (.btn in base.css). */
import type { ComponentPropsWithoutRef } from 'react'
import { cx } from '../../utils/classNames'

type Look = {
  /** ghost: outlined (default). crew: the red "Report a crew" style. */
  variant?: 'ghost' | 'crew'
  size?: 'sm'
  /** Full width. */
  block?: boolean
}

const classes = ({ variant = 'ghost', size, block }: Look, className?: string) =>
  cx('btn', `btn-${variant}`, size && `btn-${size}`, block && 'btn-block', className)

type ButtonProps = ComponentPropsWithoutRef<'button'> & Look

export function Button({ variant, size, block, className, type = 'button', ...rest }: ButtonProps) {
  return <button type={type} className={classes({ variant, size, block }, className)} {...rest} />
}

type LinkButtonProps = ComponentPropsWithoutRef<'a'> & Look & {
  /** Opens in a new tab, without passing this page to the other site. */
  external?: boolean
}

export function LinkButton({ variant, size, block, className, external, ...rest }: LinkButtonProps) {
  return (
    <a
      className={classes({ variant, size, block }, className)}
      {...(external && { target: '_blank', rel: 'noopener' })}
      {...rest}
    />
  )
}
