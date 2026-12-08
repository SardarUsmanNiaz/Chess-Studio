import { useState } from 'react'
import { BookMarked, Download, FilePlus2, FolderPlus, Save, Trash2, Upload } from 'lucide-react'
import {
  createChapter,
  createMultiChapterStudy,
  exportMultiChapterPgn,
  importMultiChapterPgn,
  type MultiChapterStudy,
} from '../lib/studies'
import type { Study } from '../lib/study'
import './trainingModes.css'

export function StudyChapters({
  studies,
  currentStudy,
  currentCursor,
  onLoadChapter,
  onSaveStudy,
  onDeleteStudy,
}: {
  studies: readonly MultiChapterStudy[]
  currentStudy: Study
  currentCursor: string
  onLoadChapter: (study: Study, cursor: string) => void
  onSaveStudy: (book: MultiChapterStudy) => Promise<void>
  onDeleteStudy: (id: string) => Promise<void>
}) {
  const [activeStudyId, setActiveStudyId] = useState<string | undefined>(() => studies[0]?.id)
  const [activeChapterId, setActiveChapterId] = useState<string | undefined>(() => studies[0]?.chapters[0]?.id)
  const [newStudyTitle, setNewStudyTitle] = useState('')
  const [newChapterTitle, setNewChapterTitle] = useState('')
  const [pgnImport, setPgnImport] = useState('')
  const [showImport, setShowImport] = useState(false)
  const [status, setStatus] = useState('')

  const activeBook = studies.find((s) => s.id === activeStudyId) ?? studies[0]

  async function createBook() {
    const title = newStudyTitle.trim() || `My Study ${studies.length + 1}`
    const book = createMultiChapterStudy(title, currentStudy, currentCursor)
    await onSaveStudy(book)
    setActiveStudyId(book.id)
    setActiveChapterId(book.chapters[0].id)
    setNewStudyTitle('')
    setStatus(`Created study "${book.title}".`)
  }

  async function addChapterToBook() {
    if (!activeBook) return
    const chapter = createChapter(
      newChapterTitle.trim() || `Chapter ${activeBook.chapters.length + 1}`,
      currentStudy,
      currentCursor,
    )
    const updated: MultiChapterStudy = {
      ...activeBook,
      chapters: [...activeBook.chapters, chapter],
      updatedAt: Date.now(),
    }
    await onSaveStudy(updated)
    setActiveChapterId(chapter.id)
    setNewChapterTitle('')
    setStatus(`Added "${chapter.title}".`)
  }

  async function saveCurrentIntoChapter() {
    if (!activeBook) return
    const targetId = activeChapterId ?? activeBook.chapters[0]?.id
    if (!targetId) return
    const updated: MultiChapterStudy = {
      ...activeBook,
      chapters: activeBook.chapters.map((ch) =>
        ch.id === targetId ? { ...ch, study: currentStudy, cursor: currentCursor, updatedAt: Date.now() } : ch,
      ),
      updatedAt: Date.now(),
    }
    await onSaveStudy(updated)
    setStatus('Saved current board & variations into active chapter.')
  }

  async function removeChapter(chapterId: string) {
    if (!activeBook || activeBook.chapters.length <= 1) return
    const chapters = activeBook.chapters.filter((c) => c.id !== chapterId)
    await onSaveStudy({ ...activeBook, chapters, updatedAt: Date.now() })
    if (activeChapterId === chapterId) setActiveChapterId(chapters[0]?.id)
  }

  function exportBookPgn() {
    if (!activeBook) return
    const pgn = exportMultiChapterPgn(activeBook)
    const blob = new Blob([pgn], { type: 'application/x-chess-pgn' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${activeBook.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pgn`
    a.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    setStatus(`Exported ${activeBook.chapters.length} chapters as PGN.`)
  }

  async function importPgnAsBook() {
    if (!pgnImport.trim()) return
    try {
      const book = importMultiChapterPgn(newStudyTitle.trim() || 'Imported Study', pgnImport)
      await onSaveStudy(book)
      setActiveStudyId(book.id)
      setActiveChapterId(book.chapters[0]?.id)
      if (book.chapters[0]) onLoadChapter(book.chapters[0].study, book.chapters[0].cursor)
      setPgnImport('')
      setShowImport(false)
      setStatus(`Imported ${book.chapters.length} chapters into "${book.title}".`)
    } catch (cause) {
      setStatus(cause instanceof Error ? cause.message : 'Could not parse multi-chapter PGN.')
    }
  }

  return (
    <section className="studies-panel" aria-label="Multi-Chapter Studies">
      <div className="studies-create-row">
        <input
          type="text"
          value={newStudyTitle}
          onChange={(e) => setNewStudyTitle(e.target.value)}
          placeholder="New study book name…"
          aria-label="New study book name"
        />
        <button type="button" className="button primary" onClick={() => void createBook()}>
          <FolderPlus size={14} /> New study
        </button>
        <button type="button" className="button quiet" onClick={() => setShowImport((s) => !s)}>
          <Upload size={14} /> PGN
        </button>
      </div>

      {showImport && (
        <div className="studies-import-box">
          <textarea
            rows={4}
            value={pgnImport}
            onChange={(e) => setPgnImport(e.target.value)}
            placeholder="Paste multi-game PGN to create chapters automatically…"
          />
          <button type="button" className="button secondary" onClick={() => void importPgnAsBook()}>
            Import chapters
          </button>
        </div>
      )}

      {studies.length > 0 && activeBook ? (
        <div className="studies-active-wrap">
          <div className="studies-book-bar">
            <select
              aria-label="Select study book"
              value={activeBook.id}
              onChange={(e) => {
                const next = studies.find((s) => s.id === e.target.value)
                setActiveStudyId(e.target.value)
                setActiveChapterId(next?.chapters[0]?.id)
              }}
            >
              {studies.map((s) => (
                <option key={s.id} value={s.id}>{s.title} ({s.chapters.length} ch)</option>
              ))}
            </select>
            <button type="button" className="icon-button" title="Save current board into active chapter" onClick={() => void saveCurrentIntoChapter()}>
              <Save size={15} />
            </button>
            <button type="button" className="icon-button" title="Export all chapters as PGN" onClick={exportBookPgn}>
              <Download size={15} />
            </button>
            <button type="button" className="icon-button" title="Delete study" onClick={() => void onDeleteStudy(activeBook.id)}>
              <Trash2 size={15} />
            </button>
          </div>

          <div className="studies-chapter-list">
            {activeBook.chapters.map((ch, idx) => (
              <div key={ch.id} className="studies-chapter-row" data-active={ch.id === activeChapterId}>
                <button
                  type="button"
                  className="studies-chapter-btn"
                  onClick={() => {
                    setActiveChapterId(ch.id)
                    onLoadChapter(ch.study, ch.cursor)
                  }}
                >
                  <BookMarked size={13} />
                  <span>{idx + 1}. {ch.title}</span>
                </button>
                {activeBook.chapters.length > 1 && (
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`Delete ${ch.title}`}
                    onClick={() => void removeChapter(ch.id)}
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="studies-add-chapter">
            <input
              type="text"
              value={newChapterTitle}
              onChange={(e) => setNewChapterTitle(e.target.value)}
              placeholder="Add chapter from current board…"
              aria-label="New chapter title"
            />
            <button type="button" className="button secondary" onClick={() => void addChapterToBook()}>
              <FilePlus2 size={14} /> Add
            </button>
          </div>
        </div>
      ) : (
        <p className="field-hint" style={{ margin: 0 }}>
          Organize opening prep or annotated games into Lichess-style multi-chapter studies saved locally.
        </p>
      )}

      {status && <p className="field-hint" role="status" style={{ margin: 0 }}>{status}</p>}
    </section>
  )
}
