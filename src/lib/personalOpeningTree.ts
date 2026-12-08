import type { Color } from 'chess.js'
import { gameOutcome, type LibraryGame } from './library'
import { continuation } from './study'

export type OpeningTreeMove = {
  uci: string
  san: string
  games: number
  wins: number
  draws: number
  losses: number
  scorePct: number // 0-100 from perspective of `side`
  isLeak: boolean
}

export type OpeningTreeNode = {
  pathUci: string[]
  pathSan: string[]
  totalGames: number
  wins: number
  draws: number
  losses: number
  scorePct: number
  moves: OpeningTreeMove[]
}

export type OpeningLeak = {
  pathUci: string[]
  pathSan: string[]
  games: number
  wins: number
  draws: number
  losses: number
  scorePct: number
  side: Color
}

function outcomeForSide(game: LibraryGame, side: Color): 'win' | 'draw' | 'loss' | undefined {
  if (game.myColor === side) return gameOutcome(game)
  if (game.result === '1-0') return side === 'w' ? 'win' : 'loss'
  if (game.result === '0-1') return side === 'b' ? 'win' : 'loss'
  if (game.result === '1/2-1/2') return 'draw'
  return undefined
}

function gameMoves(game: LibraryGame): { uci: string; san: string }[] {
  const nodes = continuation(game.study, 'root').slice(1, 21) // first 10 full moves (20 plies)
  return nodes.map((node) => ({
    uci: node.id.slice(node.id.lastIndexOf('/') + 1),
    san: node.san || node.id.slice(node.id.lastIndexOf('/') + 1),
  }))
}

export function filterGamesForSide(
  games: readonly LibraryGame[],
  side: Color,
  playerName?: string,
): LibraryGame[] {
  const needle = playerName?.trim().toLowerCase()
  return games.filter((game) => {
    if (needle) {
      const target = (side === 'w' ? game.white : game.black).toLowerCase()
      return target.includes(needle)
    }
    return game.myColor ? game.myColor === side : true
  })
}

export function buildPersonalOpeningTree(
  games: readonly LibraryGame[],
  side: Color,
  pathUci: readonly string[] = [],
  playerName?: string,
): OpeningTreeNode {
  const scoped = filterGamesForSide(games, side, playerName)
  let totalGames = 0
  let wins = 0
  let draws = 0
  let losses = 0
  const pathSan: string[] = []
  const nextMap = new Map<string, { uci: string; san: string; games: number; wins: number; draws: number; losses: number }>()

  for (const game of scoped) {
    const seq = gameMoves(game)
    if (seq.length < pathUci.length) continue
    let matches = true
    for (let i = 0; i < pathUci.length; i++) {
      if (seq[i].uci !== pathUci[i]) {
        matches = false
        break
      }
    }
    if (!matches) continue
    if (!pathSan.length && pathUci.length) {
      for (let i = 0; i < pathUci.length; i++) pathSan.push(seq[i].san)
    }

    const out = outcomeForSide(game, side)
    if (!out) continue
    totalGames++
    if (out === 'win') wins++
    else if (out === 'draw') draws++
    else losses++

    const nextMove = seq[pathUci.length]
    if (nextMove) {
      const row = nextMap.get(nextMove.uci) ?? { uci: nextMove.uci, san: nextMove.san, games: 0, wins: 0, draws: 0, losses: 0 }
      row.games++
      if (out === 'win') row.wins++
      else if (out === 'draw') row.draws++
      else row.losses++
      nextMap.set(nextMove.uci, row)
    }
  }

  const moves: OpeningTreeMove[] = [...nextMap.values()]
    .map((row) => {
      const scorePct = Math.round((100 * (row.wins + row.draws * 0.5)) / Math.max(1, row.games))
      return {
        ...row,
        scorePct,
        isLeak: row.games >= 2 && scorePct <= 38,
      }
    })
    .sort((a, b) => b.games - a.games || a.scorePct - b.scorePct)

  const scorePct = totalGames > 0 ? Math.round((100 * (wins + draws * 0.5)) / totalGames) : 0
  return {
    pathUci: [...pathUci],
    pathSan,
    totalGames,
    wins,
    draws,
    losses,
    scorePct,
    moves,
  }
}

export function findOpeningLeaks(
  games: readonly LibraryGame[],
  side: Color,
  playerName?: string,
  maxDepth = 8,
): OpeningLeak[] {
  const scoped = filterGamesForSide(games, side, playerName)
  const buckets = new Map<string, { pathUci: string[]; pathSan: string[]; games: number; wins: number; draws: number; losses: number }>()

  for (const game of scoped) {
    const out = outcomeForSide(game, side)
    if (!out) continue
    const seq = gameMoves(game).slice(0, maxDepth)
    for (let depth = 3; depth <= seq.length; depth++) {
      const slice = seq.slice(0, depth)
      const key = slice.map((m) => m.uci).join(' ')
      const row = buckets.get(key) ?? {
        pathUci: slice.map((m) => m.uci),
        pathSan: slice.map((m) => m.san),
        games: 0,
        wins: 0,
        draws: 0,
        losses: 0,
      }
      row.games++
      if (out === 'win') row.wins++
      else if (out === 'draw') row.draws++
      else row.losses++
      buckets.set(key, row)
    }
  }

  const leaks: OpeningLeak[] = []
  for (const row of buckets.values()) {
    if (row.games < 2) continue
    const scorePct = Math.round((100 * (row.wins + row.draws * 0.5)) / row.games)
    if (scorePct <= 40) {
      leaks.push({ ...row, scorePct, side })
    }
  }

  // Prefer deeper specific leaks over redundant shallow prefixes with identical counts
  leaks.sort((a, b) => a.scorePct - b.scorePct || b.games - a.games || b.pathUci.length - a.pathUci.length)
  const deduped: OpeningLeak[] = []
  for (const leak of leaks) {
    const prefixKey = leak.pathUci.join(' ')
    if (deduped.some((existing) => existing.pathUci.join(' ').startsWith(prefixKey) || prefixKey.startsWith(existing.pathUci.join(' ')))) {
      continue
    }
    deduped.push(leak)
    if (deduped.length >= 6) break
  }
  return deduped
}
