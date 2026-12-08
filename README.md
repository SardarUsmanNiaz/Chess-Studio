# Chess Studio

**Free, unlimited, local Stockfish 18 Game Review, Coach, Rated Puzzles, Opening Traps, Personality Bots, and Online Friend Matches — running 100% in your browser with zero paywalls and zero servers.**

![Chess Studio](public/opera-game.jpg)

---

## Highlights

### 1. Pro Game Review & Interactive Coach (100% Local Stockfish 18)
- **Parallel Multi-Worker Review Pool**: Analyzes games across a lightweight single-threaded WASM Stockfish 18 pool with live streaming updates (a full 33-ply game reviews at depth 12 in ~1.4 seconds) and IndexedDB evaluation caching.
- **Chess.com-Style Move Grading & Estimated Game Rating**: Grades every move (`!!` Brilliant, `!` Great, `★` Best, Excellent, Good, `?!` Inaccuracy, `?` Mistake, `×` Miss, `??` Blunder, Book) with circular board badges, accuracy bars, Phase Mastery, and per-game Elo estimates.
- **Interactive “What-If” Review Board**: Drag or click pieces right on the Review board to test alternative lines — live Stockfish immediately evaluates your sideline, draws the opponent's refutation arrow, and offers a 1-click **Return to game** pill.
- **Tactical Coach & Spoken Coach Voice**: Explains *why* a move wins or fails (forks, pins, skewers, discovered checks/attacks, back-rank mates, trapped pieces, rook on the 7th, passed pawns, hanging pieces, opponent refutations) with an optional browser-native **Coach Voice** narrator (`SpeechSynthesis`).
- **2-Column Algebraic Scoresheet & Key Moments Auto-Tour**: Scan the whole game with colored grade pills, step automatically through turning points, retry mistakes interactively, or jump straight into **Practice vs. bot** from any reviewed position.
- **Viral Exports**: Download a **1080×1260 PNG Review Share Card** or an animated **WebM Replay Video** directly from Review.
- **Clock Insights**: Displays per-move time spent and time-trouble blunders for both Chess.com and Lichess imported games.

### 2. Play — Bots, Online Friends & Pass-and-Play
- **9 Personality Bots & 3-Crown Ladder**: Play bots from 400 to 2400 Elo, uncapped Stockfish, and adaptive **Scout** — each with custom illustrated SVG avatars, opening books, contextual banter, 3-crown mastery tracking, and 3-move premove queues.
- **Play a Friend Online (Zero-Backend Invite Link)**: Generate a 1-click `#friend=` invite link with custom time controls (`Untimed` to `15+10`), color selection, live synced clocks, match chat with quick emotes, draw/resign/rematch, and 1-click **Free Game Review** right after the game. Uses a 3-layer hybrid transport (`BroadcastChannel` for local tabs, direct **WebRTC P2P DataChannel**, and automatic HTTPS relay fallback).
- **Pass & Play (2P)**: Local over-the-board play with live clocks, captured material HUD, and optional board auto-flip after each move.
- **Chess960 Support**: Full Fischer Random play, review, library storage, and PGN export powered by `chessops`.

### 3. Puzzles & Tactical Training (840+ Offline Tactics)
- **840 Stockfish-18-Verified Offline Puzzles**: Compact local pack spanning **600–2150 Elo** across 10 motifs (*Mate in 1*, *Mate in 2*, *Back Rank*, *Fork*, *Pin*, *Skewer*, *Discovered Attack*, *Deflection*, *Sacrifice*, *Endgame*), including **Rated Puzzles** (Elo progression & streaks), **Daily Puzzle** (playable directly on Home), and **Puzzle Rush** (`3 min`, `5 min`, `3-strike Survival`).
- **Personal Mistake Training**: Spaced-repetition practice from your own reviewed blunders, **Tactics Sprint**, **Defensive Puzzles**, **Calculation**, **Board Vision**, and **15 Live Stockfish Endgame Drills**.

### 4. Analysis Board, Opening Explorer & Opening Traps
- **Deep Multi-PV Analysis**: Stockfish 18 Lite/Full with Win-Chance % badges, captured material HUD, opponent threat detection, **Square Control Heatmap**, board arrows/squares/notes, variation promote/delete controls, 7-piece Syzygy **Endgame Tablebase** lookup, and zero-backend **`#share=` Study Links**.
- **Opening Explorer & 10 Interactive Opening Traps**: Offline ECO catalog + local library & Lichess Masters/Club explorer with W/D/L win-rate bars, spaced-repetition **Repertoire Recall**, and 10 interactive Coach-guided opening trap lessons (*Scholar's Mate Defense*, *Fried Liver*, *Légal's Mate*, *Noah's Ark*, *Englund*, *Stafford*, *Elephant*, *Blackburne Shilling*, *Lasker Underpromotion*, *Greek Gift*).

### 5. Local-First Library, Watch, Stats & PWA
- **Instant Quick-Review Funnel**: Paste any Lichess game URL, raw PGN, or FEN on Home or Review — or link your Chess.com / Lichess username for 1-click latest game sync.
- **Live Tournament Broadcasts**: Follow live Lichess tournament rounds with clocks and open any board in Analysis.
- **Deep Stats & Streaks**: 14-day activity heatmap, daily goals, accuracy trends, tactical blindspots, and portable JSON backup/restore.
- **Installable Offline PWA**: Includes `manifest.webmanifest`, offline Service Worker (`public/sw.js`), procedural Web Audio piece sounds, 4 SVG piece sets (`Neo`, `Staunton`, `Classic`, `Studio`), and Dark/Light themes.

---

## Quick Start

Requires **Node.js 20.19+** or **22.12+**.

```bash
npm ci
npm run dev
```

Open `http://127.0.0.1:5173/` in your browser. `npm run dev` automatically prepares the local Stockfish 18 WASM engine assets into `public/engine/`.

### Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Vite dev server with COOP/COEP headers for Stockfish WASM |
| `npm run build` | Type-check (`tsc --noEmit`) and create production bundle in `dist/` |
| `npm run preview` | Preview the production build locally |
| `npm test` | Run all Vitest unit suites (validates engine, review, importers, and all 840 puzzles) |
| `npm run test:e2e` | Run the full Playwright end-to-end suite in Chrome |
| `node scripts/generate-puzzle-pack.mjs` | Regenerate and verify the Stockfish-18 offline puzzle pack (`src/data/puzzlePack.ts`) |

---

## Deploying

Chess Studio is a static single-page PWA with zero backend infrastructure required. Pre-configured `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: credentialless` headers are included for multi-threaded Stockfish 18 WASM:

- **Vercel**: Push to GitHub and import the repo — [vercel.json](vercel.json) configures COOP/COEP and immutable caching automatically.
- **Cloudflare Pages / Netlify**: Build command `npm run build`, output directory `dist` — [public/_headers](public/_headers) configures COOP/COEP and caching automatically.

---

## Tech Stack

- **Frontend**: React 19, TypeScript 5.9, Vite 7, Tailwind CSS v4, Lucide Icons, Recharts
- **Chess & Engine**: [Stockfish 18 WASM](https://github.com/nmrugg/stockfish.js) (GPLv3), `chess.js`, `chessops` (Chess960), `react-chessboard`
- **Storage**: Dexie (IndexedDB) — 100% local-first workspace with portable JSON backup/restore
- **Testing**: Vitest (33 suites / 135 tests) & Playwright (20 specs / 53 E2E tests)

---

## Licenses & Credits

- Bundled engine provided by [Stockfish.js](https://github.com/nmrugg/stockfish.js) under **GPLv3**.
- Chess960 move generation uses [chessops](https://github.com/niklasf/chessops) under **GPL-3.0-or-later**.
- Optional online integrations (when connected): [Lichess API & Broadcasts](https://lichess.org/api), [Lichess Syzygy Tablebase](https://tablebase.lichess.ovh/), [Chess.com Published-Data API](https://www.chess.com/news/view/published-data-api).
