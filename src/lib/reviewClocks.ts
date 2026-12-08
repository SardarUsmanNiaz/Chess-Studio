import { DEFAULT_POSITION } from 'chess.js'
import type { ReviewedPly } from './review'
import type { ReviewSide } from './reviewOverview'
import { continuation, type Study } from './study'

export type ReviewMoveClock = { beforeMs?: number; remainingMs?: number; spentMs?: number }

const clockAnnotation = /\[%((?:clk|emt))\s+([^\]]+)\]/gi
const pressureLimitMs = 30000
const quickMoveLimitMs = 5000

export function parseClock(value: string) {
  const parts = value.trim().match(/^(\d+):([0-5]?\d):([0-5]?\d(?:\.\d+)?)$/)
  if (!parts) return undefined
  const ms = Math.round((Number(parts[1]) * 3600 + Number(parts[2]) * 60 + Number(parts[3])) * 1000)
  return Number.isSafeInteger(ms) ? ms : undefined
}

function parseTimeControl(value: string | undefined) {
  const parts = value?.trim().match(/^(\d+)(?:\+(\d+))?$/)
  if (!parts) return undefined
  const base = Number(parts[1]) * 1000
  const increment = Number(parts[2] ?? 0) * 1000
  if (base > 0 && Number.isSafeInteger(base) && Number.isSafeInteger(increment)) return { base, increment }
}

export function collectReviewClocks(study: Study) {
  const control = parseTimeControl(study.headers.TimeControl)
  const initial = study.nodes.root.fen === DEFAULT_POSITION ? control?.base : undefined
  const previous = { w: initial, b: initial }
  const byNode = new Map<string, ReviewMoveClock>()

  for (const node of continuation(study, study.nodes.root.children[0])) {
    if (!node.color) continue
    let remainingMs: number | undefined
    let spentMs: number | undefined
    for (const [, kind, raw] of node.comments.join(' ').matchAll(clockAnnotation)) {
      const value = parseClock(raw)
      if (value === undefined) continue
      if (kind.toLowerCase() === 'clk') remainingMs = value
      else spentMs = value
    }

    let beforeMs = previous[node.color]
    previous[node.color] = remainingMs
    if (control && remainingMs !== undefined) {
      if (spentMs !== undefined && beforeMs === undefined) {
        const before = remainingMs + spentMs - control.increment
        if (before >= 0) beforeMs = before
      } else if (spentMs === undefined && beforeMs !== undefined) {
        const spent = beforeMs + control.increment - remainingMs
        if (spent >= 0) spentMs = spent
      }
    }
    if (remainingMs !== undefined || spentMs !== undefined) byNode.set(node.id, { beforeMs, remainingMs, spentMs })
  }
  return byNode
}

type ClockMove = Pick<ReviewedPly, 'nodeId' | 'color' | 'loss'>
type ClockMoment<T> = { index: number; move: T; clock: ReviewMoveClock }

export function reviewClockHighlights<T extends ClockMove>(moves: readonly T[], clocks: ReadonlyMap<string, ReviewMoveClock>, side: ReviewSide) {
  let longest: ClockMoment<T> | undefined
  let pressure: ClockMoment<T> | undefined
  let quick: ClockMoment<T> | undefined
  moves.forEach((move, index) => {
    const clock = clocks.get(move.nodeId)
    if (!clock || (side !== 'both' && move.color !== side)) return
    const moment = { index: index + 1, move, clock }
    if (clock.spentMs !== undefined && clock.spentMs > (longest?.clock.spentMs ?? -1)) longest = moment
    if (move.loss < 5) return
    if (clock.beforeMs !== undefined && clock.beforeMs <= pressureLimitMs && move.loss > (pressure?.move.loss ?? 0)) pressure = moment
    if (clock.spentMs !== undefined && clock.spentMs <= quickMoveLimitMs && move.loss > (quick?.move.loss ?? 0)) quick = moment
  })
  return { longest, pressure, quick }
}

export function formatReviewDuration(ms: number) {
  if (ms > 0 && ms < 100) return '<0.1s'
  const seconds = Math.round(ms / 100) / 10
  if (seconds < 60) return `${seconds}s`
  const whole = Math.round(seconds)
  return `${Math.floor(whole / 60)}m ${whole % 60}s`
}

export function visibleMoveComments(comments: string[]) {
  return comments.join(' ').replace(clockAnnotation, '').replace(/ {2,}/g, ' ').trim()
}
