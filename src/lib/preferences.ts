import { playMoveSound, type MoveSoundContext } from './audio'

export const boardThemes = {
  club: 'Club green', slate: 'Slate blue', olive: 'Olive', walnut: 'Walnut', ink: 'Ink violet', clay: 'Fired clay',
} as const

export const coordinateLayouts = { inside: 'Inside squares', edge: 'On the frame', hidden: 'Hidden' } as const
export const boardSizes = { compact: 'Compact', balanced: 'Balanced', large: 'Large' } as const
export const pieceAnimations = { off: 'Off', fast: 'Fast', smooth: 'Smooth', slow: 'Slow' } as const
export const pieceSets = { classic: 'Classic', neo: 'Neo', staunton: 'Staunton', studio: 'Studio' } as const

export type BoardDisplay = {
  coordinates: keyof typeof coordinateLayouts
  size: keyof typeof boardSizes
  animation: keyof typeof pieceAnimations
  pieces: keyof typeof pieceSets
  highlightLastMove: boolean
}

export const defaultBoardDisplay: BoardDisplay = {
  coordinates: 'inside', size: 'balanced', animation: 'smooth', pieces: 'neo', highlightLastMove: true,
}

export type LinkedAccounts = {
  chesscom?: string
  lichess?: string
}

export type Preferences = {
  theme: 'dark' | 'light' | 'system'
  board: keyof typeof boardThemes
  boardDisplay?: BoardDisplay
  sound: boolean
  soundVolume?: number
  autoReview: boolean
  linkedAccounts?: LinkedAccounts
}

export const defaultPreferences: Preferences = { theme: 'dark', board: 'club', sound: true, soundVolume: 0.85, autoReview: false }

let currentVolume = 0.85
export function setGlobalSoundVolume(volume: number) {
  currentVolume = Math.max(0, Math.min(1, volume))
}

export function moveSound(enabled: boolean, context: MoveSoundContext | boolean = false) {
  playMoveSound(enabled, context, currentVolume)
}
