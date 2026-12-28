import { z } from 'zod';
import * as schemas from './schemas.js';
import { SESSION_COOKIE } from './services/accounts.js';

type Method = 'get' | 'post' | 'patch' | 'delete';
interface Endpoint {
  tag: string;
  summary: string;
  body?: z.ZodType;
  query?: z.ZodType;
  /** Status and meaning of a successful answer. */
  ok: [number, string];
  /** Extra failures besides 400 for bad input and 401 when logged out. */
  errors?: Record<number, string>;
  open?: boolean;
}

const jsonSchema = (schema: z.ZodType) => {
  const { $schema: _, ...rest } = z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' });
  return rest as { properties?: Record<string, unknown> };
};

const missing = { 404: 'It does not exist, or it belongs to someone else.' };

const endpoints: Record<string, Partial<Record<Method, Endpoint>>> = {
  '/health': { get: { tag: 'System', summary: 'Check that the API and database are up', ok: [200, 'Healthy'], open: true } },

  '/auth/signup': { post: { tag: 'Accounts', summary: 'Create an account and log in', body: schemas.signupBody, ok: [201, 'The new user'], errors: { 409: 'The email is taken.', 429: 'Too many attempts.' }, open: true } },
  '/auth/verify-email': { post: { tag: 'Accounts', summary: 'Confirm the email with the 6-digit code. Until then, everything but the profile answers 403.', body: schemas.verifyEmailBody, ok: [200, 'The user'], errors: { 429: 'Too many attempts.' } } },
  '/auth/verify-email/resend': { post: { tag: 'Accounts', summary: 'Email a new code', ok: [202, 'A new code was sent'], errors: { 429: 'A code was just sent, or there were too many.', 502: 'The email could not be sent.' } } },
  '/auth/login': { post: { tag: 'Accounts', summary: 'Log in', body: schemas.loginBody, ok: [200, 'The user, with a session cookie'], errors: { 401: 'Wrong email or password.', 429: 'Too many attempts.' }, open: true } },
  '/auth/methods': { get: { tag: 'Accounts', summary: 'Which ways to log in are set up besides email', ok: [200, 'For example { "google": true }'], open: true } },
  '/auth/google': { get: { tag: 'Accounts', summary: 'Open in a browser to log in with Google', query: schemas.googleStartQuery, ok: [302, 'To Google, or to the login page if it is not set up'], open: true } },
  '/auth/google/callback': { get: { tag: 'Accounts', summary: 'Where Google sends the browser back to', ok: [302, 'To the board with a session cookie, or to the login page with the reason'], open: true } },
  '/auth/logout': { post: { tag: 'Accounts', summary: 'End this session', ok: [204, 'Logged out'], open: true } },
  '/auth/forgot-password': { post: { tag: 'Accounts', summary: 'Email a password reset link', body: schemas.forgotPasswordBody, ok: [202, 'Always the same answer, whether or not the account exists'], errors: { 429: 'Too many attempts.' }, open: true } },
  '/auth/reset-password': { post: { tag: 'Accounts', summary: 'Set a new password with a reset token', body: schemas.resetPasswordBody, ok: [200, 'The user, logged in. All other sessions end.'], errors: { 429: 'Too many attempts.' }, open: true } },
  '/me': {
    get: { tag: 'Accounts', summary: 'Get the profile', ok: [200, 'The profile'] },
    patch: { tag: 'Accounts', summary: 'Change the name, time zone, reminder preferences or focus timer', body: schemas.updateMeBody, ok: [200, 'The updated profile'] },
    delete: { tag: 'Accounts', summary: 'Delete the account and all of its data', body: schemas.deleteMeBody, ok: [204, 'Deleted'] },
  },

  '/tasks': {
    get: { tag: 'Tasks', summary: 'Search and filter tasks', query: schemas.listQuery, ok: [200, 'Tasks in board order'] },
    post: { tag: 'Tasks', summary: 'Add a task', body: schemas.createTaskBody, ok: [201, 'The task'], errors: { 409: 'The task is already there for that day. Send allowDuplicate to add it anyway.' } },
  },
  '/tasks/tags': { get: { tag: 'Tasks', summary: 'List every tag in use', ok: [200, 'Tags'] } },
  '/tasks/export.csv': { get: { tag: 'Tasks', summary: 'Download all tasks as CSV', ok: [200, 'A CSV file'] } },
  '/tasks/import': { post: { tag: 'Tasks', summary: 'Import tasks from CSV, or check a file with dryRun', body: schemas.importBody, ok: [200, 'Counts of new rows and duplicates, and any row errors'], errors: { 413: 'The file is too large.' } } },
  '/tasks/{id}': {
    get: { tag: 'Tasks', summary: 'Get one task with notes, people and history', ok: [200, 'The task'], errors: missing },
    patch: { tag: 'Tasks', summary: 'Edit, archive or restore a task. Moving it off a past or present day counts that day as missed.', body: schemas.updateTaskBody, ok: [200, 'The task'], errors: missing },
    delete: { tag: 'Tasks', summary: 'Delete a task and its reminders', ok: [204, 'Deleted'], errors: missing },
  },
  '/tasks/{id}/move': { patch: { tag: 'Tasks', summary: 'Move a card to a column, before another card or to the end', body: schemas.moveBody, ok: [200, 'The task'], errors: { ...missing, 409: 'The task is archived.' } } },
  '/tasks/{id}/people': { post: { tag: 'People', summary: 'Add a person', body: schemas.createPersonBody, ok: [201, 'The task'], errors: missing } },
  '/tasks/{id}/people/{personId}': {
    patch: { tag: 'People', summary: 'Edit a person', body: schemas.updatePersonBody, ok: [200, 'The task'], errors: missing },
    delete: { tag: 'People', summary: 'Remove a person', ok: [200, 'The task'], errors: missing },
  },

  '/reminders': {
    get: { tag: 'Reminders', summary: 'List open reminders and the 20 most recently finished', query: schemas.remindersQuery, ok: [200, 'Reminders'] },
    post: { tag: 'Reminders', summary: 'Add a reminder', body: schemas.createReminderBody, ok: [201, 'The reminder'], errors: missing },
  },
  '/reminders/{id}': {
    patch: { tag: 'Reminders', summary: 'Mark a reminder as done or snooze it', body: schemas.updateReminderBody, ok: [200, 'The reminder'], errors: missing },
    delete: { tag: 'Reminders', summary: 'Delete a reminder', ok: [204, 'Deleted'], errors: missing },
  },
  '/notifications': { get: { tag: 'Notifications', summary: 'List recent notifications and the unread count', ok: [200, 'Notifications'] } },
  '/notifications/read-all': { post: { tag: 'Notifications', summary: 'Mark every notification as read', ok: [204, 'Done'] } },
  '/notifications/{id}/read': { patch: { tag: 'Notifications', summary: 'Mark one notification as read', ok: [200, 'The notification'], errors: missing } },

  '/analytics': { get: { tag: 'Analytics', summary: 'Tasks finished each week, time in each status and progress by tag', ok: [200, 'Analytics'] } },

  '/focus': { get: { tag: 'Focus', summary: 'Focus time today and in the last 7 days, the streak and recent sessions', ok: [200, 'Focus time'] } },
  '/focus/sessions': { post: { tag: 'Focus', summary: 'Save a focus session. Sending the same id again changes nothing.', body: schemas.createFocusSessionBody, ok: [201, 'The session'] } },
  '/focus/tasks/{id}': { get: { tag: 'Focus', summary: 'Focus time spent on one task', ok: [200, 'Seconds and number of sessions'], errors: missing } },
};

const errorBody = { content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } };

function operation(path: string, endpoint: Endpoint) {
  const { tag, summary, body, query, ok, errors = {}, open } = endpoint;
  const pathParams = [...path.matchAll(/\{(\w+)\}/g)].map(([, name]) => ({
    name,
    in: 'path',
    required: true,
    schema: { type: 'string' },
  }));
  const queryParams = Object.entries(query ? (jsonSchema(query).properties ?? {}) : {}).map(([name, schema]) => ({
    name,
    in: 'query',
    required: false,
    schema,
  }));
  const failures: Record<number, string | undefined> = {
    ...(body || query ? { 400: 'Some input is not valid. `error.fields` has one message per field.' } : {}),
    ...(open ? {} : { 401: 'Not logged in.' }),
    ...errors,
  };
  return {
    tags: [tag],
    summary,
    ...(open && { security: [] }),
    parameters: [...pathParams, ...queryParams],
    ...(body && { requestBody: { required: true, content: { 'application/json': { schema: jsonSchema(body) } } } }),
    responses: {
      [ok[0]]: { description: ok[1] },
      ...Object.fromEntries(Object.entries(failures).map(([status, description]) => [status, { description, ...errorBody }])),
    },
  };
}

export const openapi = {
  openapi: '3.1.0',
  info: {
    title: 'DevTasks API',
    version: '1.0.0',
    description: 'Log in first with /auth/login. The session travels in an HTTP-only cookie.',
  },
  servers: [{ url: '/api' }],
  security: [{ session: [] }],
  components: {
    securitySchemes: { session: { type: 'apiKey', in: 'cookie', name: SESSION_COOKIE } },
    schemas: {
      Error: {
        type: 'object',
        required: ['error'],
        properties: {
          error: {
            type: 'object',
            required: ['code', 'message'],
            properties: {
              code: { type: 'string', examples: ['invalid_input'] },
              message: { type: 'string' },
              fields: { type: 'object', additionalProperties: { type: 'string' } },
            },
          },
        },
      },
    },
  },
  paths: Object.fromEntries(
    Object.entries(endpoints).map(([path, methods]) => [
      path,
      Object.fromEntries(Object.entries(methods).map(([method, endpoint]) => [method, operation(path, endpoint)])),
    ]),
  ),
};
