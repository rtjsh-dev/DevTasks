import mongoose from 'mongoose';
import { createApp } from './app.js';
import { config } from './config.js';
import { checkMail } from './services/mail.js';
import { processDueReminders } from './services/reminders.js';

const TICK = 60_000;

await mongoose.connect(config.MONGODB_URI, { serverSelectionTimeoutMS: 5000 }).catch((error) => {
  console.error(`Could not reach MongoDB at ${config.MONGODB_URI.replace(/\/\/[^@/]*@/, '//')}. Is it running?`);
  console.error(error.message);
  process.exit(1);
});
void checkMail();

const server = createApp().listen(config.PORT, () => {
  console.log(`API ready on http://localhost:${config.PORT} (docs at /api/docs)`);
});

let running: Promise<unknown> | null = null;
const tick = () => {
  running ??= processDueReminders()
    .catch((error) => console.error('Scheduled work failed:', error))
    .finally(() => (running = null));
};
tick();
const timer = setInterval(tick, TICK);

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, async () => {
    clearInterval(timer);
    server.close();
    await running;
    await mongoose.disconnect();
    process.exit(0);
  });
}
