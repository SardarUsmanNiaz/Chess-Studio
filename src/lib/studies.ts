import { createStudy, type Study } from './study'
import { exportPgn, importPgn } from './pgn'

export type StudyChapter = {
  id: string
  title: string
  study: Study
  cursor: string
  updatedAt: number
}

export type MultiChapterStudy = {
  id: string
  title: string
  chapters: StudyChapter[]
  createdAt: number
  updatedAt: number
}

export function createChapter(title: string, study: Study = createStudy(), cursor = 'root', now = Date.now()): StudyChapter {
  return {
    id: `ch-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    title: title.trim() || 'Untitled chapter',
    study,
    cursor: study.nodes[cursor] ? cursor : 'root',
    updatedAt: now,
  }
}

export function createMultiChapterStudy(title: string, initialStudy?: Study, initialCursor = 'root', now = Date.now()): MultiChapterStudy {
  const first = createChapter('Chapter 1', initialStudy ?? createStudy(), initialCursor, now)
  return {
    id: `st-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    title: title.trim() || 'New Study',
    chapters: [first],
    createdAt: now,
    updatedAt: now,
  }
}

export function exportMultiChapterPgn(book: MultiChapterStudy): string {
  return book.chapters.map((chapter, idx) => {
    const withEvent: Study = {
      ...chapter.study,
      headers: {
        ...chapter.study.headers,
        Event: `${book.title}: ${chapter.title || `Chapter ${idx + 1}`}`,
      },
    }
    return exportPgn(withEvent)
  }).join('\n\n')
}

export function importMultiChapterPgn(title: string, pgn: string, now = Date.now()): MultiChapterStudy {
  const parsed = importPgn(pgn)
  if (!parsed.length) throw new Error('No valid games found in that PGN.')
  const chapters = parsed.map((study, idx) => {
    const label = study.headers.Event && study.headers.Event !== '?'
      ? study.headers.Event
      : `Chapter ${idx + 1}`
    return createChapter(label, study, 'root', now + idx)
  })
  return {
    id: `st-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    title: title.trim() || 'Imported Study',
    chapters,
    createdAt: now,
    updatedAt: now,
  }
}
