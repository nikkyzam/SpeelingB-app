/**
 * The story books: series written for this app that use the words of the
 * 2027 champions study list, each word once in **bold**.
 * - Lydia Hart (2 novels, a 6th-grade girl) and Jude Mercer (2 spy novels, a
 *   12-year-old boy) each use every word on the list.
 * - Penny Plum (8 short picture books, a 3rd-grade girl) uses every One Bee
 *   word and some easier Two Bee words, with drawings all through each chapter.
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
  series: SeriesId
}

export type SeriesId = 'lydia-hart' | 'jude-mercer' | 'penny-plum'

export interface SeriesInfo {
  id: SeriesId
  title: string
  blurb: string
  icon: string
  /** For younger readers: bigger text, and the pictures and covers lead. */
  young?: boolean
}

export const SERIES: readonly SeriesInfo[] = [
  { id: 'lydia-hart', title: 'Lydia Hart', icon: '🐝', blurb: 'A sixth grader on her way to the National Spelling Bee. Every word on the champions list is in them.' },
  { id: 'jude-mercer', title: 'Jude Mercer, Spy', icon: '🕶️', blurb: 'His sister has vanished, a billionaire is changing every word on earth, and the clock is ticking. Every word on the champions list is in them.' },
  { id: 'penny-plum', title: 'Penny Plum', icon: '🐐', blurb: 'Funny picture books about a third grader, her runaway goat and her Word Jar. Every One Bee word and some Two Bee words.', young: true },
]

export const seriesInfo = (id: string) => SERIES.find((s) => s.id === id)

const PENNY: [string, string][] = [
  ['Penny Plum Starts Third Grade', '🎒'],
  ['Penny Plum and the County Fair', '🎡'],
  ['Penny Plum’s Snowy Holidays', '⛄'],
  ['Penny Plum Spells It Out', '🏅'],
  ['Penny Plum’s Spring Surprise', '🌷'],
  ['Penny Plum and the Treasure Trunk', '🧳'],
  ['Penny Plum Goes to Washington', '🏛️'],
  ['Penny Plum, Champion Speller', '🏆'],
]

export const NOVELS: readonly NovelInfo[] = [
  { id: 'lydia-hart-1', title: 'Lydia Hart and the Hive of Words', subtitle: 'Book 1 · From the class bee to the state bee', icon: '🐝', list: CHAMPIONS_2027, chapters: 20, series: 'lydia-hart' },
  { id: 'lydia-hart-2', title: 'Lydia Hart and the Champion’s Stage', subtitle: 'Book 2 · All the way to Washington', icon: '🏆', list: CHAMPIONS_2027, chapters: 20, series: 'lydia-hart' },
  { id: 'jude-mercer-1', title: 'Jude Mercer: The Babel Switch', subtitle: 'Book 1 · 54 hours to save every word', icon: '⏱️', list: CHAMPIONS_2027, chapters: 20, series: 'jude-mercer' },
  { id: 'jude-mercer-2', title: 'Jude Mercer: The Perfect Lie', subtitle: 'Book 2 · Trust no voice', icon: '🎙️', list: CHAMPIONS_2027, chapters: 20, series: 'jude-mercer' },
  ...PENNY.map(([title, icon], i): NovelInfo => ({
    id: `penny-plum-${i + 1}`,
    title,
    subtitle: `Book ${i + 1} of ${PENNY.length}`,
    icon,
    list: CHAMPIONS_2027,
    chapters: 5,
    series: 'penny-plum',
  })),
]

export const seriesBooks = (series: string) => NOVELS.filter((b) => b.series === series)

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
  /** The cover drawing (SVG), for picture books. */
  cover?: string
}

export interface NovelChapter {
  n: number
  title: string
  /** Paragraphs separated by blank lines; list words in **bold**. */
  text: string
  /** The chapter's drawing (SVG), for picture books. */
  picture?: string
  /** More drawings inside the chapter, in reading order: `at` is the paragraph each one belongs to. */
  pictures?: { at: number; svg: string }[]
}

/**
 * A drawing as an image source. Shown through <img>, an SVG can't run
 * anything or fetch anything, whatever it contains.
 */
export const svgSource = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`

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
  /** Slanted text: a thought, a title, a message. */
  italic?: boolean
  /** A break between scenes (the paragraph is only an ornament). */
  rule?: boolean
}

/** The chapter as paragraphs of plain text and tappable words. The `# Chapter` line is the title, shown apart. */
export function parseChapterText(text: string): NovelPiece[][] {
  return text
    .replace(/^\s*#[^\n]*\n/, '')
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s*\n\s*/g, ' ').trim())
    .filter(Boolean)
    .map((p) => {
      if (/^(-{3,}|\*( ?\*){2,})$/.test(p)) return [{ text: '❦', rule: true }]
      // *slanted* text (thoughts, messages) may run across a bold word.
      let italic = false
      return p.split(/\*\*(.+?)\*\*/).flatMap((t, i): NovelPiece[] => {
        if (i % 2) return [italic ? { text: t, word: true, italic } : { text: t, word: true }]
        return t.split('*').flatMap((bit, k): NovelPiece[] => {
          if (k) italic = !italic
          return bit ? [italic ? { text: bit, italic } : { text: bit }] : []
        })
      })
    })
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

/**
 * Per book: chapters read, the one to go back to, and the day each was
 * finished (local YYYY-MM-DD); the bookmark (chapter and paragraph), the
 * bold words found (tapped), and the chapters whose reading stars were paid.
 */
export type NovelProgress = Record<
  string,
  {
    read: number[]
    last?: number
    readOn?: Record<string, string>
    challenged?: number[]
    place?: { n: number; para: number }
    found?: string[]
    starred?: number[]
  }
>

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

/** Where the child stopped reading: the chapter and the paragraph at the top of the page. */
export function setPlace(id: string, n: number, para: number): void {
  const progress = getNovelProgress()
  const book = progress[id] ?? { read: [] }
  if (book.place?.n === n && book.place.para === para && book.last === n) return
  saveProgress({ ...progress, [id]: { ...book, last: n, place: { n, para } } })
}

/** The child tapped a bold word. True the first time in this book (it goes in their word jar). */
export function markWordFound(id: string, word: string): boolean {
  const progress = getNovelProgress()
  const book = progress[id] ?? { read: [] }
  const key = fold(word)
  if (book.found?.includes(key)) return false
  saveProgress({ ...progress, [id]: { ...book, found: [...(book.found ?? []), key] } })
  return true
}

/** How many of these bold words the child has found in the book. */
export const wordsFound = (progress: NovelProgress, id: string, words: string[]): number => {
  const found = new Set(progress[id]?.found ?? [])
  return new Set(words.map(fold).filter((w) => found.has(w))).size
}

/** Stars for finishing a chapter are paid once. True if they are due now. */
export function claimChapterStars(id: string, n: number): boolean {
  const progress = getNovelProgress()
  const book = progress[id] ?? { read: [] }
  if (book.starred?.includes(n)) return false
  saveProgress({ ...progress, [id]: { ...book, starred: [...(book.starred ?? []), n] } })
  return true
}

/** Reading badges, by chapters read across every book. */
export const READER_BADGES: readonly { at: number; icon: string; name: string }[] = [
  { at: 1, icon: '🐛', name: 'Bookworm' },
  { at: 5, icon: '📖', name: 'Page Turner' },
  { at: 10, icon: '🧭', name: 'Story Explorer' },
  { at: 25, icon: '🦉', name: 'Wise Reader' },
  { at: 50, icon: '🚀', name: 'Reading Rocket' },
  { at: 100, icon: '👑', name: 'Book Champion' },
]

export function readerBadge(chapters: number): { badge?: (typeof READER_BADGES)[number]; next?: (typeof READER_BADGES)[number] } {
  const badge = [...READER_BADGES].reverse().find((b) => chapters >= b.at)
  const next = READER_BADGES.find((b) => chapters < b.at)
  return { badge, next }
}

// ----- pages -----

/** One page of a chapter: paragraphs (or parts of one), and the paragraph it starts in. */
export interface NovelPage {
  paras: NovelPiece[][]
  /** The paragraph at the top of the page (a bookmark points here). */
  start: number
  /** The page carries the chapter title (and picture, if any). */
  first: boolean
  /** Positions in `paras` that carry on a paragraph from the page before (no indent). */
  cont?: number[]
  /** The drawing at the top of this page: its place in the chapter's `pictures`. */
  picture?: number
}

const wordsIn = (pieces: NovelPiece[]) => pieces.reduce((n, p) => n + p.text.split(/\s+/).filter(Boolean).length, 0)

/** A long paragraph cut at sentence ends into parts of about `size` words (a tappable word is never cut). */
function cutParagraph(pieces: NovelPiece[], size: number): NovelPiece[][] {
  const parts: NovelPiece[][] = []
  let part: NovelPiece[] = []
  let words = 0
  const push = (piece: NovelPiece) => {
    part.push(piece)
    words += wordsIn([piece])
  }
  for (const piece of pieces) {
    if (piece.word) {
      push(piece)
      continue
    }
    // Split plain text after sentence ends, so a part can close there.
    for (const bit of piece.text.split(/(?<=[.!?][”"’)]?\s)/)) {
      push({ ...piece, text: bit })
      if (words >= size && /[.!?][”"’)]?\s$/.test(bit)) {
        parts.push(part)
        part = []
        words = 0
      }
    }
  }
  if (part.length) parts.push(part)
  return parts
    .map((ps) => ps.filter((p) => p.text))
    .map((ps) => (ps.length ? [{ ...ps[0], text: ps[0].text.replace(/^\s+/, '') }, ...ps.slice(1)] : ps))
    .filter((ps) => ps.length)
}

/**
 * The chapter laid out as book pages of about `perPage` words. The first page
 * holds the title (and the picture, if there is one), so it takes fewer words.
 * The drawings inside the chapter (`picturesAt`: the paragraph each belongs to)
 * each go at the top of the page their paragraph is on.
 */
export function paginate(paragraphs: NovelPiece[][], perPage: number, hasPicture = false, picturesAt: number[] = []): NovelPage[] {
  const pages: NovelPage[] = []
  const firstBudget = Math.round(perPage * (hasPicture ? 0.3 : 0.65))
  let page: NovelPage = { paras: [], start: 0, first: true }
  let words = 0
  const waiting: number[] = []
  const budget = () => (page.first ? firstBudget : page.picture !== undefined ? perPage * 0.45 : perPage)
  const close = (start: number) => {
    pages.push(page)
    page = { paras: [], start, first: false }
    if (waiting.length) page.picture = waiting.shift()
    words = 0
  }
  paragraphs.forEach((para, i) => {
    picturesAt.forEach((at, k) => at === i && waiting.push(k))
    // Keep the drawing with its paragraph: on this page if there's room under it, else on a new one.
    let under = false
    if (waiting.length) {
      under = words > 0 && !page.first && page.picture === undefined && words < perPage * 0.25
      if (under) page.picture = waiting.shift()
      else if (words) close(i)
    }
    const size = wordsIn(para)
    // A long paragraph is cut at sentence ends; under the title and picture, sooner,
    // and in small parts when only a little room is left under a drawing.
    const room = page.first ? firstBudget : perPage * (under ? 0.2 : 0.7)
    const parts = size > room ? cutParagraph(para, Math.round(page.first ? firstBudget * 0.8 : perPage * (under ? 0.12 : 0.45))) : [para]
    parts.forEach((part, k) => {
      const n = wordsIn(part)
      // Over budget: start a new page, unless this page has nothing on it yet.
      const fresh = words > 0 && words + n > budget() * 1.1
      if (fresh) close(i)
      if (page.paras.length === 0) page.start = i
      if (k > 0 && !fresh && page.paras.length) {
        // Same page as the part before: it's still one paragraph.
        page.paras[page.paras.length - 1] = [...page.paras[page.paras.length - 1], { text: ' ' }, ...part]
      } else {
        if (k > 0) page.cont = [...(page.cont ?? []), page.paras.length]
        page.paras.push(part)
      }
      words += n
    })
  })
  if (page.paras.length || pages.length === 0) pages.push(page)
  // Drawings from the very end of the chapter get a page of their own.
  for (const picture of waiting) pages.push({ paras: [], start: Math.max(0, paragraphs.length - 1), first: false, picture })
  return pages
}

/** Chapters read across a series' books (every book when none is given), and how many were finished on each day. */
export function chaptersRead(
  progress: NovelProgress = getNovelProgress(),
  series?: string
): { total: number; byDay: Record<string, number> } {
  let total = 0
  const byDay: Record<string, number> = {}
  for (const b of series ? seriesBooks(series) : NOVELS) {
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
      const blanked = s.replace(m[0], '_____').replace(/\*/g, '').trim()
      out.push({ word, sentence: blanked })
    }
  }
  return out
}

/** Every chapter in a series' books (or in every book). */
export const totalChapters = (series?: string): number =>
  (series ? seriesBooks(series) : NOVELS).reduce((sum, b) => sum + b.chapters, 0)
