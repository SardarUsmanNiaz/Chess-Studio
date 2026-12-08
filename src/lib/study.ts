import { Chess, DEFAULT_POSITION, type Color, type Square } from 'chess.js'
import { CHESS960_VARIANT, hasRookFileRights, isChess960, openPosition, type PositionMove } from './chess960'
import { validatePlayable } from './position'

export type MoveInput = Parameters<Chess['move']>[0]
export type StudyNode = {
  id: string
  parent: string | null
  children: string[]
  fen: string
  san?: string
  from?: Square
  to?: Square
  color?: Color
  number?: number
  chess960?: true
  comments: string[]
  nags: string[]
}

export type Study = {
  nodes: Record<string, StudyNode>
  headers: Record<string, string>
  result: string
}

export function hasStudyContent({ nodes, headers }: Study) {
  const root = nodes.root
  return root.children.length > 0 || root.fen !== DEFAULT_POSITION || root.comments.length > 0 || Object.keys(headers).length > 0
}

export function createStudy(fen = DEFAULT_POSITION, headers: Study['headers'] = {}): Study {
  const source = fen.trim().replace(/\s+/g, ' ')
  const chess960 = isChess960(headers.Variant) || (!headers.Variant && hasRookFileRights(source))
  const board = chess960 ? openPosition(source, true) : new Chess(source)
  if (board instanceof Chess) validatePlayable(board)
  const position = board.fen({ forceEnpassantSquare: true })
  return {
    nodes: { root: { id: 'root', parent: null, children: [], fen: position, comments: [], nags: [], ...(chess960 && { chess960: true }) } },
    headers: chess960 ? { ...headers, Variant: CHESS960_VARIANT } : headers,
    result: headers.Result || '*',
  }
}

export function insertMove(nodes: Study['nodes'], parent: string, move: PositionMove): string {
  const id = `${parent}/${move.lan}`
  if (nodes[id]) return id

  const current = nodes[parent]
  nodes[id] = {
    id, parent, children: [], fen: move.after, san: move.san, from: move.from, to: move.to,
    color: move.color, number: Number(current.fen.split(' ')[5]), comments: [], nags: [], ...(current.chess960 && { chess960: true }),
  }
  nodes[parent] = { ...current, children: [...current.children, id] }
  return id
}

export function addMoves(study: Study, start: string, inputs: MoveInput[]) {
  const nodes = { ...study.nodes }
  const game = openPosition(nodes[start].fen, isChess960(study.headers.Variant))
  let cursor = start
  for (const input of inputs) cursor = insertMove(nodes, cursor, game.move(input))
  return { study: { ...study, nodes }, cursor }
}

export function pathTo(study: Study, id: string): StudyNode[] {
  const path: StudyNode[] = []
  let node: StudyNode | undefined = study.nodes[id]
  while (node) {
    path.push(node)
    node = node.parent ? study.nodes[node.parent] : undefined
  }
  return path.reverse()
}

export function continuation(study: Study, start: string | undefined, choices: Record<string, string> = {}) {
  const path: StudyNode[] = []
  let id = start
  while (id) {
    const node: StudyNode = study.nodes[id]
    path.push(node)
    id = choices[id] ?? node.children[0]
  }
  return path
}

export function promoteVariation(study: Study, nodeId: string): Study {
  if (!study.nodes[nodeId] || nodeId === 'root') return study
  const nodes = { ...study.nodes }
  let currentId: string | null = nodeId
  let changed = false
  while (currentId && currentId !== 'root') {
    const current: StudyNode | undefined = nodes[currentId]
    if (!current?.parent) break
    const parent: StudyNode | undefined = nodes[current.parent]
    if (!parent) break
    const index = parent.children.indexOf(currentId)
    if (index > 0) {
      const reordered = [currentId, ...parent.children.filter((id) => id !== currentId)]
      nodes[parent.id] = { ...parent, children: reordered }
      changed = true
    }
    currentId = parent.id
  }
  return changed ? { ...study, nodes } : study
}

export function deleteBranch(study: Study, nodeId: string): { study: Study; fallbackCursor: string } {
  const target = study.nodes[nodeId]
  if (!target || !target.parent) return { study, fallbackCursor: 'root' }
  const nodes = { ...study.nodes }
  const stack = [nodeId]
  while (stack.length) {
    const id = stack.pop()!
    const entry = nodes[id]
    if (!entry) continue
    stack.push(...entry.children)
    delete nodes[id]
  }
  const parent = nodes[target.parent]
  if (parent) {
    nodes[parent.id] = { ...parent, children: parent.children.filter((id) => id !== nodeId) }
  }
  return { study: { ...study, nodes }, fallbackCursor: target.parent }
}
