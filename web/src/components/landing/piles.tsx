import type { CSSProperties } from 'react';
import { cx } from '@/lib/cx';
import type { Status } from '@/lib/status';

/** Stacks of blocks like those on the stairs, standing on the step the page ends with. Only a picture, drawn without scripts. */
export function Piles({ piles, className }: { piles: [Status, number][]; className?: string }) {
  return (
    <div aria-hidden className={cx('piles', className)}>
      {piles.map(([status, count]) => (
        <div key={status} className="pile" style={{ '--stage': `var(--color-${status})`, '--count': count } as CSSProperties}>
          <span className="pile-cast" />
          {Array.from({ length: count }, (_, index) => (
            <div key={index} className="pile-block" style={{ '--index': index } as CSSProperties}>
              <span />
              <span />
              <span />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
