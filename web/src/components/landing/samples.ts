import type { Priority } from '@/lib/types';
import type { Status } from '@/lib/status';

interface Sample {
  title: string;
  status: Status;
  priority?: Priority;
  /** Days from today to the day it is planned for. Left out is today, null is no day. */
  on?: number | null;
  /** When it starts on that day, HH:MM. */
  time?: string;
  /** Days from today to the last day it can be done. */
  due?: number;
}

/** Made-up days for the start page. */
export const SAMPLE_DAYS = {
  student: [
    { title: 'Revise chapter 4 for the physics test', status: 'todo', priority: 'high', time: '09:00', due: 1 },
    { title: 'Finish the maths assignment', status: 'todo', due: 3 },
    { title: 'Buy a new notebook', status: 'todo', on: 1 },
    { title: 'Write the project report', status: 'doing', priority: 'high', due: 4 },
    { title: 'Practise the presentation', status: 'doing', time: '16:00' },
    { title: 'Scholarship office to reply', status: 'waiting', on: null },
    { title: 'Return the library books', status: 'done' },
    { title: 'Join the chess club trial', status: 'dropped', on: null },
  ],
  work: [
    { title: 'Send the weekly report', status: 'todo', priority: 'high', time: '16:00', due: 0 },
    { title: 'Review the new pull request', status: 'todo', time: '11:00' },
    { title: 'Book the meeting room', status: 'todo', on: 1 },
    { title: 'Prepare slides for Monday', status: 'doing', due: 2 },
    { title: 'Fix the sign-in bug', status: 'doing', priority: 'high' },
    { title: 'Client to approve the new design', status: 'waiting', on: null },
    { title: 'Team stand-up', status: 'done', time: '09:30' },
    { title: 'Rewrite the old wiki', status: 'dropped', on: null },
  ],
  home: [
    { title: 'Pay the internet bill', status: 'todo', priority: 'high', due: 1 },
    { title: 'Buy vegetables', status: 'todo', time: '18:00' },
    { title: 'Call the plumber', status: 'todo', on: 1 },
    { title: 'Clean the kitchen', status: 'doing' },
    { title: 'Sort the old photos', status: 'doing' },
    { title: 'Parcel from the post office', status: 'waiting', on: null },
    { title: 'Morning walk', status: 'done', time: '06:30' },
    { title: 'Paint the fence', status: 'dropped', on: null },
  ],
} satisfies Record<string, Sample[]>;

export type SampleDay = keyof typeof SAMPLE_DAYS;
export const SAMPLE_OPTIONS = [
  ['student', 'Student'],
  ['work', 'At work'],
  ['home', 'At home'],
] as const satisfies [SampleDay, string][];
export const samplesOf = (day: SampleDay): Sample[] => SAMPLE_DAYS[day];
