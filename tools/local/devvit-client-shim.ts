/* eslint-disable @typescript-eslint/no-unused-vars -- stand-ins keep the real signatures */
// Stand-in for `@devvit/web/client`, used only by the local harness. Navigation is allowed here.
// Injected into each page by the harness (vite.local.config.ts), so it is fresh per page load.
const postData = (window as unknown as { __LOCAL_POST_DATA__?: unknown }).__LOCAL_POST_DATA__;

export const context = { postData, postId: 't3_local', subredditName: 'local' };

export const requestExpandedMode = (_event: unknown, entry: string, _opts?: { title?: string }) => {
  location.assign(`/${entry === 'default' ? 'splash' : entry}.html`);
};
export const exitExpandedMode = (_event?: unknown) => {
  location.assign('/splash.html');
};
export const getWebViewMode = (): 'inline' | 'expanded' => (location.pathname.endsWith('/game.html') ? 'expanded' : 'inline');
export const showToast = (t: unknown) => console.log('[toast]', typeof t === 'string' ? t : JSON.stringify(t));
