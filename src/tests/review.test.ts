import { describe, expect, it, vi } from 'vitest'
import { analyzePosition } from '../engine/runtime'
import type { EngineLine, Score } from '../engine/uci'
import { examplePgn } from '../lib/examples'
import { importPgn } from '../lib/pgn'
import { buildReview, classifyPly, moveAccuracy, reviewGame, winPercent, type PositionEvaluation } from '../lib/review'
import { buildReviewOverview } from '../lib/reviewOverview'
import { continuation } from '../lib/study'

const cp = (value: number): Score => ({ kind: 'cp', value })
const line = (score: Score, moves: string[], rank = 1): EngineLine => ({ score, moves, rank, depth: 16 })

vi.mock('../engine/runtime', () => ({ analyzePosition: vi.fn() }))

describe('win chances and accuracy', () => {
  it('mirrors centipawns for Black, preserves the sign of mate zero, and penalizes big losses', () => {
    expect(winPercent(cp(100), 'w')).toBeCloseTo(59.1025, 3)
    expect(winPercent(cp(100), 'b')).toBeCloseTo(40.8975, 3)
    expect(winPercent({ kind: 'mate', value: -0 }, 'w')).toBe(0)
    expect(winPercent({ kind: 'mate', value: -0 }, 'b')).toBe(100)
    expect(moveAccuracy(0)).toBe(100)
    expect(moveAccuracy(20)).toBeCloseTo(41.016, 2)
  })

  it('evaluates a blunder from the mover’s perspective for either color', () => {
    expect(classifyPly({ color: 'w', before: cp(0), after: cp(-280), played: 'a2a3', lines: [] }).kind).toBe('Blunder')
    expect(classifyPly({ color: 'b', before: cp(0), after: cp(280), played: 'a7a6', lines: [] }).kind).toBe('Blunder')
  })

  it('uses same-position MultiPV scores to avoid penalizing the best move for search drift', () => {
    expect(classifyPly({ color: 'w', before: cp(65), after: cp(-100), played: 'e2e4', lines: [line(cp(65), ['e2e4'])] }))
      .toMatchObject({ kind: 'Best', loss: 0, accuracy: 100 })
  })

  it('marks an only good move and an unpunished blunder from the candidate scores', () => {
    const lines = [line(cp(150), ['e2e4']), line(cp(-100), ['d2d4'], 2)]
    expect(classifyPly({ color: 'w', before: cp(150), after: cp(112), played: 'e2e4', lines }).kind).toBe('Great')
    expect(classifyPly({ color: 'w', before: cp(150), after: cp(20), played: 'a2a3', lines, previous: 'Blunder' }).kind).toBe('Miss')
  })
})

describe('reviewing the game main line', () => {
  it('compares an omitted played move and the preferred move in one search from the same root', async () => {
    const [study] = importPgn('[SetUp "1"]\n[FEN "8/7k/8/5K2/8/6Q1/8/8 w - - 0 1"]\n\n1. Ke5 *')
    const preferred = line(cp(180), ['f5f6'])
    const candidate = line(cp(80), ['f5e5'], 2)
    vi.mocked(analyzePosition).mockReset()
      .mockResolvedValueOnce([preferred, line(cp(117), ['g3g4'], 2)])
      .mockResolvedValueOnce([line(cp(160), ['f5f6']), candidate])
      .mockResolvedValueOnce([line(cp(240), ['h7h8'])])
    const report = await reviewGame(study, 16, new AbortController().signal, vi.fn())
    expect(analyzePosition).toHaveBeenNthCalledWith(2, study.nodes.root.fen, expect.objectContaining({ depth: 16, lines: 2 }),
      expect.objectContaining({ searchMoves: ['f5f6', 'f5e5'] }))
    expect(analyzePosition).toHaveBeenNthCalledWith(3, report.plies[0].afterFen, expect.anything(),
      expect.objectContaining({ history: { fen: study.nodes.root.fen, moves: ['f5e5'] } }))
    expect(report.plies[0]).toMatchObject({ bestScore: cp(160), playedScore: cp(80), afterScore: cp(240) })
    expect(report.accuracy.w).toBeCloseTo(moveAccuracy(winPercent(cp(160)) - winPercent(cp(80))))
    expect(report.scoringVersion).toBe(2)
  })

  it('keeps the recommended line and the score together if the paired search prefers the played move', async () => {
    const [study] = importPgn('[SetUp "1"]\n[FEN "8/7k/8/5K2/8/6Q1/8/8 w - - 0 1"]\n\n1. Ke5 *')
    vi.mocked(analyzePosition).mockReset()
      .mockResolvedValueOnce([line(cp(160), ['f5f6']), line(cp(100), ['g3g4'], 2)])
      .mockResolvedValueOnce([line(cp(220), ['f5e5']), line(cp(170), ['f5f6'], 2)])
      .mockResolvedValueOnce([line(cp(240), ['h7h8'])])
    const report = await reviewGame(study, 16, new AbortController().signal, vi.fn())
    expect(report.plies[0]).toMatchObject({ best: ['f5e5'], bestScore: cp(220), playedScore: cp(220), loss: 0 })
    expect(report.plies[0].alternatives.map(({ moves }) => moves[0])).toEqual(['f5e5', 'f5f6'])
  })

  it('uses the exact result of a terminal move even if an earlier candidate search scored it differently', async () => {
    const [study] = importPgn('[SetUp "1"]\n[FEN "7k/5Q2/6K1/8/8/8/8/8 w - - 0 1"]\n\n1. Qe6 1/2-1/2')
    const mate = { kind: 'mate', value: 1 } as const
    vi.mocked(analyzePosition).mockReset()
      .mockResolvedValueOnce([line(cp(600), ['f7e6']), line(mate, ['f7g7'], 2)])
    const report = await reviewGame(study, 16, new AbortController().signal, vi.fn())
    expect(analyzePosition).toHaveBeenCalledTimes(1)
    expect(report.plies[0]).toMatchObject({ kind: 'Blunder', best: ['f7g7'], bestScore: mate, playedScore: cp(0), loss: 50 })
  })

  it('recognizes Morphy’s queen sacrifice and assigns checkmate to White', () => {
    const [study] = importPgn(examplePgn)
    const nodes = continuation(study, 'root')
    const sacrifice = nodes.findIndex((node) => node.san === 'Qb8+')
    const positions: PositionEvaluation[] = nodes.map(() => ({ score: cp(0), lines: [] }))
    const mate = { kind: 'mate', value: 2 } as const
    positions[sacrifice - 1] = { score: mate, lines: [line(mate, ['b3b8', 'd7b8', 'd1d8'])] }
    positions[nodes.length - 1] = { score: { kind: 'mate', value: 0 }, lines: [] }
    const result = buildReview(study, positions, 16)
    expect(result.plies).toHaveLength(nodes.length - 1)
    expect(result.plies[sacrifice - 1]).toMatchObject({ played: 'Qb8+', playedMove: 'b3b8', kind: 'Brilliant' })
    expect(result.plies.at(-1)).toMatchObject({ played: 'Rd8#', afterScore: { kind: 'mate', value: 0 } })
    expect(result.accuracy.w).toBeGreaterThan(0)
    expect(result.accuracy.b).toBeGreaterThan(0)
  })

  it('does not create a move rating for a side with no moves in the game', () => {
    const [study] = importPgn('1. e4 *')
    const result = buildReview(study, [{ score: cp(20), lines: [line(cp(20), ['e2e4'])] }, { score: cp(20), lines: [] }], 16)
    expect(result.plies[0]).toMatchObject({ kind: 'Book', phase: 'Opening' })
    expect(result.accuracy).toEqual({ w: 100, b: null })
  })

  it('evaluates multi-move games in parallel and streams ordered partial reports', async () => {
    const [study] = importPgn('1. e4 e5 2. Nf3 Nc6 *')
    const partials: number[] = []
    vi.mocked(analyzePosition).mockReset().mockImplementation(async (fen, _settings, options) => {
      if (options?.searchMoves?.length) {
        return options.searchMoves.map((move, idx) => line(cp(25 - idx * 15), [move], idx + 1))
      }
      if (fen.includes('rnbqkbnr/pppppppp')) return [line(cp(30), ['e2e4']), line(cp(25), ['d2d4'], 2)]
      if (fen.includes('4P3')) return [line(cp(20), ['e7e5']), line(cp(15), ['c7c5'], 2)]
      if (fen.includes('4p3/4P3')) return [line(cp(25), ['g1f3']), line(cp(15), ['f1c4'], 2)]
      return [line(cp(20), ['b8c6']), line(cp(10), ['g8f6'], 2)]
    })
    const report = await reviewGame(study, 14, new AbortController().signal, vi.fn(), {
      concurrency: 3,
      onPartial: (partial) => partials.push(partial.plies.length),
    })
    expect(report.plies).toHaveLength(4)
    expect(report.plies.map((ply) => ply.played)).toEqual(['e4', 'e5', 'Nf3', 'Nc6'])
    expect(partials.length).toBeGreaterThan(0)
    expect(partials[partials.length - 1]).toBe(4)
  })
})

describe('guiding a player through the review', () => {
  it('follows game order, includes the final book move, and focuses the biggest mistake on the selected side', () => {
    const [study] = importPgn('1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 *')
    const report = buildReview(study, continuation(study, 'root').map(() => ({ score: cp(0), lines: [] })), 16)
    Object.assign(report.plies[2], { kind: 'Mistake', loss: 19, best: ['f1c4'] })
    Object.assign(report.plies[3], { kind: 'Blunder', loss: 45, best: ['g8f6'] })
    Object.assign(report.plies[4], { kind: 'Inaccuracy', loss: 6, best: ['f1b5'] })
    Object.assign(report.plies[5], { kind: 'Great', loss: 0 })

    const white = buildReviewOverview(report, 'w')
    expect(white.moments.map(({ index }) => index)).toEqual([1, 3, 5])
    expect(white.turningPoint?.index).toBe(3)
    expect(white.retry.map(({ index }) => index)).toEqual([3, 5])
    expect(buildReviewOverview(report, 'both').turningPoint?.index).toBe(4)
  })

  it('offers a first move when a side has no flagged moves and handles a side that did not play', () => {
    const [study] = importPgn('1. a3 *')
    const report = buildReview(study, [{ score: cp(0), lines: [] }, { score: cp(0), lines: [] }], 14)
    Object.assign(report.plies[0], { kind: 'Best', phase: 'Middlegame' })
    expect(buildReviewOverview(report, 'w').moments[0]?.index).toBe(1)
    expect(buildReviewOverview(report, 'b')).toMatchObject({ moments: [], retry: [], turningPoint: undefined })
  })
})
