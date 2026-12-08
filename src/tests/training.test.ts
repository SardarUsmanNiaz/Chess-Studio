import { describe, expect, it } from 'vitest'
import { createStudy } from '../lib/study'
import { createLibraryGame, gameOutcome, studySignature } from '../lib/library'
import { gradePuzzle, gamePuzzles, initialSchedule } from '../lib/puzzles'
import { importPgn } from '../lib/pgn'
import type { ReviewReport } from '../lib/review'

describe('local games', () => {
  it('uses a stable identity for repeatedly imported PGN copies', () => {
    const [game] = importPgn('[White "Usman"]\n[Black "Friend"]\n\n1. e4 e5 1-0')
    const [again] = importPgn('[White "Usman"]\n[Black "Friend"]\n\n1. e4 e5 (1... c5) 1-0')
    expect(createLibraryGame(game).id).toBe(createLibraryGame(again).id)
    expect(studySignature(game)).toBe(studySignature(again))
  })

  it('counts a result from the selected player’s perspective', () => {
    const game = createLibraryGame(createStudy(), { result: '0-1', myColor: 'b' })
    expect(gameOutcome(game)).toBe('win')
    expect(gameOutcome({ ...game, myColor: 'w' })).toBe('loss')
    expect(gameOutcome({ ...game, result: '*' })).toBeUndefined()
  })
})

describe('personal puzzle scheduling', () => {
  const minute = 60000
  const day = 1440 * minute
  const now = Date.UTC(2026, 11, 4)

  it('brings a missed puzzle back sooner than a solved one', () => {
    const missed = gradePuzzle(initialSchedule(now), 'again', now)
    const solved = gradePuzzle(initialSchedule(now), 'solved', now)
    expect(missed.dueAt - now).toBe(10 * minute)
    expect(solved.dueAt - now).toBe(day)
    expect(gradePuzzle(solved, 'solved', now + day).dueAt).toBeGreaterThan(now + 2 * day)
  })

  it('creates one puzzle per recoverable mistake or blunder and keeps its identity stable', () => {
    const game = createLibraryGame(createStudy(), { id: 'test-game', myColor: 'w' })
    const base = { beforeFen: game.study.nodes.root.fen, color: 'w', played: 'a3', best: ['e2e4'], number: 1 }
    const report = { plies: [
      { ...base, nodeId: 'root/a2a3', kind: 'Blunder' },
      { ...base, nodeId: 'root/h2h3', kind: 'Good' },
      { ...base, nodeId: 'root/d2d3', kind: 'Mistake', best: [] },
    ] } as unknown as ReviewReport
    const [puzzle, ...rest] = gamePuzzles(game, report, now)
    expect(rest).toHaveLength(0)
    expect(puzzle).toMatchObject({ id: 'test-game|root/a2a3', solution: ['e2e4'], dueAt: now })
  })
})
