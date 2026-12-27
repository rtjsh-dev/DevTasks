'use client';

import { useEffect, useRef } from 'react';
import { clamp, prefersReducedMotion } from '@/lib/motion';
import type { Status } from '@/lib/status';
import { CardFace, stageStyle, type BoardCard, type CardContext } from './card';

/** How far the card tips back while it is held, and how far a fast drag can lean it, in degrees. */
const REST = 18;
const MOST = 26;
const SIDE = 'absolute bg-(--stage) transition-colors';

/** The card under the pointer: a box with real sides, which leans the way it is being pulled. */
export function LiftedCard({ card, stage, ...context }: { card: BoardCard; /** The column it is over, shown on its sides. */ stage: Status } & CardContext) {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (prefersReducedMotion()) return;
    const pointer = { x: 0, y: 0, known: false };
    const pull = { x: 0, y: 0 };
    const lean = { x: 0, y: 0 };
    let frame = 0;
    const onMove = ({ clientX, clientY }: PointerEvent) => {
      if (pointer.known) {
        pull.x += clientX - pointer.x;
        pull.y += clientY - pointer.y;
      }
      Object.assign(pointer, { x: clientX, y: clientY, known: true });
    };
    const draw = () => {
      lean.x += (clamp(REST - pull.y * 1.4, -MOST, MOST + REST) - lean.x) * 0.16;
      lean.y += (clamp(pull.x * 1.4, -MOST, MOST) - lean.y) * 0.16;
      // The pull fades, so the card swings back once the pointer rests.
      pull.x *= 0.8;
      pull.y *= 0.8;
      if (box.current) box.current.style.transform = `rotateX(${lean.x}deg) rotateY(${lean.y}deg) rotateZ(${lean.y / 6}deg)`;
      frame = requestAnimationFrame(draw);
    };
    window.addEventListener('pointermove', onMove);
    frame = requestAnimationFrame(draw);
    return () => {
      window.removeEventListener('pointermove', onMove);
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div className="cursor-grabbing perspective-[900px]">
      <div ref={box} style={stageStyle(stage)} className="relative transform-3d">
        <CardFace card={card} {...context} className="rounded-slab border bg-surface shadow-[0_28px_36px_-12px_rgb(29_34_51/0.35)]" />
        <span aria-hidden className={`${SIDE} inset-x-0 top-full h-5 origin-top -rotate-x-90`} />
        <span aria-hidden className={`${SIDE} inset-y-0 right-full w-5 origin-right -rotate-y-90 brightness-90`} />
        <span aria-hidden className={`${SIDE} inset-y-0 left-full w-5 origin-left rotate-y-90 brightness-90`} />
      </div>
    </div>
  );
}
