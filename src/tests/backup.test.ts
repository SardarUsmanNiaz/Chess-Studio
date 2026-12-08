import { expect, it } from 'vitest'
import type { StudioBackup } from '../db/local'
import { parseBackup, serializeBackup } from '../lib/backup'
import { createLibraryGame } from '../lib/library'
import { defaultPreferences } from '../lib/preferences'
import { importPgn } from '../lib/pgn'
import { examplePgn } from '../lib/examples'
import { createStudy } from '../lib/study'
import { gradeRecallPosition, recallPositionId } from '../lib/repertoireRecall'

function backup(): StudioBackup {
  return {
    format: 'chess-studio-backup', version: 1, exportedAt: Date.now(), preferences: defaultPreferences,
    games: [], reviews: [], puzzles: [], repertoire: [], analysis: [], jobs: [],
  }
}

it('preserves which side delivered mate at distance zero across JSON backups', () => {
  const data = backup()
  data.analysis.push({ key: 'example', lines: [{ rank: 1, depth: 12, score: { kind: 'mate', value: -0 }, moves: ['d8h4'] }] })
  const restored = parseBackup(serializeBackup(data))
  expect(Object.is(restored.analysis[0].lines[0].score.value, -0)).toBe(true)
})

it('rejects invalid positions and disconnected move nodes before merging a backup', () => {
  const data = backup()
  const study = createStudy()
  data.games = [createLibraryGame(study)]
  study.nodes.root.children.push('root/e2e4')
  expect(() => parseBackup(serializeBackup(data))).toThrow(/backup file/)
  study.nodes.root.children = []
  study.nodes.root.fen = 'not a FEN'
  expect(() => parseBackup(serializeBackup(data))).toThrow(/backup file/)
})

it('accepts backups containing historic games played before the Unix epoch', () => {
  const data = backup()
  const [operaGame] = importPgn(examplePgn)
  data.games = [createLibraryGame(operaGame)]
  expect(data.games[0].playedAt).toBeLessThan(0)
  expect(parseBackup(serializeBackup(data)).games[0]).toEqual(data.games[0])
})

it('round-trips an optional tactics sprint best and rejects invalid scores', () => {
  const data = backup()
  expect(parseBackup(serializeBackup(data)).sprintBest).toBeUndefined()
  data.sprintBest = { solved: 3, elapsedMs: 45000 }
  expect(parseBackup(serializeBackup(data)).sprintBest).toEqual(data.sprintBest)
  data.sprintBest.elapsedMs = 181000
  expect(() => parseBackup(serializeBackup(data))).toThrow(/backup file/)
})

it('keeps opening recall compatible with older backups and validates recall decisions', () => {
  const data = backup()
  expect(parseBackup(serializeBackup(data)).repertoireRecall).toBeUndefined()
  const id = recallPositionId(createStudy().nodes.root.fen, 'e2e4')
  const schedule = gradeRecallPosition(undefined, id, 'solved', 10_000)
  data.repertoireRecall = [schedule]
  expect(parseBackup(serializeBackup(data)).repertoireRecall).toEqual([schedule])
  data.repertoireRecall = [{ ...schedule, id: id.replace('e2e4', 'e2e5') }]
  expect(() => parseBackup(serializeBackup(data))).toThrow(/backup file/)
})

it('keeps Chess.com scores optional and preserves partial scores in version 1 backups', () => {
  const data = backup()
  const game = createLibraryGame(createStudy(), { id: 'chesscom:live/1', source: 'chesscom' })
  data.games = [game, { ...game, id: 'chesscom:live/2', chessComAccuracy: { b: 0 } }]

  expect(parseBackup(serializeBackup(data)).games).toEqual(data.games)
})

it('rejects invalid Chess.com game scores in backups', () => {
  const data = backup()
  const game = createLibraryGame(createStudy(), { id: 'chesscom:live/1', source: 'chesscom' })
  for (const chessComAccuracy of [{ w: -1 }, { b: 101 }, { w: '99' }, { b: null }, { white: 99 }, [99]]) {
    const malformed = JSON.stringify({ ...data, games: [{ ...game, chessComAccuracy }] })
    expect(() => parseBackup(malformed)).toThrow(/backup file/)
  }
  const local = JSON.stringify({ ...data, games: [{ ...game, source: 'local', chessComAccuracy: { b: 99 } }] })
  expect(() => parseBackup(local)).toThrow(/backup file/)
})
