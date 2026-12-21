/**
 * The Lydia Hart novels: two chapter books written for this app that use
 * every word of the 2027 champions study list, each word once in **bold**.
 *
 * The list is copyrighted, and a story that bolds every word on it would
 * publish the list, so the chapters live with the private word lists in
 * Firestore (wordLists/novel-{id} and wordLists/novel-{id}--{n}, readable only
 * when signed in — see firestore.rules) and are uploaded from the gitignored
 * private/ folder by scripts/upload-novel.mjs. Only titles live here.
 *
 * Chapters are fetched when opened and kept in memory, not on the device:
 * they are long, and a shared iPad has little storage to spare.
 */
import { doc, getDoc } from 'firebase/firestore'
import { db } from '../../config/firebase'
import { wordBank, type Word } from '../wordBank'
import { CHAMPIONS_2027 } from '../wordLists'
import { localDay } from '../progress/ReviewSchedule'

export interface NovelInfo {
  id: string
  title: string
  subtitle: string
  icon: string
  /** The private list whose words the book uses (and explains when tapped). */
  list: string
  /** How many chapters it has (the bee plan spreads them over the days before the bee). */
  chapters: number
}

export const NOVELS: readonly NovelInfo[] = [
  { id: 'lydia-hart-1', title: 'Lydia Hart and the Hive of Words', subtitle: 'Book 1 · From the class bee to the state bee', icon: '🐝', list: CHAMPIONS_2027, chapters: 20 },
  { id: 'lydia-hart-2', title: 'Lydia Hart and the Champion’s Stage', subtitle: 'Book 2 · All the way to Washington', icon: '🏆', list: CHAMPIONS_2027, chapters: 20 },
]

export const novelInfo = (id: string) => NOVELS.find((b) => b.id === id)

export interface NovelChapterInfo {
  n: number
  title: string
  /** How many list words the chapter teaches. */
  words: number
}

export interface NovelMeta {
  title: string
  version: number
  chapters: NovelChapterInfo[]
}

export interface NovelChapter {
  n: number
  title: string
  /** Paragraphs separated by blank lines; list words in **bold**. */
  text: string
}

export const novelDocId = (id: string) => `novel-${id}`
export const novelChapterDocId = (id: string, n: number) => `novel-${id}--${n}`

const metas = new Map<string, NovelMeta | null>()
const chapters = new Map<string, NovelChapter | null>()

/** A book's contents, or null when it hasn't been uploaded. Throws when offline or not signed in. */
export async function loadNovel(id: string): Promise<NovelMeta | null> {
  if (metas.has(id)) return metas.get(id)!
  const snap = await getDoc(doc(db, 'wordLists', novelDocId(id)))
  const meta = snap.exists() ? (snap.data() as NovelMeta) : null
  metas.set(id, meta)
  return meta
}

export async function loadChapter(id: string, n: number): Promise<NovelChapter | null> {
  const key = novelChapterDocId(id, n)
  if (chapters.has(key)) return chapters.get(key)!
  const snap = await getDoc(doc(db, 'wordLists', key))
  const chapter = snap.exists() ? (snap.data() as NovelChapter) : null
  chapters.set(key, chapter)
  return chapter
}

/** For tests: forget what was fetched. */
export const clearNovelCache = () => {
  metas.clear()
  chapters.clear()
}

/** A run of text; `word` marks a list word the child can tap. */
export interface NovelPiece {
  text: string
  word?: boolean
}

/** The chapter as paragraphs of plain text and tappable words. The `# Chapter` line is the title, shown apart. */
export function parseChapterText(text: string): NovelPiece[][] {
  return text
    .replace(/^\s*#[^\n]*\n/, '')
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s*\n\s*/g, ' ').trim())
    .filter(Boolean)
    .map((p) =>
      p
        .split(/\*\*(.+?)\*\*/)
        .map((t, i) => (i % 2 ? { text: t, word: true } : { text: t }))
        .filter((piece) => piece.text)
    )
}

const fold = (s: string) => s.toLowerCase().replace(/[’‘]/g, "'").trim()

/** The list word a bold run stands for (bold runs are the list's exact words, maybe capitalised). */
export function findNovelWord(text: string, list: string = CHAMPIONS_2027): Word | undefined {
  const want = fold(text)
  return wordBank.getWordsForList(list).find((w) => fold(w.word) === want)
}

// ----- reading progress (per child) -----

export const NOVEL_PROGRESS_KEY = 'novel_progress'
export const NOVEL_PROGRESS_EVENT = 'novelProgressUpdated'

/** Per book: chapters read, the one to go back to, and the day each was finished (local YYYY-MM-DD). */
export type NovelProgress = Record<string, { read: number[]; last?: number; readOn?: Record<string, string>; challenged?: number[] }>

export function getNovelProgress(): NovelProgress {
  try {
    const saved = JSON.parse(localStorage.getItem(NOVEL_PROGRESS_KEY) || '{}')
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {}
  } catch {
    return {}
  }
}

const saveProgress = (progress: NovelProgress) => {
  try {
    localStorage.setItem(NOVEL_PROGRESS_KEY, JSON.stringify(progress))
    window.dispatchEvent(new Event(NOVEL_PROGRESS_EVENT))
  } catch {
    // Storage full or blocked: the chapter still reads fine.
  }
}

/** The child opened a chapter: it's where "Keep reading" goes next time. */
export function setLastChapter(id: string, n: number): void {
  const progress = getNovelProgress()
  const book = progress[id] ?? { read: [] }
  if (book.last === n) return
  saveProgress({ ...progress, [id]: { ...book, last: n } })
}

/** The child reached the end of a chapter. */
export function markChapterRead(id: string, n: number): void {
  const progress = getNovelProgress()
  const book = progress[id] ?? { read: [] }
  if (book.read.includes(n)) return
  const readOn = { ...(book.readOn ?? {}), [n]: localDay(new Date()) }
  saveProgress({ ...progress, [id]: { ...book, read: [...book.read, n].sort((a, b) => a - b), readOn } })
}

/** Chapters read across every book, and how many were finished on each day. */
export function chaptersRead(progress: NovelProgress = getNovelProgress()): { total: number; byDay: Record<string, number> } {
  let total = 0
  const byDay: Record<string, number> = {}
  for (const b of NOVELS) {
    const book = progress[b.id]
    if (!book) continue
    total += book.read.length
    for (const n of book.read) {
      const d = book.readOn?.[n]
      if (d) byDay[d] = (byDay[d] ?? 0) + 1
    }
  }
  return { total, byDay }
}

/** A chapter challenge was finished. True the first time for that chapter (its stars are paid once). */
export function markChallenged(id: string, n: number): boolean {
  const progress = getNovelProgress()
  const book = progress[id] ?? { read: [] }
  if (book.challenged?.includes(n)) return false
  saveProgress({ ...progress, [id]: { ...book, challenged: [...(book.challenged ?? []), n].sort((a, b) => a - b) } })
  return true
}

/**
 * The chapter's list words, once each, with the chapter's own sentence for
 * each (the word blanked out, the bold marks gone).
 */
export function chapterWords(text: string, find: (bold: string) => Word | undefined): { word: Word; sentence: string }[] {
  const seen = new Set<string>()
  const out: { word: Word; sentence: string }[] = []
  const body = text.replace(/^\s*#[^\n]*\n/, '').replace(/\s*\n\s*/g, ' ')
  const sentences = body.match(/[^.!?]+[.!?]+["”’)]*/g) ?? [body]
  for (const s of sentences) {
    for (const m of s.matchAll(/\*\*(.+?)\*\*/g)) {
      const word = find(m[1])
      if (!word || seen.has(word.id)) continue
      seen.add(word.id)
      const blanked = s.replace(m[0], '_____').replace(/\*\*(.+?)\*\*/g, '$1').trim()
      out.push({ word, sentence: blanked })
    }
  }
  return out
}

/** Every chapter in every book. */
export const totalChapters = (): number => NOVELS.reduce((sum, b) => sum + b.chapters, 0)
