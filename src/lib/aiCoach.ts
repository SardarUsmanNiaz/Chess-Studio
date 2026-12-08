import type { CoachArrow } from './positionalCoach'

export type AiCoachProvider = 'offline' | 'gemini' | 'openai' | 'ollama'

export type AiCoachConfig = {
  provider: AiCoachProvider
  apiKey: string
  model: string
  ollamaUrl: string
}

export type CoachMessage = {
  id: string
  role: 'user' | 'assistant'
  text: string
  arrows: CoachArrow[]
}

export type CoachPositionContext = {
  fen: string
  turn: 'White' | 'Black'
  playedSan?: string
  bestSan?: string
  grade?: string
  evaluation?: string
  pvLine?: string
  motif?: string
  coachExplanation?: string
}

const STORAGE_KEY = 'chess-studio:ai-coach-config'

export const defaultAiCoachConfig: AiCoachConfig = {
  provider: 'offline',
  apiKey: '',
  model: 'gemini-2.5-flash',
  ollamaUrl: 'http://localhost:11434',
}

export function loadAiCoachConfig(): AiCoachConfig {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return defaultAiCoachConfig
    const parsed = JSON.parse(raw) as Partial<AiCoachConfig>
    return {
      provider: parsed.provider ?? 'offline',
      apiKey: parsed.apiKey ?? '',
      model: parsed.model ?? defaultModelForProvider(parsed.provider ?? 'offline'),
      ollamaUrl: parsed.ollamaUrl ?? 'http://localhost:11434',
    }
  } catch {
    return defaultAiCoachConfig
  }
}

export function saveAiCoachConfig(config: AiCoachConfig) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(config))
  } catch { /* ignore storage quota errors */ }
}

export function defaultModelForProvider(provider: AiCoachProvider): string {
  if (provider === 'gemini') return 'gemini-2.5-flash'
  if (provider === 'openai') return 'gpt-4o-mini'
  if (provider === 'ollama') return 'llama3.2'
  return 'local-stockfish'
}

export function extractCoachArrows(text: string): CoachArrow[] {
  const arrows: CoachArrow[] = []
  const seen = new Set<string>()
  const pattern = /\[([a-h][1-8])\s*(?:->|→)\s*([a-h][1-8])\]/gi
  let match: RegExpExecArray | null
  while ((match = pattern.exec(text)) !== null) {
    const startSquare = match[1].toLowerCase()
    const endSquare = match[2].toLowerCase()
    const key = `${startSquare}-${endSquare}`
    if (!seen.has(key) && startSquare !== endSquare) {
      seen.add(key)
      arrows.push({ startSquare, endSquare, color: '#52b1e6' })
    }
  }
  return arrows
}

export function buildCoachSystemPrompt(ctx: CoachPositionContext): string {
  const parts = [
    'You are Chess Studio Grandmaster Coach. Explain chess positions clearly, concisely (3–5 sentences), and practically for improving club players.',
    'Whenever you highlight a key move or maneuver, optionally embed up to 2 board arrows using exact syntax [e2->e4] so the UI can draw them on the chessboard.',
    `Position FEN: ${ctx.fen}`,
    `Side to move: ${ctx.turn}`,
  ]
  if (ctx.evaluation) parts.push(`Stockfish evaluation: ${ctx.evaluation}`)
  if (ctx.playedSan) parts.push(`Played move: ${ctx.playedSan}${ctx.grade ? ` (${ctx.grade})` : ''}`)
  if (ctx.bestSan) parts.push(`Stockfish best move: ${ctx.bestSan}`)
  if (ctx.pvLine) parts.push(`Principal variation: ${ctx.pvLine}`)
  if (ctx.motif) parts.push(`Detected motif: ${ctx.motif}`)
  if (ctx.coachExplanation) parts.push(`Engine telemetry summary: ${ctx.coachExplanation}`)
  return parts.join('\n')
}

export function answerOfflineCoach(question: string, ctx: CoachPositionContext): string {
  const q = question.toLowerCase()
  const lines: string[] = []

  if (q.includes('why') && (q.includes('bad') || q.includes('mistake') || q.includes('blunder') || q.includes('wrong'))) {
    if (ctx.coachExplanation) lines.push(ctx.coachExplanation)
    if (ctx.bestSan && ctx.playedSan && ctx.bestSan !== ctx.playedSan) {
      lines.push(`Comparing ${ctx.playedSan} against Stockfish’s top choice ${ctx.bestSan}: ${ctx.bestSan} keeps better coordination and avoids conceding the initiative (${ctx.evaluation ?? 'eval balanced'}).`)
    }
    if (ctx.pvLine) lines.push(`Key continuation to study: ${ctx.pvLine}.`)
    return lines.join(' ') || `In this position (${ctx.evaluation ?? 'balanced'}), ${ctx.bestSan ?? 'active piece play'} keeps your pieces coordinated and prevents tactical counterplay.`
  }

  if (q.includes('plan') || q.includes('idea') || q.includes('strategy') || q.includes('next')) {
    lines.push(`For ${ctx.turn}, the main practical plan is built around ${ctx.bestSan ? `playing ${ctx.bestSan}` : 'improving your least active piece and protecting king safety'}.`)
    if (ctx.motif) lines.push(`Watch for the recurring "${ctx.motif}" theme here.`)
    if (ctx.pvLine) lines.push(`Stockfish’s model line runs ${ctx.pvLine} (${ctx.evaluation ?? 'even'}).`)
    lines.push('Ask yourself: which piece is doing the least, and what is your opponent threatening next?')
    return lines.join(' ')
  }

  if (ctx.coachExplanation) lines.push(ctx.coachExplanation)
  if (ctx.bestSan) lines.push(`Stockfish prefers ${ctx.bestSan}${ctx.evaluation ? ` (${ctx.evaluation})` : ''}.`)
  if (ctx.pvLine) lines.push(`Model continuation: ${ctx.pvLine}.`)
  if (!lines.length) {
    lines.push(`It is ${ctx.turn} to move. Look for checks, captures, and forcing threats first, then improve your worst-placed piece.`)
  }
  return lines.join(' ')
}

export async function askAiCoach(
  question: string,
  ctx: CoachPositionContext,
  config: AiCoachConfig,
  history: readonly CoachMessage[] = [],
  fetchImpl: typeof fetch = fetch,
): Promise<{ text: string; arrows: CoachArrow[] }> {
  if (config.provider === 'offline' || (config.provider !== 'ollama' && !config.apiKey.trim())) {
    const text = answerOfflineCoach(question, ctx)
    return { text, arrows: extractCoachArrows(text) }
  }

  const systemPrompt = buildCoachSystemPrompt(ctx)

  if (config.provider === 'gemini') {
    const model = config.model.trim() || 'gemini-2.5-flash'
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(config.apiKey.trim())}`
    const contents = [
      ...history.slice(-6).map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.text }] })),
      { role: 'user', parts: [{ text: question }] },
    ]
    const res = await fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents,
        generationConfig: { temperature: 0.4, maxOutputTokens: 320 },
      }),
    })
    if (!res.ok) throw new Error(`Gemini API returned ${res.status}. Check your API key and model name.`)
    const json = await res.json() as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> }
    const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('').trim()
    if (!text) throw new Error('Gemini returned an empty response.')
    return { text, arrows: extractCoachArrows(text) }
  }

  if (config.provider === 'openai') {
    const model = config.model.trim() || 'gpt-4o-mini'
    const res = await fetchImpl('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey.trim()}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.4,
        max_tokens: 320,
        messages: [
          { role: 'system', content: systemPrompt },
          ...history.slice(-6).map((m) => ({ role: m.role, content: m.text })),
          { role: 'user', content: question },
        ],
      }),
    })
    if (!res.ok) throw new Error(`OpenAI API returned ${res.status}. Check your API key and model name.`)
    const json = await res.json() as { choices?: Array<{ message?: { content?: string } }> }
    const text = json.choices?.[0]?.message?.content?.trim()
    if (!text) throw new Error('OpenAI returned an empty response.')
    return { text, arrows: extractCoachArrows(text) }
  }

  // Local Ollama
  const baseUrl = (config.ollamaUrl.trim() || 'http://localhost:11434').replace(/\/$/, '')
  const res = await fetchImpl(`${baseUrl}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: config.model.trim() || 'llama3.2',
      stream: false,
      messages: [
        { role: 'system', content: systemPrompt },
        ...history.slice(-6).map((m) => ({ role: m.role, content: m.text })),
        { role: 'user', content: question },
      ],
    }),
  })
  if (!res.ok) throw new Error(`Ollama returned ${res.status}. Ensure Ollama is running locally with CORS enabled.`)
  const json = await res.json() as { message?: { content?: string } }
  const text = json.message?.content?.trim()
  if (!text) throw new Error('Ollama returned an empty response.')
  return { text, arrows: extractCoachArrows(text) }
}
