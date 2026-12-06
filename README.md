# Daily Mate

One chess position a day, the same for everyone. You play the side to move and play it out to checkmate against Stockfish. Your score is the number of tries it took.

Every position has a forced mate, so there is always a way through. Finding it is the puzzle. Doing it in fewer tries than everyone else is the game.

## How to play

1. Open today's "Daily Mate" post. The title tells you the puzzle number, who is to move and the length of the mate.
2. Tap "Play". The board opens with your side at the bottom.
3. Tap one of your pieces, then tap a highlighted square to move it. Pawns that reach the last rank ask what to promote to.
4. The opponent replies straight away. Keep going.
5. Give checkmate and you win.
6. If anything else ends the game (you get mated, stalemate, repetition, the 50-move rule, not enough material), that try is over and you start again from the opening position.
7. You can press "Restart" at any time. That ends the current try too.

There is no limit on tries. A try is counted when you make its first move, so reopening the game without moving costs nothing.

Once you have won, the post shows your result card with your tries and moves, your streak, a chart of how many tries everyone else needed, and the leaderboard. Reopen the post later and you get the same card.

From the card you can post your result as a comment. The comment gives your tries and the moves you played, with the moves hidden behind a spoiler tag. You can also join the subreddit from there. Both are optional and nothing in the game depends on them.

Moves make a quiet sound, and phones that support it give a short vibration. The "Sound" switch under the board turns the sound off.

## Scoring and the leaderboard

The leaderboard is ordered by:

1. Fewest tries.
2. Then fewest moves in your winning try.
3. Then whoever finished earliest in the day.

Each puzzle says how short the forced mate is, for example "Mate in 4". It is something to aim for. A longer mate still wins (up to 40 moves in one try), and the ranking uses the number of moves in your winning try. The game never shows you the shortest line, so it stays yours to find.

Each post has its own leaderboard and its own community stats (how many solved it, how many on the first try, and how many tries people needed).

## Streaks

Solve a puzzle on the day it was posted and your streak goes up by one. From two days on, your streak also shows as your flair in the subreddit. Miss a day and it starts again. Old posts stay playable, with their own leaderboards, but only puzzles solved on their own day count towards your streak. Days run on UTC.

You need to be logged in to Reddit for results and streaks to be saved. Logged-out players can still play.

## The week

Difficulty follows the week. Monday is the easiest, Sunday the hardest.

- Monday and Tuesday: mate in 3
- Wednesday and Thursday: mate in 4
- Friday, Saturday and Sunday: mate in 5 or more, with rising difficulty

Each post's title gives the puzzle's difficulty, from its Lichess puzzle rating: Easy (under 1300), Medium (1300 to 1699), Hard (1700 to 1999), Very hard (2000 to 2299) and Expert (2300 and up). For example: "Daily Mate #2 (Easy): White to move, mate in 3".

## Fair play

- The opponent always answers the same position the same way, which is what makes tries comparable between players. It is Stockfish searching to a fixed depth every time, so luck plays no part.
- Every win is replayed move by move on the server before it reaches the leaderboard. A win the server cannot reproduce is not recorded.
- Any chess puzzle can be solved with an engine, and this one can't prevent that. Play for yourself.
- Talk through lines in the comments. Please use spoiler tags so others can still find the mate themselves.

## Where the positions come from

The positions come from the Lichess puzzle database, which is released under CC0. Every position in the game was tested by machine against the game's own opponent and kept only if the side to move mates by force within par plus two moves. Each day's position is taken from a fixed pool, ordered to follow the week described above.

## Credits and licence

- Opponent: [Stockfish](https://stockfishchess.org/), run in the browser as WebAssembly through the stockfish.js build.
- Positions: the [Lichess puzzle database](https://database.lichess.org/#puzzles) (CC0).
- Chess pieces: the "cburnett" set by Colin M.L. Burnett.
- Fonts: Big Shoulders Display and Public Sans (SIL Open Font License).

Full notices and licence texts are in [CREDITS.md](CREDITS.md).

Daily Mate is free software, licensed under GPL-3.0-or-later (see `LICENSE`).

Source code: https://github.com/damienen/daily-mate-chess

## Development

You need Node 24 or newer.

- `npm install`
- `npm run local` runs the game in an ordinary browser with an in-memory stand-in for Reddit ([tools/local/README.md](tools/local/README.md)).
- `npm run check` builds the engine files, type-checks, lints, runs the tests and does a production build.
- `npm run dev` starts a playtest on Reddit.
- `npx devvit upload` uploads a new version.

The puzzle pool is generated by an offline pipeline described in [tools/puzzles/README.md](tools/puzzles/README.md).

**Do not publish this app during the hackathon. Use `npx devvit upload` and playtest only.**
