import { useEffect, useState } from 'react'
import type { Color } from 'chess.js'
import { ArrowDownUp, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Maximize2, Minimize2, Settings2 } from 'lucide-react'
import { clockRemaining, colorName, opposite, turnOf, type BotMatch } from '../lib/botMatch'
import { playClockLabel, type PlayedMaterial } from '../lib/playTools'
import { pieceNames } from '../lib/position'
import { PieceArt } from './Board'
import { BotAvatar } from './BotAvatar'
import { BotEmblem } from './BotSetup'
import { Dialog } from './Dialog'

export type PlayBoardSettings = { autoQueen: boolean; premoves: boolean; showLegalMoves: boolean }
const defaultSettings: PlayBoardSettings = { autoQueen: false, premoves: false, showLegalMoves: true }
const settingsKey = 'chess-studio:play-board-settings'

export function loadPlayBoardSettings(): PlayBoardSettings {
  try {
    const settings = JSON.parse(window.localStorage.getItem(settingsKey) ?? '{}') as Partial<PlayBoardSettings>
    return {
      autoQueen: settings.autoQueen === true,
      premoves: settings.premoves === true,
      showLegalMoves: settings.showLegalMoves !== false,
    }
  } catch { return defaultSettings }
}

export function rememberPlayBoardSettings(settings: PlayBoardSettings) {
  try { window.localStorage.setItem(settingsKey, JSON.stringify(settings)) } catch { /* Settings work for the current session. */ }
}

function MatchClock({ match, color }: { match: BotMatch; color: Color }) {
  const running = !match.end && turnOf(match) === color
  const [now, setNow] = useState(() => performance.now())
  useEffect(() => {
    if (!running) return
    setNow(performance.now())
    const timer = window.setInterval(() => setNow(performance.now()), 100)
    return () => window.clearInterval(timer)
  }, [running, match.clock?.since])

  const remaining = clockRemaining(match, color, now)
  return <span role="timer" aria-label={`${colorName(color)} clock`} className="play-clock" data-running={running} data-low={remaining <= 15000}>
    {playClockLabel(remaining)}
  </span>
}

export function MatchPlayer({ match, color, material }: { match: BotMatch; color: Color; material: PlayedMaterial }) {
  const human = color === match.human
  const captures = material.captured[color]
  const lead = (color === 'w' ? 1 : -1) * material.balance
  return (
    <div className="play-player-row" data-current={!match.end && turnOf(match) === color} role="group" aria-label={human ? 'Your side' : 'Current opponent'}>
      {human ? <BotAvatar name="You" size={38} /> : <BotEmblem bot={match.bot} size={38} />}
      <div className="play-player-details">
        <div className="play-player-name"><span className={`play-player-dot ${color}`} aria-hidden="true" /><strong>{human ? 'You' : match.bot.name}</strong></div>
        <small>{human ? `${colorName(color)} · ${match.mode === 'practice' ? 'Practice' : 'Challenge'}${match.chess960 ? ' · Chess960' : ''}`
          : `${colorName(color)} · ${match.bot.rating === null ? 'Uncapped' : `Est. ${match.bot.rating}`}`}</small>
      </div>
      {captures.length > 0 && <div className="play-captures" role="group" aria-label={`${colorName(color)} captured ${captures.map((piece) => pieceNames[piece]).join(', ')}`}>
        {captures.map((piece, index) => <PieceArt key={`${piece}-${index}`} piece={piece} color={opposite(color)} />)}
      </div>}
      {lead > 0 && <span className="play-material" aria-label={`${colorName(color)} material advantage plus ${lead}`}>+{lead}</span>}
      {match.clock && <MatchClock match={match} color={color} />}
    </div>
  )
}

export const playNavigation = [
  { key: 'Home', label: 'First move', icon: ChevronsLeft },
  { key: 'ArrowLeft', label: 'Previous move', icon: ChevronLeft },
  { key: 'ArrowRight', label: 'Next move', icon: ChevronRight },
  { key: 'End', label: 'Latest move', icon: ChevronsRight },
] as const

export function BoardControls({ cursor, end, flipped, focused, allowFocus, onNavigate, onFlip, onFocus, onSettings }: {
  cursor: number; end: number; flipped: boolean; focused: boolean; allowFocus: boolean
  onNavigate: (index: number) => void; onFlip: () => void; onFocus: () => void; onSettings: () => void
}) {
  const destinations = [0, cursor - 1, cursor + 1, end]
  const disabled = [cursor === 0, cursor === 0, cursor === end, cursor === end]
  return <div className="play-board-controls">
    <div role="group" aria-label="Move navigation" className="play-transport">
      {playNavigation.map(({ key, label, icon: Icon }, index) => <button key={key} title={label} aria-label={label} type="button" className="icon-button"
        disabled={disabled[index]} onClick={() => onNavigate(destinations[index])}><Icon size={20} /></button>)}
    </div>
    <div role="group" aria-label="Board controls" className="play-board-utilities">
      <button type="button" className="icon-button" title="Flip board" aria-label="Flip board" aria-pressed={flipped} onClick={onFlip}><ArrowDownUp size={18} /></button>
      {allowFocus && <button type="button" className="icon-button" title={focused ? 'Exit focus mode' : 'Focus mode'} aria-label="Focus mode" aria-pressed={focused} onClick={onFocus}>
        {focused ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
      </button>}
      <button type="button" className="icon-button" title="Board settings" aria-label="Board settings" onClick={onSettings}><Settings2 size={19} /></button>
    </div>
  </div>
}

export function PlayBoardSettingsDialog({ settings, onChange, onClose, onAppearance }: {
  settings: PlayBoardSettings; onChange: (settings: PlayBoardSettings) => void; onClose: () => void
  onAppearance?: () => void
}) {
  const options = [
    { id: 'showLegalMoves', label: 'Show legal move markers', detail: 'Mark available squares when you select a piece.' },
    { id: 'autoQueen', label: 'Auto-queen', detail: 'Promote to a queen immediately.' },
    { id: 'premoves', label: 'Enable premoves', detail: 'Queue one move while the bot thinks.' },
  ] as const
  return <Dialog title="Board settings" onClose={onClose}>
    <div className="play-settings-list">
      {options.map(({ id, label, detail }) => <label key={id} className="play-setting">
        <span><strong>{label}</strong><small>{detail}</small></span>
        <input type="checkbox" checked={settings[id]} onChange={(event) => onChange({ ...settings, [id]: event.target.checked })} />
      </label>)}
    </div>
    <div className="dialog-actions">
      {onAppearance && <button className="button secondary" type="button" onClick={onAppearance}>Board appearance</button>}
      <button className="button primary" type="button" onClick={onClose}>Done</button>
    </div>
  </Dialog>
}
