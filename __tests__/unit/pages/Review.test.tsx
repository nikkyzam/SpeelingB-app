import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const h = vi.hoisted(() => ({ flow: {} as any }))

vi.mock('@/contexts/ProgressContext', () => ({ useProgress: () => ({ learningFlow: h.flow }) }))
vi.mock('@/stores/rewards/useRewardStore', () => ({ useRewardStore: () => ({ addStars: vi.fn() }) }))
vi.mock('@/services/wordBank', () => ({ wordBank: { getWordById: (id: string) => ({ id, word: id }) } }))
vi.mock('@/components/learning/SpellMode', () => ({
  default: ({ words }: { words: { id: string }[] }) => <div data-testid="asked">{words.map((w) => w.id).join(' ')}</div>,
}))
vi.mock('@/components/common/Celebration', () => ({ default: () => null }))

import Review from '@/pages/Review'
import ReviewSchedule from '@/services/progress/ReviewSchedule'

const ids = (prefix: string, n: number) => Array.from({ length: n }, (_, i) => `${prefix}${i + 1}`)

const asked = (state?: unknown) => {
  render(
    <MemoryRouter initialEntries={[{ pathname: '/review', state }]}>
      <Review />
    </MemoryRouter>
  )
  return screen.getByTestId('asked').textContent!.split(' ')
}

/** Due today: missed or learned on an earlier day. */
const plantDue = (due: string[]) =>
  localStorage.setItem(
    'word_review_schedule',
    JSON.stringify(Object.fromEntries(due.map((id) => [id, { box: 1, due: '2020-01-01', right: 0, wrong: 1 }])))
  )

describe('a review covers the whole day’s words', () => {
  let today: string[]
  beforeEach(() => {
    localStorage.clear()
    today = []
    h.flow = {
      getWordsLearnedToday: () => today,
      getReviewWordIds: (n: number) => ids('sample', n),
      gamesLockedReason: () => 'review',
      isReviewSatisfiedToday: () => false,
      markReviewDone: vi.fn(),
    }
  })

  it('asks every word learned today, however many', () => {
    today = ids('today', 20)
    expect(asked()).toEqual(today)
  })

  it('still asks them when they were already spelled right, so are not due for days', () => {
    today = ids('today', 12)
    today.forEach((id) => ReviewSchedule.record(id, true))
    expect(asked()).toEqual(today)
  })

  it('adds older words that are due, up to eight, each word once', () => {
    today = ids('today', 10)
    plantDue([...ids('old', 12)])
    const words = asked()
    expect(words.slice(0, 10)).toEqual(today)
    expect(words.filter((w) => w.startsWith('old'))).toHaveLength(8)
    expect(new Set(words).size).toBe(words.length)
  })

  it('keeps practice of words just missed to those words', () => {
    today = ids('today', 10)
    expect(asked({ missed: ['today3'] })).toEqual(['today3'])
  })

  it('samples earlier words when nothing was learned today and nothing is due', () => {
    expect(asked()).toEqual(ids('sample', 8))
  })
})
