import { useMemo, useState } from 'react'
import { ArrowLeft, ArrowRight, CheckCircle2, Lightbulb, RotateCcw, Sparkles } from 'lucide-react'
import { OPENING_TRAPS, type OpeningTrapLesson } from '../data/lessons'
import type { DrillProgress } from '../db/local'
import { playChessSound } from '../lib/audio'
import { moveSound } from '../lib/preferences'
import { addMoves, createStudy, type MoveInput } from '../lib/study'
import { BotAvatar } from './BotAvatar'
import { StudyBoard } from './Board'
import { MiniBoard } from './MiniBoard'
import './openingTraps.css'

export function trapDrillId(lessonId: string) {
  return `trap:${lessonId}`
}

function buildLessonPosition(lesson: OpeningTrapLesson, completedSteps: number) {
  const moves: string[] = [...lesson.setupMoves]
  for (let idx = 0; idx < completedSteps; idx++) {
    const step = lesson.steps[idx]
    moves.push(step.move)
    if (step.reply) moves.push(step.reply)
  }
  return addMoves(createStudy(), 'root', moves)
}

export function OpeningTraps({
  drills,
  sound,
  onComplete,
}: {
  drills: readonly DrillProgress[]
  sound: boolean
  onComplete: (drillId: string, moves: number) => Promise<void>
}) {
  const [activeId, setActiveId] = useState<string>()
  const [stepIndex, setStepIndex] = useState(0)
  const [showHint, setShowHint] = useState(false)
  const [feedback, setFeedback] = useState<{ tone: 'info' | 'good' | 'try'; text: string }>()
  const [done, setDone] = useState(false)

  const completedIds = useMemo(
    () => new Set(drills.filter((d) => d.completed).map((d) => d.id)),
    [drills],
  )
  const masteredCount = OPENING_TRAPS.filter((t) => completedIds.has(trapDrillId(t.id))).length
  const lesson = OPENING_TRAPS.find((t) => t.id === activeId)

  const position = useMemo(
    () => (lesson ? buildLessonPosition(lesson, stepIndex) : undefined),
    [lesson, stepIndex],
  )
  const currentStep = lesson?.steps[stepIndex]

  const hintUci = useMemo(() => {
    if (!lesson || !position || !currentStep || !showHint) return undefined
    try {
      const next = addMoves(position.study, position.cursor, [currentStep.move])
      return next.cursor.slice(next.cursor.lastIndexOf('/') + 1)
    } catch {
      return undefined
    }
  }, [lesson, position, currentStep, showHint])

  function openLesson(item: OpeningTrapLesson) {
    setActiveId(item.id)
    setStepIndex(0)
    setShowHint(false)
    setDone(false)
    setFeedback({ tone: 'info', text: item.steps[0].prompt })
  }

  function handleMove(input: MoveInput) {
    if (!lesson || !position || !currentStep || done) return
    try {
      const played = addMoves(position.study, position.cursor, [input])
      const playedNode = played.study.nodes[played.cursor]
      if (!playedNode?.san) return

      const normalizedPlayed = playedNode.san.replace(/[+#]$/, '')
      const normalizedExpected = currentStep.move.replace(/[+#]$/, '')
      if (normalizedPlayed !== normalizedExpected) {
        playChessSound(sound, 'wrong')
        setFeedback({
          tone: 'try',
          text: `${playedNode.san} isn’t the key trap move here. ${currentStep.prompt}`,
        })
        return
      }

      moveSound(sound, { san: playedNode.san })
      setShowHint(false)
      const nextStepIdx = stepIndex + 1
      if (nextStepIdx >= lesson.steps.length) {
        setStepIndex(nextStepIdx)
        setDone(true)
        playChessSound(sound, 'brilliant')
        setFeedback({ tone: 'good', text: `${currentStep.explain} Trap mastered!` })
        void onComplete(trapDrillId(lesson.id), lesson.steps.length).catch(() => {})
      } else {
        setStepIndex(nextStepIdx)
        const nextPrompt = lesson.steps[nextStepIdx].prompt
        const combined = currentStep.replyExplain
          ? `${currentStep.explain} ${currentStep.replyExplain} ${nextPrompt}`
          : `${currentStep.explain} ${nextPrompt}`
        setFeedback({ tone: 'good', text: combined })
      }
    } catch {
      // Ignore illegal moves
    }
  }

  if (lesson && position) {
    const node = position.study.nodes[position.cursor]
    const lessonIdx = OPENING_TRAPS.findIndex((t) => t.id === lesson.id)
    const nextLesson = OPENING_TRAPS[lessonIdx + 1]
    return (
      <section className="traps-stage" aria-label={`Opening trap lesson: ${lesson.title}`}>
        <div className="traps-stage-head">
          <button type="button" className="button quiet" onClick={() => setActiveId(undefined)}>
            <ArrowLeft size={16} /> All traps
          </button>
          <div>
            <h2>{lesson.title}</h2>
            <small>ECO {lesson.eco} · {lesson.side === 'w' ? 'Play as White' : 'Play as Black'} · {lesson.level}</small>
          </div>
          <span className="traps-step-pill">
            {done ? 'Completed' : `Step ${stepIndex + 1} of ${lesson.steps.length}`}
          </span>
        </div>

        <div className="traps-stage-grid">
          <div className="traps-board-col">
            <StudyBoard
              id={`trap-${lesson.id}`}
              label={`${lesson.title} lesson board`}
              node={node}
              flipped={lesson.side === 'b'}
              interactive={!done}
              bestMove={hintUci}
              play={handleMove}
            />
          </div>
          <aside className="panel traps-coach-panel">
            <div className="traps-coach-bubble" data-tone={feedback?.tone ?? 'info'}>
              <BotAvatar name="Coach" size={46} />
              <div>
                <strong>Coach</strong>
                <p>{feedback?.text ?? currentStep?.prompt}</p>
              </div>
            </div>

            <div className="traps-progress-dots" aria-label="Lesson progress">
              {lesson.steps.map((s, idx) => (
                <span key={s.move} className="traps-dot" data-state={idx < stepIndex ? 'done' : idx === stepIndex ? 'active' : 'pending'}>
                  {idx < stepIndex ? s.move : idx + 1}
                </span>
              ))}
            </div>

            <div className="traps-actions">
              {!done && (
                <button type="button" className="button secondary" onClick={() => setShowHint(true)}>
                  <Lightbulb size={15} /> Show hint
                </button>
              )}
              <button type="button" className="button quiet" onClick={() => openLesson(lesson)}>
                <RotateCcw size={15} /> Restart trap
              </button>
              {done && nextLesson && (
                <button type="button" className="button primary" onClick={() => openLesson(nextLesson)}>
                  Next trap <ArrowRight size={15} />
                </button>
              )}
            </div>
          </aside>
        </div>
      </section>
    )
  }

  return (
    <section className="traps-catalog" aria-label="Interactive opening traps">
      <div className="panel traps-banner">
        <div>
          <h2><Sparkles size={18} aria-hidden="true" /> Interactive Opening Traps</h2>
          <p>Play through 10 legendary opening traps and refutations move by move with your Coach.</p>
        </div>
        <span className="traps-mastery-pill">{masteredCount} / {OPENING_TRAPS.length} mastered</span>
      </div>

      <div className="traps-grid">
        {OPENING_TRAPS.map((item) => {
          const preview = buildLessonPosition(item, 0)
          const previewFen = preview.study.nodes[preview.cursor].fen
          const mastered = completedIds.has(trapDrillId(item.id))
          return (
            <button key={item.id} type="button" className="panel trap-card" onClick={() => openLesson(item)}>
              <MiniBoard fen={previewFen} flipped={item.side === 'b'} size={76} />
              <div className="trap-card-body">
                <div className="trap-card-meta">
                  <span className="trap-eco">{item.eco}</span>
                  <span>{item.side === 'w' ? 'White' : 'Black'}</span>
                  <span>{item.level}</span>
                  {mastered && <span className="trap-done"><CheckCircle2 size={14} /> Mastered</span>}
                </div>
                <h3>{item.title}</h3>
                <p>{item.summary}</p>
              </div>
            </button>
          )
        })}
      </div>
    </section>
  )
}
