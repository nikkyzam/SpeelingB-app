import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

vi.mock('@/config/firebase', () => ({ db: {}, auth: {} }))
const fs = vi.hoisted(() => ({ docs: {} as Record<string, unknown>, getDoc: vi.fn() }))
vi.mock('firebase/firestore', () => ({ doc: (_db: unknown, ...path: string[]) => path.join('/'), getDoc: fs.getDoc }))
const audio = vi.hoisted(() => ({ speak: vi.fn(async () => undefined), stopSpeaking: vi.fn() }))
const stars = vi.hoisted(() => ({ addStars: vi.fn() }))
vi.mock('@/stores/rewards/useRewardStore', () => ({ useRewardStore: () => stars }))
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
  paginate,
  readerBadge,
  chaptersRead,
  totalChapters,
} from '@/services/novels'
import { nextUnreadChapter } from '@/hooks/useBeePlan'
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
        <Route path="/novels/:bookId" element={<NovelsPage />} />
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

  it('slants *text* and turns --- into a scene break, so no stray marks show', () => {
    expect(parseChapterText('# T\n\nHe thought, *a **quindle** now?* Yes.\n\n---\n\nLater.')).toEqual([
      [{ text: 'He thought, ' }, { text: 'a ', italic: true }, { text: 'quindle', word: true, italic: true }, { text: ' now?', italic: true }, { text: ' Yes.' }],
      [{ text: '❦', rule: true }],
      [{ text: 'Later.' }],
    ])
  })

  it('gives the big first letter to the story, not to a time stamp above it', async () => {
    fs.docs['wordLists/novel-lydia-hart-1--1'] = { ...chapterOne, text: '# T\n\n*Friday, 5:00 a.m.*\n\nLydia ran.\n\nShe hid.' }
    renderAt('/novels/lydia-hart-1/1')
    expect((await screen.findByText('Friday, 5:00 a.m.')).closest('p')).toHaveClass('nv-stamp')
    expect(screen.getByText('Lydia ran.')).toHaveClass('nv-dropcap')
    expect(screen.getByText('She hid.')).not.toHaveClass('nv-dropcap')
  })

  it('finds a bold word on the list whatever its capitals', () => {
    expect(findNovelWord('Flumbrous')?.meaning).toBe('Sleepy in a cozy way.')
    expect(findNovelWord('quindle')?.word).toBe('Quindle')
    expect(findNovelWord('nonsenseword')).toBeUndefined()
  })

  it('shows the chapter and opens a word card with its meaning', async () => {
    renderAt('/novels/lydia-hart-1/1')
    expect(await screen.findByRole('heading', { name: 'Hello' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'flumbrous' }))
    expect(screen.getByRole('dialog')).toHaveTextContent('Sleepy in a cozy way.')
    expect(audio.speak).toHaveBeenCalledWith('flumbrous')
  })

  it('turns to The End, marks the chapter read and pays its stars once', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ['Date'] })
    renderAt('/novels/lydia-hart-1/1')
    await screen.findByRole('heading', { name: 'Hello' })
    await waitFor(() => expect(getNovelProgress()['lydia-hart-1']?.place).toEqual({ n: 1, para: 0 }))
    vi.setSystemTime(Date.now() + 60_000)
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }))
    expect(await screen.findByText(/You finished Chapter 1/)).toBeInTheDocument()
    // The page turns (about half a second), then the chapter counts.
    await waitFor(() => expect(getNovelProgress()['lydia-hart-1'].read).toEqual([1]))
    expect(screen.getByText('The End')).toBeInTheDocument()
    expect(stars.addStars).toHaveBeenCalledWith(3)
    expect(screen.getByText(/Chapter 2: Again/)).toBeInTheDocument()
    vi.useRealTimers()
  })

  it('pays no stars for flipping straight to the end, but still counts the chapter', async () => {
    stars.addStars.mockClear()
    renderAt('/novels/lydia-hart-1/1')
    await screen.findByRole('heading', { name: 'Hello' })
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }))
    expect(await screen.findByText(/Read every page to earn/)).toBeInTheDocument()
    expect(stars.addStars).not.toHaveBeenCalled()
    expect(getNovelProgress()['lydia-hart-1'].read).toEqual([1])
  })

  it('turns the page with a tap on the page, but a tap on a word opens the word', async () => {
    renderAt('/novels/lydia-hart-1/1')
    await screen.findByRole('heading', { name: 'Hello' })
    expect(screen.queryByText(/of \d+/, { selector: '.nv-where, .nv-pageno' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'flumbrous' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.queryByText(/You finished Chapter 1/)).not.toBeInTheDocument()
    // The next tap on the page just closes the word card…
    fireEvent.click(screen.getByText(/after lunch/))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    // …and the one after turns the page.
    fireEvent.click(screen.getByText(/after lunch/))
    expect(await screen.findByText(/You finished Chapter 1/)).toBeInTheDocument()
  })

  it('opens on the title page even when the first paragraph runs over several pages', async () => {
    const long = Array.from({ length: 120 }, (_, i) => `Word${i} went on.`).join(' ')
    fs.docs['wordLists/novel-lydia-hart-1--1'] = { ...chapterOne, text: `${long}\n\nThe end.` }
    renderAt('/novels/lydia-hart-1/1')
    expect(await screen.findByRole('heading', { name: 'Hello' })).toBeInTheDocument()
    expect(screen.getByText('Page 1')).toBeInTheDocument()
  })

  it('puts tapped words in the word jar', async () => {
    renderAt('/novels/lydia-hart-1/1')
    await screen.findByRole('heading', { name: 'Hello' })
    expect(screen.getByLabelText('0 of 2 bee words found')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'flumbrous' }))
    expect(screen.getByLabelText('1 of 2 bee words found')).toBeInTheDocument()
    expect(getNovelProgress()['lydia-hart-1'].found).toEqual(['flumbrous'])
  })
})

describe('laying out pages', () => {
  const para = (words: number) => [{ text: Array.from({ length: words }, (_, i) => `w${i}.`).join(' ') }]

  it('fills pages to about the size asked, the first page lighter for the title', () => {
    const pages = paginate(Array.from({ length: 10 }, () => para(40)), 100)
    expect(pages[0].first).toBe(true)
    expect(pages[0].paras).toHaveLength(1)
    expect(pages.slice(1).every((p) => !p.first && p.paras.length <= 3)).toBe(true)
    expect(pages.flatMap((p) => p.paras)).toHaveLength(10)
  })

  it('cuts a long paragraph at sentence ends and never cuts a bold word', () => {
    const long = [{ text: para(120)[0].text + ' ' }, { text: 'flumbrous', word: true }, { text: ' then more.' }]
    const pages = paginate([long], 100)
    expect(pages.length).toBeGreaterThan(1)
    const pieces = pages.flatMap((p) => p.paras.flat())
    expect(pieces.filter((x) => x.word)).toEqual([{ text: 'flumbrous', word: true }])
    expect(pages.every((p) => p.start === 0)).toBe(true)
  })

  it('puts each drawing on the page of its paragraph, with fewer words under it, and loses no text', () => {
    const paras = Array.from({ length: 12 }, () => para(40))
    const pages = paginate(paras, 100, true, [3, 7])
    const drawn = pages.filter((p) => p.picture !== undefined)
    expect(drawn.map((p) => p.picture)).toEqual([0, 1])
    // Each on the page where its own paragraph starts.
    expect(drawn.map((p) => p.start)).toEqual([3, 7])
    expect(drawn.every((p) => !p.first && p.paras.length === 1)).toBe(true)
    const words = (all: { text: string }[][]) => all.map((p) => p.map((x) => x.text).join('')).join(' ').split(/\s+/)
    expect(words(pages.flatMap((p) => p.paras))).toEqual(words(paras))
  })

  it('puts a drawing above the few words already on the page rather than leave a page nearly empty', () => {
    // The title page, then a page with one short line on it when the drawing comes due.
    const pages = paginate([para(65), para(10), para(20), para(10)], 100, false, [2])
    expect(pages.map((p) => [p.start, p.paras.length, p.picture])).toEqual([[0, 1, undefined], [1, 3, 0]])
  })

  it('never drops a drawing, even from the last paragraph or two from the same one', () => {
    const pages = paginate([para(20), para(20), para(20)], 200, false, [2, 2])
    expect(pages.flatMap((p) => (p.picture === undefined ? [] : [p.picture]))).toEqual([0, 1])
    expect(paginate([para(20)], 200, false, [])).toHaveLength(1)
  })

  it('gives reading badges as chapters add up', () => {
    expect(readerBadge(0)).toMatchObject({ badge: undefined, next: { name: 'Bookworm' } })
    expect(readerBadge(6)).toMatchObject({ badge: { name: 'Page Turner' }, next: { at: 10 } })
  })
})

describe('the bookshelf', () => {
  it('opens a book to one read button, with no long list of chapters', async () => {
    renderAt('/novels?series=lydia-hart')
    fireEvent.click(await screen.findByRole('button', { name: /Lydia Hart and the Hive of Words/ }))
    expect(await screen.findByRole('button', { name: /Start reading/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Hello/ })).not.toBeInTheDocument()
    expect(screen.queryByText(/of 2 chapters/)).not.toBeInTheDocument()
    expect(screen.queryByText(/Read a chapter again/)).not.toBeInTheDocument()
  })

  it('picks up at the next chapter, and tucks away only the chapters already read', async () => {
    markChapterRead('lydia-hart-1', 1)
    renderAt('/novels/lydia-hart-1')
    expect(await screen.findByRole('button', { name: /Keep reading/ })).toBeInTheDocument()
    expect(screen.getByText(/Chapter 2 is waiting/)).toBeInTheDocument()
    expect(screen.getByText(/Read a chapter again/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Hello/ })).toHaveClass('is-read')
    expect(screen.queryByRole('button', { name: /Again/ })).not.toBeInTheDocument()
  })

  it('says when a book has not been put on the shelf', async () => {
    renderAt('/novels?series=lydia-hart')
    expect(await screen.findAllByText('Coming soon')).toHaveLength(1)
    renderAt('/novels/lydia-hart-2')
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

// Last in the file: picking a series is remembered for the rest of the visit.
describe('the three series', () => {
  const drawing = (title: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600"><title>${title}</title><circle cx="5" cy="5" r="4"/></svg>`

  it('shows a picture book series with its covers, and switches series', async () => {
    fs.docs['wordLists/novel-penny-plum-1'] = { ...meta, cover: drawing('Penny on the cover') }
    renderAt('/novels?series=penny-plum')
    expect(screen.getByRole('button', { name: 'Penny Plum' })).toHaveAttribute('aria-pressed', 'true')
    const shelf = await screen.findByRole('button', { name: /Penny Plum Starts Third Grade/ })
    await waitFor(() => expect(shelf.querySelector('img')).toHaveAttribute('src', expect.stringMatching(/^data:image\/svg\+xml/)))
    expect(document.querySelectorAll('.nv-shelf-book')).toHaveLength(8)
    fireEvent.click(screen.getByRole('button', { name: /Jude Mercer, Spy/ }))
    expect(screen.getByRole('button', { name: /Jude Mercer: The Babel Switch/ })).toBeInTheDocument()
    expect(document.querySelectorAll('.nv-shelf-book')).toHaveLength(2)
  })

  it('shows a chapter’s drawing as an image, never as live markup, in big text for young readers', async () => {
    fs.docs['wordLists/novel-penny-plum-1'] = meta
    fs.docs['wordLists/novel-penny-plum-1--1'] = { ...chapterOne, picture: drawing('Pickles eats a hat') }
    const { container } = renderAt('/novels/penny-plum-1/1')
    const picture = await screen.findByAltText('Pickles eats a hat')
    expect(picture.tagName).toBe('IMG')
    expect(container.querySelector('svg circle')).toBeNull()
    expect(container.querySelector('.nv-reader')).toHaveClass('is-big')
  })

  it('shows the drawings inside a chapter as its pages turn', { timeout: 20_000 }, async () => {
    fs.docs['wordLists/novel-penny-plum-1'] = meta
    const text = '# Chapter 1: Hello\n\n' + Array.from({ length: 8 }, (_, i) => `Paragraph ${i} ${'goes on '.repeat(20)}.`).join('\n\n')
    fs.docs['wordLists/novel-penny-plum-1--1'] = { ...chapterOne, text, pictures: [{ at: 1, svg: drawing('Pickles in a tree') }, { at: 5, svg: drawing('Penny laughs') }] }
    renderAt('/novels/penny-plum-1/1')
    const seen: string[] = []
    await screen.findByText(/Paragraph 0/)
    for (let i = 0; i < 15; i++) {
      document.querySelectorAll<HTMLImageElement>('img.nv-picture').forEach((img) => seen.push(img.alt))
      const next = screen.getByRole('button', { name: 'Next page' })
      if (next.hasAttribute('disabled')) break
      fireEvent.click(next)
      await waitFor(() => expect(document.querySelector('.nv-leaf')).toBeNull())
    }
    expect(seen).toEqual(['Pickles in a tree', 'Penny laughs'])
  })

  it('counts reading series by series', () => {
    markChapterRead('penny-plum-2', 3)
    markChapterRead('jude-mercer-1', 1)
    expect(chaptersRead(getNovelProgress(), 'penny-plum').total).toBe(1)
    expect(chaptersRead(getNovelProgress()).total).toBe(2)
    expect(totalChapters('penny-plum')).toBe(40)
    expect(totalChapters('jude-mercer')).toBe(40)
    expect(nextUnreadChapter(getNovelProgress(), 'jude-mercer')).toEqual({ bookId: 'jude-mercer-1', n: 2 })
  })
})
