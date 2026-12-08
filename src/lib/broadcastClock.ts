import type { Color } from 'chess.js'
import { collectReviewClocks, parseClock } from './reviewClocks'
import { continuation, type Study } from './study'

export type BroadcastBoard = {
  study: Study
  tip: string
  turn: Color
  times: Partial<Record<Color, number>>
  receivedAt: number
}

export function updateBroadcastBoard(study: Study, previous: BroadcastBoard | undefined, receivedAt: number): BroadcastBoard {
  const line = continuation(study, 'root')
  const last = line[line.length - 1]
  const annotations = collectReviewClocks(study)
  const times: BroadcastBoard['times'] = {}
  for (const move of line) {
    if (move.color) times[move.color] = annotations.get(move.id)?.remainingMs
  }
  for (const color of ['w', 'b'] as const) {
    const header = study.headers[color === 'w' ? 'WhiteClock' : 'BlackClock']
    if (header) times[color] = parseClock(header) ?? times[color]
  }
  const turn = last.fen.split(' ')[1] as Color
  // Broadcasts can resend the same PGN while the player's clock is running.
  const sameClock = previous?.tip === last.id && previous.study.nodes[last.id]?.fen === last.fen && previous.times[turn] === times[turn]
  return { study, tip: last.id, turn, times, receivedAt: sameClock ? previous.receivedAt : receivedAt }
}

export function broadcastRemaining(board: BroadcastBoard, color: Color, time: number, counting: boolean) {
  const stored = board.times[color]
  if (stored === undefined) return undefined
  const elapsed = counting && board.tip !== 'root' && board.study.result === '*' && board.turn === color
    ? Math.max(0, time - board.receivedAt) : 0
  return Math.max(0, stored - elapsed)
}
