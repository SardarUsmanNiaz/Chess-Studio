import { copyFile, mkdir, stat } from 'node:fs/promises'

const stockfish = new URL('../node_modules/stockfish/', import.meta.url)
const target = new URL('../public/engine/', import.meta.url)
await mkdir(target, { recursive: true })

async function prepare(source, name) {
  const destination = new URL(name, target)
  const [original, existing] = await Promise.all([stat(source), stat(destination).catch(() => null)])
  if (existing?.size === original.size && existing.mtimeMs >= original.mtimeMs) return
  await copyFile(source, destination)
}

const variants = ['stockfish-18', 'stockfish-18-single', 'stockfish-18-lite', 'stockfish-18-lite-single']
await Promise.all([
  ...variants.flatMap((variant) => ['js', 'wasm'].map((ext) => {
    const name = `${variant}.${ext}`
    return prepare(new URL(`bin/${name}`, stockfish), name)
  })),
  prepare(new URL('Copying.txt', stockfish), 'COPYING.txt'),
])
