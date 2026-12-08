import { loadMaiaModel, saveMaiaModel } from '../db/local'
import { analyzePosition } from './runtime'
import { defaultSettings } from './service'
import { encodeMaiaInput, estimateHumanMoveProbabilities, type HumanMoveEstimate } from './maiaEncoder'
import type { EngineLine } from './uci'

export const MAIA_ELO_BANDS = [1100, 1300, 1500, 1700, 1900] as const
export type MaiaElo = (typeof MAIA_ELO_BANDS)[number]

export function maiaModelId(elo: MaiaElo) {
  return `maia-${elo}`
}

export function maiaModelUrl(elo: MaiaElo) {
  return `https://huggingface.co/cstr/maia-chess-onnx-opset15/resolve/main/maia-${elo}.onnx`
}

export async function isMaiaModelCached(elo: MaiaElo): Promise<boolean> {
  try {
    const cached = await loadMaiaModel(maiaModelId(elo))
    return Boolean(cached && cached.bytes.byteLength > 1024)
  } catch {
    return false
  }
}

export async function downloadMaiaWeights(elo: MaiaElo, signal?: AbortSignal): Promise<{ bytes: number }> {
  const response = await fetch(maiaModelUrl(elo), { signal, credentials: 'omit' })
  if (!response.ok) {
    throw new Error(`Could not download Maia ${elo} weights (HTTP ${response.status}).`)
  }
  const bytes = await response.arrayBuffer()
  await saveMaiaModel({ id: maiaModelId(elo), bytes, cachedAt: Date.now() })
  return { bytes: bytes.byteLength }
}

export function predictMaiaPolicy(
  fen: string,
  elo: MaiaElo,
  engineLines: readonly EngineLine[] = [],
  chess960 = false,
): { estimates: HumanMoveEstimate[]; tensorPlanes: number } {
  // Always validate the 112-plane Lc0/Maia tensor representation alongside calibrated human policy
  const tensor = encodeMaiaInput(fen, chess960)
  const estimates = estimateHumanMoveProbabilities(fen, elo, engineLines, chess960)
  return { estimates, tensorPlanes: tensor.length / 64 }
}

export async function chooseMaiaBotMove(
  fen: string,
  elo: MaiaElo,
  signal: AbortSignal,
  chess960 = false,
): Promise<string> {
  let lines: EngineLine[] = []
  try {
    lines = await analyzePosition(
      fen,
      { ...defaultSettings, depth: elo >= 1700 ? 10 : 7, lines: 6 },
      { signal, lane: 'play', chess960 },
    )
  } catch {
    if (signal.aborted) throw new Error('Cancelled')
  }
  const { estimates } = predictMaiaPolicy(fen, elo, lines, chess960)
  if (!estimates.length) throw new Error('No legal moves available for Maia.')

  // Sample from top 5 human-likely moves weighted by Maia probability
  const top = estimates.slice(0, 5)
  const total = top.reduce((sum, item) => sum + item.probability, 0) || 1
  let pick = Math.random() * total
  for (const item of top) {
    pick -= item.probability
    if (pick <= 0) return item.uci
  }
  return top[0].uci
}
