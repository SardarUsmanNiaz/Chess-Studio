import type { Color } from 'chess.js'
import { loadAnalysis, saveAnalysis } from '../db/local'
import { sampleBotMove, type BotStrength } from '../lib/bots'
import { defaultSettings, EngineService, workerBuild, type EngineSettings, type EngineWorker, type GameHistory, type SearchOptions } from './service'
import type { EngineLine } from './uci'

function createEngine() {
  return new EngineService((variant) => new Worker(
    `${import.meta.env.BASE_URL}engine/${variant}.js`, { name: 'Stockfish' },
  ) as unknown as EngineWorker)
}

export const liveEngine = createEngine()
const playEngine = createEngine()
let playTail: Promise<unknown> = Promise.resolve()

function desiredPoolSize() {
  const cores = typeof navigator !== 'undefined' && typeof navigator.hardwareConcurrency === 'number'
    ? navigator.hardwareConcurrency
    : 4
  return Math.max(2, Math.min(3, Math.floor(cores / 2) || 2))
}

type PoolSlot = { engine: EngineService; busy: boolean }
const reviewPool: PoolSlot[] = []
const reviewWaiters: Array<(slot: PoolSlot) => void> = []

function acquireReviewSlot(signal?: AbortSignal): Promise<PoolSlot> {
  signal?.throwIfAborted()
  const idle = reviewPool.find((slot) => !slot.busy)
  if (idle) {
    idle.busy = true
    return Promise.resolve(idle)
  }
  if (reviewPool.length < desiredPoolSize()) {
    const slot: PoolSlot = { engine: createEngine(), busy: true }
    reviewPool.push(slot)
    return Promise.resolve(slot)
  }
  return new Promise<PoolSlot>((resolve, reject) => {
    const onAcquire = (slot: PoolSlot) => {
      signal?.removeEventListener('abort', onAbort)
      resolve(slot)
    }
    const onAbort = () => {
      const index = reviewWaiters.indexOf(onAcquire)
      if (index >= 0) reviewWaiters.splice(index, 1)
      reject(signal?.reason)
    }
    signal?.addEventListener('abort', onAbort, { once: true })
    reviewWaiters.push(onAcquire)
  })
}

function releaseReviewSlot(slot: PoolSlot) {
  const next = reviewWaiters.shift()
  if (next) {
    next(slot)
    return
  }
  slot.busy = false
}

if (import.meta.hot) import.meta.hot.dispose(() => {
  liveEngine.dispose()
  playEngine.dispose()
  for (const slot of reviewPool) slot.engine.dispose()
  reviewPool.length = 0
})

export function analysisKey(fen: string, settings: EngineSettings, moves?: string[], chess960 = false, history?: GameHistory) {
  const limit = settings.limit === 'depth' ? `depth:${settings.depth}` : `time:${settings.seconds}`
  const key = `${workerBuild(settings.build, settings.threads)}:18.0.8${chess960 ? ':chess960' : ''}|${fen}|${limit}|${settings.lines}|${settings.threads}|${settings.hash}`
  const replay = history?.moves.length ? `|history:${history.fen}|${history.moves.join(' ')}` : ''
  const candidates = moves?.length ? `|${[...moves].sort().join(',')}` : ''
  return `${key}${replay}${candidates}`
}

function engineResult(engine: EngineService, fen: string, settings: EngineSettings, options: SearchOptions, signal?: AbortSignal) {
  return new Promise<{ lines: EngineLine[]; bestMove?: string }>((resolve, reject) => {
    signal?.throwIfAborted()
    let cancel: (() => void) | undefined
    function abort() {
      cancel?.()
      reject(signal?.reason)
    }
    signal?.addEventListener('abort', abort, { once: true })
    cancel = engine.search(fen, settings, (event) => {
      if (event.status !== 'complete' && event.status !== 'error') return
      signal?.removeEventListener('abort', abort)
      if (event.status === 'error') reject(new Error(event.error))
      else resolve(event)
    }, options)
  })
}

function enqueuePlay<T>(run: () => Promise<T>): Promise<T> {
  const job = playTail.then(run)
  playTail = job.catch(() => {})
  return job
}

export async function analyzePosition(fen: string, settings: EngineSettings, options: { signal?: AbortSignal; searchMoves?: string[]; lane?: 'review' | 'play'; chess960?: boolean; history?: GameHistory } = {}) {
  const { signal, searchMoves, lane = 'review', chess960, history } = options
  signal?.throwIfAborted()
  const key = analysisKey(fen, settings, searchMoves, chess960, history)
  const cached = await loadAnalysis(key).catch(() => undefined)
  signal?.throwIfAborted()
  if (cached?.length) return cached

  if (lane === 'play') {
    return enqueuePlay(async () => {
      signal?.throwIfAborted()
      const { lines } = await engineResult(playEngine, fen, settings, { searchMoves, chess960, history }, signal)
      if (lines.length) await saveAnalysis(key, lines).catch(() => {})
      return lines
    })
  }

  const slot = await acquireReviewSlot(signal)
  try {
    signal?.throwIfAborted()
    const { lines } = await engineResult(slot.engine, fen, settings, { searchMoves, chess960, history }, signal)
    if (lines.length) await saveAnalysis(key, lines).catch(() => {})
    return lines
  } finally {
    releaseReviewSlot(slot)
  }
}

export function engineMove(fen: string, strength: BotStrength, signal: AbortSignal, history: GameHistory, chess960 = false) {
  const settings: EngineSettings = strength.mode === 'sample'
    ? { ...defaultSettings, depth: strength.depth, lines: strength.lines }
    : { ...defaultSettings, limit: 'time', seconds: strength.mode === 'rated' ? .8 : 1.1, lines: 1 }
  const elo = strength.mode === 'rated' ? strength.elo : undefined
  return enqueuePlay(async () => {
    const { lines, bestMove } = await engineResult(playEngine, fen, settings, { elo, history, chess960 }, signal)
    const sampled = strength.mode === 'sample' ? sampleBotMove(lines, fen.split(' ')[1] as Color, strength.tolerance) : undefined
    const move = sampled ?? bestMove
    if (!move) throw new Error('Stockfish did not return a legal move.')
    return move
  })
}
