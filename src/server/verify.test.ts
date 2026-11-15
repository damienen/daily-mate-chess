import { expect, test } from 'vitest';
import { BusyError, nextReply, verifyWin, withBudget, type Reply } from './verify';
import { MAX_WIN_MOVES } from '../shared/constants';

const never: Reply = async () => {
  throw new Error('reply must not be called');
};
const fail = (reason: string) => ({ ok: false, reason });

// Black to move, Qh4# is mate in one.
const MATE1 = 'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2';
// White Ra1 vs black Kg8, white Kg6: 1.Ra7 Kh8 2.Ra8#
const RK = '6k1/8/6K1/8/8/8/8/R7 w - - 0 1';
const stubKh8: Reply = async () => 'g8h8';

test('mate in one verifies', async () => {
  expect(await verifyWin(MATE1, ['d8h4'], never)).toMatchObject({ ok: true, moves: 1 });
});

test('scripted two-move win verifies', async () => {
  expect(await verifyWin(RK, ['a1a7', 'a7a8'], stubKh8)).toEqual({ ok: true, moves: 2, line: ['Ra7', 'Kh8', 'Ra8#'] });
});

test('empty list is not-mate', async () => {
  expect(await verifyWin(MATE1, [], never)).toEqual(fail('not-mate'));
});

test('illegal first move and malformed uci are illegal', async () => {
  expect(await verifyWin(MATE1, ['a1a8'], never)).toEqual(fail('illegal'));
  expect(await verifyWin(MATE1, ['zz'], never)).toEqual(fail('illegal'));
});

test('second move illegal after the stub reply is a mismatch', async () => {
  expect(await verifyWin(RK, ['a1a7', 'a1a8'], stubKh8)).toEqual(fail('mismatch'));
});

test('legal moves ending without mate are not-mate', async () => {
  const replies = ['g8h8', 'h8g8'];
  expect(await verifyWin(RK, ['a1a7', 'a7b7'], async () => replies.shift()!)).toEqual(fail('not-mate'));
});

test('stalemating the opponent is not-mate', async () => {
  expect(await verifyWin('7k/5K2/8/8/8/8/6Q1/8 w - - 0 1', ['g2g6'], never)).toEqual(fail('not-mate'));
});

test('41 moves is too-long', async () => {
  const moves = Array.from({ length: MAX_WIN_MOVES + 1 }, () => 'a1a2');
  expect(await verifyWin(RK, moves, never)).toEqual(fail('too-long'));
});

test('under-promotion mate verifies and the promotion piece matters', async () => {
  // black Ka8 boxed in by own pawns a7 b7; c7-c8=R is mate, c8=N is not
  const f = 'k7/ppP5/8/8/8/8/8/K7 w - - 0 1';
  expect(await verifyWin(f, ['c7c8r'], never)).toMatchObject({ ok: true, moves: 1 });
  expect(await verifyWin(f, ['c7c8n'], async () => 'a8b8')).toEqual(fail('not-mate'));
  expect(await verifyWin(f, ['c7c8k'], never)).toEqual(fail('illegal'));
});

test('moves continuing after mate are illegal', async () => {
  expect(await verifyWin(MATE1, ['d8h4', 'a2a3'], never)).toEqual(fail('illegal'));
});

test('opponent reply ending the game is not-mate', async () => {
  // white Ka1 Pa2 vs black Rh2 Rg3: the stub reply Rg1 mates white
  const g = '7k/8/8/8/8/6r1/P6r/K7 w - - 0 1';
  expect(await verifyWin(g, ['a2a3'], async () => 'g3g1')).toEqual(fail('not-mate'));
});

test('nextReply', async () => {
  expect(await nextReply(RK, ['a1a7'], stubKh8)).toEqual({ ok: true, move: 'g8h8' });
  expect(await nextReply(RK, ['a1a7', 'a7a8'], stubKh8)).toEqual({ ok: false, reason: 'over' });
  expect(await nextReply(RK, ['a1a9'], never)).toEqual({ ok: false, reason: 'illegal' });
  expect(await nextReply(RK, ['a1a7', 'a1a8'], stubKh8)).toEqual({ ok: false, reason: 'illegal' });
});

test('withBudget throws BusyError past the deadline and verifyWin propagates it', async () => {
  const late = withBudget(stubKh8, Date.now() - 1);
  await expect(late('x')).rejects.toBeInstanceOf(BusyError);
  await expect(verifyWin(RK, ['a1a7', 'a7a8'], late)).rejects.toBeInstanceOf(BusyError);
  const fine = withBudget(stubKh8, Date.now() + 60000);
  expect(await verifyWin(RK, ['a1a7', 'a7a8'], fine)).toMatchObject({ ok: true, moves: 2 });
});
