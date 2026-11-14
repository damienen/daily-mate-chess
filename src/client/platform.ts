// The only client file that imports Devvit APIs.
import { context, exitExpandedMode, getWebViewMode, requestExpandedMode, showToast } from '@devvit/web/client';
import { telemetry } from '@devvit/analytics/client/reddit';

export { context, exitExpandedMode, getWebViewMode, requestExpandedMode, showToast };

// Devvit Journeys. Events are denied until the app is reviewed; telemetry must never break the game,
// so every call is fire-and-forget and errors are swallowed.
const quietly = (send: () => Promise<unknown>) => {
  try {
    send().catch(() => {});
  } catch {
    // ignore
  }
};

let readySent = false; // once per page, even when StrictMode runs effects twice

export const track = {
  ready: () => {
    if (readySent) return;
    readySent = true;
    quietly(() => telemetry.appReady());
  },
  start: () => quietly(() => telemetry.startJourney()),
  interaction: (action: string) => quietly(() => telemetry.interaction({ action })),
  end: (game: { win: boolean; score: number }) => quietly(() => telemetry.endJourney({ complete: true, game })),
};
