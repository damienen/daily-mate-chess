import { Hono } from 'hono';
import { createEngine, type Engine } from './engine';
import { createApi } from './routes/api';
import { internal } from './routes/internal';
import { telemetryRoutes } from './routes/telemetry';

export function createApp(deps: { createEngine: () => Engine } = { createEngine }) {
  const app = new Hono();
  app.route('/api/telemetry', telemetryRoutes);
  app.route('/api', createApi(deps));
  app.route('/internal', internal);
  return app;
}

export const app = createApp();
