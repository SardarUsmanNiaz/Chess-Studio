import { Dialog } from './Dialog'

export function Shortcuts({ onClose }: { onClose: () => void }) {
  return (
    <Dialog title="Keyboard shortcuts" onClose={onClose} className="compact-dialog">
      <dl className="shortcut-list">
        <div><dt>Previous / next move</dt><dd><kbd>←</kbd> <kbd>→</kbd></dd></div>
        <div><dt>First / last position</dt><dd><kbd>Home</kbd> <kbd>End</kbd></dd></div>
        <div><dt>Flip board</dt><dd><kbd>F</kbd></dd></div>
        <div><dt>Import notation</dt><dd><kbd>I</kbd></dd></div>
        <div><dt>Open shortcuts</dt><dd><kbd>?</kbd></dd></div>
      </dl>
      <p className="field-hint">Tab to the board, then use the arrow keys to select a square and Enter to play.</p>
    </Dialog>
  )
}
