import type { ComponentProps } from 'react';

interface ButtonProps extends ComponentProps<'button'> {
  variant?: 'primary' | 'secondary';
}

export function Button({ variant = 'primary', type = 'button', className, ...props }: ButtonProps) {
  const classes = ['button', variant === 'secondary' && 'is-secondary', className].filter(Boolean);

  return <button className={classes.join(' ')} type={type} {...props} />;
}
