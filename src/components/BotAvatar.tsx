import type { BotName } from '../lib/botMatch'

type AvatarKind = BotName | 'Coach' | 'You'

const palette: Record<AvatarKind, { bg1: string; bg2: string; ring: string; skin: string; hair: string; accent: string; shirt: string }> = {
  Pip: { bg1: '#1e3a29', bg2: '#2d6a4f', ring: '#52b788', skin: '#f5cfa0', hair: '#6c4127', accent: '#74c69d', shirt: '#40916c' },
  Fern: { bg1: '#134e4a', bg2: '#0f766e', ring: '#2dd4bf', skin: '#e8bc94', hair: '#2c1f1a', accent: '#5eead4', shirt: '#115e59' },
  Rowan: { bg1: '#451a03', bg2: '#92400e', ring: '#f59e0b', skin: '#f1c29b', hair: '#7c2d12', accent: '#fbbf24', shirt: '#b45309' },
  Sable: { bg1: '#1e293b', bg2: '#334155', ring: '#94a3b8', skin: '#d8a47f', hair: '#0f172a', accent: '#cbd5e1', shirt: '#475569' },
  Ember: { bg1: '#450a0a', bg2: '#991b1b', ring: '#f87171', skin: '#f2c199', hair: '#1c1917', accent: '#fca5a5', shirt: '#dc2626' },
  Atlas: { bg1: '#1e1b4b', bg2: '#3730a3', ring: '#818cf8', skin: '#e5b892', hair: '#cbd5e1', accent: '#c7d2fe', shirt: '#4338ca' },
  Nova: { bg1: '#2e1065', bg2: '#6d28d9', ring: '#c084fc', skin: '#c99372', hair: '#1e1b4b', accent: '#e9d5ff', shirt: '#7c3aed' },
  Scout: { bg1: '#172554', bg2: '#1d4ed8', ring: '#60a5fa', skin: '#f0c4a0', hair: '#451a03', accent: '#93c5fd', shirt: '#2563eb' },
  Stockfish: { bg1: '#052e16', bg2: '#166534', ring: '#4ade80', skin: '#dcfce7', hair: '#14532d', accent: '#86efac', shirt: '#15803d' },
  'Maia 1100': { bg1: '#064e3b', bg2: '#047857', ring: '#34d399', skin: '#f1c7a4', hair: '#064e3b', accent: '#6ee7b7', shirt: '#059669' },
  'Maia 1300': { bg1: '#164e63', bg2: '#0e7490', ring: '#22d3ee', skin: '#e8bc94', hair: '#164e63', accent: '#67e8f9', shirt: '#0891b2' },
  'Maia 1500': { bg1: '#1e3a8a', bg2: '#1d4ed8', ring: '#60a5fa', skin: '#f2c6a0', hair: '#1e3a8a', accent: '#93c5fd', shirt: '#2563eb' },
  'Maia 1700': { bg1: '#4c1d95', bg2: '#6d28d9', ring: '#a78bfa', skin: '#d8a47f', hair: '#2e1065', accent: '#c4b5fd', shirt: '#7c3aed' },
  'Maia 1900': { bg1: '#701a75', bg2: '#a21caf', ring: '#e879f9', skin: '#f0c4a0', hair: '#4a044e', accent: '#f5d0fe', shirt: '#c026d3' },
  Coach: { bg1: '#1a2e1a', bg2: '#3b6e28', ring: '#81b64c', skin: '#f2c6a0', hair: '#4b3621', accent: '#b7e488', shirt: '#2f5a1e' },
  You: { bg1: '#262421', bg2: '#3d3934', ring: '#81b64c', skin: '#e9c49d', hair: '#272420', accent: '#81b64c', shirt: '#5d9948' },
}

export function BotAvatar({ name, size = 44, className = '' }: { name: AvatarKind; size?: number; className?: string }) {
  const c = palette[name] ?? palette.Sable
  const gradId = `av-${name}`

  return (
    <span
      className={`bot-avatar ${className}`}
      style={{ width: size, height: size, borderColor: c.ring }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 64 64" width="100%" height="100%">
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={c.bg1} />
            <stop offset="100%" stopColor={c.bg2} />
          </linearGradient>
        </defs>
        <rect width="64" height="64" fill={`url(#${gradId})`} />
        <circle cx="52" cy="12" r="18" fill={c.accent} opacity="0.14" />

        {name === 'Stockfish' ? (
          /* Sleek Neural Engine Core */
          <g>
            <rect x="16" y="16" width="32" height="32" rx="8" fill="#0d2616" stroke={c.ring} strokeWidth="2.4" />
            <circle cx="32" cy="32" r="9" fill={c.accent} opacity="0.22" />
            <circle cx="32" cy="32" r="5" fill={c.ring} />
            <path d="M32 8v8M32 48v8M8 32h8M48 32h8M22 10v6M42 10v6M22 48v6M42 48v6" stroke={c.ring} strokeWidth="2.2" strokeLinecap="round" />
          </g>
        ) : name.startsWith('Maia') ? (
          /* Maia Human-Like Neural Network Constellation */
          <g>
            <polygon points="32,10 51,21 51,43 32,54 13,43 13,21" fill="rgba(0,0,0,0.28)" stroke={c.ring} strokeWidth="2.2" />
            <path d="M32 10 L32 32 L51 21 M32 32 L51 43 M32 32 L32 54 M32 32 L13 43 M32 32 L13 21" stroke={c.accent} strokeWidth="1.5" opacity="0.55" />
            <circle cx="32" cy="32" r="6.5" fill={c.ring} />
            <circle cx="32" cy="32" r="2.6" fill="#ffffff" />
            <circle cx="32" cy="13" r="3" fill={c.accent} />
            <circle cx="48" cy="22" r="2.6" fill={c.accent} />
            <circle cx="48" cy="42" r="2.6" fill={c.accent} />
            <circle cx="32" cy="51" r="3" fill={c.accent} />
            <circle cx="16" cy="42" r="2.6" fill={c.accent} />
            <circle cx="16" cy="22" r="2.6" fill={c.accent} />
          </g>
        ) : (
          /* Expressive Editorial Character Portrait */
          <g>
            {/* Shoulders */}
            <path d="M10 64c2-13 11-19 22-19s20 6 22 19z" fill={c.shirt} />
            <path d="M24 45l8 9 8-9" fill="none" stroke={c.accent} strokeWidth="2" opacity="0.7" />
            {/* Neck & Head */}
            <rect x="27" y="37" width="10" height="10" rx="4" fill={c.skin} />
            <ellipse cx="32" cy="29" rx="12.5" ry="14" fill={c.skin} />

            {/* Hair / Headgear per personality */}
            {name === 'Pip' && (
              <g>
                <path d="M19 26c1-10 8-14 13-14s12 4 13 14c-4-4-22-4-26 0z" fill={c.ring} />
                <path d="M18 25h28" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" opacity="0.85" />
              </g>
            )}
            {name === 'Fern' && (
              <g>
                <path d="M19 28c0-11 6-16 13-16s13 5 13 16c-3-6-8-8-13-8s-10 2-13 8z" fill={c.hair} />
                <rect x="22" y="26" width="8.5" height="6" rx="2.5" fill="none" stroke="#ffffff" strokeWidth="1.8" />
                <rect x="33.5" y="26" width="8.5" height="6" rx="2.5" fill="none" stroke="#ffffff" strokeWidth="1.8" />
                <path d="M30.5 29h3" stroke="#ffffff" strokeWidth="1.6" />
              </g>
            )}
            {name === 'Rowan' && (
              <g>
                <path d="M19 27c1-10 6-15 13-15s12 5 13 15l-4-5-5 3-4-4-4 4-5-3z" fill={c.hair} />
                <path d="M26 11l6-4 6 4" fill="none" stroke={c.accent} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
              </g>
            )}
            {name === 'Sable' && (
              <g>
                <path d="M19.5 26c0-9 5.5-14 12.5-14s12.5 5 12.5 14c-4-3.5-21-3.5-25 0z" fill={c.hair} />
                <path d="M24 38c3 2.5 13 2.5 16 0" fill="none" stroke={c.hair} strokeWidth="2.4" strokeLinecap="round" opacity="0.65" />
              </g>
            )}
            {name === 'Ember' && (
              <g>
                <path d="M19 26c1-9 5-15 13-16 2 4 6 2 9 1 3 4 4 9 4 15-5-4-20-4-26 0z" fill={c.hair} />
                <path d="M23 15l4-7 5 5 5-6 4 8" fill={c.ring} stroke={c.accent} strokeWidth="1.2" strokeLinejoin="round" />
              </g>
            )}
            {name === 'Atlas' && (
              <g>
                <path d="M19 26c1-10 6-14 13-14s12 4 13 14c-4-4-22-4-26 0z" fill={c.hair} />
                <path d="M20 19c4-3 20-3 24 0" fill="none" stroke="#fbbf24" strokeWidth="2.4" strokeLinecap="round" />
              </g>
            )}
            {name === 'Nova' && (
              <g>
                <path d="M19 27c0-11 6-16 13-16s13 5 13 16c-4-5-22-5-26 0z" fill={c.hair} />
                <rect x="21" y="25.5" width="22" height="6.5" rx="3.2" fill={c.accent} opacity="0.9" />
              </g>
            )}
            {name === 'Scout' && (
              <g>
                <path d="M18 24c2-9 7-13 14-13s12 4 14 13c-5-3-23-3-28 0z" fill={c.hair} />
                <circle cx="32" cy="17" r="3" fill={c.accent} />
              </g>
            )}
            {name === 'Coach' && (
              <g>
                <path d="M19 26c1-10 6-14 13-14s12 4 13 14c-4-4-22-4-26 0z" fill={c.hair} />
                {/* Coach Headset + Glasses */}
                <path d="M17 28c0-9 6.5-15 15-15s15 6 15 15" fill="none" stroke={c.ring} strokeWidth="2.8" />
                <rect x="15" y="25" width="4" height="9" rx="2" fill={c.ring} />
                <rect x="45" y="25" width="4" height="9" rx="2" fill={c.ring} />
                <circle cx="27" cy="29" r="3.6" fill="none" stroke="#ffffff" strokeWidth="1.7" />
                <circle cx="37" cy="29" r="3.6" fill="none" stroke="#ffffff" strokeWidth="1.7" />
                <path d="M30.6 29h2.8" stroke="#ffffff" strokeWidth="1.6" />
              </g>
            )}
            {name === 'You' && (
              <path d="M19.5 26c1-9 6-13.5 12.5-13.5S43.5 17 44.5 26c-4-3.5-21-3.5-25 0z" fill={c.hair} />
            )}

            {/* Eyes & Friendly/Focused Expression */}
            {name !== 'Nova' && (
              <g fill="#1c1917">
                <circle cx="27.2" cy="29.2" r="1.6" />
                <circle cx="36.8" cy="29.2" r="1.6" />
              </g>
            )}
            <path
              d={name === 'Ember' || name === 'Sable' ? 'M28 36.2c2.5.8 5.5.8 8 0' : 'M27.5 35.5c2.2 2.4 6.8 2.4 9 0'}
              fill="none" stroke="#6b3e26" strokeWidth="1.8" strokeLinecap="round"
            />
          </g>
        )}
      </svg>
    </span>
  )
}
