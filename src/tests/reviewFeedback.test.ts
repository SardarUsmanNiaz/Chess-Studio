import { describe, expect, it } from 'vitest'
import { formatChessSpeech } from '../lib/coachVoice'
import type { ReviewedPly } from '../lib/review'
import { reviewFeedback } from '../lib/reviewFeedback'
import {
  detectDiscoveredAttack, detectFork, detectHangingAfterMove, detectPassedPawn, detectPin,
  detectRookOnSeventh, detectSkewer, estimateGameRating, phaseGradeLabel,
} from '../lib/tacticalMotifs'

describe('tactical motif coach and game rating', () => {
  it('detects a knight fork on king and rook', () => {
    // White knight on b5 jumps to c7 forking king on e8 and rook on a8
    const fen = 'r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1'
    const fork = detectFork(fen, 'b5c7')
    expect(fork).toBeDefined()
    expect(fork?.square).toBe('c7')
    expect(fork?.targets.map((t) => t.piece).sort()).toEqual(['k', 'r'])
  })

  it('detects a bishop pinning a knight to the king', () => {
    const fen = '4k3/8/2n5/8/8/5B2/8/4K3 w - - 0 1'
    const pin = detectPin(fen, 'f3b7')
    // Let's test a direct pin along a4-e8 diagonal: Ba4 pins Nc6 to Ke8
    const pin2 = detectPin('4k3/8/2n5/8/8/1B6/8/4K3 w - - 0 1', 'b3a4')
    expect(pin).toBeUndefined()
    expect(pin2).toEqual({ pinned: 'n', pinnedSquare: 'c6', behind: 'k' })
  })

  it('detects when a played move leaves a piece undefended', () => {
    // White moves knight from f3 to e5 where Black pawn on d6 can capture it (undefended)
    const fen = '4k3/8/3p4/8/8/5N2/8/4K3 w - - 0 1'
    const hung = detectHangingAfterMove(fen, 'f3e5')
    expect(hung).toEqual({ piece: 'n', square: 'e5' })
  })

  it('surfaces a Fork motif and concrete explanation in reviewFeedback', () => {
    const fen = 'r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1'
    const ply: ReviewedPly = {
      nodeId: 'root/e1d1',
      beforeFen: fen,
      afterFen: 'r3k3/8/8/1N6/8/8/8/3K4 b - - 1 1',
      color: 'w',
      played: 'Kd1',
      playedMove: 'e1d1',
      best: ['b5c7', 'e8d7', 'c7a8'],
      beforeScore: { kind: 'cp', value: 450 },
      afterScore: { kind: 'cp', value: 120 },
      bestScore: { kind: 'cp', value: 450 },
      playedScore: { kind: 'cp', value: 120 },
      alternatives: [],
      loss: 22,
      accuracy: 42,
      kind: 'Blunder',
      phase: 'Endgame',
      number: 25,
    }
    const feedback = reviewFeedback(ply)
    expect(feedback.motif).toBe('Fork')
    expect(feedback.explanation).toContain('Nc7+')
    expect(feedback.explanation.toLowerCase()).toContain('fork')
  })

  it('estimates sensible rounded game ratings and phase grades', () => {
    const cleanPlies: ReviewedPly[] = Array.from({ length: 10 }, (_, idx) => ({
      nodeId: `n${idx}`, beforeFen: '', afterFen: '', color: 'w', played: 'e4', playedMove: 'e2e4', best: ['e2e4'],
      beforeScore: { kind: 'cp', value: 0 }, afterScore: { kind: 'cp', value: 0 }, bestScore: { kind: 'cp', value: 0 }, playedScore: { kind: 'cp', value: 0 },
      alternatives: [], loss: 0, accuracy: 96, kind: 'Best', phase: 'Opening', number: idx + 1,
    }))
    const strong = estimateGameRating(94, cleanPlies, 'w')!
    const weak = estimateGameRating(52, [{ ...cleanPlies[0], kind: 'Blunder' }], 'w')!
    expect(strong % 50).toBe(0)
    expect(strong).toBeGreaterThan(2100)
    expect(weak).toBeLessThan(900)
    expect(phaseGradeLabel(92)?.label).toBe('Masterful')
    expect(phaseGradeLabel(60)?.label).toBe('Needs work')
  })

  it('detects skewers, discovered checks, rook on the 7th, and passed pawns', () => {
    // White bishop moves c3->a5 skewering Black king on d8 and rook on f8? Wait: a5-d8 diagonal is a5-b6-c7-d8, let's use rook skewer on rank 8:
    // White rook a1->a8 skewering Black king e8 and Black rook h8
    expect(detectSkewer('4k2r/8/8/8/8/8/8/R3K3 w - - 0 1', 'a1a8')).toEqual({
      front: 'k', frontSquare: 'e8', behind: 'r', behindSquare: 'h8',
    })
    // Discovered check: White rook on e1, White knight on e4 moves to f6 uncovering check on Black king e8
    expect(detectDiscoveredAttack('4k3/8/8/8/4N3/8/8/4R1K1 w - - 0 1', 'e4f6')).toMatchObject({
      slider: 'r', target: 'k', targetSquare: 'e8', isCheck: true,
    })
    // Rook invades 7th rank
    expect(detectRookOnSeventh('4k3/5ppp/8/8/8/8/8/3R2K1 w - - 0 1', 'd1d7')).toBe(true)
    // Passed pawn advances to e5
    expect(detectPassedPawn('4k3/8/8/8/4P3/8/8/4K3 w - - 0 1', 'e4e5')).toEqual({ square: 'e5' })
  })

  it('explains why a blunder fails using the opponent refutation reply', () => {
    // White plays Ke2 allowing Black knight fork Nd4+ on King e2 and Queen c2
    const beforeFen = '4k3/8/8/5n2/8/8/2Q5/4K3 w - - 0 1'
    const afterFen = '4k3/8/8/5n2/8/8/2Q1K3/8 b - - 1 1'
    const ply: ReviewedPly = {
      nodeId: 'root/e1e2',
      beforeFen,
      afterFen,
      color: 'w',
      played: 'Ke2',
      playedMove: 'e1e2',
      best: ['c2f5'],
      beforeScore: { kind: 'cp', value: 600 },
      afterScore: { kind: 'cp', value: 0 },
      bestScore: { kind: 'cp', value: 600 },
      playedScore: { kind: 'cp', value: 0 },
      alternatives: [],
      loss: 35,
      accuracy: 20,
      kind: 'Blunder',
      phase: 'Endgame',
      number: 30,
    }
    const feedback = reviewFeedback(ply, 'f5d4')
    expect(feedback.motif).toBe('Fork')
    expect(feedback.explanation).toContain('Nd4+')
    expect(feedback.explanation).toContain('Qxf5')
  })

  it('converts algebraic notation to natural spoken text for Coach Voice', () => {
    expect(formatChessSpeech('Allows Nf6+ and O-O-O# or e8=Q+')).toBe(
      'Allows Knight to f6 check and castles queenside checkmate or e8 promotes to Queen check',
    )
  })
})
