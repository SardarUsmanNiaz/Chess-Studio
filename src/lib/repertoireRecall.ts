import { Chess, type Color } from 'chess.js'
import type { RepertoireLine } from './openings'
import { gradePuzzle, initialSchedule, type PuzzleSchedule } from './puzzles'

export type RecallPosition = { id: string; fen: string; uci: string; san: string; color: Color; name: string; number: number }
export type RecallSchedule = PuzzleSchedule & { id: string }
export type RecallGrade = 'solved' | 'again'

export function recallPositionId(fen: string, uci: string) {
  return `${new Chess(fen).fen().split(' ').slice(0, 4).join(' ')}|${uci}`
}

export function buildRecallPositions(lines: RepertoireLine[]) {
  const cards = new Map<string, RecallPosition>()
  for (const line of lines) {
    const lineCards: RecallPosition[] = []
    try {
      const chess = new Chess(line.fen)
      for (const uci of line.moves) {
        const fen = chess.fen()
        const number = chess.moveNumber()
        const move = chess.move(uci)
        if (move.color !== line.color) continue
        const id = recallPositionId(fen, move.lan)
        lineCards.push({ id, fen, uci: move.lan, san: move.san, color: move.color, name: line.name, number })
      }
    } catch {
      continue
    }
    for (const card of lineCards) if (!cards.has(card.id)) cards.set(card.id, card)
  }
  return [...cards.values()]
}

export function dueRecallPositions(cards: RecallPosition[], schedules: RecallSchedule[], now: number) {
  const byId = new Map(schedules.map((schedule) => [schedule.id, schedule]))
  const positions = cards.map((card) => ({ card, schedule: byId.get(card.id) }))
  const needsRetry = (schedule?: RecallSchedule) => Number(schedule?.streak === 0 && schedule.misses > 0)
  return positions
    .filter(({ schedule }) => !schedule || schedule.dueAt <= now)
    .sort((a, b) => needsRetry(b.schedule) - needsRetry(a.schedule) || (a.schedule?.dueAt ?? now) - (b.schedule?.dueAt ?? now))
    .map(({ card }) => card)
}

export function gradeRecallPosition(previous: RecallSchedule | undefined, id: string, grade: RecallGrade, now: number): RecallSchedule {
  if (grade === 'solved' && previous && previous.dueAt > now) return previous
  return { id, ...gradePuzzle(previous ?? initialSchedule(now), grade, now) }
}
