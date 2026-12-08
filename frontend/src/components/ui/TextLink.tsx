import type { ComponentProps } from 'react';
import { Link } from 'react-router';
import { cx } from '../../lib/cx';

/** An in-app text link in the accent colour, underlined on hover. */
export function TextLink({ className, ...props }: ComponentProps<typeof Link>) {
  return (
    <Link
      className={cx(
        'font-medium text-accent underline-offset-4 hover:text-accent-strong hover:underline',
        className,
      )}
      {...props}
    />
  );
}
