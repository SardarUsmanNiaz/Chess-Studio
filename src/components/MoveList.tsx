import { useEffect, useRef } from 'react'
import { ArrowUp, GitBranch, ListTree, Play, Trash2 } from 'lucide-react'
import { readPositionNote } from '../lib/analysisStudy'
import { continuation, type Study, type StudyNode } from '../lib/study'

export function MoveList({ study, cursor, onSelect, onExample, onPromote, onDeleteBranch }: {
  study: Study
  cursor: string
  onSelect: (id: string) => void
  onExample: () => void
  onPromote?: (nodeId: string) => void
  onDeleteBranch?: (nodeId: string) => void
}) {
  const scroller = useRef<HTMLDivElement>(null)
  const root = study.nodes.root
  const main = continuation(study, root.children[0])
  const current = study.nodes[cursor]
  const comments = readPositionNote(current.comments)
  const title = study.headers.Event && study.headers.Event !== '?' ? study.headers.Event : undefined
  const branches = Object.values(study.nodes).reduce((count, node) => count + Math.max(0, node.children.length - 1), 0)

  useEffect(() => {
    const container = scroller.current
    const selected = container?.querySelector('[aria-current="step"]')
    if (!container || !selected) return
    const view = container.getBoundingClientRect()
    const move = selected.getBoundingClientRect()
    if (move.top < view.top) container.scrollTop += move.top - view.top - 6
    else if (move.bottom > view.bottom) container.scrollTop += move.bottom - view.bottom + 6
  }, [cursor])

  function moveButton(node: StudyNode, numbered = false) {
    return (
      <button key={node.id} type="button" className="move-button" aria-current={cursor === node.id ? 'step' : undefined} onClick={() => onSelect(node.id)}>
        {numbered && <span className="branch-number">{node.number}{node.color === 'w' ? '.' : '…'}</span>}{node.san}
      </button>
    )
  }

  function renderBranch(start: string) {
    const line = continuation(study, start)
    const firstMove = line[0]?.san ?? 'variation'
    return (
      <div className="variation" key={start}>
        <GitBranch size={13} aria-label="Variation" />
        <div className="branch-moves">
          {line.map((node, index) => (
            <div className="branch-step" key={node.id}>
              {moveButton(node, index === 0 || node.color === 'w')}
              {index > 0 && study.nodes[node.parent!].children.slice(1).map(renderBranch)}
            </div>
          ))}
        </div>
        {(onPromote || onDeleteBranch) && (
          <div className="variation-actions">
            {onPromote && (
              <button type="button" className="variation-action-btn" title={`Promote ${firstMove} to main line`} aria-label="Promote variation" onClick={() => onPromote(start)}>
                <ArrowUp size={13} />
              </button>
            )}
            {onDeleteBranch && (
              <button type="button" className="variation-action-btn danger" title={`Delete ${firstMove} variation`} aria-label="Delete variation" onClick={() => onDeleteBranch(start)}>
                <Trash2 size={13} />
              </button>
            )}
          </div>
        )}
      </div>
    )
  }

  const turns: StudyNode[][] = []
  for (const move of main) {
    if (turns.at(-1)?.[0].number === move.number) turns.at(-1)!.push(move)
    else turns.push([move])
  }

  return (
    <section className="panel move-panel" aria-labelledby="moves-title">
      <div className="panel-heading">
        <div className="panel-title">
          <div className="panel-icon"><ListTree size={18} /></div>
          <div><h2 id="moves-title">Move tree</h2><p title={title}>{title || 'Game notation'}</p></div>
        </div>
        {main.length > 0 && <span className="subtle-count" title={`${branches} ${branches === 1 ? 'variation' : 'variations'}`}><GitBranch size={14} /> {branches}</span>}
      </div>
      {main.length ? (
        <>
          <div className="move-scroll" ref={scroller}>
            <button type="button" className="move-button root-move" aria-current={cursor === 'root' ? 'step' : undefined} onClick={() => onSelect('root')}>Starting position</button>
            {turns.map((pair) => {
              const white = pair.find((node) => node.color === 'w')
              const black = pair.find((node) => node.color === 'b')
              return (
                <div key={pair[0].id}>
                  <div className="move-row"><span>{pair[0].number}.</span><div>{white && moveButton(white)}</div><div>{black && moveButton(black)}</div></div>
                  {pair.flatMap((node) => study.nodes[node.parent!].children.slice(1)).map(renderBranch)}
                </div>
              )
            })}
          </div>
          {comments && <p className="move-comment">{comments}</p>}
          <div className="move-footer"><span>{current.san ? `Move ${current.number}${current.color === 'b' ? '…' : '.'} ${current.san}` : 'Starting position'}</span>{study.result !== '*' && <span>{study.result}</span>}</div>
        </>
      ) : (
        <div className="moves-empty">
          <p>Play a move on the board to start a line.</p>
          <button type="button" className="example-game" aria-label="Load example game" onClick={onExample}>
            <span className="example-game-caption"><strong>The Opera Game</strong><small>Load example game</small></span>
            <span className="example-game-play"><Play size={17} aria-hidden="true" /></span>
          </button>
        </div>
      )}
    </section>
  )
}
