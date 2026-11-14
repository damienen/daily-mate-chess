import { Hono } from 'hono';
import { api } from './routes/api';
import { internal } from './routes/internal';

export function createApp() {
  const app = new Hono();
  app.route('/api', api);
  app.route('/internal', internal);
  return app;
}

export const app = createApp();
