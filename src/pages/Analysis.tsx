import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Color, PieceSymbol, Square } from 'chess.js'
import { ArrowDownToLine, ArrowDownUp, ArrowUpFromLine, ArrowUpRight, BookMarked, BookmarkPlus, BookOpen, Bot, ChartNoAxesColumnIncreasing, ChessKing, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Compass, Eraser, Eye, EyeOff, Layers3, ListTree, Mic, MicOff, NotebookPen, Plus, ScanLine, Settings2, Share2, SquareDashed, X } from 'lucide-react'
import { PieceArt, StudyBoard, type StudyBoardMarks } from '../components/Board'
import { EnginePanel, EvalBar } from '../components/EnginePanel'
import { EngineSettings } from '../components/EngineSettings'
import { MoveList } from '../components/MoveList'
import { MoveMapChart } from '../components/MoveMapChart'
import { OpeningExplorer } from '../components/OpeningExplorer'
import { PositionEditor } from '../components/PositionEditor'
import { Shortcuts } from '../components/Shortcuts'
import { StudyChapters } from '../components/StudyChapters'
import { ExportDialog, ImportDialog } from '../components/TransferDialog'
import { loadWorkspace, saveWorkspace, type Workspace } from '../db/local'
import { analyzePosition } from '../engine/runtime'
import { defaultSettings } from '../engine/service'
import { useStockfish } from '../engine/useStockfish'
import { variationSan, type EngineLine, type Score } from '../engine/uci'
import { markColors, readBoardMarks, readPositionNote, replaceBoardMarks, replacePositionNote, threatFen, toggleBoardMark, type MarkColor } from '../lib/analysisStudy'
import { openPosition, type ChessPosition } from '../lib/chess960'
import { examplePgn } from '../lib/examples'
import type { LibraryGame } from '../lib/library'
import { findOpening } from '../lib/openings'
import { importPgn } from '../lib/pgn'
import { collectPlayedMaterial } from '../lib/playTools'
import { moveSound } from '../lib/preferences'
import { squareControlStyles } from '../lib/squareControl'
import type { MultiChapterStudy } from '../lib/studies'
import { addMoves, continuation, createStudy, deleteBranch, hasStudyContent, pathTo, promoteVariation, type MoveInput, type Study } from '../lib/study'
import { buildStudyShareUrl } from '../lib/studyShareLink'
import { supportsTablebase } from '../lib/tablebase'
import { isVoiceInputSupported, parseSpokenMove, startVoiceListener } from '../lib/voiceMoves'
import './analysis.css'

const EndgameTablebase = lazy(() => import('../components/EndgameTablebase').then((module) => ({ default: module.EndgameTablebase })))

type Modal = 'import' | 'export' | 'editor' | 'settings' | 'shortcuts'
type Nav = 'first' | 'back' | 'next' | 'last'
type AnalysisWorkspace = Workspace & { showEvaluation?: boolean; showThreats?: boolean; showHeatmap?: boolean }
type Drawing = NonNullable<StudyBoardMarks['mode']>
const navigation = [
  { action: 'first', icon: ChevronsLeft, label: 'First position', key: 'Home' },
  { action: 'back', icon: ChevronLeft, label: 'Previous move', key: '←' },
  { action: 'next', icon: ChevronRight, label: 'Next move', key: '→' },
  { action: 'last', icon: ChevronsRight, label: 'Last position', key: 'End' },
] as const

function BoardPlayer({ side, headers, active, status, check, captures = [], lead = 0 }: {
  side: Color; headers: Study['headers']; active: boolean; status: string | undefined; check: boolean
  captures?: PieceSymbol[]; lead?: number
}) {
  const color = side === 'w' ? 'White' : 'Black'
  const capturedColor: Color = side === 'w' ? 'b' : 'w'
  const player = headers[color] && headers[color] !== '?' ? headers[color] : undefined
  const rating = headers[`${color}Elo`]
  return (
    <div className="board-player" data-side={side}>
      <span className="board-player-mark" aria-hidden="true"><ChessKing size={20} strokeWidth={1.7} /></span>
      <div className="board-player-info">
        <strong title={player}>{player || color}</strong>
        <div className="board-player-sub">
          {player && <small>{color}{rating && rating !== '?' ? ` · ${rating}` : ''}</small>}
          {(captures.length > 0 || lead > 0) && (
            <span className="board-material-strip" aria-label={`${color} material${lead > 0 ? `, plus ${lead}` : ''}`}>
              {captures.map((piece, idx) => <PieceArt key={`${piece}-${idx}`} piece={piece} color={capturedColor} />)}
              {lead > 0 && <b className="board-material-lead">+{lead}</b>}
            </span>
          )}
        </div>
      </div>
      <div className="board-status" aria-live="polite">
        {active && <span className="board-turn" data-check={check || undefined}>
          <span className="board-turn-dot" aria-hidden="true" />{status || `${color} to move`}
        </span>}
        {active && check && !status && <small className="board-check">In check</small>}
      </div>
    </div>
  )
}

function initialWorkspace(): AnalysisWorkspace {
  return { study: createStudy(), cursor: 'root', choices: {}, flipped: false, enabled: true, bestArrow: true, settings: defaultSettings }
}

function selectPath(state: AnalysisWorkspace, id: string): AnalysisWorkspace {
  const choices = { ...state.choices }
  for (const node of pathTo(state.study, id)) if (node.parent) choices[node.parent] = node.id
  return { ...state, cursor: id, choices }
}

function positionStatus(chess: ChessPosition) {
  if (chess.isCheckmate()) return 'Checkmate'
  if (chess.isStalemate()) return 'Stalemate'
  if (chess.isInsufficientMaterial()) return 'Draw by insufficient material'
  if (chess.isDrawByFiftyMoves()) return 'Draw by fifty-move rule'
  return undefined
}

function moveNotation(fen: string, move: string, chess960?: boolean) {
  try { return variationSan(fen, [move], chess960)[0]?.san }
  catch { return undefined }
}

export type AnalysisLaunch = { study?: Study; cursor?: string; gameId?: string; workspace?: Workspace; example?: true }

function PositionNotes({ position, note, onSave, disabled }: { position: string; note: string; onSave: (note: string) => void; disabled: boolean }) {
  const [draft, setDraft] = useState(note)
  return (
    <form className="position-notes" onSubmit={(event) => { event.preventDefault(); onSave(draft) }}>
      <label className="field">
        <span>Position note</span>
        <textarea rows={5} value={draft} placeholder={`What do you notice at ${position}?`} onChange={(event) => setDraft(event.target.value)} disabled={disabled} />
      </label>
      <div className="position-note-footer">
        <span>Notes travel with PGN exports.</span>
        <button className="button secondary" type="submit" disabled={disabled || draft.trim() === note}>Save note</button>
      </div>
    </form>
  )
}

export function Analysis({ active, launch, sound, games = [], studies = [], onSaveMultiStudy, onDeleteMultiStudy, onPositionChange, onStorageChange, onReview, onSave, onExplore, onFindSimilar, onPlayPosition, onBoardAppearance }: {
  active: boolean
  launch?: AnalysisLaunch
  sound: boolean
  games?: readonly LibraryGame[]
  studies?: readonly MultiChapterStudy[]
  onSaveMultiStudy?: (book: MultiChapterStudy) => Promise<void>
  onDeleteMultiStudy?: (id: string) => Promise<void>
  onPositionChange: (study: Study, cursor: string, gameId?: string) => void
  onStorageChange: (status: string) => void
  onReview: (study: Study) => void
  onSave: (study: Study) => Promise<void>
  onExplore: () => void
  onFindSimilar: (fen: string, gameId?: string) => void
  onPlayPosition?: (fen: string, chess960: boolean) => void
  onBoardAppearance: () => void
}) {
  const [state, setState] = useState<AnalysisWorkspace>(initialWorkspace)
  const [ready, setReady] = useState(false)
  const [saved, setSaved] = useState<Workspace>()
  const [saveFailed, setSaveFailed] = useState(false)
  const [modal, setModal] = useState<Modal>()
  const [notice, setNotice] = useState<{ text: string; previous?: AnalysisWorkspace }>()
  const [inspector, setInspector] = useState<'engine' | 'moves' | 'explorer' | 'chapters' | 'notes'>('engine')
  const [blindfold, setBlindfold] = useState(false)
  const [listeningVoice, setListeningVoice] = useState(false)
  const stopVoiceRef = useRef<(() => void) | undefined>(undefined)
  const userMovedRef = useRef(false)
  const [drawing, setDrawing] = useState<Drawing>()
  const [markColor, setMarkColor] = useState<MarkColor>('Y')
  const [preview, setPreview] = useState<{ positionKey: string; move: string }>()
  const [threat, setThreat] = useState<{ fen: string; chess960?: boolean; build: typeof state.settings.build; line?: EngineLine; failed?: boolean }>()
  const appliedLaunch = useRef<AnalysisLaunch>(undefined)
  const { study, cursor, gameId, choices, enabled, settings, flipped, bestArrow } = state
  const node = study.nodes[cursor]
  const chess = useMemo(() => openPosition(node.fen, node.chess960), [node.fen, node.chess960])
  const terminal = positionStatus(chess)
  const showEvaluation = state.showEvaluation !== false
  const showThreats = state.showThreats === true
  const showHeatmap = state.showHeatmap === true
  const heatmapStyles = useMemo(() => showHeatmap ? squareControlStyles(node.fen, node.chess960) : undefined, [showHeatmap, node.fen, node.chess960])
  const engine = useStockfish(node.fen, settings, active && enabled && ready && !terminal, node.chess960)
  const engineChoice = engine.lines[0]?.moves[0]
  const engineChoiceSan = engineChoice && moveNotation(node.fen, engineChoice, node.chess960)
  const opening = useMemo(() => findOpening(study, cursor), [study, cursor])
  const material = useMemo(() => collectPlayedMaterial(pathTo(study, cursor)), [study, cursor])
  const marks = useMemo(() => readBoardMarks(node.comments), [node.comments])
  const note = readPositionNote(node.comments)
  const evaluation: Score | undefined = terminal
    ? chess.isCheckmate() ? { kind: 'mate', value: chess.turn() === 'b' ? 0 : -0 } : { kind: 'cp', value: 0 }
    : engine.lines[0]?.score
  const next = choices[cursor] ?? node.children[0]
  const topSide = flipped ? 'w' : 'b'
  const bottomSide = flipped ? 'b' : 'w'
  const turn = chess.turn()
  const positionKey = `${cursor}|${node.fen}|${Boolean(node.chess960)}`
  const positionName = node.san ? `${node.number}${node.color === 'w' ? '.' : '…'} ${node.san}` : 'the starting position'
  const threatPosition = useMemo(() => showThreats && enabled ? threatFen(node.fen, node.chess960) : undefined,
    [showThreats, enabled, node.fen, node.chess960])
  const threatResult = threat?.fen === threatPosition && threat?.chess960 === node.chess960 && threat?.build === settings.build ? threat : undefined
  const threatColor = turn === 'w' ? 'Black' : 'White'
  const turnColor = turn === 'w' ? 'White' : 'Black'
  const threatMove = threatResult?.line?.moves[0]
  const threatSan = threatPosition && threatMove ? moveNotation(threatPosition, threatMove, node.chess960) : undefined
  const threatWins = threatResult?.line?.score.kind === 'mate'
    && (threatColor === 'White' ? threatResult.line.score.value > 0 : threatResult.line.score.value < 0)
  const threatText = !enabled ? 'Turn on Stockfish to calculate threats.'
    : terminal ? 'Threats are unavailable once the position ends.'
    : !threatPosition ? `${turnColor} is in check and must respond.`
    : threatResult?.failed ? 'Stockfish could not calculate a threat here.'
    : threatSan ? `${threatColor} ${threatWins ? 'threatens' : 'would play'} ${threatSan} if ${turnColor} passes.`
    : threatResult ? `${threatColor} has no move if ${turnColor} passes.` : 'Checking what the opponent could play…'

  useEffect(() => {
    if (!active || !ready || !threatPosition) return
    const controller = new AbortController()
    const build = settings.build
    const target = { fen: threatPosition, chess960: node.chess960, build }
    void analyzePosition(threatPosition, { ...defaultSettings, build, depth: 12, lines: 1 }, { signal: controller.signal, chess960: node.chess960 })
      .then((lines) => { if (!controller.signal.aborted) setThreat({ ...target, line: lines[0] }) })
      .catch(() => { if (!controller.signal.aborted) setThreat({ ...target, failed: true }) })
    return () => controller.abort()
  }, [active, ready, threatPosition, node.chess960, settings.build])

  useEffect(() => {
    let active = true
    void loadWorkspace().then((stored) => {
      if (active && !userMovedRef.current && stored?.study.nodes[stored.cursor]) setState(stored)
    }).catch(() => { if (active) setSaveFailed(true) }).finally(() => { if (active) setReady(true) })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!ready) return
    let active = true
    void saveWorkspace(state).then(() => {
      if (!active) return
      setSaved(state)
      setSaveFailed(false)
    }).catch(() => { if (active) setSaveFailed(true) })
    return () => { active = false }
  }, [ready, state])

  useEffect(() => {
    if (!ready || !launch || launch === appliedLaunch.current) return
    appliedLaunch.current = launch
    if (launch.example) {
      loadExample()
      return
    }
    if (launch.workspace) setState(launch.workspace)
    else if (launch.study) {
      const study = launch.study
      const id = launch.cursor && study.nodes[launch.cursor] ? launch.cursor : 'root'
      setState((previous) => selectPath({ ...previous, study, gameId: launch.gameId, choices: {} }, id))
    }
    setNotice(undefined)
    setModal(undefined)
  }, [launch, ready])

  useEffect(() => {
    if (ready) onPositionChange(study, cursor, gameId)
  }, [onPositionChange, study, cursor, gameId, ready])

  useEffect(() => {
    if (!notice || notice.previous) return
    const timeout = window.setTimeout(() => setNotice(undefined), 4000)
    return () => window.clearTimeout(timeout)
  }, [notice])

  function replace(nextStudy: Study, message: string) {
    setNotice({ text: message, previous: hasStudyContent(study) ? state : undefined })
    setState({ ...state, study: nextStudy, cursor: 'root', gameId: undefined, choices: {} })
    setModal(undefined)
  }

  function updateComments(update: (comments: string[]) => string[]) {
    setState((current) => {
      const selected = current.study.nodes[cursor]
      if (current.cursor !== cursor || selected?.fen !== node.fen) return current
      return {
        ...current,
        study: { ...current.study, nodes: { ...current.study.nodes, [cursor]: { ...selected, comments: update(selected.comments) } } },
      }
    })
  }

  function mark(from: Square, to: Square) {
    updateComments((comments) => replaceBoardMarks(comments, toggleBoardMark(readBoardMarks(comments), from, to, markColor)))
  }

  function play(moves: MoveInput[], stayAtFirst = false) {
    try {
      userMovedRef.current = true
      const added = addMoves(study, cursor, moves)
      const updated = selectPath({ ...state, study: added.study }, added.cursor)
      if (stayAtFirst) updated.cursor = updated.choices[cursor] ?? added.cursor
      setState(updated)
      if (moves.length === 1) moveSound(sound)
    } catch {
      setNotice({ text: 'That line is not legal in this position.' })
    }
  }

  const go = useCallback((action: Nav) => {
    setState((current) => {
      const active = current.study.nodes[current.cursor]
      const forward = current.choices[current.cursor] ?? active.children[0]
      const destination = action === 'first' ? 'root'
        : action === 'back' ? active.parent
        : action === 'next' ? forward
        : continuation(current.study, forward, current.choices).at(-1)?.id
      return destination && destination !== current.cursor ? selectPath(current, destination) : current
    })
  }, [])

  const flip = useCallback(() => setState((current) => ({ ...current, flipped: !current.flipped })), [])

  useEffect(() => {
    if (!ready || !active) return
    const actions: Record<string, () => void> = {
      ArrowLeft: () => go('back'), ArrowRight: () => go('next'), Home: () => go('first'), End: () => go('last'),
      f: flip, i: () => setModal('import'), '?': () => setModal('shortcuts'),
    }
    function shortcut(event: KeyboardEvent) {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || document.querySelector('dialog[open]')) return
      if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable]')) return
      if (event.key === 'Escape') { setDrawing(undefined); return }
      const action = actions[event.key]
      if (!action) return
      event.preventDefault()
      action()
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [ready, active, go, flip])

  const close = () => setModal(undefined)
  const loadExample = () => replace(importPgn(examplePgn)[0], 'The Opera Game loaded.')

  function handlePromoteVariation(nodeId: string) {
    setState((current) => ({ ...current, study: promoteVariation(current.study, nodeId), choices: {} }))
    setNotice({ text: 'Variation promoted to main line.' })
  }

  function handleDeleteBranch(nodeId: string) {
    setState((current) => {
      const { study: nextStudy, fallbackCursor } = deleteBranch(current.study, nodeId)
      const nextCursor = nextStudy.nodes[current.cursor] ? current.cursor : fallbackCursor
      const choices: Record<string, string> = {}
      for (const [parent, child] of Object.entries(current.choices)) {
        if (nextStudy.nodes[parent]?.children.includes(child)) choices[parent] = child
      }
      return selectPath({ ...current, study: nextStudy, choices }, nextCursor)
    })
    setNotice({ text: 'Variation deleted.' })
  }

  async function copyShareLink() {
    try {
      const url = buildStudyShareUrl(study, cursor)
      await navigator.clipboard.writeText(url)
      setNotice({ text: 'Shareable study link copied to clipboard.' })
    } catch {
      setNotice({ text: 'Could not copy link automatically. Use Export to copy PGN/FEN.' })
    }
  }
  const bestMove = drawing || !enabled ? undefined
    : preview?.positionKey === positionKey ? preview.move
    : bestArrow ? engine.lines[0]?.moves[0] : undefined
  const storageStatus = !ready ? 'Opening workspace' : saveFailed ? 'Session only' : saved === state ? 'Saved locally' : 'Saving locally…'
  useEffect(() => onStorageChange(storageStatus), [onStorageChange, storageStatus])

  const enginePanel = (
    <EnginePanel fen={node.fen} chess960={node.chess960} settings={settings} engine={engine} enabled={enabled} terminal={terminal} evaluation={evaluation}
      onToggle={() => setState((current) => ({ ...current, enabled: !current.enabled }))} onSettings={() => setModal('settings')}
      onLine={(moves) => { setPreview(undefined); play(moves, true) }}
      onPreview={(move) => setPreview(move ? { positionKey, move } : undefined)}
      bestArrow={bestArrow} onBestArrowChange={(bestArrow) => setState((current) => ({ ...current, bestArrow }))}
      showEvaluation={showEvaluation} onEvaluationChange={(showEvaluation) => setState((current) => ({ ...current, showEvaluation }))}
      showThreats={showThreats} onThreatsChange={(showThreats) => setState((current) => ({ ...current, showThreats }))}
      showHeatmap={showHeatmap} onHeatmapChange={(showHeatmap) => setState((current) => ({ ...current, showHeatmap }))}
      threatText={threatText} threatReady={Boolean(threatSan)} />
  )
  const studyPanel = inspector !== 'notes' ? <MoveList study={study} cursor={cursor} onSelect={(id) => setState((current) => selectPath(current, id))} onExample={loadExample} onPromote={handlePromoteVariation} onDeleteBranch={handleDeleteBranch} />
    : <PositionNotes key={`${positionKey}|${note}`} position={positionName} note={note} disabled={!ready} onSave={(draft) => {
      updateComments((comments) => replacePositionNote(comments, draft))
      setNotice({ text: draft.trim() ? 'Position note saved.' : 'Position note cleared.' })
    }} />

  return (
    <>
      <main className="workspace analysis-workspace">
        <div className="workspace-heading">
          <div><h1>Analysis board</h1><p>{node.chess960 ? 'Chess960 · Move the king onto its rook to castle.' : opening ? `${opening.eco} · ${opening.name}` : 'Set up a position or import a game to study.'}</p></div>
          <div className="workspace-actions">
            <button className="button secondary" type="button" title="Start a new board" onClick={() => replace(createStudy(), 'New board ready.')} disabled={!ready}><Plus size={17} /><span>New board</span></button>
            <button className="button secondary" type="button" title="Copy shareable link to this study" onClick={() => void copyShareLink()} disabled={!ready}><Share2 size={16} /><span>Share link</span></button>
            <button className="button secondary" type="button" onClick={() => setModal('export')} disabled={!ready}><ArrowUpFromLine size={16} /><span>Export</span></button>
            <button className="button primary" type="button" onClick={() => setModal('import')} disabled={!ready}><ArrowDownToLine size={17} /><span>Import</span></button>
          </div>
        </div>

        {notice && (
          <div className="analysis-notice" role="status">
            <span>{notice.text}</span>
            {notice.previous && <button type="button" className="text-button" onClick={() => { setState(notice.previous!); setNotice({ text: 'Previous study restored.' }) }}>Undo</button>}
            <button type="button" className="icon-button" aria-label="Dismiss message" onClick={() => setNotice(undefined)}><X size={17} /></button>
          </div>
        )}
        <div className="workspace-grid analysis-grid">
          <section className="board-workbench analysis-workbench" aria-label="Chess position and controls" data-eval={showEvaluation}>
            <div className="board-topline">
              <BoardPlayer side={topSide} headers={study.headers} active={turn === topSide} status={terminal} check={chess.isCheck()}
                captures={material.captured[topSide]} lead={(topSide === 'w' ? 1 : -1) * material.balance} />
              <div className="board-tools">
                <button className="button quiet" type="button" title="Flip board (F)" aria-label="Flip board" onClick={flip}><ArrowDownUp size={16} /><span>Flip</span></button>
                <button className="button quiet" type="button" aria-pressed={blindfold} title="Toggle blindfold board mode" onClick={() => setBlindfold((b) => !b)}>
                  {blindfold ? <Eye size={16} /> : <EyeOff size={16} />}<span>{blindfold ? 'Show' : 'Blindfold'}</span>
                </button>
                {isVoiceInputSupported() && (
                  <button
                    className="button quiet"
                    type="button"
                    aria-pressed={listeningVoice}
                    title="Speak your move (e.g. Knight f3, Castles kingside)"
                    onClick={() => {
                      if (listeningVoice) {
                        stopVoiceRef.current?.()
                        setListeningVoice(false)
                        return
                      }
                      stopVoiceRef.current = startVoiceListener(
                        (transcript) => {
                          const parsed = parseSpokenMove(transcript, node.fen, node.chess960)
                          if (parsed) {
                            play([parsed.move])
                            setNotice({ text: `Voice move: ${parsed.san} (“${transcript}”)` })
                          } else {
                            setNotice({ text: `Could not match spoken move: “${transcript}”` })
                          }
                        },
                        (activeVoice, err) => {
                          setListeningVoice(activeVoice)
                          if (err) setNotice({ text: err })
                        },
                      )
                    }}
                  >
                    {listeningVoice ? <MicOff size={16} /> : <Mic size={16} />}<span>{listeningVoice ? 'Listening' : 'Voice'}</span>
                  </button>
                )}
                {!node.chess960 && <button className="button quiet" type="button" aria-label="Set up" onClick={() => setModal('editor')}><ScanLine size={16} /><span>Set up</span></button>}
                <button className="icon-button" type="button" aria-label="Board appearance" title="Board appearance" onClick={onBoardAppearance}><Settings2 size={17} /></button>
              </div>
            </div>
            <div className="board-layout" aria-busy={!ready}>
              {showEvaluation && <EvalBar score={evaluation} flipped={flipped} />}
              <StudyBoard node={node} flipped={flipped} bestMove={bestMove} threatMove={!drawing && threatSan ? threatMove : undefined}
                interactive={!drawing} blindfold={blindfold} play={(move) => play([move])}
                squareStyles={heatmapStyles}
                marks={ready ? { ...marks, positionKey, mode: drawing, onMark: mark } : undefined} />
            </div>
            <div className="board-bottomline">
              <BoardPlayer side={bottomSide} headers={study.headers} active={turn === bottomSide} status={terminal} check={chess.isCheck()}
                captures={material.captured[bottomSide]} lead={(bottomSide === 'w' ? 1 : -1) * material.balance} />
              <div className="navigation" role="group" aria-label="Move navigation">
                {navigation.map(({ action, icon: Icon, label, key }) => (
                  <button key={action} type="button" className="icon-button" aria-label={label} title={`${label} (${key})`} disabled={!(action === 'back' || action === 'first' ? node.parent : next)} onClick={() => go(action)}><Icon size={19} /></button>
                ))}
              </div>
            </div>
            {engineChoice && engineChoiceSan && <div className="analysis-best-action">
              <div><small>Stockfish choice</small><strong>{engineChoiceSan}</strong></div>
              <button type="button" className="button secondary" onClick={() => play([engineChoice])}>Try this move <ArrowUpRight size={15} /></button>
            </div>}
            <div className="annotation-workbench" data-drawing={drawing}>
              <div className="annotation-controls" role="group" aria-label="Board annotations">
                <div className="annotation-modes">
                  <button type="button" className="button quiet" aria-label="Draw arrows" aria-pressed={drawing === 'arrow'} disabled={!ready}
                    onClick={() => setDrawing(drawing === 'arrow' ? undefined : 'arrow')}><ArrowUpRight size={17} /><span>Arrows</span></button>
                  <button type="button" className="button quiet" aria-label="Mark squares" aria-pressed={drawing === 'square'} disabled={!ready}
                    onClick={() => setDrawing(drawing === 'square' ? undefined : 'square')}><SquareDashed size={16} /><span>Squares</span></button>
                </div>
                <div className="annotation-colors" role="group" aria-label="Annotation color">
                  {(Object.keys(markColors) as MarkColor[]).map((color) => (
                    <button type="button" className="mark-color" key={color} aria-label={markColors[color].name} title={markColors[color].name}
                      aria-pressed={markColor === color} disabled={!ready} onClick={() => setMarkColor(color)}>
                      <span style={{ backgroundColor: markColors[color].value }} />
                    </button>
                  ))}
                </div>
                <button type="button" className="icon-button clear-marks" aria-label="Clear marks" title="Clear marks"
                  disabled={!marks.arrows.length && !marks.squares.length} onClick={() => updateComments((comments) => replaceBoardMarks(comments, { arrows: [], squares: [] }))}>
                  <Eraser size={16} />
                </button>
              </div>
              <p aria-live="polite">{drawing === 'arrow' ? 'Choose a start square and an end square.'
                : drawing === 'square' ? 'Select a square to mark it.'
                : 'Right-click to mark a square or right-drag to draw an arrow.'}</p>
            </div>
          </section>

          <aside className="analysis-sidebar" aria-label="Engine and game notation">
            <div className="panel analysis-inspector" data-pane={inspector}>
              <div className="analysis-inspector-tabs" role="group" aria-label="Study details">
                <button type="button" aria-pressed={inspector === 'engine'} onClick={() => setInspector('engine')}><ScanLine size={16} /> Engine</button>
                <button type="button" aria-pressed={inspector === 'moves'} onClick={() => setInspector('moves')}><ListTree size={17} /> Moves</button>
                <button type="button" aria-pressed={inspector === 'explorer'} onClick={() => setInspector('explorer')}><Compass size={16} /> Explorer</button>
                <button type="button" aria-pressed={inspector === 'chapters'} onClick={() => setInspector('chapters')}><BookMarked size={16} /> Chapters</button>
                <button type="button" aria-pressed={inspector === 'notes'} onClick={() => setInspector('notes')}><NotebookPen size={16} /> Notes{note && <i aria-hidden="true" />}</button>
              </div>
              {inspector === 'chapters' ? (
                <StudyChapters
                  studies={studies}
                  currentStudy={study}
                  currentCursor={cursor}
                  onLoadChapter={(chapterStudy, chapterCursor) => setState((current) => selectPath({ ...current, study: chapterStudy, cursor: chapterCursor, gameId: undefined }, chapterCursor))}
                  onSaveStudy={(book) => onSaveMultiStudy ? onSaveMultiStudy(book) : Promise.resolve()}
                  onDeleteStudy={(id) => onDeleteMultiStudy ? onDeleteMultiStudy(id) : Promise.resolve()}
                />
              ) : inspector === 'explorer' ? (
                <OpeningExplorer
                  fen={node.fen}
                  chess960={node.chess960}
                  games={games}
                  onPlayMove={(uci) => { setPreview(undefined); play([uci]) }}
                  onPreview={(move) => setPreview(move ? { positionKey, move } : undefined)}
                />
              ) : inspector === 'engine' ? (
                <>
                  {enginePanel}
                  {studyPanel}
                  {ready && !terminal && (
                    <MoveMapChart
                      fen={node.fen}
                      engineLines={engine.lines}
                      chess960={node.chess960}
                      onPlayMove={(uci) => { setPreview(undefined); play([uci]) }}
                    />
                  )}
                </>
              ) : <>{studyPanel}{enginePanel}</>}

            </div>
            {active && ready && supportsTablebase(node.fen, study.headers.Variant) && <Suspense fallback={null}>
              <EndgameTablebase key={node.fen} fen={node.fen} onLine={(moves) => play(moves, true)} />
            </Suspense>}
            <div className="panel analysis-position-actions">
              {opening && (
                <button type="button" className="opening-card" onClick={onExplore} aria-label={`Explore opening: ${opening.name}`}>
                  <span className="panel-icon"><BookOpen size={17} /></span>
                  <span><small>Opening · {opening.eco}</small><strong>{opening.name}</strong></span>
                  <ChevronRight size={16} />
                </button>
              )}
              <button type="button" className="opening-card" onClick={() => onFindSimilar(node.fen, gameId)} disabled={!ready}>
                <span className="panel-icon"><Layers3 size={17} aria-hidden="true" /></span>
                <strong>Find similar positions</strong><ChevronRight size={16} aria-hidden="true" />
              </button>
              {onPlayPosition && <button type="button" className="opening-card" onClick={() => onPlayPosition(node.fen, Boolean(node.chess960))} disabled={!ready || Boolean(terminal)}>
                <span className="panel-icon"><Bot size={18} aria-hidden="true" /></span>
                <strong>Play this position</strong><ChevronRight size={16} aria-hidden="true" />
              </button>}
            </div>
            {study.nodes.root.children.length > 0 && <div className="analysis-game-actions">
              <button type="button" className="button secondary" onClick={() => {
                void onSave(study).then(() => setNotice({ text: 'Game saved to your library.' })).catch((error: unknown) => setNotice({ text: error instanceof Error ? error.message : 'Could not save the game.' }))
              }}><BookmarkPlus size={16} /> Save to library</button>
              <button type="button" className="button primary" onClick={() => onReview(study)}><ChartNoAxesColumnIncreasing size={16} /> Review game</button>
            </div>}
          </aside>
        </div>
      </main>

      {modal === 'import' && <ImportDialog onClose={close} onLoad={(game) => replace(game, 'Notation imported.')} />}
      {modal === 'export' && <ExportDialog study={study} fen={node.fen} onClose={close} />}
      {modal === 'editor' && <PositionEditor fen={node.fen} flipped={flipped} onClose={close} onApply={(fen) => replace(createStudy(fen), 'Position applied.')} />}
      {modal === 'settings' && <EngineSettings settings={settings} onClose={close} onSave={(settings) => { setState({ ...state, settings }); close() }} />}
      {modal === 'shortcuts' && <Shortcuts onClose={close} />}
    </>
  )
}
