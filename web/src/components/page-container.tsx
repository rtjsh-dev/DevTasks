import type { ComponentProps } from 'react';
import { cx } from '@/lib/cx';

/** The widths include the space at the sides, so a header and the page below it line up. */
const SIZES = {
  wide: 'max-w-[1600px]',
  /** For forms and lists that are read from top to bottom. */
  narrow: 'max-w-[54rem]',
};

interface PageContainerProps extends ComponentProps<'div'> {
  as?: 'div' | 'main' | 'section';
  size?: keyof typeof SIZES;
}

/** The one column that headers and pages sit in, centred in the window. Pages do not set a width or side space of their own. */
export const PageContainer = ({ as: Tag = 'div', size = 'wide', className, ...props }: PageContainerProps) => (
  <Tag {...props} className={cx('mx-auto w-full min-w-0 px-4 md:px-8 xl:px-12', SIZES[size], className)} />
);
