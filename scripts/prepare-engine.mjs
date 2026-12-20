import { copyFile, mkdir, rm, stat } from 'node:fs/promises'

const stockfish = new URL('../node_modules/stockfish/', import.meta.url)
const target = new URL('../public/engine/', import.meta.url)
await mkdir(target, { recursive: true })

// Static hosts (Cloudflare Workers/Pages 25 MB limit, Vercel/Netlify 100 MB limit) reject
// the two 108 MB Full NNUE files. Production builds (`--lite`) and CI environments bundle
// only Stockfish 18 Lite NNUE (~6.8 MB) unless STOCKFISH_FULL=1 is explicitly set.
const liteOnly = process.env.STOCKFISH_FULL !== '1' && (
  process.argv.includes('--lite')
  || Boolean(
    process.env.CI
    || process.env.WORKERS_CI
    || process.env.VERCEL
    || process.env.CF_PAGES
    || process.env.NETLIFY
    || process.env.STOCKFISH_LITE_ONLY === '1',
  )
)

async function prepare(source, name) {
  const destination = new URL(name, target)
  const [original, existing] = await Promise.all([stat(source), stat(destination).catch(() => null)])
  if (existing?.size === original.size && existing.mtimeMs >= original.mtimeMs) return
  await copyFile(source, destination)
}

const liteVariants = ['stockfish-18-lite', 'stockfish-18-lite-single']
const fullVariants = ['stockfish-18', 'stockfish-18-single']
const activeVariants = liteOnly ? liteVariants : [...fullVariants, ...liteVariants]

await Promise.all([
  ...activeVariants.flatMap((variant) => ['js', 'wasm'].map((ext) => {
    const name = `${variant}.${ext}`
    return prepare(new URL(`bin/${name}`, stockfish), name)
  })),
  ...(liteOnly
    ? fullVariants.flatMap((variant) => ['js', 'wasm'].map((ext) => rm(new URL(`${variant}.${ext}`, target), { force: true })))
    : []),
  prepare(new URL('Copying.txt', stockfish), 'COPYING.txt'),
])
