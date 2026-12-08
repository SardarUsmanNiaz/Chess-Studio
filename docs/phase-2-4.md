# Game review, library, and training

Extend the existing local analysis board in order through the remaining core phases of the Personal Chess Trainer plan. Chess Studio keeps its own interface and adds the full path from a saved game to a targeted practice session.

1. Recognize openings and defenses from the offline Lichess opening catalog. Match positions and preserve the latest name on the active branch as the game continues.
2. Review the main line with Stockfish at a selectable fixed depth. Show progress, move grades, both players’ accuracy, an interactive evaluation chart, and practice from key moments. Save the review with the game’s original move sequence.
3. Import recent standard games by public Chess.com or Lichess username and from PGN. Deduplicate imports, expose library filters and tags, and optionally queue reviews locally.
4. Turn reviewed mistakes into a spaced-repetition queue, train saved opening lines, play Stockfish from any position, and summarize accuracy and recurring mistakes.
5. Keep the workspace private. Share one reusable Stockfish worker implementation across workflows and store games, reviews, puzzles, repertoires, and preferences in IndexedDB. Support data backups, appearance controls, and sound preferences.

Run unit tests for scoring, openings, imports, and scheduling. Verify the board, review, import, and training flows with the production Stockfish assets and Chrome.
