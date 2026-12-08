import { SQUARES, type Color, type Square } from 'chess.js'
import type { SavedReview } from '../db/local'
import type { EngineLine, Score } from '../engine/uci'
import { openPosition } from './chess960'
import { gameOutcome, studySignature, type LibraryGame } from './library'
import type { PersonalPuzzle } from './puzzles'

export type TrainingPosition = {
  id: string
  fen: string
  color: Color
  goal: string
  line: string[]
  score?: Score
  alternatives?: EngineLine[]
  game?: LibraryGame
  number?: number
  original?: string
  chess960?: true
}

function fromSide(score: Score, color: Color) {
  return score.value * (color === 'w' ? 1 : -1)
}

function winningMate(score: Score, color: Color) {
  const value = fromSide(score, color)
  return score.kind === 'mate' && value >= 0 && !Object.is(value, -0)
}

export function verifiedOutcome(best: Score, candidate: Score, color: Color, defensive: boolean) {
  if (defensive) return candidate.kind === 'mate' ? winningMate(candidate, color) : fromSide(candidate, color) >= -55
  if (winningMate(best, color)) return winningMate(candidate, color) && Math.abs(candidate.value) <= Math.abs(best.value)
  if (winningMate(candidate, color)) return true
  if (best.kind === 'mate') return candidate.kind === 'cp' || Math.abs(candidate.value) >= Math.abs(best.value)
  if (candidate.kind === 'mate') return false
  const a = fromSide(best, color)
  const b = fromSide(candidate, color)
  return a - b <= Math.max(40, a * .1)
}

function playable(fen: string, moves: readonly string[], chess960?: boolean) {
  if (!moves.length) return false
  try {
    const board = openPosition(fen, chess960)
    for (const move of moves) board.move(move)
    return true
  } catch {
    return false
  }
}

function reportsFor(games: LibraryGame[], reviews: SavedReview[]) {
  const byId = new Map(games.map((game) => [game.id, game]))
  return reviews.flatMap(({ gameId, signature, report }) => {
    const game = byId.get(gameId)
    return game && signature === studySignature(game.study) ? [{ game, report }] : []
  })
}

export function defensivePositions(games: LibraryGame[], reviews: SavedReview[]): TrainingPosition[] {
  const positions: TrainingPosition[] = []
  const seen = new Set<string>()
  for (const { game, report } of reportsFor(games, reviews)) {
    if (gameOutcome(game) !== 'loss') continue
    for (const ply of report.plies) {
      if (ply.color !== game.myColor || ply.loss < 12 || ply.bestScore.kind !== 'cp') continue
      const best = fromSide(ply.bestScore, ply.color)
      const played = fromSide(ply.playedScore, ply.color)
      const facedMate = ply.playedScore.kind === 'mate' && !winningMate(ply.playedScore, ply.color)
      if (best < -40 || best > 100 || (!facedMate && (ply.playedScore.kind !== 'cp' || played > -140))) continue
      const key = ply.beforeFen.split(' ').slice(0, 4).join(' ')
      if (seen.has(key) || !playable(ply.beforeFen, ply.best, ply.chess960)) continue
      seen.add(key)
      positions.push({
        id: `defense:${game.id}:${ply.nodeId}`,
        fen: ply.beforeFen, color: ply.color, goal: facedMate ? 'Stop the attack' : best <= 30 ? 'Save the draw' : 'Hold the position',
        line: ply.best, score: ply.bestScore, alternatives: ply.alternatives, game, number: ply.number, original: ply.played, chess960: ply.chess960,
      })
    }
  }
  return positions
}

export function calculationPositions(puzzles: PersonalPuzzle[], games: LibraryGame[], reviews: SavedReview[]): TrainingPosition[] {
  const reports = new Map(reportsFor(games, reviews).map(({ game, report }) => [game.id, new Map(report.plies.map((ply) => [ply.nodeId, ply]))]))
  const byId = new Map(games.map((game) => [game.id, game]))
  return puzzles.flatMap((puzzle) => {
    if (puzzle.solution.length < 3 || !playable(puzzle.fen, puzzle.solution, puzzle.chess960)) return []
    const ply = reports.get(puzzle.gameId)?.get(puzzle.nodeId)
    return [{
      id: `calculation:${puzzle.id}`,
      fen: puzzle.fen, color: puzzle.color, goal: 'Calculate the continuation', line: puzzle.solution,
      score: ply?.bestScore, alternatives: ply?.alternatives, game: byId.get(puzzle.gameId), number: puzzle.number, original: puzzle.played, chess960: puzzle.chess960,
    }]
  })
}

export const starterDefense: TrainingPosition = {
  id: 'defense-rook-check',
  fen: '6k1/8/8/8/8/8/2R5/r6K w - - 0 1',
  color: 'w', goal: 'Save the draw', line: ['h1g2', 'g8f7', 'c2f2'], score: { kind: 'cp', value: 7 },
  alternatives: [
    { rank: 2, depth: 16, score: { kind: 'cp', value: 1 }, moves: ['h1h2', 'g8f7', 'c2e2'] },
    { rank: 3, depth: 16, score: { kind: 'cp', value: -399 }, moves: ['c2c1', 'a1c1', 'h1g2'] },
  ],
}

export const starterCalculation: TrainingPosition = {
  id: 'calculation-queen-net',
  fen: '8/7k/8/5K2/8/6Q1/8/8 w - - 0 1',
  color: 'w', goal: 'Find mate in two', line: ['f5f6', 'h7h8', 'g3g7'], score: { kind: 'mate', value: 2 },
}

export type VisionMode = 'square' | 'move' | 'mixed'
const pieceLetters = ['N', 'B', 'R', 'Q', 'K'] as const

export function nextVisionPrompt(mode: VisionMode, previous: Square | undefined, random = Math.random) {
  const targets = SQUARES.filter((candidate) => candidate !== previous)
  const square = targets[Math.floor(random() * targets.length)]
  const isMove = mode === 'move' || (mode === 'mixed' && random() < .5)
  return { square, label: isMove ? `${pieceLetters[Math.floor(random() * pieceLetters.length)]}${square}` : square }
}
