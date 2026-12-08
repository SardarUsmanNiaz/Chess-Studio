import { readFile, writeFile } from 'node:fs/promises'
import { Chess } from 'chess.js'

const data = new URL('../src/data/openings/', import.meta.url)
const volumes = ['a', 'b', 'c', 'd', 'e']
let count = 0

for (const volume of volumes) {
  const rows = []
  const file = await readFile(new URL(`source/${volume}.tsv`, data), 'utf8')
  const [columns, ...lines] = file.trimEnd().split(/\r?\n/)
  if (columns !== 'eco\tname\tpgn') throw new Error(`Unexpected columns in ${volume}.tsv`)
  for (const line of lines) {
    const [eco, name, pgn] = line.split('\t')
    const chess = new Chess()
    try {
      chess.loadPgn(pgn)
    } catch (error) {
      throw new Error(`Invalid opening in ${volume}.tsv (${eco} ${name})`, { cause: error })
    }
    const epd = chess.fen().split(' ').slice(0, 4).join(' ')
    const moves = chess.history({ verbose: true }).map((move) => move.lan).join(' ')
    rows.push(JSON.stringify([eco, name, epd, moves]))
  }
  await writeFile(new URL(`catalog-${volume}.json`, data), `[\n${rows.join(',\n')}\n]\n`)
  count += rows.length
}

console.log(`Built opening catalog with ${count} entries.`)
