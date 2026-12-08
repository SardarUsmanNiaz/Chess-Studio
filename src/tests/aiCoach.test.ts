import { describe, expect, it } from 'vitest'
import { askAiCoach, defaultAiCoachConfig, extractCoachArrows } from '../lib/aiCoach'

describe('BYOK AI Coach & arrow parser', () => {
  it('extracts board arrows from bracket notation cleanly', () => {
    const arrows = extractCoachArrows('Consider rerouting the knight [g1->f3] and controlling [f3->e5], not [g1->f3] twice.')
    expect(arrows).toHaveLength(2)
    expect(arrows[0]).toMatchObject({ startSquare: 'g1', endSquare: 'f3' })
    expect(arrows[1]).toMatchObject({ startSquare: 'f3', endSquare: 'e5' })
  })

  it('answers locally in offline mode without requiring any API key', async () => {
    const reply = await askAiCoach(
      'Why is this move bad?',
      {
        fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
        turn: 'Black',
        playedSan: 'f6',
        bestSan: 'e5',
        evaluation: '+1.8',
        coachExplanation: 'Weakens the kingside diagonal.',
      },
      defaultAiCoachConfig,
    )
    expect(reply.text).toMatch(/Weakens the kingside diagonal/)
    expect(reply.text).toMatch(/e5/)
  })
})
