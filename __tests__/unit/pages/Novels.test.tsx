import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

vi.mock('@/config/firebase', () => ({ db: {}, auth: {} }))
const fs = vi.hoisted(() => ({ docs: {} as Record<string, unknown>, getDoc: vi.fn() }))
vi.mock('firebase/firestore', () => ({ doc: (_db: unknown, ...path: string[]) => path.join('/'), getDoc: fs.getDoc }))
const audio = vi.hoisted(() => ({ speak: vi.fn() }))
vi.mock('@/contexts/AudioContext', () => ({ useAudio: () => audio }))
const who = vi.hoisted(() => ({ user: { id: 'kid', name: 'Kid', isGuest: false } as { isGuest: boolean } | null }))
vi.mock('@/contexts/UserContext', () => ({ useUser: () => who }))

import NovelsPage from '@/pages/Novels'
import { wordBank } from '@/services/wordBank'
import { CHAMPIONS_2027 } from '@/services/wordLists'
import {
  clearNovelCache,
  findNovelWord,
  getNovelProgress,
  markChapterRead,
  NOVEL_PROGRESS_KEY,
  parseChapterText,
} from '@/services/novels'
import { USER_KEYS } from '@/services/persistence/userKeys'

// Made-up words only: the real list never appears in this public repo.
wordBank.registerWords([
  { id: `${CHAMPIONS_2027}-1`, word: 'flumbrous', meaning: 'Sleepy in a cozy way.', sentence: 'A flumbrous cat.', difficulty: 1, category: 'general', list: CHAMPIONS_2027 },
  { id: `${CHAMPIONS_2027}-2`, word: 'Quindle', meaning: 'A made-up town.', sentence: 'We drove to Quindle.', difficulty: 2, category: 'general', list: CHAMPIONS_2027 },
] as never)

const meta = { title: 'Book One', version: 1, chapters: [{ n: 1, title: 'Chapter 1: Hello', words: 2 }, { n: 2, title: 'Chapter 2: Again', words: 0 }] }
const chapterOne = {
  n: 1,
  title: 'Chapter 1: Hello',
  text: '# Chapter 1: Hello\n\nLydia felt **flumbrous** after lunch.\n\nThey drove to **quindle** on Saturday.',
}

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/novels" element={<NovelsPage />} />
        <Route path="/novels/:bookId/:chapter" element={<NovelsPage />} />
      </Routes>
    </MemoryRouter>
  )

beforeEach(() => {
  localStorage.clear()
  clearNovelCache()
  audio.speak.mockClear()
  fs.getDoc.mockClear()
  who.user = { isGuest: false }
  fs.docs = {
    'wordLists/novel-lydia-hart-1': meta,
    'wordLists/novel-lydia-hart-1--1': chapterOne,
  }
  fs.getDoc.mockImplementation(async (path: string) =>
    path in fs.docs ? { exists: () => true, data: () => fs.docs[path] } : { exists: () => false }
  )
})

describe('reading a chapter', () => {
  it('splits paragraphs and marks the list words', () => {
    const paras = parseChapterText(chapterOne.text)
    expect(paras).toHaveLength(2)
    expect(paras[0]).toEqual([{ text: 'Lydia felt ' }, { text: 'flumbrous', word: true }, { text: ' after lunch.' }])
  })

  it('finds a bold word on the list whatever its capitals', () => {
    expect(findNovelWord('Flumbrous')?.meaning).toBe('Sleepy in a cozy way.')
    expect(findNovelWord('quindle')?.word).toBe('Quindle')
    expect(findNovelWord('nonsenseword')).toBeUndefined()
  })

  it('shows the chapter and opens a word card with its meaning', async () => {
    renderAt('/novels/lydia-hart-1/1')
    expect(await screen.findByRole('heading', { name: 'Chapter 1: Hello' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'flumbrous' }))
    expect(screen.getByRole('dialog')).toHaveTextContent('Sleepy in a cozy way.')
    expect(audio.speak).toHaveBeenCalledWith('flumbrous')
  })

  it('remembers the chapter, and marks it read when the child finishes it', async () => {
    renderAt('/novels/lydia-hart-1/1')
    await screen.findByRole('heading', { name: 'Chapter 1: Hello' })
    await waitFor(() => expect(getNovelProgress()['lydia-hart-1']?.last).toBe(1))
    fireEvent.click(await screen.findByRole('button', { name: /Next: Chapter 2/ }))
    expect(getNovelProgress()['lydia-hart-1'].read).toEqual([1])
  })
})

describe('the bookshelf', () => {
  it('lists the chapters and ticks the ones read', async () => {
    markChapterRead('lydia-hart-1', 1)
    renderAt('/novels')
    const first = await screen.findByRole('button', { name: /Chapter 1: Hello/ })
    expect(first).toHaveClass('is-read')
    expect(screen.getByRole('button', { name: /Chapter 2: Again/ })).not.toHaveClass('is-read')
    expect(screen.getByText(/1 of 2 chapters read/)).toBeInTheDocument()
  })

  it('says when a book has not been put on the shelf', async () => {
    renderAt('/novels')
    expect(await screen.findByText(/isn’t on the shelf yet/)).toBeInTheDocument()
  })

  it('asks a guest to sign in instead of loading anything', () => {
    who.user = { isGuest: true }
    renderAt('/novels')
    expect(screen.getByText(/Sign in to read/)).toBeInTheDocument()
    expect(fs.getDoc).not.toHaveBeenCalled()
  })

  it('keeps reading progress per child (cleared on a shared device)', () => {
    expect(USER_KEYS).toContain(NOVEL_PROGRESS_KEY)
  })
})
