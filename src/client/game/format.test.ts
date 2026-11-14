import { expect, test } from 'vitest';
import type { ResultsResponse } from '../../shared/types';
import { clock, community, count, puzzleLabel, splashStats, triesMoves } from './format';

const results = (r: Partial<ResultsResponse>): ResultsResponse => ({
  players: 0, solved: 0, firstTryPct: null, medianTries: null, top: [], me: null, ...r,
});

test('count: thousands separators and plurals', () => {
  expect(count(1, 'try', 'tries')).toBe('1 try');
  expect(count(0, 'try', 'tries')).toBe('0 tries');
  expect(count(1204, 'move', 'moves')).toBe('1,204 moves');
  expect(triesMoves(1, 4)).toBe('1 try · 4 moves');
  expect(triesMoves(3, 1)).toBe('3 tries · 1 move');
});

test('clock: hh:mm:ss, never negative', () => {
  expect(clock(0)).toBe('00:00:00');
  expect(clock(-5)).toBe('00:00:00');
  expect(clock(999)).toBe('00:00:01'); // rounds up, so 00:00:00 only at the turn
  expect(clock((7 * 3600 + 12 * 60 + 33) * 1000)).toBe('07:12:33');
  expect(clock(86400000)).toBe('24:00:00');
});

test('community line omits what is unknown', () => {
  expect(community(results({}))).toBeNull();
  expect(community(results({ players: 3, firstTryPct: 38, medianTries: 4 }))).toBe('38% first try · median 4 tries');
  expect(community(results({ players: 3, firstTryPct: 0, medianTries: null }))).toBe('0% first try');
  expect(community(results({ players: 3, firstTryPct: null, medianTries: 1 }))).toBe('median 1 try');
  expect(community(results({ players: 3, firstTryPct: 10, medianTries: 6 }))).toBe('10% first try · median 6+ tries');
  expect(community(results({ players: 0, firstTryPct: 50, medianTries: 2 }))).toBeNull();
});

test('splash stats', () => {
  expect(splashStats(results({}))).toBe('Be the first to solve it.');
  expect(splashStats(results({ players: 1204, firstTryPct: 38 }))).toBe('1,204 played · 38% first try');
  expect(splashStats(results({ players: 1, firstTryPct: null }))).toBe('1 played');
});

test('puzzle label: 1-based number and UTC date', () => {
  expect(puzzleLabel(0)).toBe('#1 · Mon 9 Nov');
  expect(puzzleLabel(17)).toBe('#18 · Thu 26 Nov');
});
