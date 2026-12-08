import { exportPgn, importPgn } from './pgn'
import type { Study } from './study'

export const SHARE_HASH_PREFIX = '#share='

type SharePayload = {
  v: 1
  pgn: string
  cursor?: string
}

function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text)
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

function fromBase64Url(encoded: string): string {
  const normalized = encoded.replace(/-/g, '+').replace(/_/g, '/')
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4)
  const binary = atob(padded)
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

export function encodeStudyShare(study: Study, cursor?: string): string {
  const payload: SharePayload = {
    v: 1,
    pgn: exportPgn(study),
    ...(cursor && cursor !== 'root' ? { cursor } : {}),
  }
  return `${SHARE_HASH_PREFIX}${toBase64Url(JSON.stringify(payload))}`
}

export function buildStudyShareUrl(study: Study, cursor?: string, baseHref?: string): string {
  const base = (baseHref ?? window.location.href).split('#')[0]
  return `${base}${encodeStudyShare(study, cursor)}`
}

export function decodeStudyShare(hashOrToken: string): { study: Study; cursor?: string } | undefined {
  const token = hashOrToken.startsWith(SHARE_HASH_PREFIX)
    ? hashOrToken.slice(SHARE_HASH_PREFIX.length)
    : hashOrToken
  if (!token || token.length > 32_000) return undefined
  try {
    const parsed = JSON.parse(fromBase64Url(token)) as Partial<SharePayload>
    if (parsed.v !== 1 || typeof parsed.pgn !== 'string' || !parsed.pgn.trim()) return undefined
    const [study] = importPgn(parsed.pgn)
    if (!study) return undefined
    const cursor = typeof parsed.cursor === 'string' && study.nodes[parsed.cursor] ? parsed.cursor : undefined
    return { study, cursor }
  } catch {
    return undefined
  }
}
