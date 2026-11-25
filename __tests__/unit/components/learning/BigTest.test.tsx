import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { AudioProvider } from '@/contexts/AudioContext'
import { ThemeProvider } from '@/contexts/ThemeContext'

// Made-up words only. Each sentence names its number, so a test can tell
// which word is being asked even with the word itself blanked out.
const WORDS = [1, 2, 3, 4, 5].map((n) => ({
  id: `t-${n}`,
  word: `blorp${n}`,
  meaning: `meaning number ${n}`,
  sentence: `Sentence ${n} says blorp${n}.`,
  difficulty: 1 as const,
  category: 'test',
}))

vi.mock('@/services/wordBank', () => ({
  wordBank: { getAllWords: () => [{ id: 'b-1', word: 'other', meaning: 'a bank meaning' }] },
}))
vi.mock('@/services/persistence/FirebaseSync', () => ({
  default: { syncToServer: vi.fn().mockResolvedValue(undefined), syncSoon: vi.fn() },
}))

import BigTest from '@/components/learning/BigTest'
import ReviewSchedule from '@/services/progress/ReviewSchedule'
import { getBigTestHistory } from '@/services/progress/bigTest'

const renderTest = (words = WORDS) =>
  render(
    <MemoryRouter>
      <ThemeProvider>
        <AudioProvider>
          <BigTest words={words} />
        </AudioProvider>
      </ThemeProvider>
    </MemoryRouter>
  )

/** Answer the question on screen: right, or (for `miss`) wrong. */
const answerOne = (miss: (n: number) => boolean) => {
  const spelling = screen.queryByText('✏️ Spell the word')
  if (spelling) {
    const n = Number(screen.getByText(/^Sentence \d/).textContent!.match(/Sentence (\d)/)![1])
    fireEvent.change(screen.getByPlaceholderText('Type the missing word...'), {
      target: { value: miss(n) ? 'nope' : `blorp${n}` },
    })
    fireEvent.click(screen.getByRole('button', { name: /Check it!/ }))
  } else {
    const n = Number(document.querySelector('.bt-word')!.textContent!.replace('blorp', ''))
    const right = `meaning number ${n}`
    const options = [...document.querySelectorAll<HTMLButtonElement>('.bt-choice')]
    const pick = miss(n) ? options.find((b) => b.textContent !== right)! : options.find((b) => b.textContent === right)!
    fireEvent.click(pick)
  }
  fireEvent.click(screen.getByRole('button', { name: /Next/ }))
}

describe('My Big Test', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('waits until a child has learned a few words', () => {
    renderTest(WORDS.slice(0, 2))
    expect(screen.getByText(/Learn 2 more words/)).toBeInTheDocument()
  })

  it('tests every learned word, spelling and meanings, and keeps the score', () => {
    renderTest()
    expect(screen.getByText(/You’ve learned/)).toHaveTextContent('5')
    fireEvent.click(screen.getByRole('button', { name: 'All 5' }))

    let spells = 0
    let meanings = 0
    for (let i = 0; i < 5; i++) {
      if (screen.queryByText('✏️ Spell the word')) spells++
      else meanings++
      answerOne(() => false)
    }
    expect(spells).toBeGreaterThan(0)
    expect(meanings).toBeGreaterThan(0)

    expect(screen.getByText('🎉 Big Test done!')).toBeInTheDocument()
    expect(document.querySelector('.bt-score-num')).toHaveTextContent('5/5')
    expect(screen.getByText(/Every one right/)).toBeInTheDocument()
    expect(getBigTestHistory()[0]).toMatchObject({ correct: 5, total: 5 })
  })

  it('sends a missed word back to review and offers to practise it', () => {
    renderTest()
    fireEvent.click(screen.getByRole('button', { name: 'All 5' }))
    for (let i = 0; i < 5; i++) answerOne((n) => n === 3)

    expect(document.querySelector('.bt-score-num')).toHaveTextContent('4/5')
    expect(screen.getByText('🌱 Words to practise')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /blorp3/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Practise the ones I missed/ })).toBeInTheDocument()
    expect(ReviewSchedule.all()['t-3']).toMatchObject({ box: 1 })
    expect(ReviewSchedule.all()['t-1'].box).toBeGreaterThan(1)
  })

  it('shows the last score next time', () => {
    renderTest()
    fireEvent.click(screen.getByRole('button', { name: 'All 5' }))
    for (let i = 0; i < 5; i++) answerOne(() => false)
    fireEvent.click(screen.getByRole('button', { name: 'Take another Big Test' }))
    expect(screen.getByText(/Last time:/)).toHaveTextContent('5/5')
  })
})
