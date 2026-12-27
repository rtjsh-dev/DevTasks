import { STATUSES, type Status } from './status';

interface Card {
  id: string;
  status: Status;
  position: number;
}

export type Columns = Record<Status, string[]>;

const inOrder = (a: Card, b: Card) => a.position - b.position || (a.id < b.id ? -1 : 1);

export function columnsOf(cards: Card[]): Columns {
  const columns = Object.fromEntries(STATUSES.map((status) => [status, [] as string[]])) as Columns;
  for (const card of [...cards].sort(inOrder)) columns[card.status].push(card.id);
  return columns;
}

export const columnOf = (columns: Columns, id: string) => STATUSES.find((status) => columns[status].includes(id));

/** Puts a card directly before `beforeId`, or last in the column when that is null. Mirrors the server. */
export function applyMove<T extends Card>(cards: T[], id: string, status: Status, beforeId: string | null): T[] {
  const card = cards.find((other) => other.id === id);
  if (!card) return cards;
  const rest = cards.filter((other) => other.id !== id);
  const column = rest.filter((other) => other.status === status).sort(inOrder);
  const found = column.findIndex((other) => other.id === beforeId);
  const index = found === -1 ? column.length : found;
  const previous = column[index - 1]?.position;
  const next = column[index]?.position;

  let position = 0;
  if (previous !== undefined && next !== undefined) position = (previous + next) / 2;
  else if (previous !== undefined) position = previous + 1024;
  else if (next !== undefined) position = next - 1024;

  return [...rest, { ...card, status, position }].sort(inOrder);
}

/** Moves an id to another column while it is being dragged. */
export function dragInto(columns: Columns, id: string, to: Status, index: number): Columns {
  const from = columnOf(columns, id);
  if (!from) return columns;
  const without = { ...columns, [from]: columns[from].filter((other) => other !== id) };
  return { ...without, [to]: [...without[to].slice(0, index), id, ...without[to].slice(index)] };
}
