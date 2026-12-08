import { useEffect, useId, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'

export function Dialog({ title, children, onClose, className = '', subtitle }: {
  title: string; children: ReactNode; onClose: () => void; className?: string; subtitle?: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])

  return (
    <dialog
      ref={ref} className={`dialog ${className}`} aria-labelledby={id}
      onCancel={(event) => { event.preventDefault(); onClose() }}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return
        const { top, bottom, left, right } = event.currentTarget.getBoundingClientRect()
        if (event.clientY < top || event.clientY > bottom || event.clientX < left || event.clientX > right) onClose()
      }}
    >
      <div className="dialog-heading">
        <div><h2 id={id}>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>
        <button type="button" className="icon-button" aria-label="Close dialog" title="Close" onClick={onClose}><X size={19} /></button>
      </div>
      {children}
    </dialog>
  )
}
