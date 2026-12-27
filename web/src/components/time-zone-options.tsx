'use client';

import { allTimeZones } from '@/lib/dates';

/** Every zone the browser knows, plus the saved one in case the browser uses another name for it. */
export function TimeZoneOptions({ current }: { current: string }) {
  const zones = [...new Set([current, ...allTimeZones()])].sort();
  return zones.map((zone) => (
    <option key={zone} value={zone}>
      {zone.replaceAll('_', ' ')}
    </option>
  ));
}
