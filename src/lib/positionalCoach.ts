import type { Color, PieceSymbol, Square } from 'chess.js'
import { openPosition, type ChessPosition } from './chess960'
import type { ReviewedPly } from './review'

export type PositionalMotif =
  | 'Pawn structure'
  | 'King shield'
  | 'Outpost'
  | 'Open file'
  | 'Bishop pair'
  | 'Piece activity'
  | 'Development'
  | 'Endgame king'

export type CoachArrow = {
  startSquare: string
  endSquare: string
  color: string
}

export type PositionalInsight = {
  motif: PositionalMotif
  detail: string
  arrows?: CoachArrow[]
  highlightSquares?: string[]
}

const files = 'abcdefgh'

function opposite(color: Color): Color {
  return color === 'w' ? 'b' : 'w'
}

function filePawns(board: ChessPosition, color: Color): number[] {
  const counts = [0, 0, 0, 0, 0, 0, 0, 0]
  for (const row of board.board()) {
    for (const cell of row) {
      if (cell && cell.color === color && cell.type === 'p') {
        counts[files.indexOf(cell.square[0])]++
      }
    }
  }
  return counts
}

function doubledPawnCount(counts: number[]) {
  return counts.reduce((sum, n) => sum + Math.max(0, n - 1), 0)
}

function isolatedPawnCount(counts: number[]) {
  let isolated = 0
  for (let f = 0; f < 8; f++) {
    if (counts[f] === 0) continue
    const left = f > 0 ? counts[f - 1] : 0
    const right = f < 7 ? counts[f + 1] : 0
    if (left === 0 && right === 0) isolated += counts[f]
  }
  return isolated
}

function countPieces(board: ChessPosition, color: Color, type: PieceSymbol) {
  let count = 0
  for (const row of board.board()) {
    for (const cell of row) {
      if (cell && cell.color === color && cell.type === type) count++
    }
  }
  return count
}

function kingShieldCount(board: ChessPosition, color: Color): { castled: boolean; shield: number; kingSquare?: Square } {
  const kingSq = board.findPiece({ type: 'k', color })[0] as Square | undefined
  if (!kingSq) return { castled: false, shield: 0 }
  const f = files.indexOf(kingSq[0])
  const r = Number(kingSq[1])
  const homeRank = color === 'w' ? 1 : 8
  const shieldRank = color === 'w' ? 2 : 7
  const castled = r === homeRank && (f >= 6 || f <= 2)
  if (!castled) return { castled: false, shield: 0, kingSquare: kingSq }
  let shield = 0
  for (let df = -1; df <= 1; df++) {
    const nf = f + df
    if (nf < 0 || nf > 7) continue
    const sq = `${files[nf]}${shieldRank}` as Square
    const cell = board.get(sq)
    if (cell && cell.color === color && cell.type === 'p') shield++
  }
  return { castled: true, shield, kingSquare: kingSq }
}

function knightOutpostSquares(board: ChessPosition, knightColor: Color): Square[] {
  const enemy = opposite(knightColor)
  const outposts: Square[] = []
  for (const row of board.board()) {
    for (const cell of row) {
      if (!cell || cell.color !== knightColor || cell.type !== 'n') continue
      const f = files.indexOf(cell.square[0])
      const r = Number(cell.square[1])
      const inEnemyHalf = knightColor === 'w' ? r >= 4 && r <= 6 : r >= 3 && r <= 5
      if (!inEnemyHalf || f === 0 || f === 7) continue
      // Check if any enemy pawn on adjacent files can still attack/chase this square
      let chaseable = false
      const enemyStartRank = enemy === 'w' ? 2 : 7
      const dir = enemy === 'w' ? 1 : -1
      for (const df of [-1, 1]) {
        const af = f + df
        if (af < 0 || af > 7) continue
        for (let rank = enemyStartRank; rank >= 2 && rank <= 7; rank += dir) {
          if ((enemy === 'w' && rank >= r) || (enemy === 'b' && rank <= r)) break
          const sq = `${files[af]}${rank}` as Square
          const p = board.get(sq)
          if (p && p.color === enemy && p.type === 'p') {
            chaseable = true
            break
          }
        }
      }
      if (!chaseable) outposts.push(cell.square)
    }
  }
  return outposts
}

function undevelopedMinorCount(board: ChessPosition, color: Color) {
  const backRank = color === 'w' ? '1' : '8'
  const homeSquares: Square[] = [`b${backRank}`, `c${backRank}`, `f${backRank}`, `g${backRank}`] as Square[]
  let count = 0
  for (const sq of homeSquares) {
    const cell = board.get(sq)
    if (cell && cell.color === color && (cell.type === 'n' || cell.type === 'b')) count++
  }
  return count
}

function distanceToCenter(sq: Square) {
  const f = files.indexOf(sq[0])
  const r = Number(sq[1]) - 1
  return Math.abs(f - 3.5) + Math.abs(r - 3.5)
}

function bestSan(beforeFen: string, uci?: string, chess960 = false): string | undefined {
  if (!uci) return undefined
  try {
    return openPosition(beforeFen, chess960).move(uci).san
  } catch {
    return undefined
  }
}

export function analyzePositionalChange(move: ReviewedPly): PositionalInsight | undefined {
  try {
    const before = openPosition(move.beforeFen, move.chess960)
    const after = openPosition(move.beforeFen, move.chess960)
    const played = after.move(move.playedMove)
    const color = move.color
    const enemy = opposite(color)
    const isError = move.kind === 'Inaccuracy' || move.kind === 'Mistake' || move.kind === 'Blunder' || move.kind === 'Miss'
    const altSan = bestSan(move.beforeFen, move.best[0], move.chess960)
    const altTail = altSan && altSan !== played.san ? ` ${altSan} keeps better positional harmony.` : ''

    // 1. King shield weakened on castled king
    const beforeShield = kingShieldCount(before, color)
    const afterShield = kingShieldCount(after, color)
    if (isError && beforeShield.castled && afterShield.shield < beforeShield.shield && played.piece === 'p') {
      return {
        motif: 'King shield',
        detail: `Pushing ${played.san} weakens the pawn shelter in front of your castled king.${altTail}`,
        arrows: beforeShield.kingSquare
          ? [{ startSquare: played.to, endSquare: beforeShield.kingSquare, color: '#f59e0b' }]
          : undefined,
        highlightSquares: [played.from, played.to],
      }
    }

    // 2. Bishop pair won or given up unnecessarily
    const beforeBishops = countPieces(before, color, 'b')
    const afterBishops = countPieces(after, color, 'b')
    const enemyBeforeBishops = countPieces(before, enemy, 'b')
    const enemyAfterBishops = countPieces(after, enemy, 'b')
    if (!isError && enemyBeforeBishops === 2 && enemyAfterBishops === 1 && played.captured === 'b') {
      return {
        motif: 'Bishop pair',
        detail: `Eliminates the opponent’s bishop pair, easing long-term diagonal pressure.`,
        arrows: [{ startSquare: played.from, endSquare: played.to, color: '#81b64c' }],
      }
    }
    if (isError && beforeBishops === 2 && afterBishops === 1 && played.piece === 'b' && played.captured === 'n') {
      return {
        motif: 'Bishop pair',
        detail: `Gives up the bishop pair without concrete compensation.${altTail}`,
        arrows: [{ startSquare: played.from, endSquare: played.to, color: '#f59e0b' }],
      }
    }

    // 3. Doubled or isolated pawns created
    const beforePawns = filePawns(before, color)
    const afterPawns = filePawns(after, color)
    if (isError && doubledPawnCount(afterPawns) > doubledPawnCount(beforePawns)) {
      return {
        motif: 'Pawn structure',
        detail: `Creates doubled pawns on the ${played.to[0]}-file, weakening your long-term structure.${altTail}`,
        highlightSquares: [played.to],
      }
    }
    if (isError && isolatedPawnCount(afterPawns) > isolatedPawnCount(beforePawns)) {
      return {
        motif: 'Pawn structure',
        detail: `Leaves an isolated pawn that will need constant piece defense.${altTail}`,
        highlightSquares: [played.to],
      }
    }

    // 4. Rook seizing open or semi-open file (good move) or missing open file
    const myFiles = filePawns(after, color)
    const oppFiles = filePawns(after, enemy)
    if (!isError && played.piece === 'r') {
      const f = files.indexOf(played.to[0])
      if (myFiles[f] === 0 && oppFiles[f] === 0) {
        return {
          motif: 'Open file',
          detail: `Claims the fully open ${played.to[0]}-file with the rook, dominating the column.`,
          arrows: [{ startSquare: played.to, endSquare: `${played.to[0]}${color === 'w' ? 8 : 1}`, color: '#52b1e6' }],
        }
      }
      if (myFiles[f] === 0 && oppFiles[f] > 0) {
        return {
          motif: 'Open file',
          detail: `Places the rook on the semi-open ${played.to[0]}-file to pressure enemy targets.`,
          arrows: [{ startSquare: played.to, endSquare: `${played.to[0]}${color === 'w' ? 8 : 1}`, color: '#52b1e6' }],
        }
      }
    }

    // 5. Knight outpost established or opponent outpost allowed
    const myOutpostsAfter = knightOutpostSquares(after, color)
    if (!isError && played.piece === 'n' && myOutpostsAfter.includes(played.to as Square)) {
      return {
        motif: 'Outpost',
        detail: `Plants the knight on a permanent outpost on ${played.to} that enemy pawns can no longer chase away.`,
        arrows: [{ startSquare: played.from, endSquare: played.to, color: '#81b64c' }],
        highlightSquares: [played.to],
      }
    }
    if (isError && played.piece === 'p') {
      const enemyOutpostsBefore = knightOutpostSquares(before, enemy)
      const enemyOutpostsAfter = knightOutpostSquares(after, enemy)
      const newOutpost = enemyOutpostsAfter.find((sq) => !enemyOutpostsBefore.includes(sq))
      if (newOutpost) {
        return {
          motif: 'Outpost',
          detail: `${played.san} concedes a strong outpost to the enemy knight on ${newOutpost}.${altTail}`,
          highlightSquares: [newOutpost],
        }
      }
    }

    // 6. Knight sent to the rim (a/h file) on an error move
    if (isError && played.piece === 'n' && (played.to[0] === 'a' || played.to[0] === 'h')) {
      return {
        motif: 'Piece activity',
        detail: `Sends the knight to the edge of the board on ${played.to}, cutting its scope in half.${altTail}`,
        arrows: [{ startSquare: played.from, endSquare: played.to, color: '#f59e0b' }],
      }
    }

    // 7. Opening development lag
    if (isError && move.phase === 'Opening') {
      const undeveloped = undevelopedMinorCount(before, color)
      const backRank = color === 'w' ? '1' : '8'
      const movedBackRankMinor = (played.piece === 'n' || played.piece === 'b') && played.from[1] === backRank
      if (undeveloped >= 2 && !movedBackRankMinor && played.piece !== 'k') {
        const bestMove = move.best[0] ? openPosition(move.beforeFen, move.chess960).move(move.best[0]) : undefined
        if (bestMove && ((bestMove.piece === 'n' || bestMove.piece === 'b') && bestMove.from[1] === backRank || bestMove.san.startsWith('O-O'))) {
          return {
            motif: 'Development',
            detail: `Delays piece development while ${undeveloped} minor pieces remain on the back rank. ${bestMove.san} gets pieces into the fight faster.`,
            arrows: [{ startSquare: bestMove.from, endSquare: bestMove.to, color: '#81b64c' }],
          }
        }
      }
    }

    // 8. Endgame king centralization
    if (move.phase === 'Endgame' && played.piece === 'k') {
      const beforeDist = distanceToCenter(played.from as Square)
      const afterDist = distanceToCenter(played.to as Square)
      if (!isError && afterDist < beforeDist) {
        return {
          motif: 'Endgame king',
          detail: `Activates the king toward the center (${played.to}) — a crucial endgame weapon.`,
          arrows: [{ startSquare: played.from, endSquare: played.to, color: '#81b64c' }],
        }
      }
      if (isError && afterDist > beforeDist) {
        return {
          motif: 'Endgame king',
          detail: `Drifts the king away from the center on ${played.to}, giving up endgame activity.${altTail}`,
          arrows: [{ startSquare: played.from, endSquare: played.to, color: '#f59e0b' }],
        }
      }
    }

    // 9. Best move activates a piece / improves mobility significantly
    if (isError && move.best[0]) {
      const bestPos = openPosition(move.beforeFen, move.chess960)
      const bestPlayed = bestPos.move(move.best[0])
      // Compare mobility of our pieces on the next turn (approx via piece attacks / square centrality)
      const playedCenter = distanceToCenter(played.to as Square)
      const bestCenter = distanceToCenter(bestPlayed.to as Square)
      if (bestPlayed.piece !== 'p' && bestCenter + 1.5 < playedCenter) {
        return {
          motif: 'Piece activity',
          detail: `${bestPlayed.san} centralizes the piece with much stronger activity than ${played.san}.`,
          arrows: [{ startSquare: bestPlayed.from, endSquare: bestPlayed.to, color: '#81b64c' }],
        }
      }
    }
  } catch {
    return undefined
  }
  return undefined
}
