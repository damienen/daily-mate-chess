// Stand-in for `@devvit/analytics/client/reddit`: no network, logs to the console, fake receipts.
const receipt = { status: 'JOURNEY_RECEIPT_VALID', message: 'local harness' } as const;
let journeyId: string | undefined;
const log = (name: string, r?: unknown) => console.log('[telemetry]', name, r ?? '');
const fresh = () => `local-${Date.now().toString(36)}`;

export const telemetry = {
  getActiveJourneyId: () => journeyId,
  setJourneyId(id: string) {
    journeyId = id;
  },
  clearJourneyId() {
    journeyId = undefined;
  },
  async startJourney() {
    journeyId = fresh();
    log('start', journeyId);
    return { journeyId, receipt };
  },
  async progress(r: unknown) {
    journeyId ??= fresh();
    log('progress', r);
    return { receipt };
  },
  async interaction(r: unknown) {
    journeyId ??= fresh();
    log('interaction', r);
    return { receipt };
  },
  async endJourney(r?: unknown) {
    log('end', r);
    journeyId = undefined;
    return { receipt };
  },
  async appReady() {
    log('appReady');
    return { receipt };
  },
};
