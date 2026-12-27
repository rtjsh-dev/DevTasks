'use client';

import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { CalendarDays, Ellipsis } from 'lucide-react';
import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';
import { cx } from '@/lib/cx';
import type { Status } from '@/lib/status';
import type { Task } from '@/lib/types';
import { IconButton } from '../ui';
import { Due, HighTag, When } from './due';
import { MoveMenu } from './move-menu';

export type BoardCard = Pick<Task, 'id' | 'title' | 'day' | 'time' | 'due' | 'priority' | 'status' | 'position'> & {
  /** Added by a visitor of the start page, next to the made-up ones. */
  isOwn?: boolean;
};

export interface CardContext {
  today: string;
  /** Leave out to show cards that do not open. */
  linkTo?: (id: string) => string;
}

/** Sets the colour of a card's thickness. */
export const stageStyle = (status: Status) => ({ '--stage': `var(--color-${status})` }) as CSSProperties;

export function CardFace({ card, today, linkTo, menu, className }: { card: BoardCard; menu?: ReactNode; className?: string } & CardContext) {
  return (
    <div className={cx('p-3', className)}>
      <div className="flex items-start gap-3">
        <h3 className="min-w-0 flex-1 leading-5 break-words">
          {linkTo ? (
            <Link href={linkTo(card.id)} draggable={false} className="hover:underline">
              {card.title}
            </Link>
          ) : (
            card.title
          )}
        </h3>
        {menu}
      </div>
      {(card.day || card.due || card.priority === 'high' || card.isOwn) && (
        <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
          {card.day && (
            <span title="The day you plan to do it" className="flex items-center gap-1.5">
              <CalendarDays size={14} aria-hidden className="shrink-0 text-muted" />
              <span className="sr-only">Planned for </span>
              <When day={card.day} time={card.time} today={today} />
            </span>
          )}
          {card.due && <Due icon due={card.due} status={card.status} today={today} />}
          {card.priority === 'high' && <HighTag />}
          {card.isOwn && <span className="rounded-slab bg-primary/12 px-2 text-xs leading-5 font-bold text-ink">Yours</span>}
        </p>
      )}
    </div>
  );
}

interface SortableCardProps extends CardContext {
  card: BoardCard;
  /** The column it is in, which is a new one while it is dragged. */
  stage: Status;
  onMove: (status: Status) => void;
  onUp?: () => void;
  onDown?: () => void;
}

export const moveButtonId = (id: string) => `move-${id}`;

export function SortableCard({ card, stage, onMove, onUp, onDown, ...context }: SortableCardProps) {
  const { setNodeRef, listeners, transform, transition, isDragging } = useSortable({ id: card.id });
  return (
    <li
      ref={setNodeRef}
      {...listeners}
      style={{ ...stageStyle(stage), transform: CSS.Translate.toString(transform), transition }}
      className={cx('cursor-grab touch-manipulation select-none', isDragging && 'opacity-40')}
    >
      <CardFace
        card={card}
        {...context}
        className="slab hover:-translate-y-0.5 hover:[--edge:5px]"
        menu={
          <MoveMenu
            ordered
            status={card.status}
            onMove={onMove}
            onUp={onUp}
            onDown={onDown}
            trigger={
              <IconButton id={moveButtonId(card.id)} label={`Move ${card.title}`} className="-my-2.5 -mr-2">
                <Ellipsis size={20} aria-hidden />
              </IconButton>
            }
          />
        }
      />
    </li>
  );
}
