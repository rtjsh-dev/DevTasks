'use client';

import {
  closestCenter,
  DndContext,
  DragOverlay,
  MeasuringStrategy,
  MouseSensor,
  pointerWithin,
  rectIntersection,
  TouchSensor,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
} from '@dnd-kit/core';
import { arrayMove, SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { ChevronsLeft, ChevronsRight, Plus } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { columnOf, columnsOf, dragInto, type Columns } from '@/lib/board';
import { cx } from '@/lib/cx';
import { isStatus, STATUS_BG, STATUS_LABELS, STATUSES, type Status } from '@/lib/status';
import { moveButtonId, SortableCard, type BoardCard, type CardContext } from './card';
import { LiftedCard } from './lifted-card';

const MAIN: Status[] = ['todo', 'doing', 'waiting', 'done'];
/** Dropped tasks fold to a narrow strip, so they take no room until they are wanted. */
const STRIP = 'dropped-strip';
const DROPPED_TOGGLE = 'dropped-toggle';
const tabId = (status: Status) => `tab-${status}`;

/** Finds the column under the pointer, then the nearest card in it. */
const findTarget: CollisionDetection = (args) => {
  const under = pointerWithin(args);
  const hits = under.length ? under : rectIntersection(args);
  const column = hits.find(({ id }) => isStatus(id));
  if (!column) return hits;
  const cards = args.droppableContainers.filter(({ id, data }) => !isStatus(id) && data.current?.sortable?.containerId === column.id);
  if (!cards.length) return [column];
  return closestCenter({ ...args, droppableContainers: cards }).slice(0, 1);
};

const Dot = ({ status }: { status: Status }) => <span aria-hidden className={cx('size-2.5 shrink-0 rounded-full', STATUS_BG[status])} />;
const Count = ({ children }: { children: number }) => <span className="font-normal text-muted">{children}</span>;
const HEADER = 'flex h-10 w-full items-center gap-2 rounded-panel bg-hover px-3 text-base';

interface ColumnProps {
  status: Status;
  ids: string[];
  onAdd?: (status: Status) => void;
  /** Makes the heading a button that folds the column away. */
  onFold?: () => void;
  /** Only the heading that is on screen may be found by its id. */
  foldId?: string;
  className?: string;
  children: ReactNode;
}

function Column({ status, ids, onAdd, onFold, foldId, className, children }: ColumnProps) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  const count = ids.length;
  const heading = (
    <>
      <Dot status={status} />
      {STATUS_LABELS[status]}
      <Count>{count}</Count>
    </>
  );
  return (
    <section
      ref={setNodeRef}
      aria-label={`${STATUS_LABELS[status]}, ${count} ${count === 1 ? 'task' : 'tasks'}`}
      className={cx('flex flex-col rounded-panel', isOver && !count && 'bg-hover', className)}
    >
      <h2 className="shrink-0 max-sm:hidden">
        {onFold ? (
          <button type="button" id={foldId} aria-expanded onClick={onFold} className={HEADER}>
            {heading}
            <ChevronsRight size={16} className="ml-auto" aria-hidden />
          </button>
        ) : (
          <span className={HEADER}>{heading}</span>
        )}
      </h2>
      <SortableContext id={status} items={ids} strategy={verticalListSortingStrategy}>
        <ul className="relative flex min-h-2 flex-col gap-2 overflow-y-auto pt-2 pb-2">{children}</ul>
      </SortableContext>
      {onAdd && (
        <button
          type="button"
          onClick={() => onAdd(status)}
          className="flex h-10 shrink-0 items-center gap-2 rounded-panel px-3 text-sm text-muted hover:bg-hover hover:text-ink"
        >
          <Plus size={16} aria-hidden /> Add<span className="sr-only"> to {STATUS_LABELS[status]}</span>
        </button>
      )}
    </section>
  );
}

/** A card held over the strip opens it. */
function DroppedStrip({ count, onOpen }: { count: number; onOpen: () => void }) {
  const { setNodeRef } = useDroppable({ id: STRIP });
  return (
    <button
      ref={setNodeRef}
      id={DROPPED_TOGGLE}
      type="button"
      aria-expanded={false}
      onClick={onOpen}
      className="flex w-11 shrink-0 flex-col items-center gap-3 rounded-panel bg-hover py-3 font-bold outline-offset-[-2px] hover:bg-line max-sm:hidden"
    >
      <ChevronsLeft size={16} aria-hidden />
      <span className="flex items-center gap-2 [writing-mode:vertical-rl]">
        {STATUS_LABELS.dropped} <Count>{count}</Count>
      </span>
      <Dot status="dropped" />
    </button>
  );
}

interface BoardProps extends CardContext {
  cards: BoardCard[];
  onMove: (id: string, status: Status, beforeId: string | null) => void;
  /** Leave out on boards that cannot be added to. */
  onAdd?: (status: Status) => void;
  /** Brings a stage on screen. Pass a new object to do it again. */
  show?: { status: Status };
  className?: string;
}

export function Board({ cards, onMove, onAdd, show, className, ...context }: BoardProps) {
  // While a card is dragged, the board shows this copy and ignores new data.
  const [drag, setDrag] = useState<{ id: string; columns: Columns } | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const [isDroppedOpen, setDroppedOpen] = useState(false);
  /** Phones show one status at a time. */
  const [tab, setTab] = useState<Status>('todo');
  const [shown, setShown] = useState(show);
  if (show && show !== shown) {
    setShown(show);
    setTab(show.status);
    if (show.status === 'dropped') setDroppedOpen(true);
  }
  const refocus = useRef<string | null>(null);

  const saved = useMemo(() => columnsOf(cards), [cards]);
  const byId = useMemo(() => new Map(cards.map((card) => [card.id, card])), [cards]);
  const columns = drag?.columns ?? saved;
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // A short press first, so a finger can still scroll the board.
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
  );

  useEffect(() => {
    if (!refocus.current) return;
    // The card may have gone to a column that is not on screen. Then the way to that column gets the focus.
    const places = [moveButtonId(refocus.current), DROPPED_TOGGLE, tabId(tab)].map((id) => document.getElementById(id));
    places.find((element) => element?.offsetParent)?.focus();
    refocus.current = null;
  }, [cards, tab]);

  const nameOf = (id: string) => {
    const card = byId.get(id);
    return card ? card.title : 'The card';
  };
  const moveByMenu = (id: string, status: Status, beforeId: string | null, message: string) => {
    refocus.current = id;
    setAnnouncement(message);
    onMove(id, status, beforeId);
  };

  const handleOver = ({ active, over }: DragOverEvent) => {
    if (!over || !drag) return;
    if (over.id === STRIP) {
      setDroppedOpen(true);
      return;
    }
    const id = String(active.id);
    const from = columnOf(drag.columns, id);
    const to = isStatus(over.id) ? over.id : columnOf(drag.columns, String(over.id));
    if (!to || from === to) return;
    const overIndex = drag.columns[to].indexOf(String(over.id));
    const activeTop = active.rect.current.translated?.top ?? 0;
    const isBelow = activeTop > over.rect.top + over.rect.height / 2;
    const index = overIndex === -1 ? drag.columns[to].length : overIndex + (isBelow ? 1 : 0);
    setDrag({ id, columns: dragInto(drag.columns, id, to, index) });
  };

  const handleEnd = ({ active, over }: DragEndEvent) => {
    const id = String(active.id);
    const status = drag && columnOf(drag.columns, id);
    setDrag(null);
    // Let go over the strip before it opened: nothing moves.
    if (!drag || !status || !over || over.id === STRIP) return;
    let ids = drag.columns[status];
    const overIndex = ids.indexOf(String(over.id));
    if (overIndex !== -1) ids = arrayMove(ids, ids.indexOf(id), overIndex);
    if (ids.join() === saved[status].join()) return;
    setAnnouncement(`${nameOf(id)} moved to ${STATUS_LABELS[status]}.`);
    onMove(id, status, ids[ids.indexOf(id) + 1] ?? null);
  };

  const cardsOf = (status: Status) => {
    const ids = columns[status];
    return ids.map((id, index) => {
      const card = byId.get(id);
      if (!card) return null;
      return (
        <SortableCard
          key={id}
          card={card}
          stage={status}
          {...context}
          onMove={(to) => moveByMenu(id, to, columns[to][0] ?? null, `${nameOf(id)} moved to ${STATUS_LABELS[to]}.`)}
          onUp={index > 0 ? () => moveByMenu(id, status, ids[index - 1]!, `${nameOf(id)} moved up.`) : undefined}
          onDown={index < ids.length - 1 ? () => moveByMenu(id, status, ids[index + 2] ?? null, `${nameOf(id)} moved down.`) : undefined}
        />
      );
    });
  };
  const width = 'w-full sm:w-64 sm:shrink-0 xl:w-auto xl:min-w-0 xl:flex-1 xl:shrink';

  const dragged = drag && byId.get(drag.id);
  return (
    <DndContext
      id="board"
      sensors={sensors}
      collisionDetection={findTarget}
      // The dropped column can open during a drag, which moves the other columns.
      measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
      onDragStart={({ active }) => setDrag({ id: String(active.id), columns: saved })}
      onDragOver={handleOver}
      onDragEnd={handleEnd}
      onDragCancel={() => setDrag(null)}
      accessibility={{
        screenReaderInstructions: { draggable: '' },
        announcements: { onDragStart: () => '', onDragOver: () => '', onDragEnd: () => '', onDragCancel: () => '' },
      }}
    >
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
      <div role="group" aria-label="Status to show" className="-mx-4 mb-3 flex gap-1 overflow-x-auto px-4 sm:hidden">
        {STATUSES.map((status) => (
          <button
            key={status}
            id={tabId(status)}
            type="button"
            aria-pressed={tab === status}
            onClick={(event) => {
              setTab(status);
              event.currentTarget.scrollIntoView({ inline: 'center', block: 'nearest' });
            }}
            className={cx(
              'flex h-10 shrink-0 items-center gap-2 rounded-panel px-3 text-sm outline-offset-[-2px]',
              tab === status ? 'bg-surface font-bold shadow-sm' : 'text-muted',
            )}
          >
            <Dot status={status} />
            {STATUS_LABELS[status]}
            <Count>{columns[status].length}</Count>
          </button>
        ))}
      </div>
      {/* Relative, so text for screen readers stays inside the part that scrolls. */}
      <div className={cx('relative flex gap-3 sm:overflow-x-auto', className)}>
        {MAIN.map((status) => (
          <Column key={status} status={status} ids={columns[status]} onAdd={onAdd} className={cx(width, tab !== status && 'max-sm:hidden')}>
            {cardsOf(status)}
          </Column>
        ))}
        {!isDroppedOpen && <DroppedStrip count={columns.dropped.length} onOpen={() => setDroppedOpen(true)} />}
        <Column
          status="dropped"
          ids={columns.dropped}
          onFold={() => setDroppedOpen(false)}
          foldId={isDroppedOpen ? DROPPED_TOGGLE : undefined}
          className={cx(width, tab !== 'dropped' && 'max-sm:hidden', !isDroppedOpen && 'sm:hidden')}
        >
          {cardsOf('dropped')}
        </Column>
      </div>
      <DragOverlay dropAnimation={null}>
        {dragged && <LiftedCard card={dragged} stage={columnOf(columns, dragged.id) ?? dragged.status} {...context} />}
      </DragOverlay>
    </DndContext>
  );
}
