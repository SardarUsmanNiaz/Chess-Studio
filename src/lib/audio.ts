export type ChessSoundEvent =
  | 'move'
  | 'capture'
  | 'castle'
  | 'check'
  | 'promote'
  | 'illegal'
  | 'gameStart'
  | 'gameEnd'
  | 'lowTime'
  | 'brilliant'
  | 'correct'
  | 'wrong'

export type MoveSoundContext = {
  san?: string
  captured?: boolean
  check?: boolean
  castle?: boolean
  promotion?: boolean
}

let audioContext: AudioContext | undefined
let noiseBuffer: AudioBuffer | undefined

function getContext(): AudioContext | undefined {
  if (typeof AudioContext === 'undefined') return undefined
  audioContext ??= new AudioContext()
  if (audioContext.state === 'suspended') void audioContext.resume().catch(() => {})
  return audioContext
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) return noiseBuffer
  const length = Math.floor(ctx.sampleRate * 0.14)
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < length; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.024))
  }
  noiseBuffer = buffer
  return buffer
}

function woodTap(ctx: AudioContext, at: number, freq: number, endFreq: number, gainPeak: number, filterFreq: number, volume: number) {
  const osc = ctx.createOscillator()
  const oscGain = ctx.createGain()
  osc.type = 'triangle'
  osc.frequency.setValueAtTime(freq, at)
  osc.frequency.exponentialRampToValueAtTime(endFreq, at + 0.048)
  oscGain.gain.setValueAtTime(0.0001, at)
  oscGain.gain.linearRampToValueAtTime(gainPeak * volume, at + 0.004)
  oscGain.gain.exponentialRampToValueAtTime(0.0008, at + 0.068)
  osc.connect(oscGain).connect(ctx.destination)
  osc.start(at)
  osc.stop(at + 0.075)

  const noise = ctx.createBufferSource()
  noise.buffer = getNoiseBuffer(ctx)
  const filter = ctx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.setValueAtTime(filterFreq, at)
  filter.Q.setValueAtTime(2.2, at)
  const noiseGain = ctx.createGain()
  noiseGain.gain.setValueAtTime(gainPeak * 0.72 * volume, at)
  noiseGain.gain.exponentialRampToValueAtTime(0.0008, at + 0.055)
  noise.connect(filter).connect(noiseGain).connect(ctx.destination)
  noise.start(at)
  noise.stop(at + 0.065)
}

function tone(ctx: AudioContext, at: number, freq: number, duration: number, type: OscillatorType, gainPeak: number, volume: number, endFreq?: number) {
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, at)
  if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, at + duration)
  gain.gain.setValueAtTime(0.0001, at)
  gain.gain.linearRampToValueAtTime(gainPeak * volume, at + 0.008)
  gain.gain.exponentialRampToValueAtTime(0.0008, at + duration)
  osc.connect(gain).connect(ctx.destination)
  osc.start(at)
  osc.stop(at + duration + 0.015)
}

export function classifyMoveSound(context: MoveSoundContext): ChessSoundEvent {
  const san = context.san ?? ''
  if (context.promotion || san.includes('=')) return 'promote'
  if (context.check || san.includes('+') || san.includes('#')) return 'check'
  if (context.castle || san.startsWith('O-O')) return 'castle'
  if (context.captured || san.includes('x')) return 'capture'
  return 'move'
}

export function playChessSound(enabled: boolean, event: ChessSoundEvent, volume = 0.85) {
  if (!enabled || volume <= 0) return
  try {
    const ctx = getContext()
    if (!ctx) return
    const v = Math.max(0.05, Math.min(1, volume))
    const now = ctx.currentTime
    switch (event) {
      case 'move':
        woodTap(ctx, now, 340, 118, 0.22, 1350, v)
        break
      case 'capture':
        woodTap(ctx, now, 255, 72, 0.3, 1950, v)
        woodTap(ctx, now + 0.014, 520, 180, 0.14, 2400, v)
        break
      case 'castle':
        woodTap(ctx, now, 345, 120, 0.2, 1300, v)
        woodTap(ctx, now + 0.085, 305, 105, 0.22, 1180, v)
        break
      case 'check':
        woodTap(ctx, now, 310, 110, 0.2, 1500, v)
        tone(ctx, now + 0.01, 740, 0.14, 'sine', 0.15, v, 620)
        tone(ctx, now + 0.01, 1110, 0.11, 'triangle', 0.07, v, 980)
        break
      case 'promote':
        woodTap(ctx, now, 340, 125, 0.18, 1400, v)
        tone(ctx, now + 0.02, 523.25, 0.12, 'triangle', 0.14, v)
        tone(ctx, now + 0.09, 783.99, 0.19, 'triangle', 0.16, v)
        break
      case 'illegal':
        tone(ctx, now, 165, 0.07, 'sawtooth', 0.09, v, 115)
        tone(ctx, now + 0.08, 135, 0.08, 'sawtooth', 0.08, v, 95)
        break
      case 'lowTime':
        tone(ctx, now, 880, 0.045, 'sine', 0.12, v, 660)
        break
      case 'gameStart':
        tone(ctx, now, 440, 0.12, 'triangle', 0.11, v)
        tone(ctx, now + 0.07, 554.37, 0.14, 'triangle', 0.11, v)
        break
      case 'gameEnd':
        tone(ctx, now, 392, 0.18, 'triangle', 0.13, v)
        tone(ctx, now + 0.09, 493.88, 0.2, 'triangle', 0.13, v)
        tone(ctx, now + 0.18, 587.33, 0.3, 'triangle', 0.14, v)
        break
      case 'brilliant':
        tone(ctx, now, 659.25, 0.12, 'sine', 0.13, v)
        tone(ctx, now + 0.07, 880, 0.15, 'sine', 0.14, v)
        tone(ctx, now + 0.14, 1318.5, 0.24, 'triangle', 0.12, v)
        break
      case 'correct':
        tone(ctx, now, 523.25, 0.1, 'sine', 0.13, v)
        tone(ctx, now + 0.075, 659.25, 0.16, 'sine', 0.15, v)
        break
      case 'wrong':
        tone(ctx, now, 220, 0.12, 'triangle', 0.14, v, 175)
        tone(ctx, now + 0.09, 175, 0.16, 'triangle', 0.13, v, 138)
        break
    }
  } catch {
    // Audio may be unavailable in a restricted browser session.
  }
}

export function playMoveSound(enabled: boolean, context: MoveSoundContext | boolean = false, volume = 0.85) {
  const event = typeof context === 'boolean'
    ? (context ? 'capture' : 'move')
    : classifyMoveSound(context)
  playChessSound(enabled, event, volume)
}
