/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { OPPONENT_DEPTH } from './constants';
import { engineCommands } from './uci';

// The offline pipeline (tools/puzzles/build-pool.mjs) hard-codes the opponent settings; fail if they drift.
const script = readFileSync(new URL('../../tools/puzzles/build-pool.mjs', import.meta.url), 'utf8');

describe('puzzle pipeline matches the game opponent', () => {
  it('uses the same depth', () => {
    expect(script).toContain(`const OPPONENT_DEPTH = ${OPPONENT_DEPTH};`);
  });
  it('sends the same engine commands in the same order', () => {
    const cmds = engineCommands('${fen}').map((c) => c.replace(`depth ${OPPONENT_DEPTH}`, 'depth ${OPPONENT_DEPTH}'));
    expect(cmds).toHaveLength(3);
    const [a, b, c] = cmds;
    expect(script).toContain(`const engineCommands = (fen) => ['${a}', \`${b}\`, \`${c}\`];`);
  });
});
