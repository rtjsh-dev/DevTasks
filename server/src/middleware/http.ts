import type { ErrorRequestHandler, RequestHandler } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { config } from '../config.js';
import { HttpError, notFound } from '../lib/errors.js';

const issuesToFields = (error: z.ZodError) => {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) fields[issue.path.join('.') || 'form'] ??= issue.message;
  return fields;
};

/** Parses untrusted input, or answers 400 with one message per field. */
export function check<T extends z.ZodType>(schema: T, value: unknown): z.output<T> {
  const result = schema.safeParse(value ?? {});
  if (result.success) return result.data;
  throw new HttpError(400, 'invalid_input', 'Check the highlighted fields.', { fields: issuesToFields(result.error) });
}

/** Reads an id from the path. Anything that is not an id cannot exist, so it answers 404. */
export function idParam(value: unknown, what: string): string {
  if (typeof value === 'string' && /^[0-9a-f]{24}$/i.test(value)) return value;
  throw notFound(what);
}

/**
 * Rejects changes sent by other websites. Browsers add the Origin header to these requests,
 * so together with SameSite cookies this blocks cross-site request forgery.
 */
export const sameOriginOnly: RequestHandler = (req, _res, next) => {
  const { origin } = req.headers;
  const isRead = req.method === 'GET' || req.method === 'HEAD';
  if (!isRead && origin && origin !== config.WEB_URL) {
    throw new HttpError(403, 'wrong_origin', 'This request came from another site.');
  }
  next();
};

export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  let failure: HttpError;
  if (error instanceof HttpError) {
    failure = error;
  } else if (error instanceof mongoose.Error.ValidationError) {
    const fields = Object.fromEntries(Object.entries(error.errors).map(([path, { message }]) => [path, message]));
    failure = new HttpError(400, 'invalid_input', 'Check the highlighted fields.', { fields });
  } else if (error instanceof mongoose.Error.VersionError || error instanceof mongoose.Error.DocumentNotFoundError) {
    failure = new HttpError(409, 'changed_elsewhere', 'This was changed somewhere else. Reload the page and try again.');
  } else if (error?.type === 'entity.too.large') {
    failure = new HttpError(413, 'too_large', 'That is too large to send.');
  } else if (error?.type === 'entity.parse.failed') {
    failure = new HttpError(400, 'invalid_json', 'The request body is not valid JSON.');
  } else {
    console.error(error);
    failure = new HttpError(500, 'server_error', 'Something went wrong on our side. Try again in a minute.');
  }
  res.status(failure.status).json({ error: { code: failure.code, message: failure.message, ...failure.details } });
};
