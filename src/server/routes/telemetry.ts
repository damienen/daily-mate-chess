import { Hono } from 'hono';
import { telemetry } from '@devvit/analytics/server/reddit';

// createTelemetryRouter() is an Express router and cannot be mounted on Hono, so this serves the same
// client endpoints (shared TELEMETRY_* paths) on top of the public `telemetry` client.
export const telemetryRoutes = new Hono();

const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v : undefined);
const body = async (req: Request) => ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;

telemetryRoutes.post('/journey/start', async (c) => c.json(await telemetry.startJourney()));
telemetryRoutes.post('/journey/app-ready', async (c) => c.json(await telemetry.appReady()));

telemetryRoutes.post('/journey/progress', async (c) => {
  const b = await body(c.req.raw);
  const journeyId = str(b.journeyId);
  const progress = b.progress;
  if (!journeyId || typeof progress !== 'number' || progress < 0 || progress > 1) return c.json({ error: 'bad request' }, 400);
  return c.json(
    await telemetry.journeyProgress({
      journeyId,
      progress,
      action: str(b.action) ?? '',
      actionDetails: str(b.actionDetails) ?? '',
    }),
  );
});

telemetryRoutes.post('/journey/interaction', async (c) => {
  const b = await body(c.req.raw);
  const action = str(b.action);
  if (!action) return c.json({ error: 'bad request' }, 400);
  return c.json(
    await telemetry.journeyInteraction({
      journeyId: str(b.journeyId) ?? '',
      action,
      actionDetails: str(b.actionDetails) ?? '',
    }),
  );
});

telemetryRoutes.post('/journey/end', async (c) => {
  const b = await body(c.req.raw);
  const journeyId = str(b.journeyId);
  if (!journeyId) return c.json({ error: 'bad request' }, 400);
  const g = (b.game ?? null) as { win?: unknown; score?: unknown } | null;
  return c.json(
    await telemetry.endJourney({
      journeyId,
      complete: b.complete === true,
      ...(g ? { game: { win: g.win === true, score: typeof g.score === 'number' ? g.score : 0 } } : {}),
    }),
  );
});
