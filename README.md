# Chess Studio

**Free, unlimited, local Stockfish 18 Game Review, Positional Coach, 6-Pillar Player DNA Scouting, 2,545 Real CC0 Puzzles, Maia Human-Style Bots, OpeningTree, Woodpecker Cycles, Guess the GM Move & Online Friend Matches — running 100% in your browser with zero paywalls and zero backend.**

![Chess Studio](public/og-image.png)

---

## Highlights

### 1. Pro Game Review, Positional Coach & BYOK AI Chat (100% Local Stockfish 18)
- **Parallel Multi-Worker Review Pool**: Analyzes games across a lightweight single-threaded WASM Stockfish 18 pool with live streaming updates and IndexedDB evaluation caching.
- **Deep Tactical & Positional Coach + Visual Tactical Rays**: Explains *why* every move wins or fails — covering forks, pins, skewers, discovered attacks, back-rank mates, trapped pieces, hanging pieces, **weakened king shields, doubled/isolated pawns, bishop pairs, knight outposts, open files, development lag, and endgame king centralization** — drawing color-coded tactical/positional rays right on the board.
- **Game Character & Complexity Archetype**: Classifies every game (*Immortal Masterpiece*, *Sharp Attacking Miniature*, *Wild Tactical Brawl*, *Rollercoaster Comeback*, *Positional Squeeze*, *Endgame Grind*, *Clean Technical Win*) with a 0–100 Complexity Index and sharpness spike markers on the eval graph.
- **Psychological Mistake Tagging**: Tag mistakes (*Tunnel Vision*, *Hung Piece*, *Missed Tactic*, *Time Trouble*, *Opening Gap*, *Endgame Technique*) directly inside Review to track recurring psychological patterns in Stats.
- **Ask Chess Coach (Offline + Optional BYOK AI)**: Built-in zero-key local Stockfish Coach plus optional Bring-Your-Own-Key chat for **Google Gemini**, **OpenAI**, or **Local Ollama** (stored only in your browser's `localStorage`) with interactive `[e4->f6]` board arrow rendering.
- **Interactive “What-If” Review Board & Spoken Coach Voice**: Drag pieces right on the Review board for live Stockfish refutation arrows, swipe left/right on mobile, or enable browser-native Coach Voice narration.
- **Viral Exports**: Download a **1080×1920 9:16 Vertical Key-Moment Video Clip** (Shorts/Reels/TikTok), a **1080×1260 PNG Review Share Card**, or a full **WebM Game Replay Video**.

### 2. The “25-Second Scouting Report” & Personal OpeningTree (Aimchess + OpeningTree Killer)
- **1-Click Batch Scout**: Analyze up to 20 unreviewed games locally in one click to populate your full scouting report.
- **6-Pillar Player DNA Radar Chart & PNG Export**: Scores your **Opening, Tactics, Conversion, Defense, Endgame, and Time Management** (0–100), highlights your superpower & focus area, and exports a shareable **1200×675 Player DNA Card (PNG)**.
- **Thrown Leads, Tilt Detector & 10-Minute Daily Workout**: Surfaces blown `+3.0` wins with 1-click **Practice vs. Bot**, detects session tilt after 2+ consecutive losses, aggregates psychological mistake tags, and builds a targeted daily workout.
- **Personal OpeningTree & Opponent Scout**: Interactive move-by-move W/D/L tree across your library with automatic **Leak Alerts** (`<= 40%` score) and 1-click **"Drill this leak"**, plus an **Opponent Scout** mode to map any Chess.com or Lichess player's repertoire.

### 3. 2,545 Real Human-Game CC0 Puzzles & Woodpecker Method Cycles
- **2,500 Verified Lichess CC0 Human-Game Puzzles + 45 Hand-Crafted Classics**: Lazily code-split (~104 KB gzipped, zero initial load cost) spanning **500–2550 Elo** across **12 tactical motifs** and **62 opening families**.
- **Animated Opponent Setup Blunder & Opening Filter**: Watch the opponent's blunder visibly slide onto the board before your turn, and filter rated tactics by both motif and opening family.
- **Woodpecker Method Cycles**: Build custom fixed sets (`20 / 50 / 100 / 200` puzzles by Elo band and motif), track Cycle 1 → Cycle N speedup multipliers (`2.3× faster`) and accuracy progression in IndexedDB.
- **Rated Puzzles, Daily Puzzle & Puzzle Rush**: Elo rating progression, streak tracking, live Home Daily Puzzle widget, `3m / 5m / Survival` Puzzle Rush, Spaced Practice, Tactics Sprint, Defense, Calculation, and 15 Live Stockfish Endgame Drills.

### 4. Maia Human-Style Bots, Move Map & Play a Friend Online
- **5 Maia Human-Style Bots (`Maia 1100` – `Maia 1900`) + 9 Personality Bots + Adaptive Scout**: Play realistic human-style moves calibrated by Elo (with optional IndexedDB ONNX weight caching) alongside 9 illustrated personality bots and uncapped Stockfish 18.
- **Maia-vs-Stockfish 4-Quadrant Move Map**: Interactive scatter chart in Analysis plotting **Human Likelihood % vs. Engine Quality %** (*Natural & Best*, *Hidden Brilliancy*, *Human Trap / Blunder Magnet*, *Unlikely Mistake*) — click any move dot to play it.
- **Play a Friend Online (Zero-Backend Invite Link)**: Share a `#friend=` URL for live multiplayer with synced clocks, match chat/emotes, draw/resign/rematch, and 1-click **Free Game Review** (BroadcastChannel + WebRTC P2P + automatic relay fallback).
- **Pass & Play (2P) & Chess960**: Full local over-the-board play and Fischer Random support via `chessops`.

### 5. Learn Academy Hub, Guess the GM, Memory Board, Blindfold, Voice & Multi-Chapter Studies
- **Structured Learn Academy (`#learn`)**: Unified XP & Level system across 6 guided tracks with SVG completion rings.
- **Guess the Grandmaster Move**: Step into 12 verified masterpieces (*Opera Game*, *Immortal*, *Evergreen*, *Game of the Century*, *Kasparov's Immortal*, *Reykjavik Game 6*, *Alekhine's Gun*, *Carlsen-Karjakin*, etc.) with streak scoring and GM Match %.
- **Memory Board & Blindfold + Voice Move Play**: Memorize positions (`5s / 8s / 12s`) and reconstruct them from a piece palette; toggle **Blindfold Mode** and speak moves naturally (*"Knight f3"*, *"Castles kingside"*, *"Bishop takes c6"*) via Web Speech API.
- **Lichess-Style Multi-Chapter Studies**: Create multi-chapter study books in Analysis with chapter management and multi-game PGN import/export.
- **Installable Offline PWA & Luxury Boards**: Branded PNG PWA icons & OG card, 8 board themes (including textured *Tournament Walnut* & *Midnight Marble*), 4 SVG piece sets, procedural Web Audio + mobile haptics, and Dark/Light themes.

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
| `npm test` | Run all Vitest unit suites (validates engine, review, coaches, Maia, GM games, and all 2,545 puzzles) |
| `npm run test:e2e` | Run the full Playwright end-to-end suite in Chrome |
| `node scripts/fetch-cc0-puzzles.mjs` | Refresh the verified 2,500-puzzle CC0 Lichess dataset (`src/data/cc0PuzzlePack.ts`) |
| `node scripts/generate-brand-assets.mjs` | Regenerate `public/og-image.png`, `icon-192.png`, `icon-512.png`, and `apple-touch-icon.png` |

---

## Deploying

Chess Studio is a static single-page PWA with zero backend infrastructure required. Pre-configured `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: credentialless` headers are included for Stockfish 18 WASM, and hosted deploys automatically bundle the fast **6.8 MB Stockfish 18 Lite NNUE** engine (staying well under Cloudflare Pages' 25 MB and Vercel/Netlify's 100 MB file limits):

- **Cloudflare Pages** *(Unlimited free bandwidth)*: Connect the repo, set build command `npm run build` and output directory `dist` — [public/_headers](public/_headers) configures COOP/COEP and caching automatically.
- **Vercel**: Push to GitHub and import the repo — [vercel.json](vercel.json) configures COOP/COEP and immutable caching automatically.
- **Netlify / Other static hosts**: Build command `STOCKFISH_LITE_ONLY=1 npm run build`, output directory `dist`.

---

## Tech Stack

- **Frontend**: React 19, TypeScript 5.9, Vite 7, Tailwind CSS v4, Lucide Icons, Recharts
- **Chess & Engine**: [Stockfish 18 WASM](https://github.com/nmrugg/stockfish.js) (GPLv3), `chess.js`, `chessops` (Chess960), `react-chessboard`
- **Storage**: Dexie (IndexedDB v6) — 100% local-first workspace with portable JSON backup/restore
- **Testing**: Vitest (42 suites / 149 tests) & Playwright (21 specs / 56 E2E tests)

---

## Licenses & Credits

- Bundled engine provided by [Stockfish.js](https://github.com/nmrugg/stockfish.js) under **GPLv3**.
- Curated human-game tactical puzzles sourced from the [Lichess Open Puzzle Database](https://database.lichess.org/#puzzles) under **CC0 1.0 Public Domain**.
- Chess960 move generation uses [chessops](https://github.com/niklasf/chessops) under **GPL-3.0-or-later**.
- Optional online integrations (when connected): [Lichess API & Broadcasts](https://lichess.org/api), [Lichess Syzygy Tablebase](https://tablebase.lichess.ovh/), [Chess.com Published-Data API](https://www.chess.com/news/view/published-data-api).
