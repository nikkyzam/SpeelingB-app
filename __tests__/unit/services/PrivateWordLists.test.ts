import { describe, it, expect, beforeEach, vi } from 'vitest'

vi.mock('@/config/firebase', () => ({ db: {}, auth: {} }))
const fs = vi.hoisted(() => ({ getDoc: vi.fn() }))
// doc() gives back its path, so a test can answer each document differently.
vi.mock('firebase/firestore', () => ({ doc: (_db: unknown, ...path: string[]) => path.join('/'), getDoc: fs.getDoc }))

import { wordBank } from '@/services/wordBank'
import {
  listToWords,
  listChunkId,
  registerCachedLists,
  refreshPrivateLists,
  getListStatus,
  PRIVATE_LISTS_KEY,
  type PrivateList,
} from '@/services/wordLists'
import { clearUserData } from '@/services/persistence/userKeys'
import { HIDDEN_LIST } from '@/services/words/hiddenWords'

// Made-up words: the real list never appears in this public repo.
const list: PrivateList = {
  id: 'test-list',
  title: 'Test List',
  version: 1,
  words: [
    { n: 2, word: 'zebrafy', meaning: 'To paint with stripes.', sentence: 'We will zebrafy the fence.', vocabulary_question: 'Does ███████ mean to stripe or to shout?', level: 1 },
    { n: 1, word: 'glimmerous', meaning: 'Shining softly. Like a candle.', sentence: 'The lake looked glimmerous.', vocabulary_question: 'Is ██████████ shiny or dull?', level: 2 },
  ],
}

describe('private word lists', () => {
  beforeEach(() => localStorage.clear())

  it('turns entries into words with stable ids in list order', () => {
    const words = listToWords(list)
    expect(words.map((w) => w.id)).toEqual(['test-list-1', 'test-list-2'])
    expect(words[0]).toMatchObject({ word: 'glimmerous', difficulty: 2, list: 'test-list', hint: 'Shining softly.' })
  })

  it('registers a cached list so its saved ids resolve, without joining the Bee levels', () => {
    const levelCounts = wordBank.availableLevels()
    localStorage.setItem(PRIVATE_LISTS_KEY, JSON.stringify({ 'test-list': list }))
    registerCachedLists()
    expect(wordBank.hasList('test-list')).toBe(true)
    expect(wordBank.getWordById('test-list-2')?.word).toBe('zebrafy')
    expect(wordBank.getWordsForList('test-list').map((w) => w.word)).toEqual(['glimmerous', 'zebrafy'])
    // The levels and their counts are untouched
    expect(wordBank.availableLevels()).toEqual(levelCounts)
    expect(wordBank.getWordsByDifficulty(1).some((w) => w.list)).toBe(false)
  })

  it('learns from the list when chosen, and from the levels when it is not here', () => {
    expect(wordBank.getLearningList([1], 'test-list').map((w) => w.id)).toEqual(['test-list-1', 'test-list-2'])
    expect(wordBank.getLearningList([1], 'not-downloaded')).toEqual(wordBank.getWordsForLevels([1]))
    expect(wordBank.getLearningList([1], null)).toEqual(wordBank.getWordsForLevels([1]))
  })

  it('skips the easier Bee levels for a child who starts the list later', () => {
    // test-list-1 is Two Bee, test-list-2 is One Bee.
    expect(wordBank.getLearningList([1], 'test-list', 2).map((w) => w.id)).toEqual(['test-list-1'])
    expect(wordBank.getLearningList([1], 'test-list', 1).map((w) => w.id)).toEqual(['test-list-1', 'test-list-2'])
    expect(wordBank.getLearningList([1], 'test-list', 3)).toEqual([])
  })

  it('keeps a magic word that slipped into a list out of lessons', () => {
    const words = listToWords({ ...list, words: [{ ...list.words[0], word: 'talisman', sentence: 'x talisman' }] })
    expect(words[0].list).toBe(HIDDEN_LIST)
  })

  it('signing out clears the downloaded list from the device', () => {
    localStorage.setItem(PRIVATE_LISTS_KEY, '{}')
    clearUserData()
    expect(localStorage.getItem(PRIVATE_LISTS_KEY)).toBeNull()
  })
})

describe('downloading a private list says how it went', () => {
  const missing = { exists: () => false }
  beforeEach(() => {
    localStorage.clear()
    fs.getDoc.mockReset()
    // Any list a test doesn't set up has not been uploaded.
    fs.getDoc.mockResolvedValue(missing)
  })

  it('reports an error instead of failing silently', async () => {
    fs.getDoc.mockRejectedValueOnce(new Error('Missing or insufficient permissions.'))
    await refreshPrivateLists()
    expect(getListStatus()).toEqual({ state: 'error', message: 'Missing or insufficient permissions.' })
  })

  it('reports when the list has not been uploaded', async () => {
    fs.getDoc.mockResolvedValueOnce({ exists: () => false })
    await refreshPrivateLists()
    expect(getListStatus()).toEqual({ state: 'missing' })
  })

  it('a first download adds the list to the bank and caches it', async () => {
    const fresh = { ...list, id: 'school-2026', words: [{ ...list.words[0], n: 7 }] }
    fs.getDoc.mockResolvedValueOnce({ exists: () => true, data: () => fresh })
    await refreshPrivateLists()
    expect(getListStatus()).toEqual({ state: 'ready' })
    expect(wordBank.getWordById('school-2026-7')?.word).toBe('zebrafy')
    expect(JSON.parse(localStorage.getItem(PRIVATE_LISTS_KEY)!)['school-2026'].version).toBe(1)
  })

  it('puts a long list back together from its pieces', async () => {
    const piece = (n: number, word: string) => ({ ...list.words[0], n, word, sentence: `A ${word} here.` })
    const docs: Record<string, unknown> = {
      'wordLists/champions-2027': { id: 'champions-2027', title: 'Big', version: 3, words: [], chunks: 2 },
      [`wordLists/${listChunkId('champions-2027', 1)}`]: { words: [piece(1, 'quibblet'), piece(2, 'snorkelade')] },
      [`wordLists/${listChunkId('champions-2027', 2)}`]: { words: [piece(3, 'flumpish')] },
    }
    fs.getDoc.mockImplementation(async (path: string) => (path in docs ? { exists: () => true, data: () => docs[path] } : missing))
    await refreshPrivateLists()
    expect(wordBank.getWordsForList('champions-2027').map((w) => w.word)).toEqual(['quibblet', 'snorkelade', 'flumpish'])
    const cached = JSON.parse(localStorage.getItem(PRIVATE_LISTS_KEY)!)['champions-2027']
    expect(cached).toMatchObject({ version: 3 })
    expect(cached.words).toHaveLength(3)
  })

  it('does not fetch the pieces again when the cached copy is current', async () => {
    localStorage.setItem(
      PRIVATE_LISTS_KEY,
      JSON.stringify({ 'champions-2027': { id: 'champions-2027', title: 'Big', version: 3, words: [list.words[0]] } })
    )
    fs.getDoc.mockImplementation(async (path: string) =>
      path === 'wordLists/champions-2027'
        ? { exists: () => true, data: () => ({ id: 'champions-2027', title: 'Big', version: 3, words: [], chunks: 2 }) }
        : missing
    )
    await refreshPrivateLists()
    expect(fs.getDoc.mock.calls.map(([p]) => p)).not.toContain(`wordLists/${listChunkId('champions-2027', 1)}`)
  })
})
