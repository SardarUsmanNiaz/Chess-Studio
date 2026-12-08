import { describe, expect, it } from 'vitest'
import { addMoves, createStudy } from '../lib/study'
import { buildStudyShareUrl, decodeStudyShare, encodeStudyShare, SHARE_HASH_PREFIX } from '../lib/studyShareLink'

describe('shareable study links', () => {
  it('round-trips a study with moves, comments, and cursor position', () => {
    const { study, cursor } = addMoves(createStudy(), 'root', ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'])
    study.nodes[cursor].comments.push('Ruy Lopez opening')
    const hash = encodeStudyShare(study, cursor)
    expect(hash.startsWith(SHARE_HASH_PREFIX)).toBe(true)

    const decoded = decodeStudyShare(hash)
    expect(decoded).toBeDefined()
    expect(decoded?.cursor).toBe(cursor)
    expect(decoded?.study.nodes[cursor].san).toBe('Bb5')
    expect(decoded?.study.nodes[cursor].comments).toContain('Ruy Lopez opening')
  })

  it('builds a clean full URL replacing any previous hash and rejects invalid payloads', () => {
    const { study, cursor } = addMoves(createStudy(), 'root', ['d4', 'd5'])
    const url = buildStudyShareUrl(study, cursor, 'https://chess.studio/#home')
    expect(url.startsWith('https://chess.studio/#share=')).toBe(true)
    expect(decodeStudyShare('#share=not-valid-base64!!!')).toBeUndefined()
    expect(decodeStudyShare('')).toBeUndefined()
  })
})
