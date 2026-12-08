import { DEFAULT_POSITION } from 'chess.js'
import { isChess960, openPosition } from './chess960'
import { createStudy, insertMove, type Study } from './study'

const tagPattern = /^\[\s*([A-Za-z0-9_]+)\s+"((?:\\.|[^"\\])*)"\s*\]$/
const resultPattern = /^(?:1-0|0-1|1\/2-1\/2|\*)$/
const moveNumberPattern = /^\d+\.+$/
const symbolicNags: Record<string, string> = { '!': '$1', '?': '$2', '!!': '$3', '??': '$4', '!?': '$5', '?!': '$6' }
const roster = ['Event', 'Site', 'Date', 'Round', 'White', 'Black', 'Result']

function tokenize(input: string): string[] {
  const token = /\s+|^%[^\r\n]*|;[^\r\n]*|\{[^}]*\}|\[\s*[A-Za-z0-9_]+\s+"(?:\\.|[^"\\])*"\s*\]|[()]|\d+\.+|\.\.\.|\$\d+|[^\s(){}\[\];$]+/gmy
  const source = input.replace(/^\uFEFF/, '')
  const tokens: string[] = []
  let end = 0
  for (const match of source.matchAll(token)) {
    end = match.index + match[0].length
    if (match[0].trim() && !match[0].startsWith('%')) tokens.push(match[0])
  }
  if (end < source.length) throw new Error(`Invalid PGN near “${source.slice(end, end + 32).trim()}”.`)
  return tokens
}

export function importPgn(input: string): Study[] {
  const tokens = tokenize(input)
  if (!tokens.length) throw new Error('Paste a PGN or choose a PGN file.')
  const games: Study[] = []
  let index = 0

  function readLine(study: Study, start: string, variation: boolean) {
    let current = start
    const chess = openPosition(study.nodes[current].fen, isChess960(study.headers.Variant))
    while (index < tokens.length) {
      const token = tokens[index]
      if (token.startsWith('[') && !variation) return
      index++
      if (token === ')') {
        if (!variation) throw new Error('PGN contains an unmatched closing parenthesis.')
        if (current === start) throw new Error('PGN contains an empty variation.')
        return
      }
      if (token === '(') {
        const parent = study.nodes[current].parent
        if (current === start || !parent) throw new Error('A PGN variation needs a preceding move.')
        readLine(study, parent, true)
      } else if (resultPattern.test(token)) {
        if (variation) continue
        study.result = token
        while (/^[{;]/.test(tokens[index] ?? '')) {
          study.nodes[current].comments.push(commentText(tokens[index++]))
        }
        return
      } else if (/^[{;]/.test(token)) {
        study.nodes[current].comments.push(commentText(token))
      } else if (token.startsWith('$') || symbolicNags[token]) {
        study.nodes[current].nags.push(symbolicNags[token] ?? token)
      } else if (!moveNumberPattern.test(token) && token !== '...' && token.toLowerCase() !== 'e.p.') {
        const annotation = token.match(/[!?]{1,2}$/)?.[0]
        try {
          const san = annotation ? token.slice(0, -annotation.length) : token
          current = insertMove(study.nodes, current, chess.move(san))
          if (annotation && symbolicNags[annotation]) study.nodes[current].nags.push(symbolicNags[annotation])
        } catch {
          throw new Error(`“${token}” is not a legal move in game ${games.length + 1}, move ${chess.moveNumber()}.`)
        }
      }
    }
    if (variation) throw new Error('A PGN variation is missing a closing parenthesis.')
  }

  while (index < tokens.length) {
    const preamble: string[] = []
    while (/^[{;]/.test(tokens[index] ?? '')) preamble.push(commentText(tokens[index++]))
    const entries: [string, string][] = []
    while (tokens[index]?.startsWith('[')) {
      const tag = tokens[index++].match(tagPattern)!
      entries.push([tag[1], tag[2].replace(/\\(["\\])/g, '$1')])
    }
    const headers = Object.fromEntries(entries)
    const study = createStudy(headers.FEN || DEFAULT_POSITION, headers)
    study.nodes.root.comments.push(...preamble)
    readLine(study, 'root', false)
    games.push(study)
  }
  return games
}

function commentText(token: string) {
  return (token.startsWith('{') ? token.slice(1, -1) : token.slice(1)).trim()
}

function formatComments(comments: string[]) {
  return comments.map((comment) => `{${comment.replace(/[{}]/g, '').trim()}}`)
}

export function exportPgn(study: Study): string {
  const root = study.nodes.root
  const result = resultPattern.test(study.result) ? study.result : '*'
  const { FEN: _fen, SetUp: _setup, ...original } = study.headers
  const headers: Record<string, string> = { ...original, Result: result }
  if (root.fen !== DEFAULT_POSITION || isChess960(study.headers.Variant)) Object.assign(headers, { SetUp: '1', FEN: root.fen })
  const names = [...roster, ...Object.keys(headers).filter((key) => !roster.includes(key))]
  const tags = names.map((key) => {
    const value = headers[key] ?? (key === 'Date' ? '????.??.??' : '?')
    return `[${key} "${value.replace(/["\\]/g, '\\$&').replace(/[\r\n]/g, ' ')}"]`
  })

  function line(start: string | undefined, suppressFirstSiblings = false): string[] {
    const moves: string[] = []
    let id = start
    let needsNumber = true
    while (id) {
      const node = study.nodes[id]
      if (node.color === 'w') moves.push(`${node.number}.`)
      else if (needsNumber) moves.push(`${node.number}...`)
      moves.push(node.san!, ...node.nags, ...formatComments(node.comments))
      const siblings = suppressFirstSiblings ? [] : study.nodes[node.parent!].children.slice(1)
      for (const sibling of siblings) moves.push(`(${line(sibling, true).join(' ')})`)
      needsNumber = !!siblings.length || !!node.comments.length
      suppressFirstSiblings = false
      id = node.children[0]
    }
    return moves
  }

  const moves = [...formatComments(root.comments), ...line(root.children[0]), result]
  const rows: string[] = []
  let row = ''
  for (const move of moves) {
    if (row && row.length + move.length > 79) {
      rows.push(row)
      row = ''
    }
    row += row ? ` ${move}` : move
  }
  rows.push(row)
  return `${tags.join('\n')}\n\n${rows.join('\n')}`
}
