import { DEFAULT_POSITION } from 'chess.js'
import type { LibraryGame } from './library'
import { continuation, type StudyNode } from './study'

export type SimilarPosition = { game: LibraryGame; node: StudyNode; similarity: number }

function plyOf(fen: string) {
  const fields = fen.split(' ')
  return Number(fields[5]) * 2 + Number(fields[1] === 'b')
}

function structure(fen: string) {
  const pawns = new Map<string, number>()
  let officers = 0
  fen.split(' ', 1)[0].split('/').forEach((rank, y) => {
    let x = 0
    for (const piece of rank) {
      if (/[1-8]/.test(piece)) { x += Number(piece); continue }
      if (piece === 'P' || piece === 'p') pawns.set(`${piece}${x}${y}`, x >= 2 && x <= 5 ? 2 : 1)
      else if (/[nbrq]/i.test(piece)) officers++
      x++
    }
  })
  return { pawns, officers, weight: [...pawns.values()].reduce((sum, weight) => sum + weight, 0) }
}

export function similarPositions(fen: string, games: readonly LibraryGame[], excludeGameId?: string): SimilarPosition[] {
  const target = structure(fen)
  if (!target.weight) return []
  const targetPly = plyOf(fen)
  type Ranked = SimilarPosition & { score: number; materialGap: number; distance: number }
  const compare = (a: Ranked, b: Ranked) => b.score - a.score || a.materialGap - b.materialGap || a.distance - b.distance
  const matches: Ranked[] = []
  for (const game of games) {
    if (game.id === excludeGameId) continue
    let best: Ranked | undefined
    for (const node of continuation(game.study, 'root')) {
      if (node.fen === DEFAULT_POSITION && node.id === 'root') continue
      const candidate = structure(node.fen)
      let intersection = 0
      for (const [square, weight] of candidate.pawns) if (target.pawns.has(square)) intersection += weight
      const score = intersection / (target.weight + candidate.weight - intersection)
      if (score < 0.6) continue
      const rank = {
        game, node, score, similarity: Math.round(score * 100), materialGap: Math.abs(candidate.officers - target.officers),
        distance: Math.abs(plyOf(node.fen) - targetPly),
      }
      if (!best || compare(rank, best) < 0) best = rank
    }
    if (best) matches.push(best)
  }
  return matches.sort((a, b) => compare(a, b) || b.game.playedAt - a.game.playedAt).slice(0, 12)
}
