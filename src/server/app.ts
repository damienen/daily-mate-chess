import { Hono } from 'hono';
import { createApi } from './routes/api';
import { internal } from './routes/internal';
import { telemetryRoutes } from './routes/telemetry';

export function createApp() {
  const app = new Hono();
  app.route('/api/telemetry', telemetryRoutes);
  app.route('/api', createApi());
  app.route('/internal', internal);
  return app;
}

export const app = createApp();
