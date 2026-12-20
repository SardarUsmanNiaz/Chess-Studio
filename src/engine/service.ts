import type { Color } from 'chess.js'
import { parseInfo, type EngineLine } from './uci'

export type EngineSettings = {
  limit: 'depth' | 'time'
  depth: number
  seconds: number
  lines: number
  threads: number
  hash: number
  build: 'lite' | 'full'
}

export const defaultSettings: EngineSettings = {
  limit: 'depth', depth: 16, seconds: 2, lines: 3, threads: 1, hash: 32, build: 'lite',
}

export const liveMatchSettings: EngineSettings = { ...defaultSettings, depth: 12 }

export const supportsThreads = () => globalThis.crossOriginIsolated === true && typeof SharedArrayBuffer !== 'undefined'
export const supportsFullBuild = () => import.meta.env.VITE_FULL_ENGINE !== 'false'
export const workerBuild = (build: EngineSettings['build'], threads = 1) => {
  const effective = build === 'full' && !supportsFullBuild() ? 'lite' : build
  return `stockfish-18${effective === 'lite' ? '-lite' : ''}${supportsThreads() && threads > 1 ? '' : '-single'}`
}

export type EngineEvent =
  | { status: 'loading' | 'searching'; lines: EngineLine[] }
  | { status: 'complete'; lines: EngineLine[]; bestMove?: string }
  | { status: 'error'; lines: EngineLine[]; error: string }

export type GameHistory = { fen: string; moves: string[] }
export type SearchOptions = { skill?: number; elo?: number; searchMoves?: string[]; history?: GameHistory; chess960?: boolean }

export type EngineWorker = {
  postMessage: (message: string) => void
  terminate: () => void
  onmessage: ((event: { data: unknown }) => void) | null
  onerror: ((event: { message: string }) => void) | null
}

type Search = {
  fen: string
  settings: EngineSettings
  options: SearchOptions
  emit: (event: EngineEvent) => void
  lines: Map<number, EngineLine>
  canceled: boolean
}

export class EngineService {
  private worker: EngineWorker | null = null
  private variant: string | null = null
  private state: 'cold' | 'booting' | 'configuring' | 'idle' | 'searching' = 'cold'
  private configured = ''
  private active: Search | null = null
  private pending: Search | null = null
  private watchdog: ReturnType<typeof setTimeout> | undefined

  constructor(private readonly createWorker: (variant: string) => EngineWorker) {}

  search(fen: string, settings: EngineSettings, emit: Search['emit'], options: SearchOptions = {}) {
    const job: Search = { fen, settings, options, emit, lines: new Map(), canceled: false }
    this.pending = job
    if (this.variant !== workerBuild(settings.build, settings.threads)) this.resetWorker()
    if (this.active) this.cancelActive()
    emit({ status: 'loading', lines: [] })
    this.pump()

    return () => {
      if (this.pending === job) this.pending = null
      if (this.active === job) this.cancelActive()
      else job.canceled = true
    }
  }

  dispose() {
    this.pending = null
    this.resetWorker()
  }

  private pump() {
    const job = this.pending
    if (!job) return
    if (this.state === 'cold') {
      const variant = workerBuild(job.settings.build, job.settings.threads)
      try {
        const worker = this.createWorker(variant)
        this.worker = worker
        this.variant = variant
        this.state = 'booting'
        worker.onmessage = ({ data }) => {
          if (this.worker !== worker || typeof data !== 'string') return
          for (const line of data.split(/\r?\n/)) this.receive(line.trim())
        }
        worker.onerror = ({ message }) => {
          if (this.worker === worker) this.fail(message || 'Stockfish could not start.')
        }
        this.watchdog = setTimeout(() => this.fail('Stockfish took too long to start.'), 30000)
        worker.postMessage('uci')
      } catch {
        this.fail('Stockfish could not start in this browser.')
      }
      return
    }
    if (this.state !== 'idle') return

    const { lines, hash, threads, limit, depth, seconds } = job.settings
    const skill = job.options.skill ?? 20
    const { elo, chess960 = false } = job.options
    const options = `${lines}/${hash}/${threads}/${skill}/${elo ?? ''}/${chess960}`
    if (options !== this.configured) {
      this.configured = options
      this.state = 'configuring'
      if (supportsThreads()) this.worker!.postMessage(`setoption name Threads value ${threads}`)
      this.worker!.postMessage(`setoption name Hash value ${hash}`)
      this.worker!.postMessage(`setoption name MultiPV value ${lines}`)
      this.worker!.postMessage(`setoption name Skill Level value ${skill}`)
      if (elo !== undefined) this.worker!.postMessage(`setoption name UCI_Elo value ${elo}`)
      this.worker!.postMessage(`setoption name UCI_Chess960 value ${chess960}`)
      this.worker!.postMessage(`setoption name UCI_LimitStrength value ${elo !== undefined}`)
      this.watchdog = setTimeout(() => this.fail('Stockfish did not finish configuring.'), 10000)
      this.worker!.postMessage('isready')
      return
    }

    this.pending = null
    this.active = job
    this.state = 'searching'
    job.emit({ status: 'searching', lines: [] })
    const history = job.options.history
    this.worker!.postMessage(history?.moves.length ? `position fen ${history.fen} moves ${history.moves.join(' ')}` : `position fen ${job.fen}`)
    const search = limit === 'depth' ? `go depth ${depth}` : `go movetime ${Math.round(seconds * 1000)}`
    const restricted = job.options.searchMoves?.length ? ` searchmoves ${job.options.searchMoves.join(' ')}` : ''
    this.worker!.postMessage(`${search}${restricted}`)
  }

  private receive(message: string) {
    const ready = (message === 'uciok' && this.state === 'booting') || (message === 'readyok' && this.state === 'configuring')
    if (ready) {
      clearTimeout(this.watchdog)
      this.state = 'idle'
      this.pump()
      return
    }

    const job = this.active
    if (!job) return
    if (message.startsWith('bestmove ')) {
      clearTimeout(this.watchdog)
      this.active = null
      this.state = 'idle'
      const bestMove = message.split(' ')[1]
      if (!job.canceled) job.emit({ status: 'complete', lines: this.sortedLines(job), bestMove: /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(bestMove) ? bestMove : undefined })
      this.pump()
      return
    }
    if (job.canceled) return
    const line = parseInfo(message, job.fen.split(' ')[1] as Color)
    if (!line) return
    job.lines.set(line.rank, line)
    job.emit({ status: 'searching', lines: this.sortedLines(job) })
  }

  private sortedLines(job: Search) {
    return [...job.lines.values()].sort((a, b) => a.rank - b.rank)
  }

  private cancelActive() {
    const job = this.active
    if (!job || job.canceled || !this.worker) return
    job.canceled = true
    if (this.watchdog) clearTimeout(this.watchdog)
    this.watchdog = setTimeout(() => {
      this.resetWorker()
      this.pump()
    }, 1800)
    this.worker.postMessage('stop')
  }

  private fail(error: string) {
    const job = this.pending ?? this.active
    this.pending = null
    this.resetWorker()
    if (job && !job.canceled) job.emit({ status: 'error', lines: [], error })
  }

  private resetWorker() {
    clearTimeout(this.watchdog)
    this.watchdog = undefined
    this.worker?.terminate()
    this.worker = null
    this.variant = null
    this.state = 'cold'
    this.configured = ''
    this.active = null
  }
}
