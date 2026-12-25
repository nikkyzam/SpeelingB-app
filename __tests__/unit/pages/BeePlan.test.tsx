import React from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

vi.mock('@/config/firebase', () => ({ db: {}, auth: {} }))
vi.mock('firebase/firestore', () => ({ doc: vi.fn(), getDoc: vi.fn() }))
vi.mock('@/services/persistence/FirebaseSync', () => ({ FirebaseSync: { syncSoon: vi.fn(), syncToServer: vi.fn() } }))
const audio = vi.hoisted(() => ({ speak: vi.fn() }))
vi.mock('@/contexts/AudioContext', () => ({ useAudio: () => audio }))
const stars = vi.hoisted(() => ({ addStars: vi.fn() }))
vi.mock('@/stores/rewards/useRewardStore', () => ({ useRewardStore: () => stars }))

// A stand-in for the child's learning record: what the plan reads, and what it sets.
const flow = vi.hoisted(() => ({
  list: null as string | null,
  start: 1 as 1 | 2 | 3,
  learned: [] as string[],
  dates: {} as Record<string, string>,
}))
const learningFlow = {
  getWordList: () => flow.list,
  setWordList: vi.fn((l: string) => (flow.list = l)),
  getListStartLevel: () => flow.start,
  setListStartLevel: vi.fn((_l: string, level: 1 | 2 | 3) => (flow.start = level)),
  getWordsLearnedTotal: () => flow.learned,
  getWordLearnedDates: () => flow.dates,
  isReviewSatisfiedToday: () => false,
}
vi.mock('@/contexts/ProgressContext', () => ({ useProgress: () => ({ learningFlow }) }))

import BeePlanPage from '@/pages/BeePlan'
import Rehearsal from '@/pages/BeePlan/Rehearsal'
import { wordBank } from '@/services/wordBank'
import { CHAMPIONS_2027 } from '@/services/wordLists'
import { getBeePlan, startBeePlan } from '@/services/beePlan'

// Made-up words only: the real list never appears in this public repo.
const ids = Array.from({ length: 30 }, (_, i) => `${CHAMPIONS_2027}-${i + 1}`)
wordBank.registerWords(
  ids.map((id, i) => ({
    id,
    word: `zib${String.fromCharCode(97 + (i % 26))}${i}`,
    meaning: `A made-up thing number ${i}.`,
    sentence: `Here is a made-up sentence ${i}.`,
    difficulty: (Math.floor(i / 10) + 1) as 1 | 2 | 3,
    category: 'general',
    list: CHAMPIONS_2027,
  })) as never
)

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/bee-plan" element={<BeePlanPage />} />
        <Route path="/bee-plan/rehearsal" element={<Rehearsal />} />
      </Routes>
    </MemoryRouter>
  )

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-20T10:00:00'))
  localStorage.clear()
  Object.assign(flow, { list: null, start: 1, learned: [], dates: {} })
  audio.speak.mockClear()
})
afterEach(() => vi.useRealTimers())

describe('making a bee plan', () => {
  it('offers the 12 January bee, works out the pace, and teaches the plan’s list', () => {
    renderAt('/bee-plan')
    expect(screen.getByLabelText(/When is the bee/)).toHaveValue('2027-01-12')
    // 30 words and 40 chapters over 20 learning days (23 days, 3 for polishing).
    expect(screen.getByText(/23 days/)).toBeInTheDocument()
    expect(screen.getByText(/2 new words/)).toBeInTheDocument()
    expect(screen.getByText(/last 3 days kept for polishing/)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Start my plan/ }))
    expect(learningFlow.setWordList).toHaveBeenCalledWith(CHAMPIONS_2027)
    expect(getBeePlan()).toMatchObject({ beeDate: '2027-01-12', list: CHAMPIONS_2027, startWordsLeft: 30, startChaptersLeft: 40 })
    expect(screen.getByText('23 days to the bee')).toBeInTheDocument()
    expect(screen.getByText('Learn 2 new words')).toBeInTheDocument()
    expect(screen.getByText('Read 2 chapters of Lydia Hart')).toBeInTheDocument()
    expect(screen.getByText('Take today’s Championship Test')).toBeInTheDocument()
    expect(screen.getByText('Rehearse on the bee stage')).toBeInTheDocument()
  })

  it('starting at Two Bee leaves the One Bee words out of the plan', () => {
    renderAt('/bee-plan')
    fireEvent.click(screen.getByRole('button', { name: /Two Bee/ }))
    fireEvent.click(screen.getByRole('button', { name: /Start my plan/ }))
    expect(learningFlow.setListStartLevel).toHaveBeenCalledWith(CHAMPIONS_2027, 2)
    expect(getBeePlan()!.startWordsLeft).toBe(20)
  })
})

describe('reading along', () => {
  it('can read the Penny Plum picture books instead, or no books at all', () => {
    renderAt('/bee-plan')
    fireEvent.click(screen.getByRole('button', { name: /Penny Plum/ }))
    fireEvent.click(screen.getByRole('button', { name: /Start my plan/ }))
    expect(getBeePlan()).toMatchObject({ books: true, series: 'penny-plum', startChaptersLeft: 40 })
    expect(screen.getByText('Read 2 chapters of Penny Plum')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Change my plan/ }))
    fireEvent.click(screen.getByRole('button', { name: 'No books' }))
    fireEvent.click(screen.getByRole('button', { name: /Save my plan/ }))
    expect(getBeePlan()).toMatchObject({ books: false, startChaptersLeft: 0 })
    expect(screen.queryByText(/Read \d+ chapter/)).toBeNull()
  })
})

describe('following the plan', () => {
  const planned = () => {
    flow.list = CHAMPIONS_2027
    startBeePlan({ beeDate: '2027-01-12', list: CHAMPIONS_2027, books: true, wordsLeft: 30, chaptersLeft: 40 }, '2026-12-18')
  }

  it('ticks off today’s words from what the child learned today', () => {
    planned()
    flow.learned = [ids[0], ids[1], ids[2], ids[3]]
    flow.dates = { [ids[0]]: '2026-12-18', [ids[1]]: '2026-12-18', [ids[2]]: '2026-12-20', [ids[3]]: '2026-12-20' }
    renderAt('/bee-plan')
    const learn = screen.getByText(/new words/).closest('li')!
    expect(learn).toHaveClass('is-done')
    expect(screen.getByText(/of 30 words learned/).previousSibling).toHaveTextContent('4')
    // Chapters only count up: no "of 40" to make the books look long.
    expect(screen.getByText('chapters read so far').previousSibling).toHaveTextContent('0')
    expect(screen.queryByText(/chapters read$/)).not.toBeInTheDocument()
    // The honeycomb: the first day had some work, the next none, today is today, the bee at the end.
    const cells = screen.getAllByRole('listitem').filter((li) => li.classList.contains('bp-cell'))
    expect(cells.map((c) => c.className.replace('bp-cell is-', ''))[0]).toBe('some')
    expect(cells[1]).toHaveClass('is-missed')
    expect(cells[2]).toHaveClass('is-today')
    expect(cells[cells.length - 1]).toHaveClass('is-bee')
  })

  it('wishes the child well on bee day', () => {
    planned()
    vi.setSystemTime(new Date('2027-01-12T08:00:00'))
    renderAt('/bee-plan')
    expect(screen.getByText('Today is bee day!')).toBeInTheDocument()
    expect(screen.getByText(/Joshua 1:9/)).toBeInTheDocument()
  })
})

describe('the bee stage rehearsal', () => {
  it('waits for five learned words from the plan', () => {
    flow.list = CHAMPIONS_2027
    startBeePlan({ beeDate: '2027-01-12', list: CHAMPIONS_2027, books: true, wordsLeft: 30, chaptersLeft: 40 }, '2026-12-20')
    flow.learned = [ids[0], ids[1]]
    renderAt('/bee-plan/rehearsal')
    expect(screen.getByText(/Learn 3 more/)).toBeInTheDocument()
  })

  it('says the word, answers "definition, please", and counts a right spelling', async () => {
    flow.list = CHAMPIONS_2027
    startBeePlan({ beeDate: '2027-01-12', list: CHAMPIONS_2027, books: true, wordsLeft: 30, chaptersLeft: 40 }, '2026-12-20')
    flow.learned = ids.slice(0, 6)
    renderAt('/bee-plan/rehearsal')
    fireEvent.click(screen.getByRole('button', { name: /Start rehearsal/ }))
    const said = audio.speak.mock.calls.map((c) => c[0] as string).find((s) => s.startsWith('Your word is'))!
    const spoken = said.replace('Your word is ', '').replace(/\.$/, '')
    fireEvent.click(screen.getByRole('button', { name: /Definition, please/ }))
    expect(screen.getByText(/A made-up thing number/)).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Spell the word'), { target: { value: spoken } })
    fireEvent.click(screen.getByRole('button', { name: /Spell it!/ }))
    expect(screen.getByText(/Spelled right:/).textContent).toContain('1')
    await waitFor(() => expect(screen.getByText(/Word 2 of 6/)).toBeInTheDocument(), { timeout: 3000 })
  })
})

describe('the chapter challenge', () => {
  it('plays the chapter’s own words to the end and remembers the chapter was challenged', async () => {
    const { getDoc } = await import('firebase/firestore')
    const { default: ChapterChallenge } = await import('@/pages/BeePlan/ChapterChallenge')
    const { clearNovelCache, getNovelProgress } = await import('@/services/novels')
    clearNovelCache()
    const text = `# Chapter 1\n\n${ids.slice(0, 3).map((id, i) => `Lydia found a **zib${String.fromCharCode(97 + i)}${i}** today.`).join(' ')}`
    vi.mocked(getDoc).mockResolvedValue({ exists: () => true, data: () => ({ n: 1, title: 'Chapter 1', text }) } as never)
    stars.addStars.mockClear()
    render(
      <MemoryRouter initialEntries={['/novels/lydia-hart-1/1/challenge']}>
        <Routes>
          <Route path="/novels/:bookId/:chapter/challenge" element={<ChapterChallenge />} />
        </Routes>
      </MemoryRouter>
    )
    expect(await screen.findByText(/1 of 3/)).toBeInTheDocument()
    // Every answer is judged and shown before the next question.
    for (let i = 0; i < 3; i++) {
      await screen.findByText(new RegExp(`${i + 1} of 3`))
      const options = screen.queryAllByRole('button').filter((b) => b.className.includes('bp-option'))
      if (options.length) {
        fireEvent.click(options[0])
      } else {
        fireEvent.change(screen.getByLabelText('Spell the word'), { target: { value: 'nope' } })
        fireEvent.click(screen.getByRole('button', { name: /Check/ }))
      }
      expect(await screen.findByRole('status')).toBeInTheDocument()
      await waitFor(() => expect(screen.queryByRole('status')).toBeNull(), { timeout: 4000 })
    }
    expect(await screen.findByText(/of 3 right/)).toBeInTheDocument()
    expect(getNovelProgress()['lydia-hart-1'].challenged).toEqual([1])
  }, 20000)
})
