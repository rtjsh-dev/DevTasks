'use client';

import { Bell, Download, Flag, Play, StickyNote, Upload, Users, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cx } from '@/lib/cx';
import { addDays, dayAndWeekday, shortDate } from '@/lib/dates';
import { prefersReducedMotion } from '@/lib/motion';
import { STATUS_BG, STATUS_LABELS, type Status } from '@/lib/status';
import { CardFace, stageStyle } from '../board/card';
import { useDeviceToday } from './landing';

const TITLE = 'Write the project report';
/** Days from today. The reminder comes at 9:00 the morning before, as in planReminders on the server: tomorrow. */
const DUE = 2;

/** Milliseconds a finished picture rests before it starts again. */
const REST = 3200;

/**
 * Counts from 0 to `last` over and over while the element is in view, for pictures that build up in scenes.
 * The last scene is the finished picture. It is what shows without scripts, and when less motion is asked for.
 */
function useScenes(last: number, pace: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [scene, setScene] = useState(last);
  useEffect(() => {
    if (!ref.current || prefersReducedMotion()) return;
    let timer: number | undefined;
    const play = (next: number) => {
      setScene(next);
      timer = next < last ? window.setTimeout(play, pace, next + 1) : window.setTimeout(play, REST, 0);
    };
    const observer = new IntersectionObserver(
      ([entry]) => {
        const { isIntersecting, boundingClientRect } = entry!;
        clearTimeout(timer);
        if (isIntersecting) play(0);
        // Out of view it stands still: finished above the window, and ready to start below it.
        else setScene(boundingClientRect.top < 0 ? last : 0);
      },
      // Its top has come up past the lower quarter of the window. That also works where the picture is taller than the window.
      { rootMargin: '0px 0px -25% 0px' },
    );
    observer.observe(ref.current);
    return () => {
      observer.disconnect();
      clearTimeout(timer);
    };
  }, [last, pace]);
  return [ref, scene] as const;
}

const PICTURE = 'mx-auto max-w-md';
/** Goes a little too far and comes back, so things arrive with a bounce. */
const BOUNCE = 'duration-500 ease-[cubic-bezier(0.3,1.5,0.5,1)]';

/** The card from the board, with an outline in the colour of its status. */
function StoryCard({ status, today, children }: { status: Status; today: string; children?: ReactNode }) {
  return (
    <div className="story-card w-full" style={stageStyle(status)}>
      <CardFace today={today} card={{ id: 'story', title: TITLE, status, priority: 'medium', position: 0, day: today, time: '14:00', due: addDays(today, DUE) }} />
      {children}
    </div>
  );
}

/** A line that slides into the card and makes room for itself. */
const Extra = ({ icon: Icon, shown, children }: { icon: LucideIcon; shown: boolean; children: ReactNode }) => (
  <div className={cx('grid transition-[grid-template-rows] duration-500 ease-out', shown ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]')}>
    <div className="overflow-hidden">
      <p className="mx-3 border-t py-2.5 text-sm">
        <span className={cx('flex items-center gap-2 transition-[translate,opacity]', BOUNCE, shown ? 'delay-150' : 'translate-x-10 opacity-0')}>
          <Icon size={16} className="shrink-0 text-muted" /> {children}
        </span>
      </p>
    </div>
  </div>
);

/** The people, a reminder and a note join the card one by one. */
function Details({ today }: { today: string }) {
  const [ref, scene] = useScenes(3, 900);
  const cardAt = (at: number) => (
    <StoryCard status="todo" today={today}>
      <Extra icon={Users} shown={at > 0}>
        Maya and Sam
      </Extra>
      <Extra icon={Bell} shown={at > 1}>
        Reminder tomorrow 9:00
      </Extra>
      <Extra icon={StickyNote} shown={at > 2}>
        Ask about the summary
      </Extra>
    </StoryCard>
  );
  return (
    <div ref={ref} className={cx(PICTURE, 'grid items-start *:[grid-area:1/1]')}>
      {/* Keeps the room of the finished card, so the page does not move. */}
      <div className="invisible">{cardAt(3)}</div>
      {cardAt(scene)}
    </div>
  );
}

function Stop({ icon: Icon, name, when, shown = true, className, align }: { icon: LucideIcon; name: string; when: string; shown?: boolean; className: string; align: string }) {
  return (
    <div className={cx('flex flex-col', align)}>
      <span className="grid size-10 place-items-center *:[grid-area:1/1]">
        <span className="size-3 rounded-full bg-control" />
        <span className={cx('grid size-10 place-items-center rounded-full text-on-stage transition-[scale]', BOUNCE, className, !shown && 'scale-0')}>
          <Icon size={18} className={cx(shown && Icon === Bell && 'ringing')} />
        </span>
      </span>
      <span className={cx('mt-2 flex flex-col text-sm transition-opacity duration-300', align, !shown && 'opacity-0')}>
        <span className="font-bold">{name}</span>
        <span className="text-muted">{when}</span>
      </span>
    </div>
  );
}

/** The line runs from today to the due date. The reminder shows up on the way, and then its message. */
function Timeline({ today }: { today: string }) {
  const [ref, scene] = useScenes(4, 900);
  const due = addDays(today, DUE);
  return (
    <div ref={ref} className={PICTURE}>
      <StoryCard status="doing" today={today} />
      <div className="relative mt-8">
        <span className="absolute inset-x-5 top-[1.1875rem] h-0.5 bg-ink/20" />
        <span
          className="absolute inset-x-5 top-[1.1875rem] h-0.5 origin-left bg-primary transition-transform duration-700 ease-in-out"
          style={{ transform: `scaleX(${scene > 3 ? 1 : scene > 0 ? 0.5 : 0})` }}
        />
        <div className="relative grid grid-cols-3">
          <Stop icon={Play} name="Today" when="14:00" className="bg-doing" align="items-start" />
          <Stop icon={Bell} name="Reminder" when="Tomorrow 9:00" shown={scene > 1} className="bg-[light-dark(#aab4ff,#b0baff)]" align="items-center text-center" />
          <Stop icon={Flag} name="Due" when={dayAndWeekday(due)} shown={scene > 3} className="bg-waiting" align="items-end text-right" />
        </div>
      </div>
      <div className={cx('mt-5 flex gap-3 rounded-panel border bg-surface p-4 transition-[translate,scale,opacity]', BOUNCE, scene < 3 && 'translate-y-6 scale-90 opacity-0')}>
        <Bell size={20} className={cx('mt-0.5 shrink-0', scene > 2 && 'ringing')} />
        <div>
          <p className="font-bold">Due: {TITLE}</p>
          <p className="text-sm text-muted">It is due on {shortDate(due, today)}.</p>
        </div>
      </div>
    </div>
  );
}

/** Tasks finished in the weeks before, and in this one before the report is done. */
const WEEKS = [2, 4, 3, 6, 5, 4];
const MOST = Math.max(...WEEKS);
const heightOf = (count: number) => `${(count / MOST) * 100}%`;
const BAR = 'w-3/5 max-w-8 shrink-0 transition-[height] duration-500 ease-out';

/** The bars grow, the card moves to Done, and then it counts in the bar of this week. */
function Weeks({ today }: { today: string }) {
  const [ref, scene] = useScenes(3, 1000);
  const grown = scene > 0;
  const moved = scene > 1;
  const counted = scene > 2;
  const before = WEEKS.at(-1)!;
  const columns: [Status, number][] = [
    ['doing', moved ? 0 : 1],
    ['done', moved ? before + 1 : before],
  ];
  return (
    <div ref={ref} className={PICTURE}>
      <div className="grid grid-cols-2 gap-3">
        {columns.map(([status, count]) => (
          <p key={status} className="flex h-10 items-center gap-2 rounded-panel bg-hover px-3 font-bold">
            <span className={cx('size-2.5 rounded-full', STATUS_BG[status])} />
            {STATUS_LABELS[status]}
            <span className="font-normal text-muted">{count}</span>
          </p>
        ))}
      </div>
      <div className="mt-2 grid w-[calc(50%-0.375rem)] items-start *:[grid-area:1/1]">
        {/* Keeps the room of the taller card, with its due date marked. */}
        <div className="invisible">
          <StoryCard status="doing" today={today} />
        </div>
        <div className={cx('transition-[translate] duration-700 ease-in-out', moved && 'carried')} style={{ translate: moved ? 'calc(100% + 0.75rem)' : '0px' }}>
          <StoryCard status={moved ? 'done' : 'doing'} today={today} />
        </div>
      </div>
      <div className="mt-6 rounded-panel border bg-surface px-2.5 py-4 sm:px-4">
        <p className="font-bold">Finished each week</p>
        <div className="mt-8 flex h-28 border-b">
          {WEEKS.map((count, index) => {
            const isLatest = index === WEEKS.length - 1;
            const delay = { transitionDelay: grown && !moved ? `${index * 70}ms` : '0ms' };
            return (
              <div key={index} className="flex flex-1 flex-col items-center justify-end">
                {isLatest && (
                  <>
                    <span className={cx('mb-1 text-sm leading-4 font-bold transition-opacity duration-500', !grown && 'opacity-0')}>{counted ? count + 1 : count}</span>
                    <span className={cx(BAR, 'rounded-t-slab bg-done')} style={{ height: counted ? heightOf(1) : '0%' }} />
                  </>
                )}
                <span className={cx(BAR, 'bg-doing', !(isLatest && counted) && 'rounded-t-slab')} style={{ height: grown ? heightOf(count) : '0%', ...delay }} />
              </div>
            );
          })}
        </div>
        <div className="mt-2 flex text-xs text-muted">
          {WEEKS.map((_, index) => {
            const ago = WEEKS.length - 1 - index;
            return (
              <span key={index} className="flex min-w-0 flex-1 justify-center whitespace-nowrap">
                {ago ? shortDate(addDays(today, -7 * ago), today) : 'This week'}
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
}

const STEPS = [
  {
    title: 'Everything about a task in one place',
    text: 'Keep the dates, notes, reminders and the people involved together, so nothing has to be hunted for later.',
    Visual: Details,
  },
  {
    title: 'Nothing slips past',
    text: 'Get a nudge before a due date or a start time, and when something has been waiting on someone else for too long.',
    Visual: Timeline,
  },
  {
    title: 'See how you are doing',
    text: 'Count what you finished each week, how long tasks sit, and which kinds you get through.',
    Visual: Weeks,
  },
];

/** Follows one task from the first detail to the weekly count. The pictures say nothing the text does not. */
export function Features() {
  const today = useDeviceToday();
  return (
    <div className="mx-auto max-w-5xl">
      <ol className="flex flex-col gap-20 lg:gap-36">
        {STEPS.map(({ title, text, Visual }) => (
          <li key={title} className="grid items-center gap-x-16 gap-y-8 lg:grid-cols-2">
            <div className="reveal">
              <h2 className="text-[2rem] leading-10 tracking-[-0.02em]">{title}</h2>
              <p className="mt-3 max-w-prose text-lg leading-7 text-muted">{text}</p>
            </div>
            <div aria-hidden className="glide min-w-0">
              <div className="tray px-3 py-6 sm:p-8">
                <Visual today={today} />
              </div>
            </div>
          </li>
        ))}
      </ol>
      <div className="glide mt-20 lg:mt-32">
        <div className="tray flex flex-wrap items-center justify-between gap-x-10 gap-y-3 px-5 py-5 sm:px-8">
          <div className="min-w-0 flex-1 basis-80">
            <h2 className="text-lg leading-7">Your data stays yours</h2>
            <p className="text-muted">Bring your list in as a CSV file and take it out the same way. Deleting your account deletes everything in it.</p>
          </div>
          <p aria-hidden className="flex gap-6 text-sm text-muted">
            <span className="flex items-center gap-2">
              <Upload size={20} className="nudge-up" /> Import
            </span>
            <span className="flex items-center gap-2">
              <Download size={20} className="nudge-down" /> Export
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}
