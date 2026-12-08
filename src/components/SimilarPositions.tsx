import { ArrowUpRight, Layers3 } from 'lucide-react'
import { useMemo } from 'react'
import type { LibraryGame } from '../lib/library'
import { similarPositions } from '../lib/similarPositions'
import { Dialog } from './Dialog'
import './similarPositions.css'

export function SimilarPositions({ fen, games, gameId, onOpen, onLibrary, onClose }: {
  fen: string; games: LibraryGame[]; gameId?: string
  onOpen: (game: LibraryGame, cursor: string) => void; onLibrary: () => void; onClose: () => void
}) {
  const matches = useMemo(() => similarPositions(fen, games, gameId), [fen, games, gameId])
  return <Dialog title="Similar positions" subtitle="Find games in your library with similar pawn placement. Central pawns count more." onClose={onClose}>
    {matches.length ? (
      <ul className="similar-positions">
        {matches.map(({ game, node, similarity }) => (
          <li key={game.id}>
            <button type="button" className="opening-card panel" onClick={() => onOpen(game, node.id)}>
              <span className="panel-icon"><Layers3 size={17} aria-hidden="true" /></span>
              <span><strong>{game.white} vs {game.black}</strong>
                <small>{node.san ? `${node.number}${node.color === 'w' ? '.' : '…'} ${node.san}` : 'Starting position'} · {similarity === 100 ? 'Same pawn structure' : `${similarity}% pawn match`}</small></span>
              <ArrowUpRight size={16} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    ) : <section className="similar-positions-empty">
      <p>{games.length ? 'No comparable pawn structures in your other saved games.' : 'Import or save a few games to find comparable pawn structures.'}</p>
      <button type="button" className="button secondary" onClick={onLibrary}>Open game library</button>
    </section>}
  </Dialog>
}
