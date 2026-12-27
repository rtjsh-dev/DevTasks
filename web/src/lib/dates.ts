import { DateTime } from 'luxon';
import { isClosed, type Status } from './status';

const LOCALE = 'en-GB';

export const todayIn = (zone: string) => DateTime.now().setZone(zone).toISODate()!;

/** "27 Dec", with the year only when it is not the current one. */
export function shortDate(date: string, today: string) {
  const value = DateTime.fromISO(date, { locale: LOCALE });
  return value.toFormat(date.slice(0, 4) === today.slice(0, 4) ? 'd LLL' : 'd LLL yyyy');
}

/** "Today", "Tomorrow", "Yesterday" or "Sun 28 Dec" */
export function dayName(date: string, today: string) {
  const days = daysBetween(today, date);
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days === -1) return 'Yesterday';
  return date.slice(0, 4) === today.slice(0, 4) ? dayAndWeekday(date) : shortDate(date, today);
}

/** "Sun 28 Dec" */
export const dayAndWeekday = (date: string) => DateTime.fromISO(date, { locale: LOCALE }).toFormat('ccc d LLL');

export const longDate = (moment: string, zone: string) =>
  DateTime.fromISO(moment, { zone, locale: LOCALE }).toFormat('d LLL yyyy');

/** "Sun 28 Dec, 14:00" */
export const dateAndTime = (moment: string, zone: string) => {
  const value = DateTime.fromISO(moment, { zone, locale: LOCALE });
  return value.toFormat(value.hasSame(DateTime.now().setZone(zone), 'year') ? 'ccc d LLL, HH:mm' : 'ccc d LLL yyyy, HH:mm');
};

export const dayOf = (moment: string, zone: string) => DateTime.fromISO(moment, { zone }).toISODate()!;
export const timeOf = (moment: string, zone: string) => DateTime.fromISO(moment, { zone }).toFormat('HH:mm');

export const daysBetween = (from: string, to: string) =>
  Math.round(DateTime.fromISO(to, { zone: 'utc' }).diff(DateTime.fromISO(from, { zone: 'utc' }), 'days').days);

export const addDays = (date: string, days: number) => DateTime.fromISO(date, { zone: 'utc' }).plus({ days }).toISODate()!;

/** "today", "yesterday", "3 days ago", "in 2 days" */
export function relativeDay(date: string, today: string) {
  const days = daysBetween(today, date);
  return new Intl.RelativeTimeFormat(LOCALE, { numeric: 'auto' }).format(days, 'day');
}

const SOON = 2;

export function dueLabel(due: string, status: Status, today: string): { text: string; tone: 'late' | 'soon' | 'plain' } {
  const days = daysBetween(today, due);
  const date = shortDate(due, today);
  // Nothing is waiting on it any more.
  if (isClosed(status)) return { text: `Due ${date}`, tone: 'plain' };
  if (days < 0) return { text: `Overdue since ${date}`, tone: 'late' };
  if (days === 0) return { text: 'Due today', tone: 'soon' };
  if (days === 1) return { text: 'Due tomorrow', tone: 'soon' };
  return { text: `Due ${date}`, tone: days <= SOON ? 'soon' : 'plain' };
}

/** The value for <input type="datetime-local"> that shows a moment on the user's clock, and back again. */
export const toLocalInput = (moment: string, zone: string) => DateTime.fromISO(moment, { zone }).toFormat("yyyy-MM-dd'T'HH:mm");
export const fromLocalInput = (value: string, zone: string) => {
  const date = DateTime.fromISO(value, { zone });
  return date.isValid ? date.toUTC().toISO()! : '';
};

/** The Monday-to-Sunday weeks that cover a month, given as YYYY-MM. */
export function monthGrid(month: string) {
  const first = DateTime.fromISO(`${month}-01`, { zone: 'utc' });
  const start = first.startOf('week');
  const weeks = Math.ceil(first.endOf('month').endOf('week').diff(start, 'weeks').weeks);
  return Array.from({ length: weeks }, (_, week) =>
    Array.from({ length: 7 }, (_, day) => start.plus({ days: week * 7 + day }).toISODate()!),
  );
}

export const monthName = (month: string) => DateTime.fromISO(`${month}-01`, { locale: LOCALE }).toFormat('LLLL yyyy');
export const shiftMonth = (month: string, by: number) =>
  DateTime.fromISO(`${month}-01`, { zone: 'utc' }).plus({ months: by }).toFormat('yyyy-MM');

/** Chrome still reports some zones by names that were replaced years ago. */
const RENAMED_ZONES: Record<string, string> = {
  'Asia/Katmandu': 'Asia/Kathmandu',
  'Asia/Calcutta': 'Asia/Kolkata',
  'Asia/Saigon': 'Asia/Ho_Chi_Minh',
  'Asia/Rangoon': 'Asia/Yangon',
  'Europe/Kiev': 'Europe/Kyiv',
};
const currentName = (zone: string) => RENAMED_ZONES[zone] ?? zone;

export const deviceTimeZone = () => currentName(Intl.DateTimeFormat().resolvedOptions().timeZone);
export const allTimeZones = () => ['UTC', ...Intl.supportedValuesOf('timeZone').map(currentName)];
