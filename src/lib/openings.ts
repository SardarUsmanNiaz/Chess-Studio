import { Chess, DEFAULT_POSITION, type Color } from 'chess.js'
import volumeA from '../data/openings/catalog-a.json'
import volumeB from '../data/openings/catalog-b.json'
import volumeC from '../data/openings/catalog-c.json'
import volumeD from '../data/openings/catalog-d.json'
import volumeE from '../data/openings/catalog-e.json'
import { isChess960 } from './chess960'
import { continuation, pathTo, type Study } from './study'

export type Opening = { eco: string; name: string; fen: string; moves: string[] }
export type RepertoireLine = { id: string; name: string; color: Color; fen: string; moves: string[] }

type Results = { wins: number; draws: number; losses: number }
export type OpeningResults = { name: string; w: Results; b: Results }

const positionIndex = new Map<string, Opening>()

export const openingCatalog: Opening[] = [...volumeA, ...volumeB, ...volumeC, ...volumeD, ...volumeE].map(([eco, name, epd, uci]) => {
  const moves = uci.split(' ')
  const opening = { eco, name, fen: `${epd} 0 ${Math.floor(moves.length / 2) + 1}`, moves }
  const existing = positionIndex.get(epd)
  if (!existing || moves.length < existing.moves.length) positionIndex.set(epd, opening)
  return opening
})

// Lichess indexes positions without clocks and only keeps a legal en passant square.
export function openingAtFen(fen: string) {
  const fields = fen.trim().split(/\s+/)
  const epd = fields.slice(0, 4).join(' ')
  if (fields[3] === '-') return positionIndex.get(epd)
  try {
    return positionIndex.get(new Chess(fen).fen().split(' ').slice(0, 4).join(' '))
  } catch {
    return undefined
  }
}

export function findOpening(study: Study, cursor?: string): Opening | undefined {
  const root = study.nodes.root
  const path = cursor !== undefined ? pathTo(study, cursor) : [root, ...continuation(study, root.children[0])]
  for (let index = path.length - 1; index >= 0; index--) {
    const opening = openingAtFen(path[index].fen)
    if (opening) return opening
  }
  return undefined
}

export function openingFamily(name: string) {
  return name.split(':', 1)[0]
}

export function openingResults(games: readonly { study: Study; myColor?: Color; result: string }[]): OpeningResults[] {
  const results = new Map<string, OpeningResults>()
  for (const game of games) {
    if (!game.myColor || !['1-0', '0-1', '1/2-1/2'].includes(game.result)) continue
    const opening = findOpening(game.study)
    if (!opening) continue
    const name = openingFamily(opening.name)
    const tally = results.get(name) ?? {
      name, w: { wins: 0, draws: 0, losses: 0 }, b: { wins: 0, draws: 0, losses: 0 },
    }
    if (!results.has(name)) results.set(name, tally)
    const color = tally[game.myColor]
    const wins = game.myColor === 'w' ? game.result === '1-0' : game.result === '0-1'
    if (game.result === '1/2-1/2') color.draws++
    else if (wins) color.wins++
    else color.losses++
  }
  const gameCount = ({ w, b }: OpeningResults) => w.wins + w.draws + w.losses + b.wins + b.draws + b.losses
  return [...results.values()].sort((a, b) => gameCount(b) - gameCount(a) || a.name.localeCompare(b.name))
}

export function repertoireFromStudy(study: Study, cursor: string, color: Color): Omit<RepertoireLine, 'id'> | undefined {
  if (isChess960(study.headers.Variant)) return undefined
  const root = study.nodes.root
  const path = cursor === 'root' ? continuation(study, root.children[0]) : pathTo(study, cursor).slice(1)
  if (!path.some((node) => node.color === color)) return undefined
  const moves = path.map((node) => node.id.slice(node.id.lastIndexOf('/') + 1))
  return { name: findOpening(study, path.at(-1)?.id)?.name ?? 'My opening line', color, fen: root.fen, moves }
}

export function repertoireFromOpening(opening: Opening, color: Color): Omit<RepertoireLine, 'id'> | undefined {
  if (color === 'b' && opening.moves.length < 2) return undefined
  return { name: opening.name, color, fen: DEFAULT_POSITION, moves: opening.moves }
}
