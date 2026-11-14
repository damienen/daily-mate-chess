import { expect, test } from 'vitest';
import type { ResultsResponse } from '../../shared/types';
import { clock, community, count, puzzleLabel, sanWords, splashStats } from './format';

const results = (r: Partial<ResultsResponse>): ResultsResponse => ({
  players: 0, solved: 0, firstTryPct: null, medianTries: null, top: [], me: null, ...r,
});

test('count: thousands separators and plurals', () => {
  expect(count(1, 'try', 'tries')).toBe('1 try');
  expect(count(0, 'try', 'tries')).toBe('0 tries');
  expect(count(1204, 'move', 'moves')).toBe('1,204 moves');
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
  expect(splashStats(results({}))).toEqual(['Be the first to solve it.']);
  expect(splashStats(results({ players: 1204, firstTryPct: 38 }))).toEqual(['1,204 played', '38% first try']);
  expect(splashStats(results({ players: 1, firstTryPct: null }))).toEqual(['1 played']);
});

test('puzzle label: 1-based number and UTC date', () => {
  expect(puzzleLabel(0)).toBe('#1 · Mon 9 Nov');
  expect(puzzleLabel(17)).toBe('#18 · Thu 26 Nov');
});

test('sanWords: SAN read aloud', () => {
  expect(sanWords('Nf6')).toBe('knight to f6');
  expect(sanWords('Kb7')).toBe('king to b7');
  expect(sanWords('Qxd8#')).toBe('queen takes d8, checkmate');
  expect(sanWords('gxf2+')).toBe('pawn takes f2, check');
  expect(sanWords('e2')).toBe('pawn to e2');
  expect(sanWords('Rfe1')).toBe('rook to e1');
  expect(sanWords('f1=Q+')).toBe('pawn to f1, promotes to queen, check');
  expect(sanWords('O-O-O')).toBe('castles queenside');
  expect(sanWords('O-O+')).toBe('castles kingside, check');
});
