import { Hono } from 'hono';
import { api } from './routes/api';
import { internal } from './routes/internal';
import { telemetryRoutes } from './routes/telemetry';

export const app = new Hono();
app.route('/api/telemetry', telemetryRoutes);
app.route('/api', api);
app.route('/internal', internal);
