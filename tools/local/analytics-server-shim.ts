// Stand-in for `@devvit/analytics/server/reddit`: logs and returns fake receipts.
const receipt = { status: 'JOURNEY_RECEIPT_VALID', message: 'local harness' } as const;
const log = (name: string, r: unknown) => console.log('[local telemetry]', name, JSON.stringify(r));

export const telemetry = {
  async startJourney() {
    log('start', {});
    return { journeyId: `local-${Date.now().toString(36)}`, receipt };
  },
  async appReady() {
    log('appReady', {});
    return { receipt };
  },
  async journeyProgress(r: unknown) {
    log('progress', r);
    return { receipt };
  },
  async journeyInteraction(r: unknown) {
    log('interaction', r);
    return { receipt };
  },
  async endJourney(r: unknown) {
    log('end', r);
    return { receipt };
  },
};
