/**
 * Private word lists — word lists we may use with our own children but must
 * not publish, like the Scripps 2026–27 School Spelling Bee Study List ("This
 * is copyrighted material. Do not post to Web.").
 *
 * So the words are not in this public repo or the site's code. They live in
 * Firestore at wordLists/{id}, readable only by signed-in users (see
 * firestore.rules), and are uploaded by scripts/upload-word-list.mjs from the
 * gitignored private/ folder. After sign-in the list is cached on the device
 * so saved word ids resolve straight away on the next visit; signing out
 * clears the cache (SIGNED_IN_CACHE_KEYS).
 */
import { doc, getDoc } from 'firebase/firestore'
import { db } from '../../config/firebase'
import { wordBank, type Word } from '../wordBank'
import { HIDDEN_LIST, isHiddenWord } from '../words/hiddenWords'

export const SCHOOL_2026 = 'school-2026'
/** The 2026–27 Words of the Champions list (about 4,000 words, three Bee levels). */
export const CHAMPIONS_2027 = 'champions-2027'

/** Device cache of downloaded lists. Not the child's data: never synced, cleared on sign-out. */
export const PRIVATE_LISTS_KEY = 'private_word_lists'
/** Fired when a list arrives, so open screens can offer it. */
export const WORD_LISTS_EVENT = 'wordListsUpdated'

/** The lists the app knows how to offer. `testName` is the test on its learned words. */
export const PRIVATE_LISTS = [
  { id: SCHOOL_2026, title: '2026 School Bee', icon: '🏫', testName: 'School Bee Test' },
  { id: CHAMPIONS_2027, title: '2027 Champions', icon: '🏆', testName: 'Championship Test' },
] as const

export interface PrivateListEntry {
  /** Its number on the official list; ids are built from it so they never move. */
  n: number
  word: string
  meaning: string
  sentence: string
  vocabulary_question: string
  level: 1 | 2 | 3
}

export interface PrivateList {
  id: string
  title: string
  /** Bumped by the upload script whenever the content changes. */
  version: number
  words: PrivateListEntry[]
  /**
   * A long list doesn't fit in one Firestore document (1 MiB), so its words
   * are split across `wordLists/{id}--1` … `--{chunks}` and `words` here is empty.
   */
  chunks?: number
}

/** The id of one piece of a list stored in several documents. */
export const listChunkId = (id: string, i: number) => `${id}--${i}`

const firstSentence = (s: string) => (s.match(/^.*?[.!?](\s|$)/)?.[0] ?? s).trim()

/** A list's entries as word-bank words. Ids are `${listId}-${n}`, stable across uploads. */
export const listToWords = (list: PrivateList): Word[] =>
  [...list.words]
    .sort((a, b) => a.n - b.n)
    .map((e) => ({
      id: `${list.id}-${e.n}`,
      word: e.word,
      meaning: e.meaning,
      sentence: e.sentence,
      sentences: [e.sentence],
      vocabulary_question: e.vocabulary_question,
      difficulty: e.level,
      category: 'general',
      hint: firstSentence(e.meaning),
      phonetic: `/${e.word}/`,
      synonyms: [],
      source: list.id,
      // The upload leaves out magic and occult words; this keeps any that slip
      // through out of lessons, like the bundled lists' hidden words.
      list: isHiddenWord(e.word) ? HIDDEN_LIST : list.id,
    }))

const readCache = (): Record<string, PrivateList> => {
  try {
    const raw = localStorage.getItem(PRIVATE_LISTS_KEY)
    return raw ? (JSON.parse(raw) as Record<string, PrivateList>) : {}
  } catch {
    return {}
  }
}

const writeCache = (lists: Record<string, PrivateList>) => {
  try {
    localStorage.setItem(PRIVATE_LISTS_KEY, JSON.stringify(lists))
  } catch {
    // storage full or blocked — the list is fetched again next sign-in
  }
}

/**
 * Put cached lists into the word bank. Runs before the app renders
 * (src/index.tsx), so a page that resolves saved ids finds these words.
 */
export const registerCachedLists = (): void => {
  for (const list of Object.values(readCache())) {
    if (list?.id && Array.isArray(list.words)) wordBank.registerWords(listToWords(list))
  }
}

/** How the last download went, so the picker can say why a list isn't here. */
export type ListStatus =
  | { state: 'idle' }
  | { state: 'loading' }
  | { state: 'ready' }
  | { state: 'missing' }
  | { state: 'error'; message: string }
let status: ListStatus = { state: 'idle' }
export const getListStatus = (): ListStatus => status
const setStatus = (next: ListStatus) => {
  status = next
  window.dispatchEvent(new Event(WORD_LISTS_EVENT))
}

/**
 * Download the lists for a signed-in user. A new list is added at once; a
 * changed one (new version) reloads the page, because the bank keeps the
 * first copy of each word and screens hold words in memory.
 */
export const refreshPrivateLists = async (): Promise<void> => {
  const cache = readCache()
  let added = false
  let changed = false
  let missing = false
  let failure: string | null = null
  setStatus({ state: 'loading' })
  for (const { id } of PRIVATE_LISTS) {
    try {
      const snap = await getDoc(doc(db, 'wordLists', id))
      if (!snap.exists()) {
        missing = true
        continue
      }
      const list = snap.data() as PrivateList
      if (!Array.isArray(list.words)) continue
      const had = cache[id]
      if (list.chunks && !(had && had.version === list.version)) {
        // Only a new version is worth fetching the pieces for.
        const pieces = await Promise.all(
          Array.from({ length: list.chunks }, (_, i) => getDoc(doc(db, 'wordLists', listChunkId(id, i + 1))))
        )
        list.words = pieces.flatMap((p) => (p.exists() ? ((p.data() as { words?: PrivateListEntry[] }).words ?? []) : []))
      }
      // Already cached — but make sure it is in the bank (it may have been
      // cached by a newer upload after this page loaded).
      if (had && had.version === list.version) {
        if (!wordBank.hasList(id)) wordBank.registerWords(listToWords(had))
        continue
      }
      cache[id] = { id, title: list.title, version: list.version, words: list.words }
      if (had && wordBank.hasList(id)) changed = true
      else {
        wordBank.registerWords(listToWords(cache[id]))
        added = true
      }
    } catch (e) {
      // Offline or not allowed: keep whatever is cached, and say so.
      console.error(`Could not load the ${id} word list:`, e)
      failure = e instanceof Error ? e.message : String(e)
    }
  }
  if (added || changed) writeCache(cache)
  if (changed) {
    window.location.reload()
    return
  }
  setStatus(failure ? { state: 'error', message: failure } : missing && !added ? { state: 'missing' } : { state: 'ready' })
}
