export const MISTAKE_TAGS = [
  'Tunnel Vision',
  'Hung Piece',
  'Missed Tactic',
  'Time Trouble',
  'Opening Gap',
  'Endgame Technique',
] as const

export type MistakeTag = (typeof MISTAKE_TAGS)[number]

export type StoredMistakeTag = {
  /** Composite key: `${gameId}|${nodeId}` */
  id: string
  gameId: string
  nodeId: string
  tag: MistakeTag
  updatedAt: number
}

export function mistakeTagKey(gameId: string, nodeId: string) {
  return `${gameId}|${nodeId}`
}

export function aggregateMistakeTags(tags: readonly StoredMistakeTag[]): { tag: MistakeTag; count: number; share: number }[] {
  if (!tags.length) return []
  const counts = new Map<MistakeTag, number>()
  for (const item of tags) counts.set(item.tag, (counts.get(item.tag) ?? 0) + 1)
  return [...counts.entries()]
    .map(([tag, count]) => ({ tag, count, share: Math.round((100 * count) / tags.length) }))
    .sort((a, b) => b.count - a.count)
}
