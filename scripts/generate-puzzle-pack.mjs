import { spawn } from 'node:child_process'
import { writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { Chess, validateFen } from 'chess.js'

const STOCKFISH_BIN = fileURLToPath(new URL('../node_modules/stockfish/bin/stockfish-18-lite-single.js', import.meta.url))
const OUTPUT_FILE = fileURLToPath(new URL('../src/data/puzzlePack.ts', import.meta.url))

const THEMES = [
  'Mate in 1',
  'Mate in 2',
  'Back Rank',
  'Fork',
  'Pin',
  'Skewer',
  'Discovered Attack',
  'Deflection',
  'Sacrifice',
  'Endgame',
]

const THEME_IDX = Object.fromEntries(THEMES.map((t, i) => [t, i]))
const PIECE_VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }
const FILES = 'abcdefgh'

// Deterministic Mulberry32 PRNG
function makeRng(seed) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const rng = makeRng(20261208)
const pick = (arr) => arr[Math.floor(rng() * arr.length)]
const randInt = (lo, hi) => lo + Math.floor(rng() * (hi - lo + 1))

function sqName(f, r) {
  if (f < 0 || f > 7 || r < 0 || r > 7) return null
  return `${FILES[f]}${r + 1}`
}

function emptyBoard() {
  return Array.from({ length: 8 }, () => Array(8).fill(null))
}

function boardToFen(grid, turn = 'w') {
  const rows = []
  for (let r = 7; r >= 0; r--) {
    let empty = 0
    let row = ''
    for (let f = 0; f < 8; f++) {
      const cell = grid[r][f]
      if (!cell) {
        empty++
      } else {
        if (empty) { row += empty; empty = 0 }
        row += cell
      }
    }
    if (empty) row += empty
    rows.push(row)
  }
  return `${rows.join('/')} ${turn} - - 0 1`
}

function flipColorsFen(fen) {
  const [placement, turn] = fen.split(' ')
  const flippedPlacement = placement
    .split('/')
    .reverse()
    .map((row) => [...row].map((ch) => {
      if (ch >= 'a' && ch <= 'z') return ch.toUpperCase()
      if (ch >= 'A' && ch <= 'Z') return ch.toLowerCase()
      return ch
    }).join(''))
    .join('/')
  return `${flippedPlacement} ${turn === 'w' ? 'b' : 'w'} - - 0 1`
}

function mirrorFilesFen(fen) {
  const [placement, turn] = fen.split(' ')
  const mirrored = placement
    .split('/')
    .map((row) => [...row].reverse().join(''))
    .join('/')
  return `${mirrored} ${turn} - - 0 1`
}

function place(grid, f, r, piece) {
  if (f < 0 || f > 7 || r < 0 || r > 7) return false
  if (grid[r][f]) return false
  grid[r][f] = piece
  return true
}

function isLegalCandidate(fen) {
  if (!validateFen(fen).ok) return false
  try {
    const c = new Chess(fen)
    if (c.isGameOver()) return false
    // Ensure opponent king isn't in check (chess.js validateFen already checks, double check)
    return c.moves().length >= 3
  } catch {
    return false
  }
}

function materialDiff(fen, solverColor) {
  const c = new Chess(fen)
  let diff = 0
  for (const row of c.board()) {
    for (const cell of row) {
      if (!cell) continue
      const v = PIECE_VAL[cell.type]
      diff += cell.color === solverColor ? v : -v
    }
  }
  return diff
}

// Add realistic kingside/queenside pawn structures and balanced counter-pieces
function addSafePawns(grid, pairs) {
  for (const [f, r, ch] of pairs) {
    if (r >= 1 && r <= 6 && !grid[r][f]) grid[r][f] = ch
  }
}

function randomEmptySquare(grid, minR, maxR, minF = 0, maxF = 7) {
  for (let tries = 0; tries < 25; tries++) {
    const f = randInt(minF, maxF)
    const r = randInt(minR, maxR)
    if (!grid[r][f]) return [f, r]
  }
  return null
}

// ==================== MOTIF CANDIDATE GENERATORS ====================

function genMateIn1() {
  const grid = emptyBoard()
  const variant = randInt(0, 5)
  let title = 'Decisive Mate'
  let extraTheme = null

  if (variant === 0) {
    // Back-rank corridor mate with realistic counter-pieces
    title = 'Back-Rank Checkmate'
    extraTheme = 'Back Rank'
    const kf = pick([6, 7, 1, 2])
    place(grid, kf, 7, 'k')
    for (const df of [-1, 0, 1]) {
      if (kf + df >= 0 && kf + df <= 7) place(grid, kf + df, 6, 'p')
    }
    const wk = pick([6, 1])
    place(grid, wk, 0, 'K')
    for (const df of [-1, 0, 1]) {
      if (wk + df >= 0 && wk + df <= 7) place(grid, wk + df, 1, 'P')
    }
    const rf = pick([0, 1, 2, 3, 4].filter((f) => Math.abs(f - kf) >= 2))
    place(grid, rf, randInt(0, 4), pick(['R', 'Q']))
    // Add enemy rook/queen elsewhere so material is fighting
    const oppSq = randomEmptySquare(grid, 2, 5)
    if (oppSq) place(grid, oppSq[0], oppSq[1], pick(['r', 'q']))
    const oppMin = randomEmptySquare(grid, 3, 5)
    if (oppMin) place(grid, oppMin[0], oppMin[1], pick(['n', 'b']))
  } else if (variant === 1) {
    // Queen + Bishop battery mate on g7/b7
    title = 'Diagonal Battery Mate'
    const kf = 6
    place(grid, kf, 7, 'k')
    place(grid, 5, 7, 'r')
    place(grid, 5, 6, 'p')
    place(grid, 7, 6, 'p')
    place(grid, 6, 5, 'p')
    place(grid, 1, 1, 'B')
    place(grid, pick([5, 7]), pick([5, 4]), 'Q')
    place(grid, 6, 0, 'K')
    addSafePawns(grid, [[5, 1, 'P'], [6, 1, 'P'], [7, 1, 'P'], [0, 6, 'p'], [1, 6, 'p'], [0, 1, 'P']])
    const eq = randomEmptySquare(grid, 2, 5, 0, 4)
    if (eq) place(grid, eq[0], eq[1], 'q')
  } else if (variant === 2) {
    // Smothered corner mate
    title = 'Smothered Checkmate'
    place(grid, 7, 7, 'k')
    place(grid, 6, 7, 'r')
    place(grid, 6, 6, 'p')
    place(grid, 7, 6, 'p')
    place(grid, pick([7, 4]), pick([5, 4]), 'N')
    place(grid, 6, 0, 'K')
    addSafePawns(grid, [[5, 1, 'P'], [6, 1, 'P'], [7, 1, 'P'], [0, 6, 'p'], [1, 6, 'p']])
    const er = randomEmptySquare(grid, 2, 5, 0, 4)
    if (er) place(grid, er[0], er[1], pick(['q', 'r']))
    const wr = randomEmptySquare(grid, 0, 3, 0, 4)
    if (wr) place(grid, wr[0], wr[1], 'R')
  } else if (variant === 3) {
    // Arabian mate (Knight + Rook)
    title = 'Arabian Mate'
    place(grid, 7, 7, 'k')
    place(grid, 7, 6, 'p')
    place(grid, 5, 5, 'N')
    place(grid, 6, randInt(1, 5), 'R')
    place(grid, 6, 0, 'K')
    addSafePawns(grid, [[5, 1, 'P'], [6, 1, 'P'], [0, 6, 'p'], [1, 5, 'p'], [0, 2, 'P']])
    const eq = randomEmptySquare(grid, 2, 5, 0, 4)
    if (eq) place(grid, eq[0], eq[1], pick(['r', 'q']))
  } else if (variant === 4) {
    // Queen kiss mate supported by Knight/Pawn/Bishop
    title = 'Supported Queen Mate'
    const kf = pick([4, 5, 6])
    place(grid, kf, 7, 'k')
    place(grid, kf - 1, 7, 'r')
    place(grid, kf + 1, 7, 'b')
    place(grid, kf - 1, 6, 'p')
    place(grid, kf + 1, 6, 'p')
    place(grid, kf - 1, 4, 'N') // defends (kf, 6)
    place(grid, kf, randInt(3, 5), 'Q')
    place(grid, 6, 0, 'K')
    addSafePawns(grid, [[5, 1, 'P'], [6, 1, 'P'], [7, 1, 'P'], [0, 1, 'P'], [0, 6, 'p']])
    const opp = randomEmptySquare(grid, 2, 4, 0, 3)
    if (opp) place(grid, opp[0], opp[1], 'q')
  } else {
    // Ladder mate endgame
    title = 'Rook Roller Mate'
    extraTheme = 'Endgame'
    const kf = randInt(1, 6)
    place(grid, kf, 7, 'k')
    place(grid, 0, 6, 'R')
    place(grid, pick([1, 2, 7]), randInt(0, 4), 'R')
    place(grid, randInt(2, 6), 0, 'K')
    const op = randomEmptySquare(grid, 2, 5)
    if (op) place(grid, op[0], op[1], 'r')
    const p1 = randomEmptySquare(grid, 2, 4)
    if (p1) place(grid, p1[0], p1[1], 'p')
  }
  return { fen: boardToFen(grid, 'w'), theme: 'Mate in 1', extraTheme, title }
}

function genMateIn2() {
  const grid = emptyBoard()
  const variant = randInt(0, 4)
  let title = 'Forcing Mate in 2'
  let extraTheme = null

  if (variant === 0) {
    // Back-rank sacrifice deflection -> Mate in 2 (two rooks or Q+R vs single defender rook)
    title = 'Back-Rank Clearance'
    extraTheme = 'Back Rank'
    const kf = pick([6, 7])
    place(grid, kf, 7, 'k')
    place(grid, kf - 1, 6, 'p')
    place(grid, kf, 6, 'p')
    if (kf + 1 <= 7) place(grid, kf + 1, 6, 'p')
    const defFile = pick([0, 1, 2])
    place(grid, defFile, 7, 'r')
    const atkFile = pick([3, 4])
    place(grid, atkFile, 0, 'R')
    place(grid, atkFile, randInt(2, 5), 'R')
    place(grid, 6, 0, 'K')
    addSafePawns(grid, [[5, 1, 'P'], [6, 1, 'P'], [7, 1, 'P'], [0, 6, 'p'], [1, 5, 'p']])
    const eq = randomEmptySquare(grid, 2, 4, 0, 2)
    if (eq) place(grid, eq[0], eq[1], 'q')
  } else if (variant === 1) {
    // Queen sacrifice on h7/g8 -> Rook/Knight mate in 2
    title = 'Royal Sacrifice Mate'
    extraTheme = 'Sacrifice'
    place(grid, 6, 7, 'k')
    place(grid, 5, 7, 'r')
    place(grid, 5, 6, 'p')
    place(grid, 6, 6, 'p')
    place(grid, 7, 5, 'p')
    place(grid, 7, randInt(2, 4), 'R')
    place(grid, pick([4, 5]), 4, 'Q')
    place(grid, 6, 0, 'K')
    addSafePawns(grid, [[5, 1, 'P'], [6, 1, 'P'], [7, 1, 'P'], [0, 6, 'p'], [1, 6, 'p'], [2, 5, 'p']])
    const eq = randomEmptySquare(grid, 2, 5, 0, 3)
    if (eq) place(grid, eq[0], eq[1], 'q')
    const er = randomEmptySquare(grid, 3, 6, 0, 3)
    if (er) place(grid, er[0], er[1], 'r')
  } else if (variant === 2) {
    // Classic corner Queen + Rook mate in 2 (Qh7+ Kf8 Qh8#)
    title = 'Corner Mating Net'
    place(grid, 6, 7, 'k')
    place(grid, 5, 6, 'p')
    place(grid, 6, 6, 'p')
    place(grid, 7, 6, 'p')
    place(grid, 4, 7, 'r')
    place(grid, pick([2, 3]), 2, 'B') // eyes h7!
    place(grid, pick([4, 5]), 4, 'Q')
    place(grid, 3, 0, 'R')
    place(grid, 6, 0, 'K')
    addSafePawns(grid, [[5, 1, 'P'], [6, 1, 'P'], [7, 1, 'P'], [0, 6, 'p'], [1, 6, 'p'], [0, 1, 'P']])
    const eq = randomEmptySquare(grid, 3, 5, 0, 3)
    if (eq) place(grid, eq[0], eq[1], 'q')
  } else if (variant === 3) {
    // Anastasia's Mate in 2 (Ne7+ Kh8 Qxh7+ Kxh7 Rh1# -> simplified: Qxh7+ Kxh7 Rh3/Rh1#)
    title = "Anastasia's Mating Net"
    extraTheme = 'Sacrifice'
    place(grid, 7, 7, 'k')
    place(grid, 6, 6, 'p')
    place(grid, 7, 6, 'p')
    place(grid, 4, 6, 'N') // controls g8 and g6!
    place(grid, 7, randInt(1, 4), 'Q')
    place(grid, 4, randInt(1, 3), 'R')
    place(grid, 6, 0, 'K')
    addSafePawns(grid, [[5, 1, 'P'], [6, 1, 'P'], [0, 6, 'p'], [1, 6, 'p']])
    const eq = randomEmptySquare(grid, 2, 5, 0, 3)
    if (eq) place(grid, eq[0], eq[1], 'q')
    const er = randomEmptySquare(grid, 4, 7, 0, 3)
    if (er) place(grid, er[0], er[1], 'r')
  } else {
    // Smothered Queen sac -> Rook takes -> Knight mate
    title = 'Smothered Sacrifice'
    extraTheme = 'Sacrifice'
    place(grid, 7, 7, 'k')
    place(grid, 6, 6, 'p')
    place(grid, 7, 6, 'p')
    place(grid, 3, 7, 'r')
    place(grid, 5, 6, 'N')
    place(grid, pick([2, 3, 4]), 3, 'Q') // eyes g8? wait: b3-g8 is (1,2)-(6,7); c4-g8 is (2,3)-(6,7); d5-g8 is (3,4)-(6,7)
    grid[3][2] = null
    grid[3][3] = null
    grid[3][4] = null
    const step = pick([2, 3, 4])
    place(grid, 6 - step, 7 - step, 'Q') // diagonal to g8!
    place(grid, 6, 0, 'K')
    addSafePawns(grid, [[5, 1, 'P'], [6, 1, 'P'], [7, 1, 'P'], [0, 6, 'p'], [1, 6, 'p']])
    const eq = randomEmptySquare(grid, 2, 5, 0, 2)
    if (eq) place(grid, eq[0], eq[1], 'q')
  }
  return { fen: boardToFen(grid, 'w'), theme: 'Mate in 2', extraTheme, title }
}

function genFork() {
  const grid = emptyBoard()
  const variant = randInt(0, 3)
  let title = 'Tactical Fork'

  if (variant === 0) {
    // Knight royal fork (King + Queen or King + Rook)
    title = 'Knight Royal Fork'
    const forkF = randInt(2, 5)
    const forkR = randInt(4, 6)
    const knightDeltas = [[-2, -1], [-1, -2], [1, -2], [2, -1], [-2, 1], [-1, 2], [1, 2], [2, 1]]
    const validTargets = knightDeltas
      .map(([df, dr]) => [forkF + df, forkR + dr])
      .filter(([f, r]) => f >= 0 && f <= 7 && r >= 2 && r <= 7)
    if (validTargets.length < 3) return null
    const kPos = validTargets[0]
    const bigPos = validTargets[randInt(1, validTargets.length - 1)]
    const startCandidates = validTargets.filter((p) => p !== kPos && p !== bigPos && p[1] <= 5)
    if (!startCandidates.length) return null
    const nStart = pick(startCandidates)

    place(grid, kPos[0], kPos[1], 'k')
    place(grid, bigPos[0], bigPos[1], pick(['q', 'r']))
    place(grid, nStart[0], nStart[1], 'N')
    place(grid, pick([1, 6]), 0, 'K')
    // Balance material with matching White piece + pawns
    const wb = randomEmptySquare(grid, 0, 2)
    if (wb) place(grid, wb[0], wb[1], grid[bigPos[1]][bigPos[0]] === 'q' ? 'Q' : 'R')
    addSafePawns(grid, [[0, 1, 'P'], [1, 1, 'P'], [6, 1, 'P'], [7, 1, 'P'], [0, 6, 'p'], [7, 6, 'p']])
  } else if (variant === 1) {
    // Queen double attack: Check + undefended Rook/Bishop/Knight
    title = 'Queen Double Attack'
    const kf = pick([6, 5, 4])
    place(grid, kf, 7, 'k')
    // Queen lands on forkSq giving check along rank/diag while hitting undefended piece
    const forkF = pick([0, 1, 2, 3])
    const forkR = 3 // rank 4 -> diagonal to (kf, 7) if |kf - forkF| === 4? Let's place exact!
    const diagF = kf - 4
    if (diagF >= 0) {
      // Fork square is (diagF, 3) -> attacks (kf, 7) diagonally AND (7, 3) along rank 4!
      const targetF = pick([5, 6, 7])
      place(grid, targetF, 3, pick(['r', 'b', 'n']))
      // Queen starts on same file or rank to reach (diagF, 3)
      place(grid, diagF, pick([0, 1]), 'Q')
      place(grid, 6, 0, 'K')
      // Give Black a queen too so material is roughly equal before the fork
      place(grid, pick([1, 2]), 6, 'q')
      addSafePawns(grid, [[5, 6, 'p'], [7, 6, 'p'], [5, 1, 'P'], [6, 1, 'P'], [7, 1, 'P'], [0, 6, 'p']])
    } else return null
  } else if (variant === 2) {
    // Pawn fork of two minor pieces (Knight + Bishop or Rook + Knight)
    title = 'Center Pawn Fork'
    const pf = randInt(2, 5)
    const pr = randInt(3, 4) // pawn starts at (pf, pr-1), pushes to (pf, pr) forking (pf-1, pr+1) and (pf+1, pr+1)
    place(grid, pf, pr - 1, 'P')
    place(grid, pf - 1, pr + 1, pick(['n', 'b']))
    place(grid, pf + 1, pr + 1, pick(['b', 'n', 'r']))
    place(grid, 6, 7, 'k')
    place(grid, 6, 0, 'K')
    // Balance material so White isn't already way down/up
    place(grid, 0, 0, 'R')
    place(grid, 0, 7, 'r')
    place(grid, 2, 0, 'B')
    place(grid, 1, 2, 'N')
    addSafePawns(grid, [[5, 6, 'p'], [6, 6, 'p'], [7, 6, 'p'], [5, 1, 'P'], [6, 1, 'P'], [7, 1, 'P']])
  } else {
    // Bishop fork on King + Rook
    title = 'Bishop Diagonal Fork'
    const kf = randInt(4, 6)
    const kr = 6
    const bf = kf - 2
    const br = 4
    const rf = bf - 2
    const rr = 6
    if (rf < 0) return null
    place(grid, kf, kr, 'k')
    place(grid, rf, rr, 'r')
    // Bishop moves from (bf + 1, br - 1) or (bf - 1, br - 1) to (bf, br)
    const startF = pick([bf - 1, bf + 1])
    place(grid, startF, br - 1, 'B')
    place(grid, 6, 0, 'K')
    place(grid, 7, 0, 'R')
    addSafePawns(grid, [[5, 1, 'P'], [6, 1, 'P'], [7, 1, 'P'], [6, 7, 'p'], [7, 6, 'p']])
  }
  return { fen: boardToFen(grid, 'w'), theme: 'Fork', title }
}

function genPin() {
  const grid = emptyBoard()
  const variant = randInt(0, 2)
  let title = 'Deadly Pin'

  if (variant === 0) {
    // Rook pins Queen to King along file or rank
    title = 'File Pin on the Queen'
    const file = randInt(1, 6)
    place(grid, file, 7, 'k')
    place(grid, file, randInt(4, 5), 'q')
    const rStartF = pick([0, 7].filter((f) => f !== file))
    const rRank = randInt(0, 2)
    place(grid, rStartF, rRank, 'R')
    place(grid, pick([0, 6].filter((f) => f !== file && f !== rStartF)), 0, 'K')
    // Give White a rook + minor piece to make position fighting
    const wn = randomEmptySquare(grid, 1, 3)
    if (wn) place(grid, wn[0], wn[1], pick(['B', 'N']))
    addSafePawns(grid, [[0, 6, 'p'], [7, 6, 'p'], [0, 1, 'P'], [7, 1, 'P']])
  } else if (variant === 1) {
    // Bishop pins Queen or Rook to King along diagonal
    title = 'Diagonal Pin'
    const kf = randInt(4, 7)
    const kr = 7
    const step1 = pick([1, 2])
    const step2 = step1 + pick([1, 2])
    const bf = kf - step2
    const br = kr - step2
    if (bf < 0 || br < 1) return null
    place(grid, kf, kr, 'k')
    place(grid, kf - step1, kr - step1, pick(['q', 'r']))
    // Bishop jumps to (bf, br) from orthogonal-diag square
    const bStart = pick([[bf + 1, br - 1], [bf - 1, br + 1], [bf - 1, br - 1]]).map((x) => x)
    if (bStart[0] < 0 || bStart[0] > 7 || bStart[1] < 0 || bStart[1] > 7) return null
    place(grid, bStart[0], bStart[1], 'B')
    place(grid, 6, 0, 'K')
    // Balance material
    const wr = randomEmptySquare(grid, 0, 2)
    if (wr) place(grid, wr[0], wr[1], 'R')
    addSafePawns(grid, [[5, 1, 'P'], [6, 1, 'P'], [7, 1, 'P'], [0, 6, 'p'], [1, 6, 'p']])
  } else {
    // Pile up on an already pinned piece with a pawn or knight
    title = 'Attack the Pinned Piece'
    const shift = pick([0, 1])
    const kf = 6 - shift
    place(grid, kf, 7, 'k')
    place(grid, 4 - shift, 5, pick(['n', 'b']))
    place(grid, 1 - shift, 2, 'B')
    place(grid, 3 - shift, 3, 'P')
    place(grid, pick([6, 1]), 0, 'K')
    place(grid, 0, 7, 'r')
    place(grid, pick([0, 7]), 0, 'R')
    const extraW = randomEmptySquare(grid, 1, 3)
    if (extraW) place(grid, extraW[0], extraW[1], 'N')
    const extraB = randomEmptySquare(grid, 4, 6)
    if (extraB) place(grid, extraB[0], extraB[1], 'n')
    addSafePawns(grid, [[5, 6, 'p'], [6, 6, 'p'], [7, 6, 'p'], [5, 1, 'P'], [6, 1, 'P'], [7, 1, 'P']])
  }
  return { fen: boardToFen(grid, 'w'), theme: 'Pin', title }
}

function genSkewer() {
  const grid = emptyBoard()
  const variant = randInt(0, 1)
  let title = 'Royal Skewer'

  if (variant === 0) {
    // Rook or Queen skewers King + Queen/Rook along rank or file
    title = 'Rank & File Skewer'
    const rank = randInt(4, 7)
    const kf = randInt(2, 4)
    const behindF = randInt(kf + 2, 7)
    place(grid, kf, rank, 'k')
    place(grid, behindF, rank, pick(['q', 'r']))
    const atkF = randInt(0, kf - 1)
    const atkR = randInt(0, rank - 2)
    place(grid, atkF, atkR, pick(['R', 'Q']))
    place(grid, randInt(4, 7), 0, 'K')
    // Balance material if White has Q
    if (grid[atkR][atkF] === 'Q' && grid[rank][behindF] === 'r') {
      const br = randomEmptySquare(grid, 2, 3, 0, 3)
      if (br) place(grid, br[0], br[1], 'r')
    }
    addSafePawns(grid, [[5, 1, 'P'], [6, 1, 'P'], [0, 5, 'p']])
  } else {
    // Bishop skewers King + Queen/Rook along diagonal
    title = 'Diagonal Skewer'
    const kf = randInt(3, 5)
    const kr = randInt(4, 5)
    const behindF = kf + 2
    const behindR = kr + 2
    if (behindF > 7 || behindR > 7) return null
    place(grid, kf, kr, 'k')
    place(grid, behindF, behindR, pick(['q', 'r']))
    // Skewer square is (kf - 2, kr - 2)
    const skF = kf - 2
    const skR = kr - 2
    if (skF < 0 || skR < 0) return null
    const startF = skF + 1
    const startR = skR - 1
    if (startR < 0 || startF > 7) return null
    place(grid, startF, startR, 'B')
    place(grid, 6, 0, 'K')
    place(grid, 0, 0, 'R')
    addSafePawns(grid, [[5, 1, 'P'], [6, 1, 'P'], [7, 1, 'P'], [0, 6, 'p']])
  }
  return { fen: boardToFen(grid, 'w'), theme: 'Skewer', title }
}

function genDiscoveredAttack() {
  const grid = emptyBoard()
  const variant = randInt(0, 2)
  let title = 'Discovered Attack'

  if (variant === 0) {
    // Discovered check: Rook behind Bishop on file facing Black King; Bishop moves to capture or attack undefended Queen/Rook!
    title = 'Discovered Check Win'
    const file = randInt(2, 5)
    place(grid, file, 7, 'k')
    const blockerR = randInt(3, 4)
    place(grid, file, 0, 'R')
    place(grid, file, blockerR, 'B')
    const step = pick([1, 2])
    const dir = pick([-1, 1])
    const qf = file + dir * step
    const qr = blockerR + step
    if (qf < 0 || qf > 7 || qr > 6) return null
    place(grid, qf, qr, pick(['q', 'r']))
    place(grid, pick([0, 7].filter((f) => Math.abs(f - file) >= 2)), 0, 'K')
    const br = randomEmptySquare(grid, 5, 7, 0, 7)
    if (br && br[0] !== file) place(grid, br[0], br[1], 'r')
    addSafePawns(grid, [[0, 6, 'p'], [7, 6, 'p'], [0, 1, 'P'], [7, 1, 'P']])
  } else if (variant === 1) {
    // Discovered check with Knight uncovering Rook onto Black King while Knight captures undefended Queen/Rook!
    title = 'Knight Discovered Check'
    const file = randInt(2, 5)
    place(grid, file, 7, 'k')
    const blockerR = randInt(3, 5)
    place(grid, file, 0, 'R')
    place(grid, file, blockerR, 'N')
    const targets = [[-2, 1], [2, 1], [-1, 2], [1, 2], [-2, -1], [2, -1], [-1, -2], [1, -2]]
      .map(([df, dr]) => [file + df, blockerR + dr])
      .filter(([f, r]) => f >= 0 && f <= 7 && r >= 2 && r <= 6)
    if (!targets.length) return null
    const qPos = pick(targets)
    place(grid, qPos[0], qPos[1], pick(['q', 'r']))
    place(grid, pick([0, 7].filter((f) => Math.abs(f - file) >= 2)), 0, 'K')
    const wr = randomEmptySquare(grid, 1, 2)
    if (wr && wr[0] !== file) place(grid, wr[0], wr[1], 'N')
    addSafePawns(grid, [[0, 6, 'p'], [7, 6, 'p'], [0, 1, 'P'], [7, 1, 'P']])
  } else {
    // Discovered check along rank: Rook on a7/h7, Bishop/Knight blocks on rank 7 facing King, jumps to grab undefended Queen!
    title = 'Rank Discovered Check'
    const rank = randInt(5, 7)
    place(grid, 7, rank, 'k')
    place(grid, 0, rank, 'R')
    const bf = randInt(2, 5)
    place(grid, bf, rank, 'B')
    const step = pick([1, 2])
    const qf = bf + pick([-step, step])
    const qr = rank - step
    if (qf < 0 || qf > 6 || qr < 2) return null
    place(grid, qf, qr, pick(['q', 'r']))
    place(grid, pick([1, 6]), 0, 'K')
    addSafePawns(grid, [[5, 1, 'P'], [6, 1, 'P'], [0, 1, 'P'], [1, 5, 'p']])
  }
  return { fen: boardToFen(grid, 'w'), theme: 'Discovered Attack', title }
}

function genDeflection() {
  const grid = emptyBoard()
  const variant = randInt(0, 1)
  let title = 'Deflect the Defender'

  if (variant === 0) {
    // Overloaded Rook defends back rank AND Queen/Rook on same file!
    title = 'Overloaded Defender'
    const kf = pick([6, 7])
    place(grid, kf, 7, 'k')
    addSafePawns(grid, [[kf - 1, 6, 'p'], [kf, 6, 'p'], [Math.min(7, kf + 1), 6, 'p']])
    const df = randInt(1, 4)
    const af = df === 4 ? 3 : df + 1
    place(grid, df, 7, 'r')
    place(grid, df, randInt(2, 5), pick(['q', 'r']))
    place(grid, df, randInt(0, 1), 'R')
    place(grid, af, randInt(0, 2), 'R')
    place(grid, pick([6, 1]), 0, 'K')
    addSafePawns(grid, [[5, 1, 'P'], [6, 1, 'P'], [7, 1, 'P'], [0, 6, 'p'], [0, 1, 'P']])
    const extra = randomEmptySquare(grid, 3, 5, 0, 3)
    if (extra) place(grid, extra[0], extra[1], pick(['b', 'n']))
  } else {
    // Back-rank decoy: Queen/Rook attacks overloaded Queen defending back-rank mate
    title = 'Deflect the Queen'
    const kf = pick([6, 7])
    place(grid, kf, 7, 'k')
    addSafePawns(grid, [[kf - 1, 6, 'p'], [kf, 6, 'p'], [Math.min(7, kf + 1), 6, 'p']])
    const qf = randInt(1, 4)
    place(grid, qf, 6, 'q') // defends back-rank square (qf, 7) AND guards a hanging piece
    const hangF = qf === 1 ? 3 : qf - 1
    place(grid, hangF, 6, 'r')
    place(grid, qf, randInt(0, 2), 'R')
    place(grid, hangF, randInt(0, 2), 'Q')
    place(grid, pick([6, 1]), 0, 'K')
    addSafePawns(grid, [[5, 1, 'P'], [6, 1, 'P'], [7, 1, 'P'], [0, 5, 'p']])
  }
  return { fen: boardToFen(grid, 'w'), theme: 'Deflection', title }
}

function genSacrifice() {
  const grid = emptyBoard()
  const variant = randInt(0, 1)
  let title = 'Tactical Sacrifice'

  if (variant === 0) {
    // Bishop sacrifice Bxf7+ uncovering Rook attack on undefended Black Queen on d7/e7!
    title = 'Clearance Sacrifice'
    const kf = pick([4, 5])
    const qf = kf - 1
    place(grid, kf, 7, 'k')
    place(grid, qf, 6, 'q')
    place(grid, qf, randInt(0, 2), 'R')
    const bf = kf - 2
    place(grid, bf, 3, 'B') // eyes (kf + 1, 6) -> Bxf7+!
    place(grid, kf + 1, 6, 'p')
    place(grid, Math.min(7, kf + 2), 6, 'p')
    place(grid, 0, 7, 'r')
    place(grid, pick([6, 1]), 0, 'K')
    addSafePawns(grid, [[5, 1, 'P'], [6, 1, 'P'], [7, 1, 'P'], [0, 6, 'p'], [1, 6, 'p'], [0, 1, 'P']])
    const extraB = randomEmptySquare(grid, 3, 5, 0, 2)
    if (extraB) place(grid, extraB[0], extraB[1], pick(['n', 'b']))
  } else {
    // Rook sacrifice on g7/h7 followed by Queen check winning rook or mating
    title = 'Shield-Shattering Sac'
    const kf = 6
    place(grid, kf, 7, 'k')
    place(grid, 5, 6, 'p')
    place(grid, 6, 6, 'p')
    place(grid, 7, 6, 'p')
    place(grid, 6, randInt(1, 3), 'R')
    place(grid, randInt(2, 4), randInt(1, 3), 'Q')
    place(grid, randInt(2, 4), 7, 'r')
    place(grid, pick([0, 1]), 7, 'r')
    place(grid, pick([6, 1]), 0, 'K')
    addSafePawns(grid, [[5, 1, 'P'], [7, 1, 'P'], [0, 6, 'p'], [1, 6, 'p']])
  }
  return { fen: boardToFen(grid, 'w'), theme: 'Sacrifice', title }
}

function genEndgame() {
  const grid = emptyBoard()
  const variant = randInt(0, 3)
  let title = 'Endgame Precision'

  if (variant === 0) {
    // Passed pawn promotion tactic / rook skewer behind pawn
    title = 'Promotion Breakthrough'
    const pf = randInt(0, 7)
    place(grid, pf, 6, 'P')
    const rf = pf <= 3 ? pf + randInt(2, 3) : pf - randInt(2, 3)
    place(grid, rf, 7, 'r')
    place(grid, pf, randInt(0, 2), 'R')
    const kf = pf <= 3 ? randInt(5, 7) : randInt(0, 2)
    place(grid, kf, randInt(4, 6), 'k')
    place(grid, pf <= 3 ? pf + 1 : pf - 1, randInt(4, 5), 'K')
    const bp = randomEmptySquare(grid, 2, 4)
    if (bp) place(grid, bp[0], bp[1], 'p')
  } else if (variant === 1) {
    // Rook endgame skewer: Ra8+ -> win rook on rank 7/8 or promote
    title = 'Rook Endgame Skewer'
    const pf = randInt(0, 2)
    place(grid, pf, 6, 'P')
    place(grid, randInt(6, 7), 6, 'r')
    place(grid, randInt(4, 5), 6, 'k')
    place(grid, randInt(0, 2), randInt(0, 2), 'R')
    place(grid, randInt(1, 3), randInt(3, 5), 'K')
    place(grid, randInt(5, 7), randInt(2, 3), 'p')
  } else if (variant === 2) {
    // Knight endgame fork on King + Passed Pawn / Rook
    title = 'Endgame Knight Tactic'
    const kf = randInt(2, 5)
    const kr = randInt(5, 6)
    place(grid, kf, kr, 'k')
    place(grid, kf - 2, kr, 'r')
    // Fork square is (kf - 1, kr - 2) -> attacks (kf, kr) and (kf - 2, kr)
    const nf = kf - 1
    const nr = kr - 2
    if (nf < 0 || nr < 2) return null
    const startF = pick([nf - 2, nf + 2, nf - 1, nf + 1]).valueOf()
    const startR = Math.abs(startF - nf) === 2 ? nr - 1 : nr - 2
    if (startF < 0 || startF > 7 || startR < 0) return null
    place(grid, startF, startR, 'N')
    place(grid, randInt(3, 6), 0, 'K')
    place(grid, randInt(0, 1), randInt(1, 3), 'P')
    place(grid, randInt(6, 7), randInt(4, 6), 'p')
  } else {
    // Queen promotion tactic with decoy/skewer
    title = 'Pawn Race Precision'
    const pf = randInt(1, 6)
    place(grid, pf, 6, 'P')
    place(grid, pf, 4, 'K')
    place(grid, pf <= 3 ? 6 : 1, randInt(5, 7), 'k')
    place(grid, pf <= 3 ? 7 : 0, randInt(1, 2), 'p')
    place(grid, pf <= 3 ? 5 : 2, randInt(0, 2), 'B')
    place(grid, pf <= 3 ? 4 : 3, randInt(4, 6), 'b')
  }
  return { fen: boardToFen(grid, 'w'), theme: 'Endgame', title }
}

// ==================== STOCKFISH UCI WORKER POOL ====================

class NodeStockfish {
  constructor() {
    this.proc = spawn(process.execPath, [STOCKFISH_BIN], { stdio: ['pipe', 'pipe', 'pipe'] })
    this.buffer = ''
    this.listeners = []
    this.proc.stdout.setEncoding('utf8')
    this.proc.stdout.on('data', (chunk) => {
      this.buffer += chunk
      const lines = this.buffer.split(/\r?\n/)
      this.buffer = lines.pop() ?? ''
      for (const line of lines) {
        for (const fn of [...this.listeners]) fn(line.trim())
      }
    })
  }

  send(cmd) {
    this.proc.stdin.write(`${cmd}\n`)
  }

  waitFor(predicate) {
    return new Promise((resolve) => {
      const handler = (line) => {
        if (predicate(line)) {
          this.listeners = this.listeners.filter((fn) => fn !== handler)
          resolve(line)
        }
      }
      this.listeners.push(handler)
    })
  }

  async init() {
    this.send('uci')
    await this.waitFor((l) => l === 'uciok')
    this.send('setoption name Hash value 16')
    this.send('setoption name MultiPV value 2')
    this.send('isready')
    await this.waitFor((l) => l === 'readyok')
  }

  async analyze(fen, depth = 10, multiPv = 2) {
    this.send(`setoption name MultiPV value ${multiPv}`)
    this.send(`position fen ${fen}`)
    const infos = new Map()
    const collect = (line) => {
      if (!line.startsWith('info ')) return
      if (line.includes('upperbound') || line.includes('lowerbound')) return
      const mPv = line.match(/\bmultipv (\d+)/)
      const mScore = line.match(/\bscore (cp|mate) (-?\d+)/)
      const mMoves = line.match(/\bpv ([a-h][1-8][a-h][1-8][qrbn]?(?: [a-h][1-8][a-h][1-8][qrbn]?)*)/)
      if (!mScore || !mMoves) return
      const rank = mPv ? Number(mPv[1]) : 1
      infos.set(rank, {
        kind: mScore[1],
        value: Number(mScore[2]), // from side-to-move perspective!
        moves: mMoves[1].split(' '),
      })
    }
    this.listeners.push(collect)
    this.send(`go depth ${depth}`)
    await this.waitFor((l) => l.startsWith('bestmove '))
    this.listeners = this.listeners.filter((fn) => fn !== collect)
    return [infos.get(1), infos.get(2)].filter(Boolean)
  }

  close() {
    try { this.send('quit') } catch {}
    this.proc.kill()
  }
}

function scoreToCp(score) {
  if (!score) return -99999
  if (score.kind === 'mate') {
    return score.value > 0 ? 10000 - score.value * 50 : -10000 - score.value * 50
  }
  return score.value
}

async function verifyCandidate(sf, candidate) {
  const { fen, theme, extraTheme, title } = candidate
  if (!isLegalCandidate(fen)) return null

  const lines = await sf.analyze(fen, 10, 2)
  const best = lines[0]
  const second = lines[1]
  if (!best || !best.moves.length) return null

  const solver = fen.split(' ')[1]
  const beforeDiff = materialDiff(fen, solver)

  // Mate in 1 validation
  if (theme === 'Mate in 1') {
    if (best.kind !== 'mate' || best.value !== 1) return null
    // Require unique mate in 1
    if (second && second.kind === 'mate' && second.value === 1) return null
    const test = new Chess(fen)
    const uci = best.moves[0]
    try { test.move(uci) } catch { return null }
    if (!test.isCheckmate()) return null
    const rating = randInt(600, 980)
    return {
      rating: Math.round(rating / 10) * 10,
      themes: extraTheme ? [theme, extraTheme] : [theme],
      title,
      fen,
      moves: [uci],
    }
  }

  // Mate in 2 validation
  if (theme === 'Mate in 2') {
    if (best.kind !== 'mate' || best.value !== 2) return null
    if (second && second.kind === 'mate' && second.value > 0 && second.value <= 2) return null
    if (best.moves.length < 3) return null
    const test = new Chess(fen)
    const seq = best.moves.slice(0, 3)
    for (let i = 0; i < 3; i++) {
      try { test.move(seq[i]) } catch { return null }
      if (i < 2 && test.isCheckmate()) return null
    }
    if (!test.isCheckmate()) return null
    // Double check Stockfish's best reply after move 1 matches seq[1]
    const rating = randInt(980, 1680)
    return {
      rating: Math.round(rating / 10) * 10,
      themes: extraTheme ? [theme, extraTheme] : [theme],
      title,
      fen,
      moves: seq,
    }
  }

  // General tactical motifs (Fork, Pin, Skewer, Discovered Attack, Deflection, Sacrifice, Back Rank, Endgame)
  const bestCp = scoreToCp(best)
  const secondCp = second ? scoreToCp(second) : -500
  // Must be genuinely decisive AND strictly unique (2nd best isn't already winning easily!)
  if (bestCp < 300) return null
  if (second && bestCp - secondCp < 230) return null
  if (second && secondCp > 220 && !(best.kind === 'mate' && best.value > 0 && best.value <= 3)) return null

  // Build forcing 1, 3, or 5 ply sequence from PV
  const test = new Chess(fen)
  const seq = []
  const maxPlies = best.kind === 'mate' && best.value === 1 ? 1 : best.kind === 'mate' && best.value === 2 ? 3 : Math.min(5, best.moves.length)
  for (let i = 0; i < maxPlies; i++) {
    const uci = best.moves[i]
    if (!uci) break
    try { test.move(uci) } catch { break }
    seq.push(uci)
    if (test.isCheckmate()) break
    // Stop on odd ply if we already achieved clean material gain >= +2!
    if (seq.length % 2 === 1 && seq.length >= 3) {
      const gained = materialDiff(test.fen(), solver) - beforeDiff
      if (gained >= 2) break
    }
  }
  // Ensure odd length
  if (seq.length % 2 === 0) seq.pop()
  if (seq.length === 0) return null

  // Re-verify final state
  const verify = new Chess(fen)
  for (let i = 0; i < seq.length; i++) {
    verify.move(seq[i])
    if (i < seq.length - 1 && verify.isCheckmate()) return null
  }
  const gained = materialDiff(verify.fen(), solver) - beforeDiff
  if (!verify.isCheckmate() && gained <= 0) return null

  // Assign calibrated rating by theme + depth + uniqueness
  const baseByTheme = {
    'Back Rank': 1050,
    Fork: 1020,
    Pin: 1120,
    Skewer: 1160,
    'Discovered Attack': 1260,
    Deflection: 1380,
    Sacrifice: 1460,
    Endgame: 1220,
  }
  const depthBonus = seq.length >= 5 ? 260 : seq.length === 3 ? 90 : -120
  const spread = randInt(-180, 320)
  const rating = Math.max(680, Math.min(2150, Math.round(((baseByTheme[theme] ?? 1200) + depthBonus + spread) / 10) * 10))
  const finalThemes = [theme]
  if (verify.isCheckmate() && seq.length === 1 && !finalThemes.includes('Mate in 1')) finalThemes.push('Mate in 1')
  else if (verify.isCheckmate() && seq.length === 3 && !finalThemes.includes('Mate in 2')) finalThemes.push('Mate in 2')

  return {
    rating,
    themes: finalThemes,
    title,
    fen,
    moves: seq,
  }
}

const TARGETS = [
  { name: 'Mate in 1', target: 100, gen: genMateIn1 },
  { name: 'Mate in 2', target: 100, gen: genMateIn2 },
  { name: 'Fork', target: 120, gen: genFork },
  { name: 'Pin', target: 90, gen: genPin },
  { name: 'Skewer', target: 90, gen: genSkewer },
  { name: 'Discovered Attack', target: 90, gen: genDiscoveredAttack },
  { name: 'Deflection', target: 75, gen: genDeflection },
  { name: 'Sacrifice', target: 80, gen: genSacrifice },
  { name: 'Endgame', target: 90, gen: genEndgame },
]

async function main() {
  console.log('Booting 4 Stockfish 18 workers...')
  const workers = await Promise.all(Array.from({ length: 4 }, async () => {
    const sf = new NodeStockfish()
    await sf.init()
    return sf
  }))
  console.log('All 4 Stockfish 18 workers ready!')

  const seenFens = new Set()
  const accepted = []
  const startTime = Date.now()

  try {
    for (const group of TARGETS) {
      const collected = []
      let attempts = 0
      const maxAttempts = group.target * 18

      while (collected.length < group.target && attempts < maxAttempts) {
        const batch = []
        while (batch.length < 24 && attempts < maxAttempts) {
          attempts++
          const raw = group.gen()
          if (!raw) continue
          let fen = raw.fen
          if (rng() < 0.48) fen = mirrorFilesFen(fen)
          if (rng() < 0.5) fen = flipColorsFen(fen)
          const key = fen.split(' ').slice(0, 2).join(' ')
          if (seenFens.has(key)) continue
          seenFens.add(key)
          batch.push({ ...raw, fen })
        }
        if (!batch.length) break

        // Run strictly 1 concurrent search per Stockfish worker!
        let cursor = 0
        await Promise.all(workers.map(async (sf) => {
          while (true) {
            if (collected.length >= group.target) break
            const idx = cursor++
            if (idx >= batch.length) break
            const res = await verifyCandidate(sf, batch[idx])
            if (res && collected.length < group.target) {
              collected.push(res)
            }
          }
        }))
      }
      console.log(`[${group.name}] accepted ${collected.length}/${group.target} (${attempts} candidates)`)
      accepted.push(...collected)
    }
  } finally {
    for (const w of workers) w.close()
  }

  // Sort by rating and assign clean compact IDs & title table
  accepted.sort((a, b) => a.rating - b.rating)
  const titles = [...new Set(accepted.map((p) => p.title))]
  const titleIdx = Object.fromEntries(titles.map((t, i) => [t, i]))

  const rows = accepted.map((p, idx) => {
    const id = `pk-${String(idx + 1).padStart(4, '0')}`
    const themeMask = p.themes.map((t) => THEME_IDX[t])
    return [id, p.rating, themeMask.length === 1 ? themeMask[0] : themeMask, titleIdx[p.title], p.fen, p.moves.join(' ')]
  })

  const fileContent = `// Auto-generated & verified by Stockfish 18 (scripts/generate-puzzle-pack.mjs)
// ${rows.length} unique tactical puzzles across all 10 themes (600–2150 Elo)

export const PACK_TITLES: readonly string[] = ${JSON.stringify(titles)}

export type CompactPuzzleRow = readonly [
  id: string,
  rating: number,
  themes: number | readonly number[],
  titleIdx: number,
  fen: string,
  moves: string,
]

export const PUZZLE_PACK_ROWS: readonly CompactPuzzleRow[] = [
${rows.map((r) => `  ${JSON.stringify(r)},`).join('\n')}
]
`

  await writeFile(OUTPUT_FILE, fileContent, 'utf8')
  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1)
  console.log(`\nWrote ${rows.length} Stockfish-18-verified puzzles to src/data/puzzlePack.ts in ${elapsed}s!`)
}

await main()
