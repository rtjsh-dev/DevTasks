import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    env: { NODE_ENV: 'test', TZ: 'America/Los_Angeles', WEB_URL: 'http://localhost:3000', GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '', SMTP_HOST: '' },
    testTimeout: 20_000,
    hookTimeout: 20_000,
  },
});
