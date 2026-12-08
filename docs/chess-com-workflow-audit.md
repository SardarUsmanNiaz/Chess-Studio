# Chess.com workflow audit

This audit covers the public web entry points and the official illustrated web and mobile guides for Home, game setup, play, postgame review, and analysis. Account-specific interactions are described from the guides.

## Home and game setup

| Workflow | What Chess.com makes available | Implication for Chess Studio |
| --- | --- | --- |
| Home | Start with the last-used time control, select a new game, open bots and puzzles, or show and hide home sections such as featured events. [Home guide](https://support.chess.com/en/articles/8615318-welcome-to-chess-com) · [Home settings](https://support.chess.com/en/articles/8652316-how-can-i-change-my-homepage) | Start on a dashboard with Play, the current match, recent games, and quick entry to analysis and training. |
| Live setup | Select an opponent, a preset or custom base time and increment, a game type, and rated or unrated play. Matchmaking accounts for the clock format and rating range. [Start a game](https://support.chess.com/en/articles/8609779-how-do-i-start-a-game) · [Time controls](https://support.chess.com/en/articles/8584509-how-do-time-controls-work-on-chess-com) · [Matchmaking](https://support.chess.com/en/articles/8639319-how-does-matchmaking-work-in-live-chess) | Bring the core setup to the top. Put less frequent settings behind Options. |
| Bot setup | Choose a bot personality or engine strength, play either color or random, choose a clock, and configure the assistance. [Bot play](https://support.chess.com/en/articles/8614091-how-can-i-play-against-the-chess-com-bots) | Make the current opponent, strength, mode, and clock apparent through setup and play. |

## During a game

| Workflow | Features documented by Chess.com | Implication for Chess Studio |
| --- | --- | --- |
| Board and players | Player identity, captured pieces, material advantage, clocks, board themes, orientation, allowed-move indicators, and piece animation. [Captured material](https://support.chess.com/en/articles/8708638-how-can-i-see-the-captured-pieces-and-material-count) · [Live settings](https://support.chess.com/en/articles/8614003-how-do-i-manage-my-live-chess-settings) | Keep material, players, and clocks beside the board so one glance gives the game state. |
| Playing under time | Premoves, optional queen promotion, low-time warning, move timestamps, and board focus. [Premoves](https://support.chess.com/en/articles/8562432-what-are-pre-moves-and-how-do-they-work) · [Timestamps](https://support.chess.com/en/articles/8646920-how-do-i-turn-on-or-off-timestamps) · [Focus mode](https://support.chess.com/en/articles/8588088-what-is-focus-mode-how-do-i-turn-it-on) | Keep basic moves immediate. Make speed and display choices optional. |
| Match controls | Move history, first and last position navigation, confirmed resign and draw actions, and quick postgame feedback settings. [Live settings](https://support.chess.com/en/articles/8614003-how-do-i-manage-my-live-chess-settings) · [Resignation](https://support.chess.com/en/articles/8614799-how-do-i-resign-a-game-on-chess-com) | Give notation and match actions a stable place. Bring review and rematch to the result. |
| Coaching | Hint, undo, optional evaluation bar, suggestion and threat arrows, and move feedback. Coach and bot games have automatic saving rules. [Play Coach](https://support.chess.com/en/articles/10877257-how-do-i-play-against-the-coach) | Keep help beside the board in Practice. Make Challenge a consistent mode. |

## After a game and on the analysis board

| Workflow | Features documented by Chess.com | Implication for Chess Studio |
| --- | --- | --- |
| Game Review | Evaluation graph, accuracy, move classifications, key-move navigation, retrying moves, replaying better lines, and coach or engine board indicators. [Game Review](https://support.chess.com/en/articles/8584089-how-does-game-review-work) · [Review arrows](https://support.chess.com/en/articles/17665907-what-do-the-colored-arrows-in-game-review-mean) | Keep a visible path from the match result to the key position, the better move, and a retry. |
| Self Analysis | Engine on or off, independent evaluation bar and suggestion settings, depth and line count, selectable variations, adjustable board, and computer practice from a position. [Analysis guide](https://support.chess.com/en/articles/8583757-how-do-i-use-game-analysis) · [Mobile analysis](https://support.chess.com/en/articles/10473022-how-do-i-use-game-analysis-on-the-app) | Group the engine, move tree, and position tools around the same board. Pass the current position directly into Play. |
| Markup and notes | Draw arrows and mark squares, add comments to moves, author variations, and save the study to the library. [Board markup](https://support.chess.com/en/articles/8568781-how-can-i-draw-arrows-on-the-board-like-streamers-do) · [Comments and variations](https://support.chess.com/en/articles/8648793-how-can-i-add-comments-and-variations-to-games) | Keep explanation on the position it belongs to and include it in export. |
| Opening exploration | Inspect candidate moves, frequencies, results, and example games from the current board. [Game Explorer](https://support.chess.com/en/articles/8708732-how-do-i-use-the-game-explorer) | Treat opening identification, repertoire, and related positions as tools for the board the user is viewing. |

Rated matchmaking, live friend challenges, chat, and cloud engine services run on Chess.com’s online platform. This design pass concentrates on Chess Studio’s local dashboard, bot matches, and board analysis.
