import { writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { Chess, validateFen } from 'chess.js'

const OUTPUT_FILE = fileURLToPath(new URL('../src/data/cc0PuzzlePack.ts', import.meta.url))

// Exact index order matching PUZZLE_THEMES in src/data/puzzles.ts
const PUZZLE_THEMES = [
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
  'Mate in 3',
  'Promotion',
]

const THEME_MAP = {
  mateIn1: 0,
  mateIn2: 1,
  backRankMate: 2,
  fork: 3,
  pin: 4,
  skewer: 5,
  discoveredAttack: 6,
  deflection: 7,
  attraction: 7,
  sacrifice: 8,
  endgame: 9,
  pawnEndgame: 9,
  rookEndgame: 9,
  queenEndgame: 9,
  bishopEndgame: 9,
  knightEndgame: 9,
  mateIn3: 10,
  promotion: 11,
  advancedPawn: 11,
}

const TARGET_TOTAL = 2500
const RATING_BUCKETS = [
  { lo: 500, hi: 899, target: 320 },
  { lo: 900, hi: 1199, target: 420 },
  { lo: 1200, hi: 1499, target: 460 },
  { lo: 1500, hi: 1799, target: 460 },
  { lo: 1800, hi: 2099, target: 440 },
  { lo: 2100, hi: 2550, target: 400 },
]

function normalizeOpening(tags) {
  if (!tags || !Array.isArray(tags) || !tags.length) return ''
  // Take primary opening family (e.g. "Sicilian_Defense" -> "Sicilian Defense")
  const first = String(tags[0]).replaceAll('_', ' ').trim()
  return first.length > 36 ? first.slice(0, 36) : first
}

function validateLichessPuzzle(row) {
  if (!row || typeof row.FEN !== 'string' || typeof row.Moves !== 'string') return null
  if (typeof row.Rating !== 'number' || row.Rating < 500 || row.Rating > 2550) return null
  if ((row.Popularity ?? 0) < 78 || (row.NbPlays ?? 0) < 120) return null

  const allMoves = row.Moves.trim().split(/\s+/)
  // Must have setupMove (index 0) + odd number of solution moves (1, 3, 5, 7)
  if (allMoves.length < 2 || allMoves.length > 8 || allMoves.length % 2 !== 0) return null
  if (!validateFen(row.FEN).ok) return null

  const rawThemes = Array.isArray(row.Themes) ? row.Themes : String(row.Themes ?? '').split(/\s+/)
  const mappedThemes = [...new Set(rawThemes.map((t) => THEME_MAP[t]).filter((idx) => idx !== undefined))]
  if (!mappedThemes.length) return null

  try {
    const chess = new Chess(row.FEN)
    // Apply setupMove (opponent's blunder)
    chess.move(allMoves[0])
    const startFen = chess.fen()
    if (chess.isGameOver()) return null
    const solution = allMoves.slice(1)
    for (let i = 0; i < solution.length; i++) {
      chess.move(solution[i])
      if (i < solution.length - 1 && chess.isCheckmate()) return null
    }
    // Enforce Mate in 1 / Mate in 2 consistency
    if (mappedThemes.includes(0) && (solution.length !== 1 || !chess.isCheckmate())) return null
    if (mappedThemes.includes(1) && (solution.length !== 3 || !chess.isCheckmate())) return null
    return {
      id: `lc-${row.PuzzleId}`,
      rating: Math.round(row.Rating / 5) * 5,
      themes: mappedThemes.slice(0, 3),
      opening: normalizeOpening(row.OpeningTags),
      preFen: row.FEN,
      setupMove: allMoves[0],
      fen: startFen,
      moves: solution,
    }
  } catch {
    return null
  }
}

async function fetchPage(offset, length = 100) {
  const url = `https://datasets-server.huggingface.co/rows?dataset=Lichess/chess-puzzles&config=default&split=train&offset=${offset}&length=${length}`
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(20000) })
      if (res.status === 429 || res.status >= 500) {
        await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)))
        continue
      }
      if (!res.ok) throw new Error(`HTTP ${res.status} at offset ${offset}`)
      const data = await res.json()
      return (data.rows ?? []).map((entry) => entry.row)
    } catch (err) {
      if (attempt === 3) {
        console.error(`Failed offset ${offset}:`, err.message)
        return []
      }
      await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)))
    }
  }
  return []
}

async function main() {
  const bucketCounts = RATING_BUCKETS.map(() => 0)
  const seen = new Set()
  const collected = []
  let offset = 0
  const maxOffset = 18000

  console.log(`Fetching ${TARGET_TOTAL} verified real CC0 Lichess puzzles from Hugging Face...`)
  while (collected.length < TARGET_TOTAL && offset < maxOffset) {
    // 3 gentle concurrent pages with brief pause to respect Hugging Face API
    const offsets = [offset, offset + 100, offset + 200]
    offset += 300
    const pages = await Promise.all(offsets.map((off) => fetchPage(off, 100)))
    for (const rows of pages) {
      for (const row of rows) {
        if (collected.length >= TARGET_TOTAL) break
        if (!row?.PuzzleId || seen.has(row.PuzzleId)) continue
        const bucketIdx = RATING_BUCKETS.findIndex((b) => row.Rating >= b.lo && row.Rating <= b.hi)
        if (bucketIdx < 0 || bucketCounts[bucketIdx] >= RATING_BUCKETS[bucketIdx].target) continue
        const parsed = validateLichessPuzzle(row)
        if (!parsed) continue
        seen.add(row.PuzzleId)
        bucketCounts[bucketIdx]++
        collected.push(parsed)
      }
    }
    if (offset % 1500 === 0) {
      console.log(`Scanned ${offset} rows -> collected ${collected.length}/${TARGET_TOTAL} [${bucketCounts.join(', ')}]`)
    }
    if (bucketCounts.every((c, i) => c >= RATING_BUCKETS[i].target)) break
    await new Promise((r) => setTimeout(r, 120))
  }

  // Sort by rating ascending
  collected.sort((a, b) => a.rating - b.rating)
  const openings = [...new Set(collected.map((p) => p.opening).filter(Boolean))].sort()
  const openingIdx = Object.fromEntries(openings.map((o, i) => [o, i]))

  // Compact format: [id, rating, themes, openingIdx(-1 if none), preFen, allMoves(setup + solution)]
  const rows = collected.map((p) => [
    p.id,
    p.rating,
    p.themes.length === 1 ? p.themes[0] : p.themes,
    p.opening ? openingIdx[p.opening] : -1,
    p.preFen,
    `${p.setupMove} ${p.moves.join(' ')}`,
  ])

  const themeCounts = PUZZLE_THEMES.map((name, idx) => `${name}: ${collected.filter((p) => p.themes.includes(idx)).length}`)
  console.log('\nTheme distribution:', themeCounts.join(' | '))
  console.log(`Unique openings tagged: ${openings.length}`)

  const content = `// Real human-game chess puzzles sourced from the Lichess Open Puzzle Database (CC0 1.0 Public Domain)
// Generated & verified with chess.js via scripts/fetch-cc0-puzzles.mjs (${rows.length} puzzles, 600-2500 Elo)

export const CC0_OPENINGS: readonly string[] = ${JSON.stringify(openings)}

export type Cc0PuzzleRow = readonly [
  id: string,
  rating: number,
  themes: number | readonly number[],
  openingIdx: number,
  preFen: string,
  moves: string,
]

export const CC0_PUZZLE_ROWS: readonly Cc0PuzzleRow[] = [
${rows.map((r) => `  ${JSON.stringify(r)},`).join('\n')}
]
`

  await writeFile(OUTPUT_FILE, content, 'utf8')
  console.log(`\nWrote ${rows.length} verified CC0 real-game puzzles to src/data/cc0PuzzlePack.ts!`)
}

main().catch((err) => {
  console.error('Fatal error:', err)
  process.exit(1)
})
