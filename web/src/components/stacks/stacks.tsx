'use client';

import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react';
import { cx } from '@/lib/cx';
import { prefersReducedMotion } from '@/lib/motion';
import { STATUS_BG, STATUS_LABELS, STATUSES, type Status } from '@/lib/status';
import { useTheme } from '../theme';
import type { Block, Layout, StacksScene } from './scene';

const LIST = 'Tasks in each status';

interface StacksProps<Item extends Block> {
  /** In board order: the first one of a status lies on top. */
  blocks: Item[];
  layout: Layout;
  nameOf: (block: Item) => string;
  /** `named` is false for the first tap on a touch screen, when the name was not showing yet. Return false to make the block jump on the spot. */
  onSelect: (block: Item, named: boolean) => boolean | void;
  /** Given, a block can be dragged onto another stack to move it there. */
  onMove?: (block: Item, status: Status) => void;
  /** Says what can be done here. Only shown when the 3D view works. */
  hint: ReactNode;
  /** Turns gently on its own. */
  sway?: boolean;
  /** For the stairs: a flag that rises with the share of tasks that is done, and confetti for each one finished. */
  lively?: boolean;
  className?: string;
}

/** How to use stairs whose blocks can be dragged. */
export const DragHint = ({ select }: { select: string }) => (
  <>
    <span className="pointer-coarse:hidden">Drag a block</span>
    <span className="hidden pointer-coarse:inline">Hold a block, then drag it</span> onto another step to move that task, or select it to {select}. Drag the
    empty space to look around.
  </>
);

/**
 * The statuses as stacks of blocks, one block for each task. Drag to turn it.
 * It is an extra way to look at the board, so everything in it can also be done there with a keyboard.
 */
export function Stacks<Item extends Block>({ blocks, layout, nameOf, onSelect, onMove, hint, sway = false, lively = false, className }: StacksProps<Item>) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const names = useRef<HTMLUListElement>(null);
  const tip = useRef<HTMLParagraphElement>(null);
  const scene = useRef<StacksScene>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [hovered, setHovered] = useState<string | null>(null);
  const [target, setTarget] = useState<Status | null>(null);
  const movable = Boolean(onMove);
  const { theme } = useTheme();

  const select = useEffectEvent((id: string, named: boolean) => {
    const block = blocks.find((other) => other.id === id);
    if (block && onSelect(block, named) === false) scene.current?.bounce(id);
  });
  const move = useEffectEvent((id: string, status: Status) => {
    const block = blocks.find((other) => other.id === id);
    if (block) onMove?.(block, status);
  });
  const fill = useEffectEvent((created: StacksScene) => {
    created.readColors();
    created.setBlocks(blocks);
  });

  useEffect(() => {
    let left = false;
    // The 3D library is large, so it loads after the page.
    import('./scene')
      .then(({ createScene }) => {
        if (left || !canvas.current) return;
        const created = createScene({
          canvas: canvas.current,
          layout,
          still: prefersReducedMotion(),
          sway,
          lively,
          onHover: setHovered,
          onSelect: select,
          onMove: movable ? move : undefined,
          onCarry: setTarget,
          onDraw: (stages, block) => {
            stages.forEach(({ x, y }, index) => {
              const name = names.current?.children[index] as HTMLElement | undefined;
              if (name) name.style.transform = `translate(${x}px, ${y}px) translate(-50%, 0)`;
            });
            if (tip.current && block && canvas.current) {
              // Kept inside the picture, also for blocks near the edge.
              const half = tip.current.offsetWidth / 2;
              const x = Math.max(half, Math.min(canvas.current.clientWidth - half, block.x));
              tip.current.style.transform = `translate(${x}px, ${block.y}px) translate(-50%, calc(-100% - 12px))`;
            }
          },
        });
        scene.current = created;
        fill(created);
        setState('ready');
      })
      // No WebGL here, or the download failed. The names and counts are shown as a list instead.
      .catch(() => setState('failed'));
    return () => {
      left = true;
      scene.current?.dispose();
      scene.current = null;
    };
  }, [layout, sway, lively, movable]);

  useEffect(() => scene.current?.setBlocks(blocks), [blocks]);

  useEffect(() => {
    const readColors = () => scene.current?.readColors();
    readColors();
    const device = window.matchMedia('(prefers-color-scheme: dark)');
    device.addEventListener('change', readColors);
    return () => device.removeEventListener('change', readColors);
  }, [theme]);

  const active = blocks.find(({ id }) => id === hovered);
  const failed = state === 'failed';
  const countOf = (status: Status) => blocks.filter((block) => block.status === status).length;
  return (
    <>
      <div className={cx('relative', !failed && className)}>
        {!failed && <canvas ref={canvas} aria-hidden className="absolute inset-0 size-full touch-pan-y text-plinth select-none [-webkit-touch-callout:none]" />}
        {!failed && (
          <ul
            ref={names}
            aria-label={LIST}
            className={cx('pointer-events-none text-sm transition-opacity duration-500 max-sm:hidden', state === 'loading' && 'opacity-0')}
          >
            {STATUSES.map((status) => (
              <li key={status} className={cx('absolute top-0 left-0 whitespace-nowrap', status === target && 'font-bold text-primary')}>
                {STATUS_LABELS[status]} <span className="text-muted">{countOf(status)}</span>
              </li>
            ))}
          </ul>
        )}
        <p
          ref={tip}
          aria-hidden
          className={cx('pointer-events-none absolute top-0 left-0 z-10 rounded-slab bg-surface px-3 py-1.5 text-sm whitespace-nowrap shadow-float', !active && 'invisible')}
        >
          {active && (target ? `Move to ${STATUS_LABELS[target]}` : nameOf(active))}
        </p>
      </div>
      {/* Small screens have no room for names between the blocks. */}
      <ul aria-label={LIST} className={cx('mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm', !failed && 'sm:hidden')}>
        {STATUSES.map((status) => (
          <li key={status} className={cx('flex items-center gap-1.5', status === target && 'font-bold text-primary')}>
            <span aria-hidden className={cx('size-2.5 rounded-full', STATUS_BG[status])} />
            {STATUS_LABELS[status]} <span className="text-muted">{countOf(status)}</span>
          </li>
        ))}
      </ul>
      {!failed && <p className="mt-2 text-sm text-muted">{hint}</p>}
    </>
  );
}
