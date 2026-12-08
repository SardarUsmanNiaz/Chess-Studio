import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react'
import {
  Activity, BookOpen, Brain, ChartNoAxesColumnIncreasing, Crosshair, Crown, Eye,
  Flame, Gamepad2, GitBranch, GraduationCap, House, Layers, LibraryBig, Link2,
  Moon, Radio, ScanLine, Search, Settings2, Sparkles, Sun, X,
} from 'lucide-react'
import './commandPalette.css'

export type CommandItem = {
  id: string
  label: string
  description: string
  category: 'Play' | 'Training' | 'Analysis & Review' | 'Workspace'
  keywords: string
  icon: ComponentType<{ size?: number }>
  run: () => void
}

export function CommandPalette({
  items,
  onClose,
}: {
  items: readonly CommandItem[]
  onClose: () => void
}) {
  const [query, setQuery] = useState('')
  const [cursor, setCursor] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  const filtered = useMemo(() => {
    const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
    if (!terms.length) return items
    return items.filter((item) => {
      const hay = `${item.label} ${item.description} ${item.category} ${item.keywords}`.toLowerCase()
      return terms.every((t) => hay.includes(t))
    })
  }, [items, query])

  useEffect(() => {
    setCursor(0)
  }, [query])

  function activate(item?: CommandItem) {
    if (!item) return
    onClose()
    item.run()
  }

  return (
    <div
      className="cmd-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Quick Jump command palette"
      onClick={(e) => { if (e.target === e.currentTarget) onClose() }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') { e.preventDefault(); onClose() }
        else if (e.key === 'ArrowDown') { e.preventDefault(); setCursor((c) => Math.min(Math.max(0, filtered.length - 1), c + 1)) }
        else if (e.key === 'ArrowUp') { e.preventDefault(); setCursor((c) => Math.max(0, c - 1)) }
        else if (e.key === 'Enter') { e.preventDefault(); activate(filtered[cursor]) }
      }}
    >
      <div className="cmd-panel">
        <div className="cmd-search-row">
          <Search size={17} aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to Maia bots, Woodpecker, OpeningTree, Player DNA, Blindfold…"
            aria-label="Search features and modes"
          />
          <button type="button" className="icon-button" aria-label="Close Quick Jump" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="cmd-results" role="listbox" aria-label="Matching commands">
          {filtered.length === 0 ? (
            <p className="cmd-empty">No matching tool or mode for “{query}”.</p>
          ) : (
            filtered.map((item, idx) => {
              const Icon = item.icon
              return (
                <button
                  key={item.id}
                  type="button"
                  role="option"
                  aria-selected={idx === cursor}
                  className="cmd-row"
                  data-active={idx === cursor}
                  onMouseEnter={() => setCursor(idx)}
                  onClick={() => activate(item)}
                >
                  <span className="cmd-row-icon"><Icon size={16} /></span>
                  <span className="cmd-row-copy">
                    <strong>{item.label}</strong>
                    <small>{item.description}</small>
                  </span>
                  <span className="cmd-row-cat">{item.category}</span>
                </button>
              )
            })
          )}
        </div>

        <div className="cmd-foot">
          <span><kbd>↑</kbd><kbd>↓</kbd> Navigate</span>
          <span><kbd>Enter</kbd> Open</span>
          <span><kbd>Esc</kbd> Close</span>
        </div>
      </div>
    </div>
  )
}

export const COMMAND_ICONS = {
  Activity, BookOpen, Brain, ChartNoAxesColumnIncreasing, Crosshair, Crown, Eye,
  Flame, Gamepad2, GitBranch, GraduationCap, House, Layers, LibraryBig, Link2,
  Moon, Radio, ScanLine, Settings2, Sparkles, Sun,
}
