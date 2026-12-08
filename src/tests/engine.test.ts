import { describe, expect, it } from 'vitest'
import { parseInfo, scoreLabel, variationSan } from '../engine/uci'
import { EngineService, defaultSettings, type EngineWorker } from '../engine/service'
import { DEFAULT_POSITION } from 'chess.js'

describe('UCI analysis', () => {
  it('reports centipawns from White’s perspective even when Black is to move', () => {
    const line = parseInfo('info depth 15 seldepth 19 multipv 2 score cp 83 nodes 5 pv e7e5 g1f3', 'b')
    expect(line).toMatchObject({ depth: 15, rank: 2, score: { kind: 'cp', value: -83 }, moves: ['e7e5', 'g1f3'] })
    expect(scoreLabel(line!.score)).toBe('-0.83')
  })

  it('preserves mate direction and ignores non-PV messages', () => {
    expect(parseInfo('info depth 10 score mate 3 pv g2g1q', 'b')?.score).toEqual({ kind: 'mate', value: -3 })
    expect(parseInfo('info string initializing', 'w')).toBeNull()
    expect(parseInfo('info depth 9 score cp 30 lowerbound pv e2e4', 'w')).toBeNull()
  })

  it('displays coordinate moves as standard algebraic notation', () => {
    expect(variationSan(DEFAULT_POSITION, ['e2e4', 'e7e5', 'g1f3']).map((move) => move.san)).toEqual(['e4', 'e5', 'Nf3'])
  })

  it('waits for a stopped search to finish before sending a new position', () => {
    const commands: string[] = []
    const worker: EngineWorker = { postMessage: (message) => commands.push(message), terminate: () => {}, onmessage: null, onerror: null }
    const send = (data: string) => worker.onmessage?.({ data })
    const service = new EngineService(() => worker)
    const received: string[] = []
    const cancel = service.search(DEFAULT_POSITION, defaultSettings, (event) => received.push(`first:${event.status}`))
    send('uciok')
    send('readyok')
    expect(commands).toContain('go depth 16')
    cancel()
    const nextFen = DEFAULT_POSITION.replace(' w ', ' b ')
    service.search(nextFen, defaultSettings, (event) => received.push(`second:${event.status}`))
    expect(commands.at(-1)).toBe('stop')
    send('info depth 16 score cp 99 pv e2e4')
    send('bestmove e2e4')
    expect(commands).toContain(`position fen ${nextFen}`)
    expect(received).not.toContain('first:complete')
    send('info depth 16 score cp 35 pv e7e5')
    send('bestmove e7e5')
    expect(received).toContain('second:complete')
    service.dispose()
  })

  it('reports the chosen move when Skill Level plays a different move than the top PV', () => {
    const commands: string[] = []
    const worker: EngineWorker = { postMessage: (message) => commands.push(message), terminate: () => {}, onmessage: null, onerror: null }
    const send = (data: string) => worker.onmessage?.({ data })
    const service = new EngineService(() => worker)
    const chosen: string[] = []
    service.search(DEFAULT_POSITION, defaultSettings, (event) => {
      if (event.status === 'complete' && event.bestMove) chosen.push(event.bestMove)
    }, { skill: 4 })
    send('uciok')
    send('readyok')
    send('info depth 16 score cp 41 pv e2e4')
    send('bestmove d2d4 ponder d7d5')
    expect(commands).toContain('setoption name Skill Level value 4')
    expect(chosen).toEqual(['d2d4'])
    service.dispose()
  })

  it('applies the opponent Elo and clears the rating limit for an unrestricted search', () => {
    const commands: string[] = []
    const worker: EngineWorker = { postMessage: (message) => commands.push(message), terminate: () => {}, onmessage: null, onerror: null }
    const send = (data: string) => worker.onmessage?.({ data })
    const service = new EngineService(() => worker)
    try {
      service.search(DEFAULT_POSITION, defaultSettings, () => {}, { elo: 1700 })
      send('uciok')
      expect(commands).toContain('setoption name UCI_LimitStrength value true')
      expect(commands).toContain('setoption name UCI_Elo value 1700')
      send('readyok')
      send('bestmove e2e4')
      service.search(DEFAULT_POSITION, defaultSettings, () => {})
      expect(commands.at(-2)).toBe('setoption name UCI_LimitStrength value false')
      send('readyok')
      expect(commands.at(-1)).toBe('go depth 16')
    } finally {
      service.dispose()
    }
  })
})
