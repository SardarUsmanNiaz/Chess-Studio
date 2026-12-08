import { useEffect, useState } from 'react'
import { loadAnalysis, saveAnalysis } from '../db/local'
import { type EngineEvent, type EngineSettings, type GameHistory } from './service'
import { analysisKey, liveEngine } from './runtime'

export function useStockfish(fen: string, settings: EngineSettings, enabled: boolean, chess960 = false, history?: GameHistory) {
  const [attempt, setAttempt] = useState(0)
  const [current, setCurrent] = useState<{ key: string; event: EngineEvent }>()
  const key = analysisKey(fen, settings, undefined, chess960, history)

  useEffect(() => {
    if (!enabled) return
    let disposed = false
    let cancel: (() => void) | undefined
    const update = (event: EngineEvent) => {
      if (!disposed) setCurrent({ key, event })
    }
    update({ status: 'loading', lines: [] })
    const timer = window.setTimeout(async () => {
      const cached = await loadAnalysis(key).catch(() => undefined)
      if (disposed) return
      if (cached?.length) {
        update({ status: 'complete', lines: cached })
        return
      }
      cancel = liveEngine.search(fen, settings, (event) => {
        update(event)
        if (event.status === 'complete' && event.lines.length) void saveAnalysis(key, event.lines).catch(() => {})
      }, { chess960, history })
    }, 120)
    return () => {
      disposed = true
      window.clearTimeout(timer)
      cancel?.()
    }
  }, [fen, settings, enabled, key, attempt, chess960, history])

  const event: EngineEvent = current?.key === key && enabled ? current.event : { status: 'loading', lines: [] }
  return { ...event, retry: () => setAttempt((value) => value + 1) }
}
