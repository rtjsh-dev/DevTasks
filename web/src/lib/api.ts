export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields: Record<string, string> = {},
    readonly details: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

const OFFLINE = 'DevTasks could not be reached. Check your connection and try again.';

export async function api<T = void>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const { method = 'GET', body } = options;
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'offline', OFFLINE);
  }
  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => null);
  if (response.ok && data) return data as T;
  const { code = 'server_error', message = OFFLINE, fields = {}, ...details } = data?.error ?? {};
  throw new ApiError(response.status, code, message, fields, details);
}

/**
 * Opens a page with a full load. Used when the session changes, so nothing from the last one stays in memory.
 */
export function openFresh(path: string) {
  window.location.assign(path);
}

export const messageOf = (error: unknown) =>
  error instanceof ApiError ? error.message : 'Something went wrong. Reload the page and try again.';
