import { useEffect, useState } from 'react'
import { Chess } from 'chess.js'

export type PuzzleTheme =
  | 'Mate in 1'
  | 'Mate in 2'
  | 'Back Rank'
  | 'Fork'
  | 'Pin'
  | 'Skewer'
  | 'Discovered Attack'
  | 'Deflection'
  | 'Sacrifice'
  | 'Endgame'
  | 'Mate in 3'
  | 'Promotion'

export type CuratedPuzzle = {
  id: string
  title: string
  rating: number
  themes: readonly PuzzleTheme[]
  fen: string
  /** Optional pre-blunder FEN + opponent setup move animated right before your turn */
  preFen?: string
  setupMove?: string
  opening?: string
  /** Alternating player move, opponent forcing reply, player move, ... (odd length) */
  moves: readonly string[]
  hint: string
}

export const PUZZLE_THEMES: readonly PuzzleTheme[] = [
  'Mate in 1', 'Mate in 2', 'Back Rank', 'Fork', 'Pin',
  'Skewer', 'Discovered Attack', 'Deflection', 'Sacrifice', 'Endgame',
  'Mate in 3', 'Promotion',
]

const HANDCRAFTED_PUZZLES: readonly CuratedPuzzle[] = [
  // ==================== MATE IN 1 (600–890) ====================
  {
    id: 'm1-scholars',
    title: "Scholar's Finale",
    rating: 600,
    themes: ['Mate in 1'],
    fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4',
    moves: ['h5f7'],
    hint: 'Strike the weak f7 square supported by your bishop.',
  },
  {
    id: 'm1-ladder',
    title: 'Ladder Checkmate',
    rating: 620,
    themes: ['Mate in 1', 'Endgame'],
    fen: '3k4/R7/8/8/8/8/1R6/6K1 w - - 0 1',
    moves: ['b2b8'],
    hint: 'Your a7 rook seals the seventh rank — deliver mate on the eighth.',
  },
  {
    id: 'm1-corridor-w',
    title: 'Corridor Mate',
    rating: 650,
    themes: ['Mate in 1', 'Back Rank'],
    fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
    moves: ['d1d8'],
    hint: 'The Black king is trapped behind its own pawns.',
  },
  {
    id: 'm1-corridor-b',
    title: 'First-Rank Strike',
    rating: 680,
    themes: ['Mate in 1', 'Back Rank'],
    fen: '2r3k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1',
    moves: ['c8c1'],
    hint: 'Invade White’s unprotected first rank.',
  },
  {
    id: 'm1-battery-g7',
    title: 'Diagonal Battery',
    rating: 710,
    themes: ['Mate in 1'],
    fen: '5rk1/5p1p/5Qp1/8/8/8/1B3PPP/6K1 w - - 0 1',
    moves: ['f6g7'],
    hint: 'Use the long diagonal battery to finish on g7.',
  },
  {
    id: 'm1-battery-g2',
    title: 'Black Long Diagonal',
    rating: 730,
    themes: ['Mate in 1'],
    fen: '6k1/1b3ppp/8/8/8/6Pq/5P1P/5RK1 b - - 0 1',
    moves: ['h3g2'],
    hint: 'Your bishop on b7 supports a decisive queen strike.',
  },
  {
    id: 'm1-smothered',
    title: 'Smothered Corner',
    rating: 760,
    themes: ['Mate in 1'],
    fen: '6rk/6pp/7N/8/8/8/5PPP/6K1 w - - 0 1',
    moves: ['h6f7'],
    hint: 'Only a knight can leap over the boxed-in defenders.',
  },
  {
    id: 'm1-arabian',
    title: 'Arabian Checkmate',
    rating: 800,
    themes: ['Mate in 1'],
    fen: '7k/7p/5N2/8/8/8/6R1/6K1 w - - 0 1',
    moves: ['g2g8'],
    hint: 'Your knight on f6 defends g8 and seals the corner.',
  },
  {
    id: 'm1-epaulette',
    title: 'Epaulette Mate',
    rating: 830,
    themes: ['Mate in 1'],
    fen: '3rkr2/8/3Q4/8/8/8/8/4K3 w - - 0 1',
    moves: ['d6e6'],
    hint: 'Black’s own rooks block the king’s side exits.',
  },
  {
    id: 'm1-bodens',
    title: "Boden's Crisscross",
    rating: 870,
    themes: ['Mate in 1'],
    fen: '2kr4/p2p4/2p5/8/5B2/8/PPP1BPPP/6K1 w - - 0 1',
    moves: ['e2a6'],
    hint: 'Two crisscrossing bishops seal every square around the king.',
  },

  // ==================== FORKS (840–1180) ====================
  {
    id: 'fork-royal-c7',
    title: 'Royal Family Fork',
    rating: 840,
    themes: ['Fork'],
    fen: 'r3k3/ppp2ppp/8/1N6/8/8/PPP2PPP/4K3 w - - 0 1',
    moves: ['b5c7', 'e8d7', 'c7a8'],
    hint: 'Check the king and attack the a8 rook simultaneously.',
  },
  {
    id: 'fork-black-c2',
    title: 'Black Knight Fork',
    rating: 880,
    themes: ['Fork'],
    fen: '6k1/5ppp/8/8/3n4/8/5PPP/R3K3 b - - 0 1',
    moves: ['d4c2', 'e1d2', 'c2a1'],
    hint: 'Leap to c2 to hit both the king and the rook.',
  },
  {
    id: 'fork-royal-e7',
    title: 'King & Queen Fork',
    rating: 940,
    themes: ['Fork'],
    fen: '6k1/5ppp/2q5/3N4/8/8/5PPP/6K1 w - - 0 1',
    moves: ['d5e7', 'g8f8', 'e7c6'],
    hint: 'Jump your knight to e7 to fork the king and queen.',
  },
  {
    id: 'fork-royal-f6',
    title: 'Central Leap Fork',
    rating: 980,
    themes: ['Fork'],
    fen: '8/5ppk/8/3q4/4N3/8/5PPP/6K1 w - - 0 1',
    moves: ['e4f6', 'h7g6', 'f6d5'],
    hint: 'Use check to win the queen on d5.',
  },
  {
    id: 'fork-pawn-d5',
    title: 'Central Pawn Fork',
    rating: 1020,
    themes: ['Fork'],
    fen: '6k1/5ppp/2n1b3/8/2PP4/8/5PPP/6K1 w - - 0 1',
    moves: ['d4d5', 'e6d7', 'd5c6'],
    hint: 'Advance the d-pawn to attack two minor pieces at once.',
  },
  {
    id: 'fork-queen-a4',
    title: 'Queen Double Attack',
    rating: 1060,
    themes: ['Fork'],
    fen: '4k3/ppp2ppp/8/8/7r/1Q6/PPP2PPP/6K1 w - - 0 1',
    moves: ['b3a4', 'e8f8', 'a4h4'],
    hint: 'Give check on the diagonal while eyeing the undefended rook.',
  },

  // ==================== PINS & SKEWERS (1050–1360) ====================
  {
    id: 'pin-bishop-queen',
    title: 'Diagonal Queen Pin',
    rating: 1050,
    themes: ['Pin'],
    fen: '6k1/5ppp/4q3/8/8/8/P4PPP/3B2K1 w - - 0 1',
    moves: ['d1b3', 'e6b3', 'a2b3'],
    hint: 'Pin the queen directly to the Black king.',
  },
  {
    id: 'pin-rook-queen',
    title: 'Deadly e-File Pin',
    rating: 1090,
    themes: ['Pin'],
    fen: '4k3/5ppp/8/4q3/8/8/2N2PPP/R5K1 w - - 0 1',
    moves: ['a1e1', 'e5e1', 'c2e1'],
    hint: 'Your knight defends e1 — line up your rook against the king and queen.',
  },
  {
    id: 'pin-black-bishop',
    title: 'Counter-Pin on c5',
    rating: 1120,
    themes: ['Pin'],
    fen: '6k1/4bppp/1p6/8/3Q4/8/5PPP/6K1 b - - 0 1',
    moves: ['e7c5', 'd4c5', 'b6c5'],
    hint: 'Use your bishop supported by the b6 pawn to trap White’s queen.',
  },
  {
    id: 'pin-pile-up',
    title: 'Attack the Pinned Piece',
    rating: 1150,
    themes: ['Pin'],
    fen: '4k3/5ppp/4n3/8/5P2/8/6PP/4R1K1 w - - 0 1',
    moves: ['f4f5', 'e8d7', 'f5e6'],
    hint: 'The knight on e6 cannot move — hit it with a pawn.',
  },
  {
    id: 'pin-bishop-rook',
    title: 'Pinning the Rook',
    rating: 1180,
    themes: ['Pin'],
    fen: '6k1/5rpp/8/8/8/1P6/5PPP/5BK1 w - - 0 1',
    moves: ['f1c4', 'g8f8', 'c4f7'],
    hint: 'Pin the f7 rook to the king along the a2–g8 diagonal.',
  },
  {
    id: 'skewer-rook-rank',
    title: 'Sixth-Rank Skewer',
    rating: 1160,
    themes: ['Skewer', 'Endgame'],
    fen: '8/8/r3k3/8/8/8/5PP1/6KR w - - 0 1',
    moves: ['h1h6', 'e6f7', 'h6a6'],
    hint: 'Check the king along the sixth rank to win the rook behind it.',
  },
  {
    id: 'skewer-bishop-queen',
    title: 'Diagonal Queen Skewer',
    rating: 1220,
    themes: ['Skewer'],
    fen: '6q1/8/8/3k4/8/8/2B3PP/6K1 w - - 0 1',
    moves: ['c2b3', 'd5c5', 'b3g8'],
    hint: 'Give check on the long diagonal to win the queen behind the king.',
  },
  {
    id: 'skewer-black-bishop',
    title: 'Long-Diagonal Skewer',
    rating: 1260,
    themes: ['Skewer', 'Endgame'],
    fen: '6k1/8/7b/8/3K4/8/6PP/R7 b - - 0 1',
    moves: ['h6g7', 'd4d5', 'g7a1'],
    hint: 'Check on g7 to skewer the king and the a1 rook.',
  },
  {
    id: 'skewer-rook-file',
    title: 'd-File Skewer',
    rating: 1290,
    themes: ['Skewer', 'Endgame'],
    fen: '3r4/8/8/3k4/8/8/6PP/R5K1 w - - 0 1',
    moves: ['a1d1', 'd5c6', 'd1d8'],
    hint: 'Claim the d-file with check.',
  },

  // ==================== DISCOVERED ATTACKS (1280–1520) ====================
  {
    id: 'disc-knight-queen',
    title: 'Discovered Check & Snatch',
    rating: 1300,
    themes: ['Discovered Attack'],
    fen: '4k3/5ppp/8/q3N3/8/8/5PPP/4R1K1 w - - 0 1',
    moves: ['e5c6', 'e8f8', 'c6a5'],
    hint: 'Move the knight to attack the queen while unmasking check from the rook.',
  },
  {
    id: 'disc-bishop-rook',
    title: 'Unmasking the d-File',
    rating: 1340,
    themes: ['Discovered Attack'],
    fen: 'r2k4/5ppp/8/3B4/8/8/5PPP/3R2K1 w - - 0 1',
    moves: ['d5c6', 'd8c7', 'c6a8'],
    hint: 'Move your bishop with discovered check to target the a8 rook.',
  },
  {
    id: 'disc-black-knight',
    title: 'Black Discovered Check',
    rating: 1410,
    themes: ['Discovered Attack'],
    fen: '4r1k1/5ppp/8/8/4n3/8/Q2P1PPP/4K3 b - - 0 1',
    moves: ['e4c3', 'e1f1', 'c3a2'],
    hint: 'Uncover check on the e-file while attacking White’s queen on a2.',
  },
  {
    id: 'disc-h-file-queen',
    title: 'h-File Discovery',
    rating: 1460,
    themes: ['Discovered Attack'],
    fen: '7k/5pp1/2q3p1/7B/8/8/5PP1/6KR w - - 0 1',
    moves: ['h5f3', 'h8g8', 'f3c6'],
    hint: 'Retreat the bishop to attack the queen while uncovering rook check.',
  },

  // ==================== MATE IN 2, DEFLECTION & SACRIFICES (1350–2050) ====================
  {
    id: 'm2-backrank-q',
    title: 'Queen Clearance on e8',
    rating: 1320,
    themes: ['Mate in 2', 'Back Rank', 'Deflection', 'Sacrifice'],
    fen: '2r3k1/5ppp/8/8/8/4Q3/5PPP/4R1K1 w - - 0 1',
    moves: ['e3e8', 'c8e8', 'e1e8'],
    hint: 'Sacrifice the queen to clear the defender of the back rank.',
  },
  {
    id: 'm2-black-backrank',
    title: 'Black Rook Sac Mate',
    rating: 1380,
    themes: ['Mate in 2', 'Back Rank', 'Deflection', 'Sacrifice'],
    fen: '4r1k1/5ppp/8/q7/8/8/5PPP/3RR1K1 b - - 0 1',
    moves: ['e8e1', 'd1e1', 'a5e1'],
    hint: 'Trade off the e1 defender first so your queen finishes the job.',
  },
  {
    id: 'm2-corner-g7',
    title: 'Diagonal Setup',
    rating: 1400,
    themes: ['Mate in 2'],
    fen: '5r1k/5p1p/7P/8/8/5Q2/7P/6K1 w - - 0 1',
    moves: ['f3f6', 'h8g8', 'f6g7'],
    hint: 'Force the king to g8 so your h6 pawn supports checkmate.',
  },
  {
    id: 'm2-black-h2',
    title: 'h-File Invasion',
    rating: 1420,
    themes: ['Mate in 2'],
    fen: '6k1/5ppp/3b4/8/7q/8/4PPPP/4R1K1 b - - 0 1',
    moves: ['h4h2', 'g1f1', 'h2h1'],
    hint: 'Take on h2 with check to drive the king into the corner.',
  },
  {
    id: 'm2-opera',
    title: "Morphy's Opera Finale",
    rating: 1480,
    themes: ['Mate in 2', 'Back Rank', 'Sacrifice'],
    fen: '4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 1 16',
    moves: ['b3b8', 'd7b8', 'd1d8'],
    hint: 'Sacrifice the queen to deflect the knight blocking the d-file.',
  },
  {
    id: 'm2-overload-deflect',
    title: 'Overloaded Queen',
    rating: 1520,
    themes: ['Mate in 2', 'Deflection', 'Back Rank'],
    fen: '3r2k1/3q1ppp/2Q5/8/8/8/5PPP/4R1K1 w - - 0 1',
    moves: ['c6d7', 'd8d7', 'e1e8'],
    hint: 'Black’s d8 rook cannot defend both d7 and the back rank.',
  },
  {
    id: 'deflect-king-rg7',
    title: 'Deflecting the King',
    rating: 1580,
    themes: ['Deflection', 'Sacrifice'],
    fen: '4q3/5k1p/8/8/8/8/5P1P/4Q1RK w - - 0 1',
    moves: ['g1g7', 'f7g7', 'e1e8'],
    hint: 'Lure the king away from defending the queen on e8.',
  },
  {
    id: 'm2-anastasia',
    title: "Anastasia's Sacrifice",
    rating: 1620,
    themes: ['Mate in 2', 'Sacrifice'],
    fen: '5r1k/4Nppp/8/8/4Q3/3R4/5PPP/6K1 w - - 0 1',
    moves: ['e4h7', 'h8h7', 'd3h3'],
    hint: 'Sacrifice the queen on h7 to open the h-file for your rook.',
  },
  {
    id: 'm2-smothered-sac',
    title: 'Smothered Queen Sac',
    rating: 1680,
    themes: ['Mate in 2', 'Sacrifice'],
    fen: '5r1k/6pp/7N/8/8/1Q6/6PP/6K1 w - - 0 1',
    moves: ['b3g8', 'f8g8', 'h6f7'],
    hint: 'Force the rook onto g8 to seal the king’s last escape square.',
  },
  {
    id: 'm2-bodens-sac',
    title: "Boden's Queen Sacrifice",
    rating: 1760,
    themes: ['Mate in 2', 'Sacrifice'],
    fen: '2kr4/pp1n4/2p5/8/5B2/2Q5/PPP1BPPP/6K1 w - - 0 1',
    moves: ['c3c6', 'b7c6', 'e2a6'],
    hint: 'Rip open the a6–c8 diagonal with a stunning queen sacrifice.',
  },
  {
    id: 'm3-queen-sac-backrank',
    title: 'Pawn-Supported Queen Sac',
    rating: 1850,
    themes: ['Sacrifice', 'Back Rank', 'Deflection'],
    fen: '6rk/7p/5P2/8/6Q1/8/B4PPP/3R2K1 w - - 0 1',
    moves: ['g4g7', 'g8g7', 'd1d8', 'g7g8', 'd8g8'],
    hint: 'Your f6 pawn defends g7 and your a2 bishop eyes g8 — drag the rook off the back rank.',
  },
  {
    id: 'm3-philidor',
    title: "Philidor's Legacy",
    rating: 1960,
    themes: ['Sacrifice', 'Discovered Attack'],
    fen: 'r4rk1/ppp2Npp/8/8/8/1Q6/PPP2PPP/R5K1 w - - 0 1',
    moves: ['f7h6', 'g8h8', 'b3g8', 'f8g8', 'h6f7'],
    hint: 'Start with double check to drive the king into the corner, then smother it.',
  },

  // ==================== ENDGAME TACTICS (1200–1880) ====================
  {
    id: 'end-queen-fork-rook',
    title: 'Queen vs. Loose Rook',
    rating: 1200,
    themes: ['Endgame', 'Fork'],
    fen: '8/r5k1/8/8/8/8/8/3Q2K1 w - - 0 1',
    moves: ['d1d4', 'g7g6', 'd4a7'],
    hint: 'Centralize the queen with check to fork the king and rook.',
  },
  {
    id: 'end-rook-clearance-promo',
    title: 'Clear the Path to Promotion',
    rating: 1350,
    themes: ['Endgame'],
    fen: '5k2/4P3/4K3/8/8/8/8/3R4 w - - 0 1',
    moves: ['d1d8', 'f8g7', 'e7e8q'],
    hint: 'Drive the Black king away from the promotion square with check.',
  },
  {
    id: 'end-blockader-capture',
    title: 'Eliminate the Blockader',
    rating: 1450,
    themes: ['Endgame', 'Sacrifice'],
    fen: '8/5P1k/8/8/8/8/5r2/5R1K w - - 0 1',
    moves: ['f1f2', 'h7g7', 'f7f8q'],
    hint: 'Remove the rook guarding f8 — the Black king is too far away.',
  },
  {
    id: 'end-underpromotion-fork',
    title: 'Knight Underpromotion Fork',
    rating: 1880,
    themes: ['Endgame', 'Fork'],
    fen: '8/5P1k/6q1/8/8/8/8/7K w - - 0 1',
    moves: ['f7f8n', 'h7g7', 'f8g6'],
    hint: 'Promoting to a queen isn’t check — choose a piece that forks king and queen!',
  },
] as const

const THEME_HINTS: Record<PuzzleTheme, string> = {
  'Mate in 1': 'Spot the single forcing move that delivers checkmate immediately.',
  'Mate in 2': 'Start with a forcing check or sacrifice that leaves no escape on move two.',
  'Mate in 3': 'Calculate a forcing 3-move checkmate sequence — look at checks and sacrifices first.',
  'Back Rank': 'Exploit the opponent’s trapped king on the back rank.',
  Fork: 'Find a move that attacks two valuable targets at the same time.',
  Pin: 'Pin a high-value piece to the king or pile pressure onto a pinned defender.',
  Skewer: 'Force the king or high-value piece to move and win the piece standing behind it.',
  'Discovered Attack': 'Move the blocking piece with tempo to unleash a hidden slider attack.',
  Deflection: 'Draw the overloaded defender away from its key defensive duty.',
  Sacrifice: 'Calculate a bold sacrifice that shatters the defense or wins decisive material.',
  Endgame: 'Calculate precisely — push your passed pawn or strike with an endgame tactic.',
  Promotion: 'Find the forcing sequence that pushes your pawn to promotion.',
}

const THEME_TITLES: Record<PuzzleTheme, string> = {
  'Mate in 1': 'Checkmate in 1',
  'Mate in 2': 'Checkmate in 2',
  'Mate in 3': 'Checkmate in 3',
  'Back Rank': 'Back-Rank Strike',
  Fork: 'Tactical Fork',
  Pin: 'Winning Pin',
  Skewer: 'Royal Skewer',
  'Discovered Attack': 'Discovered Attack',
  Deflection: 'Overloaded Defender',
  Sacrifice: 'Decisive Sacrifice',
  Endgame: 'Endgame Tactic',
  Promotion: 'Pawn Promotion',
}

export const CURATED_PUZZLES: readonly CuratedPuzzle[] = HANDCRAFTED_PUZZLES

let cachedFullLibrary: readonly CuratedPuzzle[] | undefined
let cachedOpenings: readonly string[] | undefined
let loadingPromise: Promise<{ puzzles: readonly CuratedPuzzle[]; openings: readonly string[] }> | undefined

export async function loadPuzzleLibrary(): Promise<{ puzzles: readonly CuratedPuzzle[]; openings: readonly string[] }> {
  if (cachedFullLibrary && cachedOpenings) {
    return { puzzles: cachedFullLibrary, openings: cachedOpenings }
  }
  if (!loadingPromise) {
    loadingPromise = import('./cc0PuzzlePack').then(({ CC0_OPENINGS, CC0_PUZZLE_ROWS }) => {
      const decoded: CuratedPuzzle[] = []
      for (const [id, rating, themeField, openingIdx, preFen, movesStr] of CC0_PUZZLE_ROWS) {
        const allMoves = movesStr.split(' ')
        const setupMove = allMoves[0]
        const solution = allMoves.slice(1)
        try {
          const chess = new Chess(preFen)
          chess.move(setupMove)
          const fen = chess.fen()
          const themeIndices = Array.isArray(themeField) ? themeField : [themeField]
          const themes = themeIndices.map((idx) => PUZZLE_THEMES[idx]).filter(Boolean)
          const primary = themes[0] ?? 'Fork'
          const opening = openingIdx >= 0 ? CC0_OPENINGS[openingIdx] : undefined
          decoded.push({
            id,
            title: opening ? `${opening} · ${THEME_TITLES[primary]}` : THEME_TITLES[primary],
            rating,
            themes,
            fen,
            preFen,
            setupMove,
            opening,
            moves: solution,
            hint: THEME_HINTS[primary],
          })
        } catch { /* skip any corrupted entry */ }
      }
      cachedFullLibrary = [...HANDCRAFTED_PUZZLES, ...decoded]
      cachedOpenings = CC0_OPENINGS
      return { puzzles: cachedFullLibrary, openings: cachedOpenings }
    })
  }
  return loadingPromise
}

export function usePuzzleLibrary() {
  const [state, setState] = useState<{ puzzles: readonly CuratedPuzzle[]; openings: readonly string[]; loaded: boolean }>(() => ({
    puzzles: cachedFullLibrary ?? HANDCRAFTED_PUZZLES,
    openings: cachedOpenings ?? [],
    loaded: Boolean(cachedFullLibrary),
  }))

  useEffect(() => {
    if (state.loaded) return
    let alive = true
    void loadPuzzleLibrary().then(({ puzzles, openings }) => {
      if (alive) setState({ puzzles, openings, loaded: true })
    })
    return () => { alive = false }
  }, [state.loaded])

  return state
}
