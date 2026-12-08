import type { SavedReview } from '../db/local'
import { studySignature, type LibraryGame } from './library'
import { reviewGame, type ReviewReport } from './review'

export type BatchScoutProgress = {
  done: number
  total: number
  currentMatch?: string
}

export async function scoutUnreviewedGames(
  games: readonly LibraryGame[],
  existingReviews: readonly SavedReview[],
  options: {
    limit?: number
    depth?: number
    signal?: AbortSignal
    onProgress?: (progress: BatchScoutProgress) => void
    onStoreReview: (game: LibraryGame, report: ReviewReport) => Promise<void>
  },
): Promise<{ reviewed: number; skipped: number }> {
  const limit = options.limit ?? 20
  const depth = options.depth ?? 12
  const reviewedBySig = new Set(existingReviews.map((r) => `${r.gameId}|${r.signature}`))
  const recent = [...games]
    .sort((a, b) => b.playedAt - a.playedAt)
    .filter((g) => g.study.nodes.root.children.length > 0)
    .slice(0, limit)

  const queue = recent.filter((g) => !reviewedBySig.has(`${g.id}|${studySignature(g.study)}`))
  let done = 0
  options.onProgress?.({ done: 0, total: queue.length })

  for (const game of queue) {
    if (options.signal?.aborted) break
    options.onProgress?.({ done, total: queue.length, currentMatch: `${game.white} vs ${game.black}` })
    try {
      const report = await reviewGame(game.study, depth, options.signal ?? new AbortController().signal, () => {})
      if (options.signal?.aborted) break
      await options.onStoreReview(game, report)
      done++
      options.onProgress?.({ done, total: queue.length, currentMatch: `${game.white} vs ${game.black}` })
    } catch {
      if (options.signal?.aborted) break
    }
  }

  return { reviewed: done, skipped: recent.length - queue.length }
}
