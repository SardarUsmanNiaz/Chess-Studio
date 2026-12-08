import type { Color, PieceSymbol } from 'chess.js'
import { defaultSettings, type EngineSettings } from '../engine/service'
import { analyzePosition } from '../engine/runtime'
import type { EngineLine, Score } from '../engine/uci'
import { isChess960, openPosition, type ChessPosition } from './chess960'
import { findOpening, openingAtFen, type Opening } from './openings'
import { continuation, type Study } from './study'

export const moveKinds = ['Brilliant', 'Great', 'Book', 'Best', 'Excellent', 'Good', 'Inaccuracy', 'Mistake', 'Miss', 'Blunder'] as const
export type MoveKind = typeof moveKinds[number]
export type GamePhase = 'Opening' | 'Middlegame' | 'Endgame'
export const correctionKinds: readonly MoveKind[] = ['Mistake', 'Blunder', 'Miss']

export const isReviewMoment = (kind: MoveKind) => correctionKinds.includes(kind) || kind === 'Brilliant' || kind === 'Great'

export type ReviewedPly = {
  nodeId: string
  beforeFen: string
  afterFen: string
  color: Color
  played: string
  playedMove: string
  best: string[]
  beforeScore: Score
  afterScore: Score
  bestScore: Score
  playedScore: Score
  alternatives: EngineLine[]
  loss: number
  accuracy: number
  kind: MoveKind
  phase: GamePhase
  number: number
  chess960?: true
}

export type ReviewReport = {
  depth: number
  scoringVersion?: number
  plies: ReviewedPly[]
  accuracy: Record<Color, number | null>
  startScore: Score
  opening?: Opening
}

export function compareReviewQuality(first: ReviewReport, second: ReviewReport) {
  return (first.scoringVersion ?? 1) - (second.scoringVersion ?? 1) || first.depth - second.depth
}

export const formatReviewedMove = (move: ReviewedPly) => `${move.number}${move.color === 'w' ? '.' : '…'} ${move.played}`

export type PositionEvaluation = { score: Score; lines: EngineLine[]; terminal?: true; comparison?: EngineLine[] }

const values: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }
const draw: Score = { kind: 'cp', value: 0 }

export function winPercent(score: Score, color: Color = 'w') {
  const white = score.kind === 'mate'
    ? score.value < 0 || Object.is(score.value, -0) ? 0 : 100
    : 100 / (1 + Math.exp(-0.00368208 * Math.max(-1000, Math.min(1000, score.value))))
  return color === 'w' ? white : 100 - white
}

export function moveAccuracy(loss: number) {
  if (loss <= 0) return 100
  return Math.max(0, Math.min(100, 103.1668100711649 * Math.exp(-0.04354415386753951 * loss) - 3.166924740191411 + 1))
}

type ClassificationInput = {
  color: Color
  before: Score
  after: Score
  played: string
  lines: EngineLine[]
  terminal?: true
  previous?: MoveKind
  book?: boolean
  sacrifice?: boolean
}

export function classifyPly({ color, before, after, played, lines, terminal, previous, book, sacrifice }: ClassificationInput) {
  const bestScore = lines[0]?.score ?? before
  const playedLine = lines.find((line) => line.moves[0] === played)
  const playedScore = terminal ? after : playedLine?.score ?? after
  const bestChance = winPercent(bestScore, color)
  const playedChance = winPercent(playedScore, color)
  const loss = Math.max(0, bestChance - playedChance)
  const accuracy = moveAccuracy(loss)
  const secondChance = lines[1] && winPercent(lines[1].score, color)
  const isBest = played === lines[0]?.moves[0] && loss < 0.35
  let kind: MoveKind
  if (book) kind = 'Book'
  else if (sacrifice && loss <= 2) kind = 'Brilliant'
  else if (isBest && secondChance !== undefined && bestChance - secondChance >= 15) kind = 'Great'
  else if (previous === 'Blunder' && bestChance >= 55 && loss >= 8) kind = 'Miss'
  else if (isBest || loss < 0.35) kind = 'Best'
  else if (loss < 2) kind = 'Excellent'
  else if (loss < 5) kind = 'Good'
  else if (loss < 10) kind = 'Inaccuracy'
  else if (loss < 20) kind = 'Mistake'
  else kind = 'Blunder'
  return { kind, loss, accuracy, bestScore, playedScore }
}

function terminalScore(board: ChessPosition): Score | undefined {
  if (board.isCheckmate()) return { kind: 'mate', value: board.turn() === 'w' ? -0 : 0 }
  if (board.isStalemate() || board.isInsufficientMaterial()) return draw
  return undefined
}

function compareTerminalMove(lines: EngineLine[], played: string, score: Score, color: Color) {
  if (!lines.length) return lines
  const actual = { moves: [played], score, depth: lines[0].depth, rank: 0 }
  return [actual, ...lines.filter((line) => line.moves[0] !== played)]
    .sort((first, second) => winPercent(second.score, color) - winPercent(first.score, color))
    .slice(0, lines.length)
    .map((line, index) => ({ ...line, rank: index + 1 }))
}

function phaseFor(board: ChessPosition, book: boolean, startPly: number): GamePhase {
  const pieces = board.board().flat().filter((piece) => piece && piece.type !== 'p' && piece.type !== 'k')
  const strength = pieces.reduce((sum, piece) => sum + values[piece!.type], 0)
  const queens = pieces.filter((piece) => piece!.type === 'q').length
  if (strength <= 14 || (queens === 0 && strength <= 22)) return 'Endgame'
  if (book || (startPly <= 20 && strength >= 46)) return 'Opening'
  return 'Middlegame'
}

function materialBalance(board: ChessPosition, color: Color) {
  return board.board().flat().reduce((sum, piece) => {
    if (!piece) return sum
    return sum + (piece.color === color ? values[piece.type] : -values[piece.type])
  }, 0)
}

// Compare the balance after the candidate and the reply, then again after any immediate recapture.
function sacrificesMaterial(beforeFen: string, playedLine: EngineLine | undefined, color: Color, chess960: boolean) {
  if (!playedLine || playedLine.moves.length < 2 || winPercent(playedLine.score, color) < 45) return false
  const board = openPosition(beforeFen, chess960)
  const initialBalance = materialBalance(board, color)
  try {
    board.move(playedLine.moves[0])
    const reply = board.move(playedLine.moves[1])
    if (!reply.captured || values[reply.captured] < 3 || initialBalance - materialBalance(board, color) < 2) return false
    if (playedLine.moves[2]) board.move(playedLine.moves[2])
    return initialBalance - materialBalance(board, color) >= 2
  } catch {
    return false
  }
}

function aggregateAccuracy(plies: ReviewedPly[], color: Color, positionChances: number[]) {
  const window = Math.max(2, Math.min(8, Math.floor(plies.length / 10)))
  let adjustedTotal = 0
  let weightTotal = 0
  let reciprocalTotal = 0
  let count = 0
  for (const [index, ply] of plies.entries()) {
    if (ply.color !== color) continue
    const start = Math.max(0, Math.min(index - window + 2, positionChances.length - window))
    const sample = positionChances.slice(start, start + window)
    const mean = sample.reduce((sum, value) => sum + value, 0) / sample.length
    const deviation = Math.sqrt(sample.reduce((sum, value) => sum + (value - mean) ** 2, 0) / sample.length)
    const weight = Math.max(0.5, Math.min(12, deviation))
    adjustedTotal += weight * ply.accuracy
    weightTotal += weight
    reciprocalTotal += ply.accuracy === 0 ? Infinity : 1 / ply.accuracy
    count++
  }
  return count ? (adjustedTotal / weightTotal + count / reciprocalTotal) / 2 : null
}

function buildReviewForNodes(study: Study, nodes: ReturnType<typeof continuation>, positions: PositionEvaluation[], depth: number): ReviewReport {
  const chess960 = isChess960(study.headers.Variant)
  const plies: ReviewedPly[] = []
  for (let index = 1; index < nodes.length; index++) {
    const node = nodes[index]
    const beforeFen = nodes[index - 1].fen
    const afterFen = node.fen
    const color = node.color!
    const board = openPosition(beforeFen, chess960)
    const number = board.moveNumber()
    const before = positions[index - 1]
    const after = positions[index]
    const playedMove = node.id.slice(node.id.lastIndexOf('/') + 1)
    const book = !chess960 && !!openingAtFen(afterFen)
    const lines = after.terminal ? compareTerminalMove(before.lines, playedMove, after.score, color) : before.comparison ?? before.lines
    const playedLine = lines.find((line) => line.moves[0] === playedMove)
    const classification = classifyPly({
      color, before: before.score, after: after.score, played: playedMove, lines, terminal: after.terminal,
      previous: plies.at(-1)?.kind, book, sacrifice: !book && sacrificesMaterial(beforeFen, playedLine, color, chess960),
    })
    plies.push({
      ...classification, nodeId: node.id, beforeFen, afterFen, color, number, playedMove, played: node.san!,
      beforeScore: before.score, afterScore: after.score,
      best: lines[0]?.moves ?? [], alternatives: lines,
      phase: phaseFor(board, book, (number - 1) * 2 + Number(color === 'b')),
      ...(chess960 && { chess960: true }),
    })
  }
  const chances = positions.map(({ score }) => winPercent(score))
  return {
    depth, scoringVersion: 2, plies, startScore: positions[0].score, opening: chess960 ? undefined : findOpening(study),
    accuracy: { w: aggregateAccuracy(plies, 'w', chances), b: aggregateAccuracy(plies, 'b', chances) },
  }
}

export function buildReview(study: Study, positions: PositionEvaluation[], depth: number): ReviewReport {
  const nodes = continuation(study, 'root')
  if (nodes.length !== positions.length) throw new Error('The engine did not return every position in this game.')
  return buildReviewForNodes(study, nodes, positions, depth)
}

export function buildPartialReview(study: Study, positions: PositionEvaluation[], depth: number): ReviewReport {
  const nodes = continuation(study, 'root').slice(0, positions.length)
  return buildReviewForNodes(study, nodes, positions, depth)
}

export function matchesPracticeMove(ply: ReviewedPly, uci: string) {
  if (uci === ply.best[0]) return true
  const alternate = ply.alternatives.find((line) => line.moves[0] === uci)
  return !!alternate && winPercent(ply.bestScore, ply.color) - winPercent(alternate.score, ply.color) <= 2
}

export type ReviewGameOptions = {
  onPartial?: (report: ReviewReport) => void
  concurrency?: number
}

export async function reviewGame(
  study: Study,
  depth: number,
  signal: AbortSignal,
  onProgress: (done: number, total: number) => void,
  options?: ReviewGameOptions,
): Promise<ReviewReport> {
  const nodes = continuation(study, 'root')
  const chess960 = isChess960(study.headers.Variant)
  const total = nodes.length - 1
  const rootFen = nodes[0].fen
  const moves = nodes.slice(1).map((node) => node.id.slice(node.id.lastIndexOf('/') + 1))
  const settings: EngineSettings = { ...defaultSettings, depth, lines: 2, threads: 1 }
  const search = { signal, lane: 'review' as const, chess960 }

  // Precompute terminal positions across the main line.
  const terminals: Array<Score | undefined> = []
  const seen = new Map<string, number>()
  for (const [index, node] of nodes.entries()) {
    const chess = openPosition(node.fen, chess960)
    const key = chess.fen().split(' ').slice(0, 4).join(' ')
    const visits = (seen.get(key) ?? 0) + 1
    seen.set(key, visits)
    const claimedDraw = index === total && study.result === '1/2-1/2' && (visits >= 3 || chess.isDrawByFiftyMoves())
    terminals.push(terminalScore(chess) ?? (claimedDraw ? draw : undefined))
  }

  // Single-ply snippets run sequentially (zero overhead and deterministic call ordering).
  if (total <= 1 || (options?.concurrency ?? 4) <= 1) {
    const positions: PositionEvaluation[] = []
    for (const [index, node] of nodes.entries()) {
      signal.throwIfAborted()
      const terminal = terminals[index]
      const previous = positions[index - 1]
      const bestMove = previous?.lines[0]?.moves[0]
      const playedMove = moves[index - 1]
      if (bestMove && !terminal && !previous.lines.some((line) => line.moves[0] === playedMove)) {
        const history = { fen: rootFen, moves: moves.slice(0, index - 1) }
        const candidates = await analyzePosition(nodes[index - 1].fen, settings, { ...search, history, searchMoves: [bestMove, playedMove] })
        const best = candidates.find((line) => line.moves[0] === bestMove)
        const played = candidates.find((line) => line.moves[0] === playedMove)
        if (!best || !played) throw new Error(`Stockfish could not compare the choices for ${node.number}. ${node.san}. Try reviewing again.`)
        previous.comparison = [best, played].sort((first, second) => first.rank - second.rank)
      }
      const history = { fen: rootFen, moves: moves.slice(0, index) }
      const lines = terminal ? [] : await analyzePosition(node.fen, settings, { ...search, history })
      const score = terminal ?? lines[0]?.score
      if (!score) throw new Error(`Stockfish returned no evaluation for ${index === 0 ? 'the starting position' : `${node.number}. ${node.san}`}.`)
      positions.push({ score, lines, ...(terminal && { terminal: true }) })
      onProgress(index, total)
    }
    signal.throwIfAborted()
    const finalReport = buildReview(study, positions, depth)
    options?.onPartial?.(finalReport)
    return finalReport
  }

  // Multi-move games run concurrently across the Stockfish worker pool and stream contiguous prefix updates.
  const concurrency = Math.max(2, Math.min(4, options?.concurrency ?? 4))
  const positions: Array<PositionEvaluation | undefined> = new Array(nodes.length)
  const comparisonDone = new Array<boolean>(nodes.length).fill(false)
  let completedBase = 0
  let emittedPrefix = 0

  function maybeEmitPartial() {
    if (!options?.onPartial) return
    let prefix = 0
    while (prefix < nodes.length && positions[prefix]) {
      if (prefix > 0 && !comparisonDone[prefix]) break
      prefix++
    }
    if (prefix >= 2 && prefix > emittedPrefix) {
      emittedPrefix = prefix
      options.onPartial(buildPartialReview(study, positions.slice(0, prefix) as PositionEvaluation[], depth))
    }
  }

  let nextIndex = 0
  const workers = Array.from({ length: Math.min(concurrency, nodes.length) }, async () => {
    while (true) {
      signal.throwIfAborted()
      const index = nextIndex++
      if (index >= nodes.length) break
      const node = nodes[index]
      const terminal = terminals[index]
      const history = { fen: rootFen, moves: moves.slice(0, index) }
      const lines = terminal ? [] : await analyzePosition(node.fen, settings, { ...search, history })
      signal.throwIfAborted()
      const score = terminal ?? lines[0]?.score
      if (!score) throw new Error(`Stockfish returned no evaluation for ${index === 0 ? 'the starting position' : `${node.number}. ${node.san}`}.`)
      const evaluation: PositionEvaluation = { score, lines, ...(terminal && { terminal: true }) }
      positions[index] = evaluation

      // If this position has a following non-terminal ply whose played move wasn't in our MultiPV lines,
      // run the same-position paired candidate comparison immediately on this worker.
      const nextIdx = index + 1
      if (nextIdx < nodes.length) {
        const bestMove = lines[0]?.moves[0]
        const playedMove = moves[index]
        if (bestMove && !terminals[nextIdx] && !lines.some((line) => line.moves[0] === playedMove)) {
          const candidates = await analyzePosition(node.fen, settings, { ...search, history, searchMoves: [bestMove, playedMove] })
          signal.throwIfAborted()
          const best = candidates.find((line) => line.moves[0] === bestMove)
          const played = candidates.find((line) => line.moves[0] === playedMove)
          if (!best || !played) throw new Error(`Stockfish could not compare the choices for ${nodes[nextIdx].number}. ${nodes[nextIdx].san}. Try reviewing again.`)
          evaluation.comparison = [best, played].sort((first, second) => first.rank - second.rank)
        }
        comparisonDone[nextIdx] = true
      }

      completedBase++
      onProgress(Math.min(total, completedBase - 1), total)
      maybeEmitPartial()
    }
  })

  await Promise.all(workers)
  signal.throwIfAborted()
  onProgress(total, total)
  return buildReview(study, positions as PositionEvaluation[], depth)
}
