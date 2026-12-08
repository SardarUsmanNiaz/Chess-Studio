import { DEFAULT_POSITION } from 'chess.js'
import { describe, expect, it } from 'vitest'
import type { StudioBackup } from '../db/local'
import { parseBackup, serializeBackup } from '../lib/backup'
import { chess960Fen, openPosition } from '../lib/chess960'
import { createLibraryGame } from '../lib/library'
import { exportPgn, importPgn } from '../lib/pgn'
import { defaultPreferences } from '../lib/preferences'
import { addMoves, createStudy } from '../lib/study'

describe('Chess960', () => {
  it('enumerates all 960 mirrored legal starts with the classical position at 518', () => {
    const positions = Array.from({ length: 960 }, (_, index) => chess960Fen(index))
    expect(new Set(positions).size).toBe(960)
    expect(positions[518]).toBe(DEFAULT_POSITION)
    for (const position of positions) {
      const rows = position.split('/')
      const rank = rows[7].slice(0, 8)
      expect(rows[0]).toBe(rank.toLowerCase())
      expect((rank.indexOf('B') + rank.lastIndexOf('B')) % 2).toBe(1)
      expect(rank.indexOf('R')).toBeLessThan(rank.indexOf('K'))
      expect(rank.lastIndexOf('R')).toBeGreaterThan(rank.indexOf('K'))
    }
  })

  it('uses king-to-rook UCI when castling with either piece already on its destination', () => {
    const stillKing = openPosition('4k3/8/8/8/8/8/8/6KR w H - 0 1', true)
    expect(stillKing.move('g1h1')).toMatchObject({ lan: 'g1h1', san: 'O-O', to: 'g1' })
    expect(stillKing.fen()).toContain('/5RK1 b -')
    const stillRook = openPosition('4k3/8/8/8/8/8/8/3RK3 w D - 0 1', true)
    expect(stillRook.move('O-O-O')).toMatchObject({ lan: 'e1d1', san: 'O-O-O', to: 'c1' })
    expect(stillRook.fen()).toContain('/2KR4 b -')
    const attacked = openPosition('4kr2/8/8/8/8/8/8/4K2R w H - 0 1', true)
    expect(() => attacked.move('e1h1')).toThrow()
    const shieldedKing = openPosition('4k3/8/8/8/8/8/8/rR4K1 w B - 0 1', true)
    expect(() => shieldedKing.move('g1b1')).toThrow()
    expect(() => openPosition('4k3/8/8/8/8/8/8/4K2R w H - 0 1', true).move('e1g1')).toThrow()
  })

  it('preserves variant castling and comments after PGN export and import', () => {
    const start = createStudy('4k3/8/8/8/8/8/8/5KR1 w G - 0 1', { Variant: 'Chess960', White: 'You', Black: 'Pip' })
    const game = addMoves(start, 'root', ['f1g1'])
    const move = game.study.nodes[game.cursor]
    move.comments.push('A king and rook swap.')
    const saved = exportPgn(game.study)
    expect(saved).toContain('[Variant "Chess960"]')
    expect(saved).toContain('1. O-O {A king and rook swap.}')
    const restored = importPgn(saved)[0]
    expect(restored.nodes[game.cursor]).toEqual(move)
  })

  it('keeps explicit rook rights and variant rules in local backups', () => {
    const [study] = importPgn('[Variant "Fischerandom"]\n[FEN "4k3/8/8/8/8/8/8/5KR1 w G - 0 1"]\n\n1. O-O *')
    const game = createLibraryGame(study)
    const backup: StudioBackup = {
      format: 'chess-studio-backup', version: 1, exportedAt: 1, games: [game], reviews: [], puzzles: [],
      repertoire: [], preferences: defaultPreferences, analysis: [], jobs: [],
    }
    expect(parseBackup(serializeBackup(backup)).games[0]).toEqual(game)
    expect(openPosition(study.nodes.root.fen, true).fen()).toContain(' w G ')
    expect(createStudy(study.nodes.root.fen).nodes.root.chess960).toBe(true)
  })
})
