// The only client file that imports Devvit APIs.
import { context, exitExpandedMode, navigateTo, requestExpandedMode, showToast } from '@devvit/web/client';
import { telemetry } from '@devvit/analytics/client/reddit';

export { context };

// A host that refuses the call must not leave a dead tap: log it and tell the player.
const guard = (call: () => unknown, message: string) => {
  const fail = (e: unknown) => {
    console.error(message, e);
    void Promise.resolve(showToast(message)).catch(() => {});
  };
  try {
    Promise.resolve(call()).catch(fail);
  } catch (e) {
    fail(e);
  }
};

// Call synchronously from the click handler: Reddit only opens expanded mode from a user gesture.
export const openGame = (e: MouseEvent) =>
  guard(() => requestExpandedMode(e, 'game'), 'Could not open the game. Try again.');
export const closeGame = (e: MouseEvent) => guard(() => exitExpandedMode(e), 'Could not close the game.');
export const goToPost = (id: string) =>
  guard(() => navigateTo(`https://www.reddit.com/comments/${id.replace(/^t3_/, '')}`), 'Could not open the post.');
export const subreddit: string | undefined = context.subredditName;
export const postId: string | undefined = context.postId;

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
