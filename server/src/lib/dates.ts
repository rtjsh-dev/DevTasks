import { DateTime, IANAZone } from 'luxon';

export const isTimeZone = (zone: string) => IANAZone.isValidZone(zone);

/** Today's date, as YYYY-MM-DD, where the user lives. */
export const todayIn = (zone: string, now = new Date()) => DateTime.fromJSDate(now, { zone }).toISODate()!;

/** The moment a clock in `zone` shows `hour`:00 on a YYYY-MM-DD date, moved by `days`. */
export const atHour = (date: string, hour: number, zone: string, days = 0) =>
  DateTime.fromISO(date, { zone }).plus({ days }).set({ hour }).toJSDate();

export const isIsoDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && DateTime.fromISO(value).isValid;

export const formatDate = (date: string) => DateTime.fromISO(date).toFormat('ccc d LLL yyyy');

export const formatMoment = (date: Date, zone: string) =>
  DateTime.fromJSDate(date, { zone }).toFormat("ccc d LLL yyyy 'at' HH:mm");

/** The moment a clock in `zone` shows `time` (HH:MM) on a YYYY-MM-DD date. */
export const atTime = (date: string, time: string, zone: string) => DateTime.fromISO(`${date}T${time}`, { zone }).toJSDate();

export const isTime = (value: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
