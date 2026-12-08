import { validateFen } from 'chess.js'
import type { StudioBackup, Workspace } from '../db/local'
import type { EngineLine, Score } from '../engine/uci'
import { isChess960, openPosition } from './chess960'
import { isAccuracyPercent, type LibraryGame } from './library'
import type { RepertoireLine } from './openings'
import { boardSizes, boardThemes, coordinateLayouts, pieceAnimations, pieceSets } from './preferences'
import { isPracticeKind, type PersonalPuzzle } from './puzzles'
import { recallPositionId, type RecallSchedule } from './repertoireRecall'
import type { ReviewReport } from './review'
import type { Study } from './study'
import { SPRINT_DURATION_MS } from './tacticsSprint'

const coordinate = /^[a-h][1-8][a-h][1-8][qrbn]?$/
const color = (value: unknown) => value === 'w' || value === 'b'
const strings = (value: unknown): value is string[] => Array.isArray(value) && value.every((item) => typeof item === 'string')
const number = (value: unknown, min = 0, max = Infinity) => typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
function validFen(value: unknown, chess960?: boolean): value is string {
  if (typeof value !== 'string') return false
  if (!chess960) return validateFen(value).ok
  try { openPosition(value, true); return true } catch { return false }
}
const result = (value: unknown) => typeof value === 'string' && ['1-0', '0-1', '1/2-1/2', '*'].includes(value)

function legalLine(fen: unknown, moves: unknown, chess960?: boolean) {
  if (!validFen(fen, chess960) || !strings(moves) || !moves.length || !moves.every((move) => coordinate.test(move))) return false
  try {
    const chess = openPosition(fen, chess960)
    for (const move of moves) chess.move(move)
    return true
  } catch { return false }
}

function validStudy(study: Study | undefined) {
  if (!study?.nodes?.root || !study.headers || typeof study.headers !== 'object' || !result(study.result)) return false
  if (!Object.values(study.headers).every((value) => typeof value === 'string')) return false
  const chess960 = isChess960(study.headers.Variant)
  return Object.entries(study.nodes).every(([id, node]) => {
    if (!node || node.id !== id || !!node.chess960 !== chess960 || !validFen(node.fen, chess960) || !strings(node.children) || !strings(node.comments) || !strings(node.nags)) return false
    if (new Set(node.children).size !== node.children.length || node.children.some((child) => study.nodes[child]?.parent !== id)) return false
    if (id === 'root') return node.parent === null
    const slash = id.lastIndexOf('/')
    return slash > 0 && coordinate.test(id.slice(slash + 1)) && node.parent === id.slice(0, slash) &&
      study.nodes[node.parent]?.children.includes(id) && typeof node.san === 'string' && color(node.color) && number(node.number, 1)
  })
}

function validWorkspace(workspace: Workspace) {
  const settings = workspace.settings
  if (!settings || !validStudy(workspace.study) || typeof workspace.cursor !== 'string' || !workspace.study.nodes[workspace.cursor] ||
    (workspace.gameId !== undefined && typeof workspace.gameId !== 'string') ||
    ![workspace.enabled, workspace.flipped, workspace.bestArrow].every((value) => typeof value === 'boolean')) return false
  if (!workspace.choices || !Object.entries(workspace.choices).every(([parent, child]) => workspace.study.nodes[parent]?.children.includes(child))) return false
  return (settings.build === 'lite' || settings.build === 'full') && ['time', 'depth'].includes(settings.limit) &&
    number(settings.depth, 6, 30) && number(settings.seconds, .1, 60) && number(settings.lines, 1, 5) &&
    number(settings.threads, 1, 8) && [16, 32, 64, 128, 256].includes(settings.hash)
}

function validGame(game: LibraryGame) {
  const accuracy = game?.chessComAccuracy
  return !!game && [game.id, game.white, game.black, game.timeControl].every((value) => typeof value === 'string') &&
    number(game.playedAt, -8.64e15, 8.64e15) && result(game.result) && strings(game.tags) && ['local', 'chesscom', 'lichess'].includes(game.source) &&
    (accuracy === undefined || (game.source === 'chesscom' && accuracy && typeof accuracy === 'object' && !Array.isArray(accuracy) &&
      Object.entries(accuracy).every(([side, value]) => color(side) && isAccuracyPercent(value)))) &&
    (game.myColor === undefined || color(game.myColor)) && validStudy(game.study)
}

function validScore(score: Score) {
  return !!score && (score.kind === 'cp' || score.kind === 'mate') && number(score.value, -Infinity)
}

function validLine(line: EngineLine) {
  return !!line && number(line.rank, 1) && number(line.depth) && validScore(line.score) && strings(line.moves) && line.moves.every((move) => coordinate.test(move))
}

function validReport(report: ReviewReport) {
  return !!report && number(report.depth, 6, 30) && validScore(report.startScore) && !!report.accuracy &&
    (report.scoringVersion === undefined || (number(report.scoringVersion, 1) && Number.isSafeInteger(report.scoringVersion))) &&
    [report.accuracy.w, report.accuracy.b].every((value) => value === null || number(value, 0, 100)) &&
    (!report.opening || [report.opening.name, report.opening.eco].every((value) => typeof value === 'string')) &&
    Array.isArray(report.plies) && report.plies.every((ply) => !!ply && typeof ply.nodeId === 'string' && color(ply.color) &&
      typeof ply.played === 'string' && coordinate.test(ply.playedMove) && typeof ply.kind === 'string' && typeof ply.phase === 'string' &&
      number(ply.number, 1) && number(ply.loss, 0, 100) && number(ply.accuracy, 0, 100) &&
      validFen(ply.beforeFen, ply.chess960) && validFen(ply.afterFen, ply.chess960) && [ply.beforeScore, ply.afterScore, ply.bestScore, ply.playedScore].every(validScore) &&
      strings(ply.best) && ply.best.every((move) => coordinate.test(move)) && Array.isArray(ply.alternatives) && ply.alternatives.every(validLine))
}

function validPuzzle(puzzle: PersonalPuzzle) {
  return !!puzzle && [puzzle.id, puzzle.gameId, puzzle.nodeId, puzzle.played].every((value) => typeof value === 'string') &&
    isPracticeKind(puzzle.kind) && color(puzzle.color) && (puzzle.guided === undefined || puzzle.guided === true) &&
    [puzzle.dueAt, puzzle.intervalDays, puzzle.streak, puzzle.attempts, puzzle.misses, puzzle.updatedAt, puzzle.number].every((value) => number(value)) &&
    legalLine(puzzle.fen, puzzle.solution, puzzle.chess960)
}

function validRepertoire(line: RepertoireLine) {
  return !!line && typeof line.id === 'string' && typeof line.name === 'string' && color(line.color) && legalLine(line.fen, line.moves)
}

function validRecallSchedule(schedule: RecallSchedule) {
  if (!schedule || typeof schedule.id !== 'string') return false
  const [position, move, extra] = schedule.id.split('|')
  const fen = `${position} 0 1`
  return extra === undefined && legalLine(fen, [move]) && recallPositionId(fen, move) === schedule.id &&
    [schedule.dueAt, schedule.updatedAt, schedule.intervalDays, schedule.streak, schedule.attempts, schedule.misses].every((value) => number(value) && Number.isSafeInteger(value)) &&
    schedule.misses <= schedule.attempts && schedule.streak <= schedule.attempts
}

export function serializeBackup(backup: StudioBackup) {
  // JSON normally discards negative zero, which distinguishes Black delivering mate.
  return JSON.stringify(backup, (_key, value) => value?.kind === 'mate' && Object.is(value.value, -0) ? { ...value, value: 0, winner: 'b' } : value)
}

export function parseBackup(source: string): StudioBackup {
  try {
    const value = JSON.parse(source, (_key, value) => value?.kind === 'mate' && value.value === 0 && value.winner === 'b' ? { kind: 'mate', value: -0 } : value) as StudioBackup
    const prefs = value?.preferences
    if (value?.format === 'chess-studio-backup' && value.version === 1 && number(value.exportedAt) && prefs &&
      ['dark', 'light', 'system'].includes(prefs.theme) && Object.hasOwn(boardThemes, prefs.board) && typeof prefs.sound === 'boolean' && typeof prefs.autoReview === 'boolean' &&
      (prefs.soundVolume === undefined || number(prefs.soundVolume, 0, 1)) &&
      (prefs.linkedAccounts === undefined || (!!prefs.linkedAccounts && typeof prefs.linkedAccounts === 'object' && !Array.isArray(prefs.linkedAccounts) &&
        (prefs.linkedAccounts.chesscom === undefined || typeof prefs.linkedAccounts.chesscom === 'string') &&
        (prefs.linkedAccounts.lichess === undefined || typeof prefs.linkedAccounts.lichess === 'string'))) &&
      (prefs.boardDisplay === undefined || (prefs.boardDisplay && Object.hasOwn(coordinateLayouts, prefs.boardDisplay.coordinates) &&
        Object.hasOwn(boardSizes, prefs.boardDisplay.size) && Object.hasOwn(pieceAnimations, prefs.boardDisplay.animation) &&
        Object.hasOwn(pieceSets, prefs.boardDisplay.pieces) &&
        typeof prefs.boardDisplay.highlightLastMove === 'boolean')) &&
      (value.sprintBest === undefined || (!!value.sprintBest && number(value.sprintBest.solved, 1) && Number.isSafeInteger(value.sprintBest.solved) &&
        number(value.sprintBest.elapsedMs, 0, SPRINT_DURATION_MS))) &&
      (value.repertoireRecall === undefined || (Array.isArray(value.repertoireRecall) && value.repertoireRecall.every(validRecallSchedule))) &&
      (!value.workspace || validWorkspace(value.workspace)) && Array.isArray(value.games) && value.games.every(validGame) &&
      Array.isArray(value.reviews) && value.reviews.every((item) => !!item && typeof item.gameId === 'string' && typeof item.signature === 'string' && number(item.reviewedAt) && validReport(item.report)) &&
      Array.isArray(value.puzzles) && value.puzzles.every(validPuzzle) && Array.isArray(value.repertoire) && value.repertoire.every(validRepertoire) &&
      Array.isArray(value.analysis) && value.analysis.every((item) => !!item && typeof item.key === 'string' && Array.isArray(item.lines) && item.lines.every(validLine)) &&
      Array.isArray(value.jobs) && value.jobs.every((item) => !!item && typeof item.gameId === 'string' && number(item.queuedAt) && ['queued', 'failed'].includes(item.status))) return value
  } catch {
    // Malformed JSON and inconsistent entries use the same import error.
  }
  throw new Error('Choose a valid version 1 Chess Studio backup file.')
}
