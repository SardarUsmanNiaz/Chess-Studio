import { useState } from 'react'
import { MessageSquare, Send, Settings2, Sparkles, X } from 'lucide-react'
import {
  askAiCoach,
  defaultModelForProvider,
  loadAiCoachConfig,
  saveAiCoachConfig,
  type AiCoachConfig,
  type AiCoachProvider,
  type CoachMessage,
  type CoachPositionContext,
} from '../lib/aiCoach'
import type { CoachArrow } from '../lib/positionalCoach'
import { BotAvatar } from './BotAvatar'
import './coachChat.css'

const QUICK_PROMPTS = [
  'Why is this move bad or good?',
  'What is the main positional plan here?',
  'Explain Stockfish’s best line',
] as const

export function CoachChatDrawer({
  context,
  onArrows,
  onClose,
}: {
  context: CoachPositionContext
  onArrows?: (arrows: CoachArrow[]) => void
  onClose: () => void
}) {
  const [config, setConfig] = useState<AiCoachConfig>(loadAiCoachConfig)
  const [showSettings, setShowSettings] = useState(false)
  const [messages, setMessages] = useState<CoachMessage[]>([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  function updateConfig(patch: Partial<AiCoachConfig>) {
    setConfig((prev) => {
      const next = { ...prev, ...patch }
      saveAiCoachConfig(next)
      return next
    })
  }

  async function submit(questionText: string) {
    const trimmed = questionText.trim()
    if (!trimmed || busy) return
    setError('')
    const userMsg: CoachMessage = { id: `u-${Date.now()}`, role: 'user', text: trimmed, arrows: [] }
    const nextHistory = [...messages, userMsg]
    setMessages(nextHistory)
    setInput('')
    setBusy(true)
    try {
      const reply = await askAiCoach(trimmed, context, config, messages)
      const assistantMsg: CoachMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: reply.text,
        arrows: reply.arrows,
      }
      setMessages([...nextHistory, assistantMsg])
      if (reply.arrows.length && onArrows) onArrows(reply.arrows)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Coach could not answer right now.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="panel coach-chat-drawer" aria-label="Ask AI Coach">
      <div className="coach-chat-head">
        <div className="coach-chat-title">
          <BotAvatar name="Coach" size={34} />
          <div>
            <h3>Ask Chess Coach</h3>
            <small>
              {config.provider === 'offline'
                ? 'Local Stockfish Coach (no API key needed)'
                : `${config.provider.toUpperCase()} · ${config.model}`}
            </small>
          </div>
        </div>
        <div className="coach-chat-head-actions">
          <button
            type="button"
            className="icon-button"
            aria-label="Configure AI Coach provider"
            title="Configure AI provider (Gemini / OpenAI / Ollama)"
            aria-pressed={showSettings}
            onClick={() => setShowSettings((s) => !s)}
          >
            <Settings2 size={16} />
          </button>
          <button type="button" className="icon-button" aria-label="Close Ask Coach" onClick={onClose}>
            <X size={16} />
          </button>
        </div>
      </div>

      {showSettings && (
        <div className="coach-chat-settings">
          <label>
            <span>Provider (BYOK — stays in your browser)</span>
            <select
              value={config.provider}
              onChange={(e) => {
                const provider = e.target.value as AiCoachProvider
                updateConfig({ provider, model: defaultModelForProvider(provider) })
              }}
            >
              <option value="offline">Built-in Offline Coach (Free, Local)</option>
              <option value="gemini">Google Gemini API (BYOK)</option>
              <option value="openai">OpenAI API (BYOK)</option>
              <option value="ollama">Local Ollama (100% Private)</option>
            </select>
          </label>
          {config.provider !== 'offline' && (
            <>
              <label>
                <span>Model</span>
                <input
                  type="text"
                  value={config.model}
                  onChange={(e) => updateConfig({ model: e.target.value })}
                />
              </label>
              {config.provider === 'ollama' ? (
                <label>
                  <span>Ollama endpoint</span>
                  <input
                    type="url"
                    value={config.ollamaUrl}
                    onChange={(e) => updateConfig({ ollamaUrl: e.target.value })}
                    placeholder="http://localhost:11434"
                  />
                </label>
              ) : (
                <label>
                  <span>API key (stored only in localStorage)</span>
                  <input
                    type="password"
                    value={config.apiKey}
                    onChange={(e) => updateConfig({ apiKey: e.target.value })}
                    placeholder={config.provider === 'gemini' ? 'AIza...' : 'sk-...'}
                  />
                </label>
              )}
            </>
          )}
        </div>
      )}

      <div className="coach-chat-prompts" role="group" aria-label="Quick coach questions">
        {QUICK_PROMPTS.map((prompt) => (
          <button key={prompt} type="button" className="coach-prompt-chip" onClick={() => void submit(prompt)} disabled={busy}>
            <Sparkles size={12} /> {prompt}
          </button>
        ))}
      </div>

      <div className="coach-chat-messages" aria-live="polite">
        {messages.length === 0 ? (
          <p className="coach-chat-empty">
            <MessageSquare size={15} /> Ask anything about this exact position ({context.turn} to move{context.evaluation ? `, ${context.evaluation}` : ''}).
          </p>
        ) : (
          messages.map((msg) => (
            <div key={msg.id} className="coach-chat-msg" data-role={msg.role}>
              <p>{msg.text}</p>
              {msg.arrows.length > 0 && onArrows && (
                <button type="button" className="coach-arrow-btn" onClick={() => onArrows(msg.arrows)}>
                  Show {msg.arrows.length} board {msg.arrows.length === 1 ? 'arrow' : 'arrows'}
                </button>
              )}
            </div>
          ))
        )}
        {busy && <p className="coach-chat-busy">Coach is thinking…</p>}
        {error && <p className="form-error" role="alert">{error}</p>}
      </div>

      <form
        className="coach-chat-form"
        onSubmit={(event) => {
          event.preventDefault()
          void submit(input)
        }}
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask why a move works, threats, or plans…"
          aria-label="Ask coach question"
        />
        <button type="submit" className="button primary" disabled={busy || !input.trim()} aria-label="Send question">
          <Send size={15} />
        </button>
      </form>
    </section>
  )
}
