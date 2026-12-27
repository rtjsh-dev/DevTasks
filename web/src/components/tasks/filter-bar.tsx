'use client';

import { Search, SlidersHorizontal } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { cx } from '@/lib/cx';
import { DAY_OPTIONS, DUE_OPTIONS, FILTER_KEYS, useFilters, type FilterKey } from '@/lib/filters';
import { useTags } from '@/lib/queries';
import { PRIORITY_LABELS, STATUS_LABELS } from '@/lib/status';
import { Button, controlClass } from '../ui';

/** Lower and lighter than in a form, because the bar sits above the content. */
const LOOK = 'h-10! border-control/50';

function FilterSelect({ label, name, options }: { label: string; name: FilterKey; options: Record<string, string> }) {
  const { filters, setFilters } = useFilters();
  const value = filters[name] ?? '';
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(event) => setFilters({ [name]: event.target.value, ...(name === 'due' && { from: '', to: '' }) })}
      className={cx(controlClass, LOOK, 'md:w-40', value && 'border-primary font-bold')}
    >
      <option value="">{label}</option>
      {Object.entries(options).map(([option, text]) => (
        <option key={option} value={option}>
          {text}
        </option>
      ))}
    </select>
  );
}

function SearchBox() {
  const { filters, setFilters } = useFilters();
  const [text, setText] = useState(filters.q ?? '');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [seen, setSeen] = useState(filters.q);
  // "Clear filters" empties the address, and the box follows.
  if (seen !== filters.q) {
    setSeen(filters.q);
    if (!filters.q) setText('');
  }
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <div className="relative min-w-0 flex-1 md:max-w-80">
      <Search size={16} aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
      <input
        type="search"
        aria-label="Search tasks"
        placeholder="Search tasks"
        maxLength={120}
        value={text}
        onChange={(event) => {
          const next = event.target.value;
          setText(next);
          clearTimeout(timer.current);
          timer.current = setTimeout(() => setFilters({ q: next.trim() }), 250);
        }}
        className={cx(controlClass, LOOK, 'pl-9!')}
      />
    </div>
  );
}

export function FilterBar({ showArchived }: { showArchived?: boolean }) {
  const { filters, setFilters } = useFilters();
  const tags = useTags();
  const [open, setOpen] = useState(false);
  const active = Object.keys(filters).filter((key) => key !== 'q' && key !== 'from' && key !== 'to').length;
  const clear = () => setFilters(Object.fromEntries(FILTER_KEYS.map((key) => [key, ''])));

  return (
    <div role="search" className="mb-4 flex flex-wrap items-center gap-2">
      <SearchBox />
      <Button size="sm" aria-expanded={open} aria-controls="filters" onClick={() => setOpen(!open)}>
        <SlidersHorizontal size={16} aria-hidden /> Filters{active > 0 && ` (${active})`}
      </Button>
      {Object.keys(filters).length > 0 && (
        <Button size="sm" onClick={clear}>
          Clear filters
        </Button>
      )}
      <div id="filters" className={cx('w-full grid-cols-2 gap-2', open ? 'grid md:flex md:flex-wrap' : 'hidden')}>
        <FilterSelect label="Any status" name="status" options={STATUS_LABELS} />
        <FilterSelect label="Any priority" name="priority" options={PRIORITY_LABELS} />
        <FilterSelect label="Any tag" name="tag" options={Object.fromEntries((tags.data ?? []).map((tag) => [tag, tag]))} />
        <FilterSelect label="Any day" name="day" options={DAY_OPTIONS} />
        <FilterSelect label="Any due date" name="due" options={DUE_OPTIONS} />
        {filters.due === 'custom' &&
          (['from', 'to'] as const).map((key) => (
            <input
              key={key}
              type="date"
              aria-label={key === 'from' ? 'Due from' : 'Due until'}
              value={filters[key] ?? ''}
              onChange={(event) => setFilters({ [key]: event.target.value })}
              className={cx(controlClass, LOOK, 'md:w-40')}
            />
          ))}
        {showArchived && <FilterSelect label="Not archived" name="archived" options={{ true: 'Archived', all: 'All' }} />}
      </div>
    </div>
  );
}
