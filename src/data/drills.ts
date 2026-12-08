import type { Color } from 'chess.js'

export type DrillCategory = 'Checkmates' | 'Fundamental Endgames' | 'Conversions'

export type EndgameDrill = {
  id: string
  title: string
  category: DrillCategory
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced'
  goal: 'win' | 'draw'
  side: Color
  parMoves: number
  fen: string
  tip: string
}

export const DRILL_CATEGORIES: readonly DrillCategory[] = ['Checkmates', 'Fundamental Endgames', 'Conversions']

export const ENDGAME_DRILLS: readonly EndgameDrill[] = [
  // ==================== CHECKMATES ====================
  {
    id: 'drill-two-rooks',
    title: 'Two Rooks Roller',
    category: 'Checkmates',
    difficulty: 'Beginner',
    goal: 'win',
    side: 'w',
    parMoves: 7,
    fen: '4k3/8/8/8/8/8/R6R/4K3 w - - 0 1',
    tip: 'Walk the rooks up rank by rank, keeping them staggered so the king cannot capture.',
  },
  {
    id: 'drill-queen-king',
    title: 'Queen & King vs. King',
    category: 'Checkmates',
    difficulty: 'Beginner',
    goal: 'win',
    side: 'w',
    parMoves: 10,
    fen: '4k3/8/8/8/8/8/3Q4/4K3 w - - 0 1',
    tip: 'Use the queen a knight’s jump away to box the king to the edge — watch out for stalemate!',
  },
  {
    id: 'drill-rook-king',
    title: 'Rook & King vs. King',
    category: 'Checkmates',
    difficulty: 'Beginner',
    goal: 'win',
    side: 'w',
    parMoves: 16,
    fen: '4k3/8/8/8/8/8/R7/4K3 w - - 0 1',
    tip: 'Cut off the enemy king, take opposition with your king, then push the rook to force it back.',
  },
  {
    id: 'drill-two-bishops',
    title: 'Two Bishops Checkmate',
    category: 'Checkmates',
    difficulty: 'Intermediate',
    goal: 'win',
    side: 'w',
    parMoves: 18,
    fen: '4k3/8/8/8/8/8/2BB4/4K3 w - - 0 1',
    tip: 'Place the bishops side by side to slice the board in half and shepherd the king into a corner.',
  },
  {
    id: 'drill-queen-vs-rook',
    title: 'Queen vs. Rook',
    category: 'Checkmates',
    difficulty: 'Advanced',
    goal: 'win',
    side: 'w',
    parMoves: 24,
    fen: '4k3/4r3/8/8/8/8/3Q4/4K3 w - - 0 1',
    tip: 'Force the rook away from its king with checks, then fork king and rook.',
  },

  // ==================== FUNDAMENTAL ENDGAMES ====================
  {
    id: 'drill-direct-opposition',
    title: 'King & Pawn Opposition',
    category: 'Fundamental Endgames',
    difficulty: 'Beginner',
    goal: 'win',
    side: 'w',
    parMoves: 12,
    fen: '4k3/8/4K3/4P3/8/8/8/8 w - - 0 1',
    tip: 'Keep your king in front of the pawn and seize key squares before pushing.',
  },
  {
    id: 'drill-square-of-pawn',
    title: 'Outrunning the King',
    category: 'Fundamental Endgames',
    difficulty: 'Beginner',
    goal: 'win',
    side: 'w',
    parMoves: 12,
    fen: '8/8/8/6k1/P7/8/8/4K3 w - - 0 1',
    tip: 'Black’s king is outside the square of the a-pawn — sprint straight to promotion!',
  },
  {
    id: 'drill-lucena',
    title: 'The Lucena Position',
    category: 'Fundamental Endgames',
    difficulty: 'Intermediate',
    goal: 'win',
    side: 'w',
    parMoves: 16,
    fen: '1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1',
    tip: 'Push the Black king away, lift your rook to the 4th rank, and build the bridge to shield checks.',
  },
  {
    id: 'drill-philidor-draw',
    title: 'Philidor Defense (Hold Draw)',
    category: 'Fundamental Endgames',
    difficulty: 'Intermediate',
    goal: 'draw',
    side: 'b',
    parMoves: 10,
    fen: '4k3/8/4P3/4K3/8/8/1r6/5R2 b - - 0 1',
    tip: 'Keep your rook on the 3rd rank (6th from Black’s view) until the pawn advances, then check from behind.',
  },
  {
    id: 'drill-queen-vs-7th',
    title: 'Queen vs. 7th-Rank Pawn',
    category: 'Fundamental Endgames',
    difficulty: 'Advanced',
    goal: 'win',
    side: 'w',
    parMoves: 18,
    fen: '8/8/8/8/5Q2/8/4p1k1/6K1 w - - 0 1',
    tip: 'Give checks to force Black’s king in front of the pawn, then step your own king closer each time.',
  },
  {
    id: 'drill-wrong-rook-pawn-draw',
    title: 'Wrong-Color Bishop Draw',
    category: 'Fundamental Endgames',
    difficulty: 'Intermediate',
    goal: 'draw',
    side: 'b',
    parMoves: 8,
    fen: '7k/8/5K2/7P/4B3/8/8/8 b - - 0 1',
    tip: 'Stay anchored in the h8 corner — White’s light-squared bishop cannot control h8.',
  },

  // ==================== CONVERSIONS ====================
  {
    id: 'drill-connected-passers',
    title: 'Connected Passed Pawns',
    category: 'Conversions',
    difficulty: 'Beginner',
    goal: 'win',
    side: 'w',
    parMoves: 14,
    fen: '6k1/8/6K1/4PP2/8/8/8/r7 w - - 0 1',
    tip: 'Keep the two pawns supporting each other and advance steadily with king backing.',
  },
  {
    id: 'drill-exchange-up',
    title: 'Converting Up an Exchange',
    category: 'Conversions',
    difficulty: 'Intermediate',
    goal: 'win',
    side: 'w',
    parMoves: 20,
    fen: '6k1/5ppp/8/4b3/8/8/5PPP/3R2K1 w - - 0 1',
    tip: 'Activate your rook and king together, target pawns on the opposite color of the bishop.',
  },
  {
    id: 'drill-pawn-breakthrough',
    title: 'Three vs. Three Breakthrough',
    category: 'Conversions',
    difficulty: 'Intermediate',
    goal: 'win',
    side: 'w',
    parMoves: 14,
    fen: '7k/5ppp/8/5PPP/8/8/8/6K1 w - - 0 1',
    tip: 'Sacrifice the middle pawn (g6!) to break through and queen before Black’s king arrives.',
  },
  {
    id: 'drill-outside-passer',
    title: 'Outside Passed Pawn',
    category: 'Conversions',
    difficulty: 'Intermediate',
    goal: 'win',
    side: 'w',
    parMoves: 16,
    fen: '8/5ppk/8/8/P7/5K2/5PP1/8 w - - 0 1',
    tip: 'Use the a-pawn as a decoy to lure Black’s king away from the kingside pawns.',
  },
] as const
