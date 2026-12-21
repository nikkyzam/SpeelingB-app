import React from 'react'
import type { Word } from '@/services/wordBank'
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

const renderTest = (words: Word[] = WORDS) =>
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

  it('lets a child choose a spelling test, a vocabulary test, or both', () => {
    renderTest()
    expect(screen.getByText(/You’ve learned/)).toHaveTextContent('5')
    expect(screen.getByRole('button', { name: /Spelling test/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Vocabulary test/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Both mixed/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'All 5' })).not.toBeInTheDocument()
  })

  it('a spelling test asks only spellings and says which question you are on', () => {
    renderTest()
    fireEvent.click(screen.getByRole('button', { name: /Spelling test/ }))
    expect(screen.getByRole('heading', { name: /Spelling test/ })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'All 5' }))
    for (let i = 1; i <= 5; i++) {
      expect(document.querySelector('.wt-count')).toHaveTextContent(`Question ${i} of 5`)
      expect(screen.getByText('✏️ Spell the word')).toBeInTheDocument()
      answerOne(() => false)
    }
    expect(screen.getByText('🎉 Spelling test done!')).toBeInTheDocument()
    expect(getBigTestHistory()[0]).toMatchObject({ correct: 5, total: 5, mode: 'spelling' })
  })

  it('a vocabulary test asks only meanings', () => {
    renderTest()
    fireEvent.click(screen.getByRole('button', { name: /Vocabulary test/ }))
    fireEvent.click(screen.getByRole('button', { name: 'All 5' }))
    for (let i = 0; i < 5; i++) {
      expect(screen.getByText('💬 What does it mean?')).toBeInTheDocument()
      answerOne(() => false)
    }
    expect(screen.getByText('🎉 Vocabulary test done!')).toBeInTheDocument()
    expect(document.querySelector('.bt-parts')).toHaveTextContent('Meanings 5/5')
    expect(document.querySelector('.bt-parts')).not.toHaveTextContent('Spelling')
  })

  it('can open straight on one test', () => {
    render(
      <MemoryRouter>
        <ThemeProvider>
          <AudioProvider>
            <BigTest words={WORDS} initialMode="vocabulary" />
          </AudioProvider>
        </ThemeProvider>
      </MemoryRouter>
    )
    expect(screen.getByRole('heading', { name: /Vocabulary test/ })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Pick a different test/ }))
    expect(screen.getByRole('button', { name: /Spelling test/ })).toBeInTheDocument()
  })

  it('both mixed tests spelling and meanings, and keeps the score', () => {
    renderTest()
    fireEvent.click(screen.getByRole('button', { name: /Both mixed/ }))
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

    expect(screen.getByText('🎉 Both mixed done!')).toBeInTheDocument()
    expect(document.querySelector('.bt-score-num')).toHaveTextContent('5/5')
    expect(screen.getByText(/Every one right/)).toBeInTheDocument()
    expect(getBigTestHistory()[0]).toMatchObject({ correct: 5, total: 5 })
  })

  it('sends a missed word back to review and offers to practise it', () => {
    renderTest()
    fireEvent.click(screen.getByRole('button', { name: /Both mixed/ }))
    fireEvent.click(screen.getByRole('button', { name: 'All 5' }))
    for (let i = 0; i < 5; i++) answerOne((n) => n === 3)

    expect(document.querySelector('.bt-score-num')).toHaveTextContent('4/5')
    expect(screen.getByText('🌱 Words to practise')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /blorp3/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Practise the ones I missed/ })).toBeInTheDocument()
    expect(ReviewSchedule.all()['t-3']).toMatchObject({ box: 1 })
    expect(ReviewSchedule.all()['t-1'].box).toBeGreaterThan(1)
  })

  it('shows the last score of the same test next time, and the best on the choice', () => {
    renderTest()
    fireEvent.click(screen.getByRole('button', { name: /Spelling test/ }))
    fireEvent.click(screen.getByRole('button', { name: 'All 5' }))
    for (let i = 0; i < 5; i++) answerOne(() => false)
    fireEvent.click(screen.getByRole('button', { name: 'Take it again' }))
    expect(screen.getByText(/Last time:/)).toHaveTextContent('5/5')
    fireEvent.click(screen.getByRole('button', { name: /Pick a different test/ }))
    expect(screen.getByRole('button', { name: /Spelling test/ })).toHaveTextContent('Best 5/5')
    expect(screen.getByRole('button', { name: /Vocabulary test/ })).not.toHaveTextContent('Best')
  })

  it('always offers a test on every learned word, even a lot of them', () => {
    const many = Array.from({ length: 57 }, (_, i) => ({
      id: `m-${i}`,
      word: `zibble${i}`,
      meaning: `zibble meaning ${i}`,
      sentence: `Here is zibble${i} today.`,
      difficulty: 1 as const,
      category: 'test',
    }))
    renderTest(many)
    fireEvent.click(screen.getByRole('button', { name: /Spelling test/ }))
    for (const n of ['10', '20', '40', 'All 57']) expect(screen.getByRole('button', { name: n })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'All 57' }))
    expect(document.querySelector('.wt-count')).toHaveTextContent('Question 1 of 57')
  })

  it('shows the question count inside the question card, where it stays in view above the typing box', () => {
    renderTest()
    fireEvent.click(screen.getByRole('button', { name: /Spelling test/ }))
    fireEvent.click(screen.getByRole('button', { name: /^All/ }))
    const counts = document.querySelectorAll('.wt-count')
    expect(counts).toHaveLength(1)
    expect(document.querySelector('.ta-card .wt-count')).toHaveTextContent(/^Question 1 of \d+$/)
  })

  describe('when the child studies a word list', () => {
    // A pretend list of eight: the five learned words plus three not learned yet.
    const LIST_WORDS = [
      ...WORDS,
      ...[6, 7, 8].map((n) => ({
        id: `p-${n}`,
        word: `blorp${n}`,
        meaning: `meaning number ${n}`,
        sentence: `Sentence ${n} says blorp${n}.`,
        difficulty: 1 as const,
        category: 'test',
        list: 'pretend',
      })),
    ]
    // Learned off the list too: must stay out of a list test.
    const OUTSIDE = {
      id: 'o-9',
      word: 'blorp9',
      meaning: 'meaning number 9',
      sentence: 'Sentence 9 says blorp9.',
      difficulty: 1 as const,
      category: 'test',
    }
    const LISTS = [{ id: 'pretend', title: 'Pretend Bee', icon: '🏫', words: LIST_WORDS }]
    const renderList = (initialScope = 'pretend') =>
      render(
        <MemoryRouter>
          <ThemeProvider>
            <AudioProvider>
              <BigTest words={[...WORDS, OUTSIDE]} lists={LISTS} initialScope={initialScope} />
            </AudioProvider>
          </ThemeProvider>
        </MemoryRouter>
      )

    it('tests every word on the list and nothing learned elsewhere', () => {
      renderList()
      expect(screen.getByText(/words on the Pretend Bee list/)).toHaveTextContent('All 8 words')
      fireEvent.click(screen.getByRole('button', { name: /Spelling test/ }))
      fireEvent.click(screen.getByRole('button', { name: 'All 8' }))
      const asked: string[] = []
      for (let i = 1; i <= 8; i++) {
        expect(document.querySelector('.wt-count')).toHaveTextContent(`Question ${i} of 8`)
        asked.push(screen.getByText(/^Sentence \d/).textContent!.match(/Sentence (\d)/)![1])
        answerOne(() => false)
      }
      expect(asked.sort()).toEqual(['1', '2', '3', '4', '5', '6', '7', '8'])
    })

    it('puts only learned words into review, never list words not taught yet', () => {
      renderList()
      fireEvent.click(screen.getByRole('button', { name: /Spelling test/ }))
      fireEvent.click(screen.getByRole('button', { name: 'All 8' }))
      for (let i = 1; i <= 8; i++) answerOne(() => false)
      expect(Object.keys(ReviewSchedule.all()).sort()).toEqual(['t-1', 't-2', 't-3', 't-4', 't-5'])
    })

    it('can switch to every word learned, list or not', () => {
      renderList()
      expect(screen.getByRole('button', { name: /Pretend Bee · 8/ })).toHaveAttribute('aria-pressed', 'true')
      fireEvent.click(screen.getByRole('button', { name: /All my words · 6/ }))
      expect(screen.getByText(/You’ve learned/)).toHaveTextContent('6')
      fireEvent.click(screen.getByRole('button', { name: /Spelling test/ }))
      expect(screen.getByRole('button', { name: 'All 6' })).toBeInTheDocument()
    })

    it('starts on every word learned when the child is not on the list', () => {
      renderList('learned')
      expect(screen.getByRole('button', { name: /All my words · 6/ })).toHaveAttribute('aria-pressed', 'true')
      expect(screen.getByText(/You’ve learned/)).toHaveTextContent('6')
    })
  })

  describe('harder words on their own', () => {
    // 250 made-up words: 1–100 One Bee, 101–180 Two Bee, 181–250 Three Bee.
    const level = (n: number) => (n <= 100 ? 1 : n <= 180 ? 2 : 3) as 1 | 2 | 3
    const LONG = Array.from({ length: 250 }, (_, i) => ({
      id: `g-${i + 1}`,
      word: `quoggle${i + 1}`,
      meaning: `quoggle meaning ${i + 1}`,
      sentence: `Here is quoggle${i + 1} today.`,
      difficulty: level(i + 1),
      category: 'test',
    }))

    it('offers One Bee, Two Bee and Three Bee, as well as all of it and a quick test', () => {
      renderTest(LONG)
      fireEvent.click(screen.getByRole('button', { name: /Spelling test/ }))
      expect(screen.getByRole('button', { name: /One Bee/ })).toHaveTextContent('Easier · 100 words')
      expect(screen.getByRole('button', { name: /Two Bee/ })).toHaveTextContent('Harder · 80 words')
      expect(screen.getByRole('button', { name: /Three Bee/ })).toHaveTextContent('Hardest · 70 words')
      expect(screen.getByRole('button', { name: 'All 250' })).toBeInTheDocument()
      for (const n of ['10', '20', '40']) expect(screen.getByRole('button', { name: n })).toBeInTheDocument()
    })

    it('a level asks about only that level’s words', () => {
      renderTest(LONG)
      fireEvent.click(screen.getByRole('button', { name: /Vocabulary test/ }))
      fireEvent.click(screen.getByRole('button', { name: /Three Bee/ }))
      expect(document.querySelector('.wt-count')).toHaveTextContent('Question 1 of 70')
      const n = Number(document.querySelector('.bt-word')!.textContent!.replace('quoggle', ''))
      expect(level(n)).toBe(3)
    })

    it('shows each level its own best score', () => {
      localStorage.setItem(
        'big_test_history',
        JSON.stringify([
          { correct: 63, total: 70, spell: { correct: 63, total: 70 }, meaning: { correct: 0, total: 0 }, at: '2026-12-01T00:00:00.000Z', mode: 'spelling', group: 'learned:level-3' },
        ])
      )
      renderTest(LONG)
      fireEvent.click(screen.getByRole('button', { name: /Spelling test/ }))
      expect(screen.getByRole('button', { name: /Three Bee/ })).toHaveTextContent('Best 63/70')
      expect(screen.getByRole('button', { name: /One Bee/ })).not.toHaveTextContent('Best')
    })

    describe('on a study list, levels open in order', () => {
      const ON_LIST = LONG.map((w) => ({ ...w, list: 'pretend' }))
      const renderOnList = (learned: Word[], startLevel?: number) =>
        render(
          <MemoryRouter>
            <ThemeProvider>
              <AudioProvider>
                <BigTest
                  words={learned}
                  lists={[{ id: 'pretend', title: 'Pretend Bee', icon: '🏫', words: ON_LIST, startLevel }]}
                  initialScope="pretend"
                />
              </AudioProvider>
            </ThemeProvider>
          </MemoryRouter>
        )

      it('keeps Two Bee and Three Bee shut until every One Bee word is learned', () => {
        renderOnList(ON_LIST.slice(0, 99))
        fireEvent.click(screen.getByRole('button', { name: /Spelling test/ }))
        expect(screen.getByRole('button', { name: /^One Bee/ })).toBeEnabled()
        const two = screen.getByRole('button', { name: /^Two Bee/ })
        expect(two).toBeDisabled()
        expect(two).toHaveTextContent('Two Bee words open once you’ve learned every One Bee word.')
        expect(screen.getByRole('button', { name: /^Three Bee/ })).toBeDisabled()
        // A shut level can't be started.
        fireEvent.click(two)
        expect(document.querySelector('.wt-count')).toBeNull()
      })

      it('opens Two Bee at once for a child who starts the list at Two Bee', () => {
        renderOnList([], 2)
        fireEvent.click(screen.getByRole('button', { name: /Spelling test/ }))
        expect(screen.getByRole('button', { name: /^One Bee/ })).toBeEnabled()
        expect(screen.getByRole('button', { name: /^Two Bee/ })).toBeEnabled()
        expect(screen.getByRole('button', { name: /^Three Bee/ })).toBeDisabled()
      })

      it('opens Two Bee once One Bee is learned, and Three Bee once Two Bee is', () => {
        const { unmount } = renderOnList(ON_LIST.slice(0, 100))
        fireEvent.click(screen.getByRole('button', { name: /Spelling test/ }))
        expect(screen.getByRole('button', { name: /^Two Bee/ })).toBeEnabled()
        expect(screen.getByRole('button', { name: /^Three Bee/ })).toBeDisabled()
        unmount()
        renderOnList(ON_LIST.slice(0, 180))
        fireEvent.click(screen.getByRole('button', { name: /Spelling test/ }))
        expect(screen.getByRole('button', { name: /^Three Bee/ })).toBeEnabled()
      })

      it('leaves every level open on all words learned, which only holds learned words', () => {
        render(
          <MemoryRouter>
            <ThemeProvider>
              <AudioProvider>
                <BigTest words={LONG} />
              </AudioProvider>
            </ThemeProvider>
          </MemoryRouter>
        )
        fireEvent.click(screen.getByRole('button', { name: /Spelling test/ }))
        expect(screen.getByRole('button', { name: /^Three Bee/ })).toBeEnabled()
      })
    })

    it('has no level buttons when every word is the same level', () => {
      renderTest(LONG.slice(0, 100))
      fireEvent.click(screen.getByRole('button', { name: /Spelling test/ }))
      expect(screen.queryByRole('button', { name: /One Bee/ })).toBeNull()
      expect(screen.getByRole('button', { name: 'All 100' })).toBeInTheDocument()
    })
  })
})
