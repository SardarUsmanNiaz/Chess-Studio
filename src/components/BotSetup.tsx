import { useEffect, useRef, useState, type FormEvent } from 'react'
import { DEFAULT_POSITION } from 'chess.js'
import { Brain, Check, Clock3, Crown, Shuffle, Trophy } from 'lucide-react'
import { TIME_CONTROLS, type BotMatch, type BotMatchSetup, type BotName, type BotRecord, type Opponent, type TimeControl } from '../lib/botMatch'
import { BOT_PERSONALITIES, pickBotBanter, type CrownLevel } from '../lib/botPersonalities'
import { BOT_ROSTER, MAIA_BOTS } from '../lib/bots'
import { chess960Fen } from '../lib/chess960'
import { loadPlaySetup, type SetupSide } from '../lib/savedBotMatch'
import { PieceArt } from './Board'
import { BotAvatar } from './BotAvatar'

export function BotEmblem({ bot, size = 40 }: { bot: Opponent; size?: number }) {
  return <BotAvatar name={bot.name} size={size} className="bot-emblem-avatar" />
}

const quickControls: readonly { id: TimeControl; short: string; label: string }[] = [
  { id: '-', short: '∞', label: 'Untimed' },
  { id: '60+0', short: '1+0', label: 'Bullet' },
  { id: '180+2', short: '3+2', label: 'Blitz' },
  { id: '300+0', short: '5+0', label: 'Blitz' },
  { id: '600+0', short: '10+0', label: 'Rapid' },
  { id: '900+10', short: '15+10', label: 'Rapid' },
]

export function BotSetup({ match, analysisFen, analysisChess960 = false, launchPosition, scout, records, crowns, earnedCrowns = 0, maxCrowns = 27, error, starting, onStart }: {
  match: BotMatch | undefined
  analysisFen: string
  analysisChess960?: boolean
  launchPosition?: { fen: string; chess960: boolean }
  scout: Opponent
  records: Partial<Record<BotName, BotRecord>>
  crowns?: Partial<Record<BotName, CrownLevel>>
  earnedCrowns?: number
  maxCrowns?: number
  error: string
  starting: boolean
  onStart: (options: BotMatchSetup, side: SetupSide) => void
}) {
  const [remembered] = useState(loadPlaySetup)
  const [source, setSource] = useState<'start' | 'analysis' | 'custom'>('start')
  const [fen, setFen] = useState('')
  const [side, setSide] = useState(remembered.side)
  const [selected, setSelected] = useState(remembered.bot)
  const [mode, setMode] = useState(remembered.mode)
  const [control, setControl] = useState(remembered.control)
  const [evaluation, setEvaluation] = useState(remembered.evaluation)
  const [chess960, setChess960] = useState(remembered.chess960)
  const bots: readonly Opponent[] = [...BOT_ROSTER, scout, ...MAIA_BOTS]
  const bot = bots.find(({ name }) => name === selected) ?? BOT_ROSTER[3]
  const options = useRef<HTMLDetailsElement>(null)
  const useChess960 = source === 'analysis' ? (launchPosition?.chess960 ?? analysisChess960) : chess960

  useEffect(() => {
    if (!launchPosition) return
    setSource('analysis')
    setSide(launchPosition.fen.split(' ')[1] === 'b' ? 'b' : 'w')
    if (options.current) options.current.open = true
  }, [launchPosition])

  function submit(event: FormEvent) {
    event.preventDefault()
    onStart({
      fen: source === 'analysis' ? (launchPosition?.fen ?? analysisFen) : source === 'custom' ? fen : useChess960 ? chess960Fen() : DEFAULT_POSITION,
      chess960: useChess960,
      human: side === 'random' ? (Math.random() < .5 ? 'w' : 'b') : side, bot, mode, control, evaluation: mode === 'practice' && evaluation,
    }, side)
  }

  return (
    <section className="panel training-panel play-setup" aria-labelledby="match-setup">
      <div className="play-setup-heading">
        <h2 id="match-setup">{match ? 'Set up your next game' : 'Choose your opponent'}</h2>
        <span id="bot-rating-caption" className="bot-crown-counter">
          <Crown size={13} aria-hidden="true" /> {earnedCrowns} / {maxCrowns} crowns · Estimated ratings
        </span>
      </div>
      <form className="training-body play-form" onSubmit={submit}>
        <fieldset className="bot-fieldset" aria-describedby="bot-rating-caption">
          <legend className="sr-only">Computer opponents</legend>
          <div className="bot-roster">
            {[...BOT_ROSTER, scout].map((option) => {
              const record = records[option.name]
              const crownCount = crowns?.[option.name] ?? 0
              return (
                <label key={option.name} className={`bot-card${option.name === 'Scout' ? ' bot-card-scout' : ''}`}>
                  <input type="radio" name="computer-bot" aria-label={`${option.name} ${option.rating ?? 'Uncapped'}`}
                    aria-describedby={record ? `bot-record-${option.name}` : undefined}
                    checked={option.name === bot.name} onChange={() => setSelected(option.name)} />
                  <span className="bot-selected-mark" aria-hidden="true"><Check size={12} strokeWidth={2.6} /></span>
                  {record?.unassistedWin && <span className="bot-record-trophy" title="Unassisted win"><Trophy size={13} aria-hidden="true" /></span>}
                  <BotEmblem bot={option} size={option.name === 'Scout' ? 32 : 34} />
                  <strong>{option.name}</strong>
                  <span className="bot-rating">{option.name === 'Scout' ? `Adaptive · Est. ${option.rating}` : option.rating ?? 'Uncapped'}</span>
                  <span className="bot-crowns" aria-hidden="true" title={`${crownCount} of 3 crowns earned`}>
                    {[1, 2, 3].map((n) => <Crown key={n} size={10} className={n <= crownCount ? 'is-earned' : ''} />)}
                  </span>
                  {record && <small className="bot-record" id={`bot-record-${option.name}`}>
                    <span aria-hidden="true">{record.wins}W {record.draws}D {record.losses}L</span>
                    <span className="sr-only">{record.wins} {record.wins === 1 ? 'win' : 'wins'}, {record.draws} {record.draws === 1 ? 'draw' : 'draws'}, {record.losses} {record.losses === 1 ? 'loss' : 'losses'}{record.unassistedWin ? ', unassisted win earned' : ''}</span>
                  </small>}
                </label>
              )
            })}
          </div>

          <div className="bot-maia-header">
            <span><Brain size={13} aria-hidden="true" /> Maia Neural · Human-Like AI</span>
            <small>Realistic human plans &amp; mistakes</small>
          </div>
          <div className="bot-roster bot-roster-maia">
            {MAIA_BOTS.map((option) => {
              const record = records[option.name]
              const crownCount = crowns?.[option.name] ?? 0
              return (
                <label key={option.name} className="bot-card bot-card-maia">
                  <input type="radio" name="computer-bot" aria-label={`${option.name} ${option.rating}`}
                    aria-describedby={record ? `bot-record-${option.name}` : undefined}
                    checked={option.name === bot.name} onChange={() => setSelected(option.name)} />
                  <span className="bot-selected-mark" aria-hidden="true"><Check size={12} strokeWidth={2.6} /></span>
                  {record?.unassistedWin && <span className="bot-record-trophy" title="Unassisted win"><Trophy size={13} aria-hidden="true" /></span>}
                  <BotEmblem bot={option} size={32} />
                  <strong>{option.name.replace('Maia ', '')}</strong>
                  <span className="bot-rating">Maia</span>
                  <span className="bot-crowns" aria-hidden="true" title={`${crownCount} of 3 crowns earned`}>
                    {[1, 2, 3].map((n) => <Crown key={n} size={10} className={n <= crownCount ? 'is-earned' : ''} />)}
                  </span>
                  {record && <small className="bot-record" id={`bot-record-${option.name}`}>
                    <span aria-hidden="true">{record.wins}W {record.draws}D {record.losses}L</span>
                  </small>}
                </label>
              )
            })}
          </div>
        </fieldset>
        <div className="bot-profile bot-showcase" aria-live="polite" aria-atomic="true">
          <BotEmblem bot={bot} size={54} />
          <div className="bot-showcase-copy">
            <div className="bot-profile-title">
              <strong>{bot.name}</strong>
              <small className="bot-style-tag">{BOT_PERSONALITIES[bot.name].style}</small>
              <span className="bot-showcase-level">{bot.level}</span>
            </div>
            <p className="bot-showcase-quote">“{pickBotBanter(bot.name, 'start')}”</p>
            <small className="bot-showcase-desc">{bot.description}</small>
          </div>
        </div>

        <div className="play-quick-row">
          <div className="play-quick-group">
            <span className="play-quick-label"><Clock3 size={13} aria-hidden="true" /> Pace</span>
            <div className="play-pill-grid" role="group" aria-label="Quick pace presets">
              {quickControls.map((preset) => (
                <button key={preset.id} type="button" className="play-quick-pill" aria-pressed={control === preset.id}
                  onClick={() => setControl(preset.id)}>
                  <strong>{preset.short}</strong><span>{preset.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="play-quick-group play-side-group">
            <span className="play-quick-label">Play as</span>
            <div className="play-side-picker" role="group" aria-label="Quick side selector">
              <button type="button" className="play-side-tile" aria-pressed={side === 'w'} title="Play as White" onClick={() => setSide('w')}>
                <PieceArt color="w" piece="k" />
              </button>
              <button type="button" className="play-side-tile" aria-pressed={side === 'random'} title="Random side" onClick={() => setSide('random')}>
                <Shuffle size={18} />
              </button>
              <button type="button" className="play-side-tile" aria-pressed={side === 'b'} title="Play as Black" onClick={() => setSide('b')}>
                <PieceArt color="b" piece="k" />
              </button>
            </div>
          </div>
        </div>
        <fieldset className="bot-fieldset bot-mode">
          <legend>Game mode</legend>
          <div className="bot-mode-choices">
            <label><input type="radio" name="bot-mode" checked={mode === 'practice'} onChange={() => setMode('practice')} />Practice</label>
            <label><input type="radio" name="bot-mode" checked={mode === 'challenge'} onChange={() => setMode('challenge')} />Challenge</label>
          </div>
          <p className="field-hint">{mode === 'practice' ? 'Use hints, take back moves, or turn on live analysis.' : 'Play independently. You can opt into live analysis during the game.'}</p>
        </fieldset>
        <details className="bot-options" ref={options}>
          <summary>Options <span>{useChess960 ? 'Chess960 · ' : ''}{TIME_CONTROLS[control].label} · {side === 'w' ? 'White' : side === 'b' ? 'Black' : 'Random side'}</span></summary>
          <div className="bot-option-fields">
            <div className="settings-grid">
              <label className="field"><span>Your side</span><select value={side} onChange={(event) => setSide(event.target.value as typeof side)}><option value="w">White</option><option value="b">Black</option><option value="random">Random</option></select></label>
              <label className="field"><span>Time control</span><select value={control} onChange={(event) => setControl(event.target.value as TimeControl)}>
                {Object.entries(TIME_CONTROLS).map(([id, preset]) => <option key={id} value={id}>{preset.label}</option>)}
              </select></label>
            </div>
            <label className="field"><span>Start from</span><select value={source} onChange={(event) => setSource(event.target.value as typeof source)}><option value="start">Starting position</option><option value="analysis">Current analysis position</option><option value="custom">Custom FEN</option></select></label>
            <label className="field"><span>Variant</span><select value={useChess960 ? 'chess960' : 'standard'} disabled={source === 'analysis'} onChange={(event) => setChess960(event.target.value === 'chess960')}><option value="standard">Standard</option><option value="chess960">Chess960</option></select></label>
            {useChess960 && <p className="field-hint">{source === 'start' && 'Start with a random back rank. '}To castle, move your king onto its rook.</p>}
            {source === 'custom' && <label className="field"><span>Starting FEN</span><textarea rows={3} aria-invalid={!!error} spellCheck={false} value={fen} onChange={(event) => setFen(event.target.value)} /></label>}
            {(source !== 'start' || useChess960) && <p className="field-hint">Bot records use finished games from the standard starting position.</p>}
            {control !== '-' && <p className="field-hint">Clocks pause when you close the app.</p>}
            {mode === 'practice' && <label className="bot-eval-option"><input type="checkbox" checked={evaluation} onChange={(event) => setEvaluation(event.target.checked)} />Start with live analysis on</label>}
          </div>
        </details>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button type="submit" className="button primary" disabled={starting}>{starting ? 'Saving current game…' : match ? 'Start new game' : 'Start game'}</button>
      </form>
    </section>
  )
}
