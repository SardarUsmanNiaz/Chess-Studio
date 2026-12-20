import { useState, type ReactNode } from 'react'
import { defaultSettings, supportsFullBuild, supportsThreads, type EngineSettings as Settings } from '../engine/service'
import { Dialog } from './Dialog'

function NumberField({ label, value, onChange, min, max, step = 1, disabled, children }: {
  label: string; value: number; onChange: (value: number) => void; min: number; max: number; step?: number; disabled?: boolean; children?: ReactNode
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <input type="number" required min={min} max={max} step={step} disabled={disabled} value={Number.isFinite(value) ? value : ''} onChange={(event) => onChange(event.target.valueAsNumber)} />
      {children}
    </label>
  )
}

export function EngineSettings({ settings, onSave, onClose }: { settings: Settings; onSave: (settings: Settings) => void; onClose: () => void }) {
  const [draft, setDraft] = useState(settings)
  const canThread = supportsThreads()
  const canFull = supportsFullBuild()
  const maxThreads = Math.min(8, navigator.hardwareConcurrency || 1)
  function update<K extends keyof Settings>(key: K, value: Settings[K]) {
    setDraft((current) => ({ ...current, [key]: value }))
  }
  return (
    <Dialog title="Engine settings" subtitle="Tune how much time and memory Stockfish uses for a position." onClose={onClose}>
      <form onSubmit={(event) => {
        event.preventDefault()
        onSave({
          ...draft,
          depth: Number.isFinite(draft.depth) ? draft.depth : settings.depth,
          seconds: Number.isFinite(draft.seconds) ? draft.seconds : settings.seconds,
          threads: canThread ? Math.min(draft.threads, maxThreads) : 1,
        })
      }}>
        <div className="settings-grid">
          <label className="field"><span>Search limit</span><select value={draft.limit} onChange={(event) => update('limit', event.target.value as Settings['limit'])}><option value="depth">Depth</option><option value="time">Time</option></select></label>
          {draft.limit === 'depth' ? <NumberField key="depth" label="Target depth" min={6} max={30} value={draft.depth} onChange={(value) => update('depth', value)} />
            : <NumberField key="time" label="Seconds per position" min={0.1} max={60} step={0.1} value={draft.seconds} onChange={(value) => update('seconds', value)} />}
          <NumberField label="Candidate lines" min={1} max={5} value={draft.lines} onChange={(value) => update('lines', value)} />
          <NumberField label="Threads" min={1} max={maxThreads} value={canThread ? draft.threads : 1} disabled={!canThread} onChange={(value) => update('threads', value)} />
          <label className="field"><span>Hash memory</span><select value={draft.hash} onChange={(event) => update('hash', Number(event.target.value))}>{[16, 32, 64, 128, 256].map((hash) => <option key={hash} value={hash}>{hash} MB</option>)}</select></label>
          <label className="field"><span>Engine build</span><select value={canFull ? draft.build : 'lite'} onChange={(event) => update('build', event.target.value as Settings['build'])}><option value="lite">Stockfish Lite</option><option value="full" disabled={!canFull}>{canFull ? 'Stockfish Full' : 'Stockfish Full (Local dev only)'}</option></select></label>
        </div>
        {!canThread && <p className="field-hint">This browser session supports one engine thread.</p>}
        <p className="field-hint">{canFull ? 'Lite starts faster. Full uses the larger Stockfish network.' : 'Stockfish 18 Lite NNUE (3400+ Elo) is bundled for fast web loading.'}</p>
        <div className="dialog-actions settings-actions">
          <button type="button" className="text-button" onClick={() => setDraft(defaultSettings)}>Restore defaults</button>
          <button type="submit" className="button primary">Apply settings</button>
        </div>
      </form>
    </Dialog>
  )
}
