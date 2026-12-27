'use client';

import { ArrowDown, ArrowUp } from 'lucide-react';
import { useRef, type ReactNode } from 'react';
import { cx } from '@/lib/cx';
import { STATUS_BG, STATUS_LABELS, STATUSES, type Status } from '@/lib/status';
import { Menu, MenuItem, MenuLabel, MenuSeparator } from '../menu';

interface MoveMenuProps {
  trigger: ReactNode;
  status: Status;
  onMove: (status: Status) => void;
  /** Steps within the column. Leave out where order is not shown. */
  onUp?: () => void;
  onDown?: () => void;
  ordered?: boolean;
  align?: 'start' | 'end';
}

/** The way to move a card without dragging it. */
export function MoveMenu({ trigger, status, onMove, onUp, onDown, ordered, align }: MoveMenuProps) {
  const moved = useRef(false);
  const run = (action?: () => void) => () => {
    moved.current = true;
    action?.();
  };
  return (
    <Menu
      trigger={trigger}
      align={align}
      onCloseAutoFocus={(event) => {
        // The board puts focus on the card in its new place.
        if (moved.current && ordered) event.preventDefault();
        moved.current = false;
      }}
    >
      <MenuLabel>Move to</MenuLabel>
      {STATUSES.map((option) => (
        <MenuItem key={option} disabled={option === status} onSelect={run(() => onMove(option))}>
          <span aria-hidden className={cx('size-2.5 rounded-full', STATUS_BG[option])} />
          {STATUS_LABELS[option]}
          {option === status && <span className="ml-auto text-sm">Now</span>}
        </MenuItem>
      ))}
      {ordered && (
        <>
          <MenuSeparator />
          <MenuItem disabled={!onUp} onSelect={run(onUp)}>
            <ArrowUp size={16} aria-hidden /> Move up
          </MenuItem>
          <MenuItem disabled={!onDown} onSelect={run(onDown)}>
            <ArrowDown size={16} aria-hidden /> Move down
          </MenuItem>
        </>
      )}
    </Menu>
  );
}
