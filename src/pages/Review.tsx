import { useEffect, useMemo, useRef, useState } from 'react'
import type { Color, PieceSymbol } from 'chess.js'
import { Activity, ArrowDownUp, ArrowUpRight, Bot, ChessKnight, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, CircleCheck, Clock3, Film, ImageDown, Layers3, ListChecks, MessageSquare, Pause, Play, RotateCcw, Sparkles, Target } from 'lucide-react'
import type { ChessboardOptions } from 'react-chessboard'
import { PieceArt, StudyBoard } from '../components/Board'
import { CelebrationBurst } from '../components/CelebrationBurst'
import { CoachChatDrawer } from '../components/CoachChatDrawer'
import { EvalBar } from '../components/EnginePanel'
import { MoveComparison } from '../components/MoveComparison'
import { ReviewEndgames, useTablebaseReview } from '../components/EndgameTablebase'
import { MoveGradeBadge } from '../components/MoveGradeBadge'
import { ReviewClockInsights } from '../components/ReviewClockInsights'
import { ReviewGraph } from '../components/ReviewGraph'
import { ReviewAccuracy, ReviewOverview } from '../components/ReviewOverview'
import { MistakeExercise } from '../components/TrainingLab'
import { liveMatchSettings } from '../engine/service'
import { scoreLabel, variationSan, type Score } from '../engine/uci'
import { useStockfish } from '../engine/useStockfish'
import { CHESS960_VARIANT, openPosition } from '../lib/chess960'
import { exportGameReplayVideo } from '../lib/gameVideoExport'
import { exportVerticalMomentClip } from '../lib/verticalClipExport'
import { mistakeTagKey, type MistakeTag, type StoredMistakeTag } from '../lib/mistakeTags'
import type { CoachArrow } from '../lib/positionalCoach'
import { exportReviewShareCard } from '../lib/shareCardExport'
import { findOpening } from '../lib/openings'
import { collectPlayedMaterial } from '../lib/playTools'
import { moveSound } from '../lib/preferences'
import { compareReviewQuality, formatReviewedMove, matchesPracticeMove, reviewGame, type MoveKind, type ReviewedPly, type ReviewReport } from '../lib/review'
import { collectReviewClocks } from '../lib/reviewClocks'
import { colorName, reviewFeedback } from '../lib/reviewFeedback'
import { buildReviewOverview, canRetryMove, canTrainMove, type ReviewMoment, type ReviewSide } from '../lib/reviewOverview'
import { addMoves, continuation, createStudy, pathTo, type MoveInput, type Study, type StudyNode } from '../lib/study'
import './review.css'

type ReviewProps = {
  gameId?: string
  study: Study
  myColor?: Color
  report?: ReviewReport
  chessComAccuracy?: Partial<Record<Color, number>>
  trainingLaunch?: { nodeId: string }
  sound: boolean
  mistakeTags?: readonly StoredMistakeTag[]
  onSaveMistakeTag?: (entry: StoredMistakeTag) => Promise<void>
  onDeleteMistakeTag?: (id: string) => Promise<void>
  onComplete: (report: ReviewReport) => void | Promise<void>
  onTrainResult: (move: ReviewedPly, grade: 'again' | 'solved') => Promise<void>
  onOpenAnalysis: (study: Study, cursor?: string) => void
  onFindSimilar: (fen: string) => void
  onPlayPosition?: (fen: string, chess960: boolean) => void
}

const depths = [12, 14, 16, 18, 20, 22]
const resultLabels: Record<string, string> = { '1-0': 'White won', '0-1': 'Black won', '1/2-1/2': 'Draw', '*': 'Unfinished' }

const names = (study: Study) => ({
  w: study.headers.White && study.headers.White !== '?' ? study.headers.White : 'White',
  b: study.headers.Black && study.headers.Black !== '?' ? study.headers.Black : 'Black',
})

const recapPosition = (overview: ReturnType<typeof buildReviewOverview>) => overview.turningPoint?.index ?? overview.moments[0]?.index ?? 0

function guidedMoment(report: ReviewReport | undefined, nodes: StudyNode[], index: number): ReviewMoment | undefined {
  const move = report?.plies[index - 1]
  if (move && move.nodeId === nodes[index]?.id && move.beforeFen === nodes[index - 1]?.fen && canTrainMove(move)) return { index, move }
}

function MoveNav({ index, end, onSelect }: { index: number; end: number; onSelect: (index: number) => void }) {
  return (
    <div className="navigation" role="group" aria-label="Review move navigation">
      <button className="icon-button" type="button" aria-label="First review position" title="First position" disabled={!index} onClick={() => onSelect(0)}><ChevronsLeft size={17} /></button>
      <button className="icon-button" type="button" aria-label="Previous review move" title="Previous move" disabled={!index} onClick={() => onSelect(index - 1)}><ChevronLeft size={17} /></button>
      <button className="icon-button" type="button" aria-label="Next review move" title="Next move" disabled={index >= end} onClick={() => onSelect(index + 1)}><ChevronRight size={17} /></button>
      <button className="icon-button" type="button" aria-label="Last review position" title="Last position" disabled={index >= end} onClick={() => onSelect(end)}><ChevronsRight size={17} /></button>
    </div>
  )
}

function ReviewSeat({ color, player, mine, captures = [], lead = 0 }: {
  color: Color; player: string; mine: boolean; captures?: PieceSymbol[]; lead?: number
}) {
  const side = colorName(color)
  const capturedColor: Color = color === 'w' ? 'b' : 'w'
  return (
    <div className="review-seat" data-side={color}>
      <span className="review-seat-mark"><ChessKnight size={17} aria-hidden="true" /></span>
      <div>
        <strong title={player}>{player}</strong>
        <div className="review-seat-sub">
          {(player !== side || mine) && <small>{player !== side && side}{player !== side && mine && ' · '}{mine && 'You'}</small>}
          {(captures.length > 0 || lead > 0) && (
            <span className="board-material-strip" aria-label={`${side} material${lead > 0 ? `, plus ${lead}` : ''}`}>
              {captures.map((piece, idx) => <PieceArt key={`${piece}-${idx}`} piece={piece} color={capturedColor} />)}
              {lead > 0 && <b className="board-material-lead">+{lead}</b>}
            </span>
          )}
        </div>
      </div>
    </div>
  )
}

function ReviewBoard({ node, flipped, score, arrows, grade, onPlay }: {
  node: StudyNode
  flipped: boolean
  score?: Score
  arrows?: NonNullable<ChessboardOptions['arrows']>
  grade?: MoveKind
  onPlay?: (move: MoveInput) => void
}) {
  return (
    <div className="board-layout review-board-layout">
      <EvalBar score={score} flipped={flipped} />
      <StudyBoard
        id="review"
        label="Game review chessboard"
        node={node}
        flipped={flipped}
        interactive={Boolean(onPlay)}
        play={(move) => onPlay?.(move)}
        extraArrows={arrows}
        annotation={grade && node.to ? { square: node.to, label: `${grade} move`, marker: <MoveGradeBadge kind={grade} board /> } : undefined}
      />
    </div>
  )
}

type Branch = { study: Study; frames: StudyNode[]; index: number }

function ReviewedMoves({ report, moments, selected, touring, onToggleTour, onSelect }: {
  report: ReviewReport; moments: ReviewMoment[]; selected: number; touring: boolean; onToggleTour: () => void; onSelect: (index: number) => void
}) {
  const [mode, setMode] = useState<'moments' | 'all'>('moments')
  const scrollRef = useRef<HTMLDivElement>(null)
  const scoresheetRows = useMemo(() => {
    const rows: Array<{ number: number; white?: { move: ReviewedPly; index: number }; black?: { move: ReviewedPly; index: number } }> = []
    for (const [offset, move] of report.plies.entries()) {
      const index = offset + 1
      if (move.color === 'w' || !rows.length || rows.at(-1)!.number !== move.number) {
        rows.push({ number: move.number, ...(move.color === 'w' ? { white: { move, index } } : { black: { move, index } }) })
      } else {
        rows.at(-1)!.black = { move, index }
      }
    }
    return rows
  }, [report.plies])

  useEffect(() => {
    const list = scrollRef.current
    const button = list?.querySelector('[aria-current="step"]')
    if (!list || !button) return
    const viewport = list.getBoundingClientRect()
    const row = button.getBoundingClientRect()
    if (row.top < viewport.top) list.scrollTop += row.top - viewport.top
    else if (row.bottom > viewport.bottom) list.scrollTop += row.bottom - viewport.bottom + 4
  }, [selected, mode, moments])

  return (
    <section className="panel review-moves" aria-label="Reviewed moves">
      <div className="review-section-title">
        <h2>Move insights</h2>
        <div className="review-mode-switch" role="group" aria-label="Filter moves">
          {moments.length > 1 && (
            <button type="button" className="review-tour-button" aria-pressed={touring} onClick={onToggleTour} title="Auto-step through key turning points">
              {touring ? <Pause size={13} /> : <Play size={13} />} {touring ? 'Pause tour' : 'Auto tour'}
            </button>
          )}
          <button type="button" aria-pressed={mode === 'moments'} onClick={() => setMode('moments')}>Key moments</button>
          <button type="button" aria-pressed={mode === 'all'} onClick={() => setMode('all')}>All moves</button>
        </div>
      </div>
      {mode === 'moments' ? (
        moments.length ? <div className="review-move-list" ref={scrollRef}>
          {moments.map(({ move, index }) => (
            <button type="button" key={move.nodeId} className="review-move-row" data-kind={move.kind.toLowerCase()} aria-current={selected === index ? 'step' : undefined} onClick={() => onSelect(index)}>
              <MoveGradeBadge kind={move.kind} /><span><strong>{formatReviewedMove(move)}</strong><small>{move.kind}</small></span><b>{scoreLabel(move.afterScore)}</b><ChevronRight size={15} aria-hidden="true" />
            </button>
          ))}
        </div> : <p className="review-moves-empty">No major turning points at this depth.</p>
      ) : (
        <div className="review-scoresheet-grid" ref={scrollRef} role="table" aria-label="Algebraic scoresheet">
          {scoresheetRows.map((row) => (
            <div className="review-scoresheet-row" role="row" key={`${row.number}-${row.white?.index ?? ''}-${row.black?.index ?? ''}`}>
              <span className="review-scoresheet-num" role="cell">{row.number}.</span>
              {row.white ? (
                <button type="button" className="review-scoresheet-cell" aria-label={`${formatReviewedMove(row.white.move)}, ${row.white.move.kind}`} data-kind={row.white.move.kind.toLowerCase()} aria-current={selected === row.white.index ? 'step' : undefined} onClick={() => onSelect(row.white!.index)}>
                  <MoveGradeBadge kind={row.white.move.kind} />
                  <strong>{row.white.move.played}</strong>
                  <small>{scoreLabel(row.white.move.afterScore)}</small>
                </button>
              ) : <span className="review-scoresheet-empty" role="cell">…</span>}
              {row.black ? (
                <button type="button" className="review-scoresheet-cell" aria-label={`${formatReviewedMove(row.black.move)}, ${row.black.move.kind}`} data-kind={row.black.move.kind.toLowerCase()} aria-current={selected === row.black.index ? 'step' : undefined} onClick={() => onSelect(row.black!.index)}>
                  <MoveGradeBadge kind={row.black.move.kind} />
                  <strong>{row.black.move.played}</strong>
                  <small>{scoreLabel(row.black.move.afterScore)}</small>
                </button>
              ) : <span className="review-scoresheet-empty" role="cell" />}
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

type Attempt = { status: 'solved' | 'incorrect' | 'revealed'; node: StudyNode }

function RetryMistakes({ moves, onFinish }: { moves: ReviewedPly[]; onFinish: () => void }) {
  const [index, setIndex] = useState(0)
  const [attempt, setAttempt] = useState<Attempt>()
  const [solved, setSolved] = useState(0)
  const ply = moves[index]
  const study = useMemo(() => ply && createStudy(ply.beforeFen, ply.chess960 ? { Variant: CHESS960_VARIANT } : {}), [ply])
  if (!ply || !study) return (
    <section className="panel review-retry-complete">
      <CircleCheck size={35} aria-hidden="true" /><h2>Practice complete</h2><p>You found {solved} of {moves.length} best {moves.length === 1 ? 'move' : 'moves'}.</p>
      <button type="button" className="button primary" onClick={onFinish}>Back to review</button>
    </section>
  )

  function tryMove(input: MoveInput) {
    const preview = addMoves(study!, 'root', [input])
    const node = preview.study.nodes[preview.cursor]
    const uci = preview.cursor.slice('root/'.length)
    const correct = matchesPracticeMove(ply!, uci) || openPosition(node.fen, node.chess960).isCheckmate()
    if (correct) setSolved((count) => count + 1)
    setAttempt({ status: correct ? 'solved' : 'incorrect', node })
  }

  function reveal() {
    const preview = addMoves(study!, 'root', [ply!.best[0]])
    setAttempt({ status: 'revealed', node: preview.study.nodes[preview.cursor] })
  }

  const attemptedMove = attempt?.node.id.slice('root/'.length)
  const attemptGrade = attemptedMove === ply.best[0] ? 'Best'
    : attempt?.status === 'solved' ? 'Excellent' : attemptedMove === ply.playedMove ? ply.kind : undefined

  return (
    <div className="review-grid review-retry">
      <div className="review-board-column review-stage">
        <div className="review-board-top"><strong>{`${colorName(ply.color)} to move`}</strong><span>{index + 1} of {moves.length} positions</span></div>
        {attempt ? <ReviewBoard node={attempt.node} flipped={ply.color === 'b'} grade={attemptGrade} />
          : <div className="review-practice-board"><StudyBoard id="review-practice" label="Retry mistakes chessboard" node={study.nodes.root} flipped={ply.color === 'b'} play={tryMove} /></div>}
      </div>
      <section className="panel review-retry-panel" aria-label="Retry mistakes practice">
        <Target size={25} aria-hidden="true" />
        <h2>Find the best move</h2>
        <p>Replay the position before {formatReviewedMove(ply)}. Choose a move on the board.</p>
        {attempt && <p className="review-practice-feedback" data-status={attempt.status} role="status">
          {attempt.status === 'solved' ? `Well played. ${attempt.node.san} keeps the best chances.`
            : attempt.status === 'revealed' ? `Stockfish recommends ${attempt.node.san}.`
            : `${attempt.node.san} lets the advantage slip. Try a different move.`}
        </p>}
        <div className="review-practice-actions">
          <button type="button" className="button secondary" onClick={onFinish}>Back to review</button>
          {(!attempt || attempt.status === 'incorrect') && <button type="button" className="button secondary" onClick={reveal}>Show solution</button>}
          {attempt?.status === 'incorrect' && <button type="button" className="button primary" onClick={() => setAttempt(undefined)}>Try again</button>}
          {attempt && attempt.status !== 'incorrect' && <button type="button" className="button primary" onClick={() => { setAttempt(undefined); setIndex(index + 1) }}>{index + 1 === moves.length ? 'Finish practice' : 'Next position'}</button>}
        </div>
      </section>
    </div>
  )
}

export function Review({ gameId = 'review', study, myColor, report, chessComAccuracy, trainingLaunch, sound, mistakeTags = [], onSaveMistakeTag, onDeleteMistakeTag, onComplete, onTrainResult, onOpenAnalysis, onFindSimilar, onPlayPosition }: ReviewProps) {
  const nodes = useMemo(() => continuation(study, 'root'), [study])
  const endgameScan = useTablebaseReview(nodes, study.headers.Variant)
  const clocks = useMemo(() => collectReviewClocks(study), [study])
  const key = `${nodes[0].fen}|${nodes.at(-1)?.id}`
  const [depthChoice, setDepthChoice] = useState<number>()
  const [completed, setCompleted] = useState<{ key: string; value: ReviewReport }>()
  const [streaming, setStreaming] = useState<{ key: string; value: ReviewReport }>()
  const finalReview = completed?.key === key ? completed.value : report
  const review = streaming?.key === key ? streaming.value : finalReview
  const trainingReport = report && finalReview && compareReviewQuality(report, finalReview) > 0 ? report : finalReview
  const depth = depthChoice ?? finalReview?.depth ?? 16
  const controller = useRef<AbortController | undefined>(undefined)
  const focusedReview = useRef<string>(undefined)
  const consumedTrainingLaunch = useRef<ReviewProps['trainingLaunch']>(undefined)
  const heading = useRef<HTMLHeadingElement>(null)
  const wasTraining = useRef(false)
  const inspectorPanel = useRef<HTMLElement>(null)
  const boardColumn = useRef<HTMLElement>(null)
  const [progress, setProgress] = useState<{ done: number; total: number }>()
  const [error, setError] = useState('')
  const [selection, setSelection] = useState(0)
  const [before, setBefore] = useState(false)
  const [branch, setBranch] = useState<Branch>()
  const [whatIf, setWhatIf] = useState<Branch>()
  const [animatingBranch, setAnimatingBranch] = useState(false)
  const [voiceEnabled, setVoiceEnabled] = useState(false)
  const [touring, setTouring] = useState(false)
  const [exportingVideo, setExportingVideo] = useState(false)
  const [exportingClip, setExportingClip] = useState(false)
  const [exportingCard, setExportingCard] = useState(false)
  const swipeStart = useRef<{ x: number; y: number } | undefined>(undefined)
  const [coachOpen, setCoachOpen] = useState(false)
  const [coachArrows, setCoachArrows] = useState<CoachArrow[]>([])
  const [flip, setFlip] = useState<boolean>()
  const [practice, setPractice] = useState<ReviewedPly[]>()
  const [guided, setGuided] = useState<{ key: string; moment: ReviewMoment }>()
  const training = guided?.key === key ? guided.moment : undefined
  const [mode, setMode] = useState<'overview' | 'moves'>('overview')
  const [sideChoice, setSideChoice] = useState<ReviewSide>()
  const side = sideChoice ?? myColor ?? 'both'
  const overview = useMemo(() => review ? buildReviewOverview(review, side) : undefined, [review, side])
  const flipped = flip ?? myColor === 'b'
  const currentPly = Math.min(selection, nodes.length - 1)
  const move = currentPly > 0 ? review?.plies[currentPly - 1] : undefined
  const nextPly = review?.plies[currentPly]
  const gameNode = nodes[before && currentPly ? currentPly - 1 : currentPly]
  const activeBranch = whatIf ?? branch
  const node = activeBranch?.frames[activeBranch.index] ?? gameNode
  const nodeChess = useMemo(() => openPosition(node.fen, node.chess960), [node.fen, node.chess960])
  const nodeTerminal = nodeChess.isCheckmate() || nodeChess.isStalemate() || nodeChess.isInsufficientMaterial() || nodeChess.isDrawByFiftyMoves()
  const whatIfEngine = useStockfish(node.fen, liveMatchSettings, Boolean(whatIf && !nodeTerminal), node.chess960)
  const whatIfLine = whatIf ? whatIfEngine.lines[0] : undefined
  const whatIfReply = whatIfLine?.moves[0]
  const whatIfReplySan = useMemo(() => {
    if (!whatIf || !whatIfReply) return undefined
    try { return variationSan(node.fen, [whatIfReply], node.chess960)[0]?.san }
    catch { return undefined }
  }, [whatIf, whatIfReply, node.fen, node.chess960])
  const bestNext = !whatIf ? branch?.frames[branch.index + 1] : undefined
  const activeFeedback = useMemo(() => {
    if (!move) return undefined
    try { return reviewFeedback(move, nextPly?.best[0]) } catch { return undefined }
  }, [move, nextPly?.best])
  const mistakeTagMap = useMemo(() => new Map(mistakeTags.map((t) => [t.id, t])), [mistakeTags])
  const boardArrows = useMemo<NonNullable<ChessboardOptions['arrows']>>(() => {
    const list: NonNullable<ChessboardOptions['arrows']> = []
    if (coachArrows.length) list.push(...coachArrows)
    if (whatIf) {
      if (whatIfReply) list.push({ startSquare: whatIfReply.slice(0, 2), endSquare: whatIfReply.slice(2, 4), color: '#fa412d' })
      return list
    }
    if (branch) {
      const nextUci = bestNext?.id.slice(bestNext.id.lastIndexOf('/') + 1)
      if (nextUci) list.push({ startSquare: nextUci.slice(0, 2), endSquare: nextUci.slice(2, 4), color: '#52b1e6' })
      return list
    }
    if (before && move?.best[0]) {
      list.push({ startSquare: move.best[0].slice(0, 2), endSquare: move.best[0].slice(2, 4), color: '#81b64c' })
      return list
    }
    if (activeFeedback?.arrows?.length) {
      list.push(...activeFeedback.arrows)
    }
    if (move && ['Inaccuracy', 'Mistake', 'Miss', 'Blunder'].includes(move.kind)) {
      const punishment = nextPly?.best[0]
      if (punishment && !list.some((a) => a.startSquare === punishment.slice(0, 2) && a.endSquare === punishment.slice(2, 4))) {
        list.push({ startSquare: punishment.slice(0, 2), endSquare: punishment.slice(2, 4), color: '#fa412d' })
      }
    }
    return list
  }, [coachArrows, whatIf, whatIfReply, branch, bestNext, before, move, nextPly, activeFeedback])
  const whatIfScore: Score | undefined = whatIf
    ? nodeChess.isCheckmate() ? { kind: 'mate', value: nodeChess.turn() === 'b' ? 0 : -0 }
      : nodeTerminal ? { kind: 'cp', value: 0 }
      : whatIfLine?.score
    : undefined
  const score = whatIf ? whatIfScore
    : branch && branch.index > 0 ? move?.bestScore
    : before || branch ? move?.beforeScore
    : move?.afterScore ?? review?.startScore
  const grade = whatIf ? undefined : branch ? (branch.index === 1 ? 'Best' : undefined) : before ? undefined : move?.kind
  const materialPath = useMemo(() => {
    if (whatIf) return pathTo(whatIf.study, whatIf.frames[whatIf.index].id)
    if (branch) return pathTo(branch.study, branch.frames[branch.index].id)
    return nodes.slice(0, (before && currentPly ? currentPly - 1 : currentPly) + 1)
  }, [whatIf, branch, nodes, before, currentPly])
  const material = useMemo(() => collectPlayedMaterial(materialPath), [materialPath])
  const moments = overview?.moments ?? []
  const momentIndex = moments.findIndex(({ index }) => index === currentPly)
  const previousMoment = moments.filter(({ index }) => index < currentPly).at(-1)
  const nextMoment = moments.find(({ index }) => index > currentPly)
  const turningPoint = overview?.turningPoint
  const nextCorrection = overview?.retry.find(({ index }) => index > currentPly) ?? overview?.retry[0]
  const moveProgress = momentIndex < 0 ? `Half-move ${currentPly} of ${nodes.length - 1}` : `Moment ${momentIndex + 1} of ${moments.length}`
  const focusedMove = mode === 'moves' ? move : undefined
  const correctable = focusedMove && canRetryMove(focusedMove)
  const focusedTraining = correctable && guidedMoment(trainingReport, nodes, currentPly)
  const recapTraining = turningPoint && guidedMoment(trainingReport, nodes, turningPoint.index)
  const opening = review?.opening ?? findOpening(study)
  const players = names(study)
  const result = resultLabels[study.result]
  const near = flipped ? 'b' : 'w'
  const far = flipped ? 'w' : 'b'
  const positionLabel = whatIf ? `${node.san || 'Sideline'} (What-if)`
    : branch ? node.san || 'Starting position'
    : before ? 'Before the move'
    : move ? formatReviewedMove(move) : node.san || 'Starting position'
  const positionNumber = whatIf
    ? `What-if line · ${whatIf.index} / ${whatIf.frames.length - 1}`
    : branch
    ? `Engine line · ${branch.index} / ${branch.frames.length - 1}`
    : `Game position · ${before ? currentPly - 1 : currentPly} / ${nodes.length - 1}`
  const hasArchiveAccuracy = chessComAccuracy?.w !== undefined || chessComAccuracy?.b !== undefined

  useEffect(() => {
    setSelection(0)
    setBefore(false)
    setBranch(undefined)
    setWhatIf(undefined)
    setStreaming(undefined)
    setProgress(undefined)
    setPractice(undefined)
    setMode('overview')
    setSideChoice(undefined)
    setError('')
    return () => {
      controller.current?.abort()
      controller.current = undefined
    }
  }, [key])

  useEffect(() => {
    if (!overview || progress || focusedReview.current === key) return
    focusedReview.current = key
    setSelection(recapPosition(overview))
  }, [key, overview, progress])

  function jump(index: number) {
    setBefore(false)
    setBranch(undefined)
    setWhatIf(undefined)
    setAnimatingBranch(false)
    setCoachArrows([])
    setSelection(index)
  }

  useEffect(() => {
    if (!touring || mode !== 'moves' || !moments.length) return
    const timer = window.setTimeout(() => {
      const next = moments.find(({ index }) => index > currentPly)
      if (!next) {
        setTouring(false)
        return
      }
      jump(next.index)
    }, 3600)
    return () => window.clearTimeout(timer)
  }, [touring, mode, moments, currentPly])

  function playWhatIf(input: MoveInput) {
    try {
      const baseStudy = whatIf ? whatIf.study : branch ? branch.study : study
      const baseNodeId = node.id
      const baseDepth = whatIf ? pathTo(whatIf.study, whatIf.frames[0].id).length - 1 : pathTo(baseStudy, baseNodeId).length - 1
      const added = addMoves(baseStudy, baseNodeId, [input])
      const frames = pathTo(added.study, added.cursor).slice(baseDepth)
      setAnimatingBranch(false)
      setWhatIf({ study: added.study, frames, index: frames.length - 1 })
      const played = added.study.nodes[added.cursor]
      if (played?.san) moveSound(sound, { san: played.san })
    } catch {
      // Ignore illegal moves dropped on board.
    }
  }

  function startTraining(moment: ReviewMoment) {
    setPractice(undefined)
    setGuided({ key, moment })
  }

  useEffect(() => {
    if (!trainingLaunch || !trainingReport || consumedTrainingLaunch.current === trainingLaunch) return
    consumedTrainingLaunch.current = trainingLaunch
    const index = trainingReport.plies.findIndex(({ nodeId }) => nodeId === trainingLaunch.nodeId) + 1
    const target = guidedMoment(trainingReport, nodes, index)
    if (target) {
      setPractice(undefined)
      setGuided({ key, moment: target })
    }
  }, [key, nodes, trainingReport, trainingLaunch])

  useEffect(() => {
    if (training || wasTraining.current) heading.current?.focus()
    wasTraining.current = !!training
  }, [training])

  function inspect(index: number) {
    if (mode === 'overview' && window.matchMedia('(max-width: 880px)').matches) {
      window.requestAnimationFrame(() => boardColumn.current?.scrollIntoView({ block: 'start' }))
    }
    setMode('moves')
    jump(index)
  }

  function showOverview() {
    setMode('overview')
    if (overview) jump(recapPosition(overview))
  }

  function chooseSide(next: ReviewSide) {
    setSideChoice(next)
    if (!review) return
    const nextOverview = buildReviewOverview(review, next)
    jump(mode === 'overview' ? recapPosition(nextOverview) : nextOverview.moments[0]?.index ?? 0)
  }

  useEffect(() => {
    if (practice || training) return
    function onKey(event: KeyboardEvent) {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || document.querySelector('dialog[open]')) return
      if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable], .recharts-wrapper')) return
      const delta = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0
      if (!delta) return
      event.preventDefault()
      if (whatIf) setWhatIf({ ...whatIf, index: Math.max(0, Math.min(whatIf.frames.length - 1, whatIf.index + delta)) })
      else if (branch) setBranch({ ...branch, index: Math.max(0, Math.min(branch.frames.length - 1, branch.index + delta)) })
      else inspect(Math.max(0, Math.min(nodes.length - 1, currentPly + delta)))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [whatIf, branch, currentPly, mode, nodes.length, practice, training])

  async function runReview() {
    if (controller.current || nodes.length < 2) return
    const request = new AbortController()
    controller.current = request
    setError('')
    setStreaming(undefined)
    setMode('overview')
    setProgress({ done: 0, total: nodes.length - 1 })
    try {
      const value = await reviewGame(study, depth, request.signal, (done, total) => {
        if (!request.signal.aborted) setProgress({ done, total })
      }, {
        onPartial: (partial) => {
          if (!request.signal.aborted) setStreaming({ key, value: partial })
        },
      })
      if (request.signal.aborted) return
      focusedReview.current = key
      setStreaming(undefined)
      setCompleted({ key, value })
      setMode((currentMode) => {
        if (currentMode === 'overview') jump(recapPosition(buildReviewOverview(value, side)))
        return currentMode
      })
      try {
        await onComplete(value)
      } catch {
        if (!request.signal.aborted) setError('Review complete. The result could not be saved in this browser.')
      }
    } catch (cause) {
      if (!request.signal.aborted) {
        setStreaming(undefined)
        setError(cause instanceof Error ? cause.message : 'Stockfish did not finish this game.')
      }
    } finally {
      if (controller.current === request) {
        controller.current = undefined
        setProgress(undefined)
      }
    }
  }

  useEffect(() => {
    if (!animatingBranch || !branch) return
    if (branch.index >= branch.frames.length - 1) {
      const reset = window.setTimeout(() => setAnimatingBranch(false), 900)
      return () => window.clearTimeout(reset)
    }
    const timer = window.setTimeout(() => {
      const nextIndex = branch.index + 1
      const nextFrame = branch.frames[nextIndex]
      if (nextFrame?.san) moveSound(sound, { san: nextFrame.san })
      setBranch((current) => current ? { ...current, index: Math.min(current.frames.length - 1, current.index + 1) } : current)
    }, 680)
    return () => window.clearTimeout(timer)
  }, [animatingBranch, branch, sound])

  function showBest(animate = false) {
    if (!move?.best.length) return
    const beforeIndex = currentPly - 1
    try {
      const variation = addMoves(study, nodes[beforeIndex].id, move.best)
      const frames = pathTo(variation.study, variation.cursor).slice(beforeIndex)
      setBefore(false)
      setBranch({ study: variation.study, frames, index: 1 })
      if (frames[1]?.san) moveSound(sound, { san: frames[1].san })
      setAnimatingBranch(animate && frames.length > 2)
    } catch {
      setError('The saved engine line cannot be played from this position. Review the game again to refresh it.')
    }
  }

  function toggleFollowUp() {
    if (animatingBranch) {
      setAnimatingBranch(false)
      return
    }
    showBest(true)
  }

  function openAnalysis() {
    if (whatIf) onOpenAnalysis(whatIf.study, whatIf.frames[whatIf.index].id)
    else if (branch) onOpenAnalysis(branch.study, branch.frames[branch.index].id)
    else onOpenAnalysis(study, gameNode.id)
  }

  async function downloadReplayVideo() {
    if (exportingVideo || nodes.length < 2) return
    setExportingVideo(true)
    setError('')
    try {
      const blob = await exportGameReplayVideo(study, { flipped, report: review })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `chess-studio-replay-${new Date().toLocaleDateString('sv-SE')}.webm`
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1500)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not export the replay video.')
    } finally {
      setExportingVideo(false)
    }
  }

  async function downloadVerticalClip() {
    if (exportingClip || !review || !move) return
    setExportingClip(true)
    setError('')
    try {
      const blob = await exportVerticalMomentClip(study, review, move, { flipped })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `chess-studio-moment-9x16-${new Date().toLocaleDateString('sv-SE')}.webm`
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1500)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not export vertical clip.')
    } finally {
      setExportingClip(false)
    }
  }

  async function downloadShareCard() {
    if (exportingCard || !review) return
    setExportingCard(true)
    setError('')
    try {
      const blob = await exportReviewShareCard(study, review, { flipped })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `chess-studio-review-${new Date().toLocaleDateString('sv-SE')}.png`
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1500)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not export the share card.')
    } finally {
      setExportingCard(false)
    }
  }

  return (
    <main className="workspace review-workspace">
      <header className={`review-heading${training ? ' review-training-heading' : ''}`}>
        <div>
          <h1 ref={heading} tabIndex={-1}>{training ? 'Train this mistake' : practice ? 'Retry mistakes' : 'Game review'}</h1>
          {nodes.length > 1 && <div className="review-game-details">
            {result && <span className="review-game-result">{result}</span>}
            {opening && <span className="review-game-opening"><small>{opening.eco}</small>{opening.name}</span>}
          </div>}
        </div>
        {!practice && !training && <div className="review-run-controls">
          <label className="review-inline-field"><span>Review depth</span><select value={depth} disabled={!!progress} onChange={(event) => setDepthChoice(Number(event.target.value))}>{depths.map((option) => <option key={option} value={option}>{option}</option>)}</select></label>
          {progress ? <button type="button" className="button secondary" onClick={() => controller.current?.abort()}>Cancel review</button>
            : <button type="button" className="button primary" onClick={() => void runReview()} disabled={nodes.length < 2}><Activity size={17} />{review ? 'Review again' : 'Run game review'}</button>}
        </div>}
      </header>

      {training ? <MistakeExercise move={training.move} sound={sound} onResult={(result) => onTrainResult(training.move, result)} onReturn={() => {
        setGuided(undefined)
        setMode('moves')
        jump(training.index)
      }} /> : practice ? <RetryMistakes moves={practice} onFinish={() => setPractice(undefined)} /> : (
        <>
          {progress && <div className="panel review-progress" role="status"><span><Clock3 size={17} />{progress.done === 0 ? 'Analyzing the starting position…' : `Reviewed ${progress.done} of ${progress.total} moves`}</span><progress value={progress.done} max={progress.total} aria-label="Stockfish game review progress" /><span>{Math.round(100 * progress.done / progress.total)}%</span></div>}
          {error && <p className="form-error review-error" role="alert">{error}</p>}
          <div className="review-grid review-workbench">
            <section
              className="review-board-column review-stage"
              aria-label="Game replay"
              ref={boardColumn}
              onTouchStart={(event) => {
                const t = event.touches[0]
                if (t) swipeStart.current = { x: t.clientX, y: t.clientY }
              }}
              onTouchEnd={(event) => {
                const start = swipeStart.current
                swipeStart.current = undefined
                const t = event.changedTouches[0]
                if (!start || !t) return
                const dx = t.clientX - start.x
                const dy = t.clientY - start.y
                if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
                  if (dx < 0 && currentPly < nodes.length - 1) inspect(currentPly + 1)
                  else if (dx > 0 && currentPly > 0) inspect(currentPly - 1)
                }
              }}
            >
              {grade === 'Brilliant' && <CelebrationBurst triggerKey={`${currentPly}-brilliant`} label="!! BRILLIANT" />}
              <div className="review-board-top">
                <ReviewSeat color={far} player={players[far]} mine={myColor === far} captures={material.captured[far]} lead={(far === 'w' ? 1 : -1) * material.balance} />
                <button type="button" className="button quiet" onClick={() => setFlip(!flipped)} aria-label="Flip review board"><ArrowDownUp size={16} /> Flip</button>
              </div>
              <ReviewBoard node={node} flipped={flipped} score={score} arrows={boardArrows} grade={grade} onPlay={playWhatIf} />
              {whatIf && (
                <div className="review-whatif-banner" role="status">
                  <div>
                    <Sparkles size={15} aria-hidden="true" />
                    <span>
                      <strong>What-if sideline</strong>
                      {whatIfReplySan ? ` · Best reply ${whatIfReplySan} (${scoreLabel(whatIfScore)})` : whatIfScore ? ` · Eval ${scoreLabel(whatIfScore)}` : ' · Calculating refutation…'}
                    </span>
                  </div>
                  <button type="button" className="button secondary" onClick={() => setWhatIf(undefined)}>
                    <RotateCcw size={14} /> Return to game
                  </button>
                </div>
              )}
              <div className="review-board-bottom">
                <ReviewSeat color={near} player={players[near]} mine={myColor === near} captures={material.captured[near]} lead={(near === 'w' ? 1 : -1) * material.balance} />
                <span className="review-position-number">{positionNumber}</span>
                {review && <button type="button" className="review-inspector-link" onClick={() => {
                  inspectorPanel.current?.focus({ preventScroll: true })
                  inspectorPanel.current?.scrollIntoView({ block: 'start' })
                }}>{mode === 'overview' ? 'View report' : 'Move feedback'} <ChevronRight size={14} /></button>}
              </div>
              <div className="review-transport">
                <div className="review-position-label">
                  <strong>{positionLabel}</strong>
                  {grade && <span className="review-board-grade-label" data-kind={grade.toLowerCase()}>{grade}</span>}
                </div>
                {whatIf ? <MoveNav index={whatIf.index} end={whatIf.frames.length - 1} onSelect={(index) => setWhatIf({ ...whatIf, index })} />
                  : branch ? <MoveNav index={branch.index} end={branch.frames.length - 1} onSelect={(index) => setBranch({ ...branch, index })} />
                  : <MoveNav index={currentPly} end={nodes.length - 1} onSelect={inspect} />}
              </div>
              {nodes.length > 1 && <div className="review-scoresheet-jump">
                <label><span>Go to move</span><select value={currentPly} onChange={(event) => inspect(Number(event.target.value))}>
                  <option value={0}>Starting position</option>
                  {nodes.slice(1).map((entry, offset) => <option key={entry.id} value={offset + 1}>
                    {entry.number}{entry.color === 'w' ? '.' : '…'} {entry.san}{review?.plies[offset] && ` · ${review.plies[offset].kind}`}
                  </option>)}
                </select></label>
                {nextCorrection && <button type="button" className="button secondary" onClick={() => inspect(nextCorrection.index)}>Next correction <ChevronRight size={15} /></button>}
              </div>}
              <div className="review-board-dock">
                <div className="review-dock-group" aria-label="Study tools">
                  <button type="button" className="button quiet" onClick={openAnalysis}>Open in analysis <ArrowUpRight size={15} /></button>
                  {onPlayPosition && (
                    <button type="button" className="button quiet" disabled={nodeTerminal} onClick={() => onPlayPosition(node.fen, Boolean(node.chess960))}>
                      <Bot size={15} /> Practice vs. bot
                    </button>
                  )}
                  <button type="button" className="button quiet" onClick={() => onFindSimilar(node.fen)}><Layers3 size={15} /> Find similar positions</button>
                </div>
                <div className="review-dock-group review-dock-share" aria-label="Export and AI Coach">
                  {review && (
                    <button type="button" className="button quiet" disabled={exportingCard} onClick={() => void downloadShareCard()}>
                      <ImageDown size={15} /> {exportingCard ? 'Saving…' : 'Share card (PNG)'}
                    </button>
                  )}
                  {review && move && (
                    <button type="button" className="button quiet" disabled={exportingClip} onClick={() => void downloadVerticalClip()}>
                      <Film size={15} /> {exportingClip ? 'Rendering 9:16…' : '9:16 Clip'}
                    </button>
                  )}
                  {nodes.length > 1 && (
                    <button type="button" className="button quiet" disabled={exportingVideo} onClick={() => void downloadReplayVideo()}>
                      <Film size={15} /> {exportingVideo ? 'Rendering…' : 'Replay video'}
                    </button>
                  )}
                  {mode === 'overview' && (
                    <button type="button" className="button review-coach-cta" aria-pressed={coachOpen} onClick={() => setCoachOpen((open) => !open)}>
                      <MessageSquare size={15} /> Ask Coach
                    </button>
                  )}
                </div>
              </div>
            </section>
            <aside ref={inspectorPanel} tabIndex={-1} className="review-inspector" aria-label="Game review details">
              {review && overview ? <>
                <div className="review-toolbar">
                  <div className="review-view-switch" role="group" aria-label="Review view">
                    <button type="button" aria-pressed={mode === 'overview'} onClick={showOverview}>Overview</button>
                    <button type="button" aria-pressed={mode === 'moves'} onClick={() => inspect(currentPly || moments[0]?.index || 0)}>Move by move</button>
                  </div>
                  <label className="review-inline-field"><span>Review side</span><select value={side} onChange={(event) => chooseSide(event.target.value as ReviewSide)}>
                    <option value="both">Both sides</option><option value="w">White{myColor === 'w' ? ' (you)' : ''}</option><option value="b">Black{myColor === 'b' ? ' (you)' : ''}</option>
                  </select></label>
                </div>
                {mode === 'overview' ? <ReviewOverview report={review} players={players} myColor={myColor} chessComAccuracy={chessComAccuracy}
                  turningPoint={turningPoint} moments={moments.length} retries={overview.retry.length}
                  onStart={() => inspect(moments[0]?.index ?? 0)} onInspect={inspect} onPractice={() => setPractice(overview.retry.map(({ move }) => move))}
                  onTrain={recapTraining && (() => startTraining(recapTraining))} />
                : focusedMove && <MoveComparison move={focusedMove} view={branch ? 'engine' : before ? 'before' : 'played'} progress={moveProgress} clock={clocks.get(focusedMove.nodeId)}
                  opponentReply={nextPly?.best[0]}
                  voiceEnabled={voiceEnabled}
                  onToggleVoice={() => setVoiceEnabled((current) => !current)}
                  animating={animatingBranch}
                  mistakeTag={mistakeTagMap.get(mistakeTagKey(gameId, focusedMove.nodeId))?.tag}
                  onToggleMistakeTag={onSaveMistakeTag && onDeleteMistakeTag ? (tag: MistakeTag) => {
                    const id = mistakeTagKey(gameId, focusedMove.nodeId)
                    const existing = mistakeTagMap.get(id)
                    if (existing?.tag === tag) {
                      void onDeleteMistakeTag(id).catch(() => {})
                    } else {
                      void onSaveMistakeTag({ id, gameId, nodeId: focusedMove.nodeId, tag, updatedAt: Date.now() }).catch(() => {})
                    }
                  } : undefined}
                  onAskCoach={() => setCoachOpen(true)}
                  onBefore={() => { setBranch(undefined); setAnimatingBranch(false); setTouring(false); setBefore(true) }} onPlayed={() => { setBranch(undefined); setAnimatingBranch(false); setTouring(false); setBefore(false) }} onBest={() => { setTouring(false); showBest(false) }}
                  onAnimateFollowUp={toggleFollowUp}
                  onRetry={correctable ? () => { setTouring(false); jump(currentPly); setPractice([focusedMove]) } : undefined}
                  onTrain={focusedTraining ? () => { setTouring(false); startTraining(focusedTraining) } : undefined}
                  onPreviousMoment={previousMoment && (() => { setTouring(false); inspect(previousMoment.index) })} onNextMoment={nextMoment && (() => { setTouring(false); inspect(nextMoment.index) })} />}
                {coachOpen && (
                  <CoachChatDrawer
                    context={{
                      fen: node.fen,
                      turn: node.fen.split(' ')[1] === 'b' ? 'Black' : 'White',
                      playedSan: move?.played,
                      bestSan: activeFeedback?.best?.san,
                      grade: move?.kind,
                      evaluation: score ? scoreLabel(score) : undefined,
                      pvLine: activeFeedback?.line,
                      motif: activeFeedback?.motif,
                      coachExplanation: activeFeedback?.explanation,
                    }}
                    onArrows={setCoachArrows}
                    onClose={() => { setCoachOpen(false); setCoachArrows([]) }}
                  />
                )}
                <ReviewGraph report={review} selected={currentPly} onSelect={(idx) => { setTouring(false); inspect(idx) }} />
                {mode === 'overview' ? clocks.size > 0 && <ReviewClockInsights moves={review.plies} clocks={clocks} side={side} onInspect={inspect} />
                : <>
                  {side !== 'both' && !review.plies.some((ply) => ply.color === side) && <div className="panel review-empty-side"><p>{colorName(side)} has no reviewed moves in this game.</p><button type="button" className="text-button" onClick={() => chooseSide('both')}>Show both sides</button></div>}
                  <ReviewedMoves report={review} moments={moments} selected={currentPly} touring={touring} onToggleTour={() => {
                    setTouring((active) => {
                      if (!active && moments.length && !moments.some(({ index }) => index > currentPly)) jump(moments[0].index)
                      return !active
                    })
                  }} onSelect={(idx) => { setTouring(false); inspect(idx) }} />
                </>}
              </> : hasArchiveAccuracy ? (
                <section className="panel review-summary" aria-label="Game accuracy">
                  <ReviewAccuracy players={players} myColor={myColor} chessComAccuracy={chessComAccuracy} />
                  <p className="review-scoring-note">Run a Stockfish review to compare moves and find key positions.</p>
                </section>
              ) : (
                <section className="panel review-empty">
                  <span className="review-empty-icon"><ListChecks size={25} aria-hidden="true" /></span>
                  <h2>{nodes.length < 2 ? 'Bring a game to review' : 'Review this game'}</h2>
                  <p>{nodes.length < 2 ? 'Load a game or play a few moves on the analysis board.' : 'Stockfish grades each move, finds the biggest swings, and gives you positions to replay.'}</p>
                  {nodes.length < 2 && <button type="button" className="button primary" onClick={openAnalysis}>Open analysis board</button>}
                </section>
              )}
              <ReviewEndgames scan={endgameScan} selected={currentPly} side={side} onInspect={inspect} />
            </aside>
          </div>
        </>
      )}
    </main>
  )
}
