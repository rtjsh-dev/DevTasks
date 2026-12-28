# DevTasks

A daily task manager. Keep what you have to do on a drag-and-drop board, get reminded before it is due, and see what you got through.

It began as TrackHire, a job application tracker. That version is still in the history, at [commit 5963313](https://github.com/rtjsh-dev/dev-tasks/tree/5963313).

![The board, with the same tasks as 3D stairs above it](docs/screenshots/board-light.png)

| Task page | Analytics |
| --- | --- |
| ![A task with its notes, reminder, people and timeline](docs/screenshots/task-light.png) | ![Analytics with one 3D block for each task](docs/screenshots/analytics-light.png) |

## Features

- **Board:** To do, Doing, Waiting and Done. Drag cards within and between columns, or use the "Move to" menu with a keyboard or phone. Moves show at once and are undone if saving fails. Dropped folds to a strip at the side. Finished and dropped tasks leave the board after a week. Phones show one status at a time.
- **3D stairs:** the same tasks as blocks on a flight of stairs above the board. Drag a block to another step to move the task, or select it to open it. The flag at the top climbs its pole as more of your tasks are done, and each one you finish throws confetti. They are hidden until you select **Show 3D stairs**, and the browser remembers your choice.
- **Tasks:** the day you plan to do it, start time, due date, priority, tags, place, notes, the people involved, and a warning when the same task is added twice.
- **Reminders:** at 9:00 the day before a due date, 15 minutes before a start time, and after 3 days in Waiting. They come in the app and by email, and Settings changes when. Add your own, snooze them or mark them as done.
- **Focus:** a timer for sessions of 25 minutes with breaks in between, and a long break after four. Pick a task and the time counts for it. It goes on after a reload, on every page and in every tab, and shows today's time, the last seven days and your streak. Settings changes the lengths, the sound and whether the next one starts by itself.
- **Views:** search and filters shared by the board, table and calendar. CSV import and export.
- **Analytics:** tasks finished per week, time in each status, and how much of each tag is done, plus a 3D view of where everything is now.
- **Start page:** works without an account. Switch between sample days, move the tasks on the board or the 3D stairs, and add your own. What you add waits in the browser tab and goes to your board when you sign up.
- **Accounts:** sign up with an email code or Google, password reset, and account deletion that removes all data.

Planned next: a Today page with repeating tasks, a monthly progress page, and AI help that only changes things you approve.

## Stack

| Part | Technology |
| --- | --- |
| Web app | Next.js, React, TypeScript, Tailwind CSS |
| API | Node.js, Express, REST |
| Database | MongoDB with Mongoose |

## Run it

You need Node.js 22 or newer and MongoDB on port 27017. Without MongoDB, run `docker compose up -d` and set the values shown in [docker-compose.yml](docker-compose.yml).

```bash
npm install
npm run dev
```

Open http://localhost:3000. The start page can be tried without an account. The API documentation is at http://localhost:4000/api/docs.

Everything has a default for local use. To change something, copy [server/.env.example](server/.env.example) to `server/.env`:

- **Address:** `WEB_URL` has to be the address you open the web app at, `http://localhost:3000` by default. From any other address, signing up and saving are refused with a 403.
- **Email:** set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER` and `SMTP_PASS` from your email provider, and `MAIL_FROM` to an address it lets you send from. The server log says at the start whether it works. Until then, emails such as sign-up codes and password reset links are printed in the terminal.
- **Google sign-in:** set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, created on the [Google Cloud clients page](https://console.cloud.google.com/auth/clients) with the redirect address `http://localhost:3000/api/auth/google/callback`. Until both are set, the button is hidden.

## Check it

```bash
npm run lint
npm run typecheck
npm test
```

The server tests need MongoDB. They create databases named `devtasks_test_*` and remove them afterwards. Set `TEST_MONGODB_URI` to use another server. GitHub Actions runs the same checks on each push.

## How it fits together

```
browser ──> Next.js (web) ──/api/*──> Express (server) ──> MongoDB
                                         └── every minute: due reminders
```

- The browser only talks to the web app, which passes `/api` requests on. The session cookie is HTTP-only and stays on one domain.
- There are five collections: `users` (with sessions), `tasks` (with people and status history), `taskreminders`, `tasknotifications` and `focussessions`. The database is still called `trackhire`, so accounts made before carry over. Their job applications stay where they are and are not read.
- Each request looks up data by its owner, so another person's id answers 404. `server/test/tasks.test.ts` checks this.
- Signing up with an email sends a 6-digit code, and the API answers 403 to everything but the profile until it is entered. A code lasts 15 minutes and five tries. A password reset link and Google sign-in confirm the email too. See `server/src/services/verification.ts`.
- Google accounts are recognised by Google's permanent id. When one joins an account whose email was never confirmed, the old password and sessions end, because someone else may have made it. See `server/src/services/google.ts`.
- Automatic reminders are worked out from the task each time it changes, in `server/src/services/reminders.ts`.
- The focus timer runs in the browser, from a saved end time, in `web/src/lib/focus.ts` and `focus-store.ts`. Sessions that cannot be sent wait in local storage. Each has an id made in the browser, so sending it again saves it once.
- A task's day and due date are plain dates, not moments, so they read the same in every time zone. When a task is moved off a day before it is done, that day is remembered as missed.
- The theme colours are in `web/src/app/globals.css`. The 3D views on the start page, the board and Analytics read them from there, in `web/src/components/stacks/scene.ts`. They use three.js, which loads after the page.

## Deploy it

1. **Database:** create a MongoDB cluster, for example on Atlas, and copy its connection string.
2. **API:** build `server/Dockerfile` from the repository root on a host that keeps the process running, because reminders are sent from it. Set `MONGODB_URI`, `WEB_URL`, the `SMTP_` values, `MAIL_FROM`, the two Google values and `TRUST_PROXY` (the number of proxies in front, usually 2: the web app and the host).
3. **Web:** deploy the `web` folder, for example on Vercel, with `API_URL` set to the API's address. It is read during the build.

Login limits are counted in memory, so they apply per API process.
