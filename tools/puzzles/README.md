# Puzzle pipeline

> **WARNING: the pool is frozen once the game has live posts: append new entries at the end only; never reorder or regenerate.**
> Each post is tied to `POOL[n % length]` and its feed card shows the `fen` stored in `postData`, so changing an existing entry puts the wrong board on a live post. Re-running the pipeline below rewrites the whole pool.

Builds `src/server/puzzles.ts` (the 70-entry daily pool) from the Lichess puzzle database (CC0).

    node tools/puzzles/build-pool.mjs        # from daily-chess/, Node 24+

It downloads `data/lichess_db_puzzle.csv.zst` only if missing (git-ignored), streams it, keeps mate-in-3/4/5
puzzles with `Popularity >= 90`, `NbPlays >= 1000`, `RatingDeviation <= 90`, `par <= 7`
(par = solver moves = floor(moves / 2); the start position is the FEN after the first move).

Weekday bands (0 = Mon), thresholds as specified, none adjusted:

| day | par | rating |
|-----|-----|--------|
| 0 | 3 | < 1300 |
| 1 | 3 | 1300-1599 |
| 2 | 4 | 1400-1699 |
| 3 | 4 | 1700-1999 |
| 4 | 5-7 | 1700-1999 |
| 5 | 5-7 | 2000-2299 |
| 6 | 5-7 | >= 2300 |

Up to 60 candidates per band are picked evenly across the file, then verified with Stockfish 19 lite (Node):
solver at `go depth 18`, opponent replies from `engineCommands(fen)` (depth 12, exactly as the game).
A puzzle is kept only if the solver mates within `par + 2` solver moves; verification stops at 10 keepers per band.
`POOL[i] = band[i % 7][floor(i / 7)]`.

Last run: eligible per band 20961 / 23381 / 4485 / 4068 / 937 / 1068 / 680; pass rate 70/72 (10/10 in bands 0-3 and 6, 10/11 in bands 4 and 5)
(72 of 72 candidates verified: 2 failed, both in bands 4-5); the whole run takes about a minute.

## solutions.json

`data/solutions.json` (git-ignored): puzzle id -> array of UCI moves alternating
solver, opponent, solver, ... ending with the mating solver move. Even indexes are the player's moves
(use them as the `moves` of a win request); odd indexes are the opponent replies the engine gave.
