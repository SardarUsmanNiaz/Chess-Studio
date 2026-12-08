import { useEffect, useState } from 'react'

const PARTICLES = [
  { x: -72, y: -64, color: '#81b64c', delay: 0 },
  { x: 68, y: -74, color: '#26c2a3', delay: 20 },
  { x: -94, y: -12, color: '#f59e0b', delay: 40 },
  { x: 96, y: -18, color: '#a3d96c', delay: 30 },
  { x: -48, y: -96, color: '#38bdf8', delay: 50 },
  { x: 42, y: -98, color: '#81b64c', delay: 10 },
  { x: -58, y: 44, color: '#f59e0b', delay: 60 },
  { x: 62, y: 38, color: '#26c2a3', delay: 45 },
  { x: 0, y: -108, color: '#fbbf24', delay: 15 },
  { x: -18, y: -82, color: '#81b64c', delay: 35 },
] as const

export function CelebrationBurst({ triggerKey, label }: { triggerKey?: string | number; label?: string }) {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    if (!triggerKey) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    setVisible(true)
    const timer = window.setTimeout(() => setVisible(false), 950)
    return () => window.clearTimeout(timer)
  }, [triggerKey])

  if (!visible) return null

  return (
    <div className="celebration-burst" aria-hidden="true">
      {label && <span className="celebration-badge">{label}</span>}
      {PARTICLES.map((p, idx) => (
        <span
          key={idx}
          className="celebration-spark"
          style={{
            backgroundColor: p.color,
            animationDelay: `${p.delay}ms`,
            ['--tx' as string]: `${p.x}px`,
            ['--ty' as string]: `${p.y}px`,
          }}
        />
      ))}
    </div>
  )
}
