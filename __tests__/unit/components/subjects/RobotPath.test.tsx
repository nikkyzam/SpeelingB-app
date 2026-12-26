import React from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const h = vi.hoisted(() => ({ addStars: vi.fn(), speak: vi.fn(), stopSpeaking: vi.fn() }))
vi.mock('@/contexts/AudioContext', () => ({ useAudio: () => ({ speak: h.speak, stopSpeaking: h.stopSpeaking }) }))
vi.mock('@/stores/rewards/useRewardStore', () => ({ useRewardStore: () => ({ addStars: h.addStars }) }))
vi.mock('@/components/games/shared/sfx', () => ({ default: { tap: vi.fn(), win: vi.fn(), wrong: vi.fn() } }))

import RobotPathPage from '@/pages/Subjects/RobotPathPage'
import SubjectProgress from '@/services/subjects/SubjectProgress'
import { progressKey } from '@/services/subjects/robotPath'

const tap = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const run = () => {
  tap('▶ Run')
  act(() => {
    vi.advanceTimersByTime(20000)
  })
}
const open = (name: RegExp) => {
  render(
    <MemoryRouter>
      <RobotPathPage />
    </MemoryRouter>
  )
  tap(name)
}
const board = () => screen.getByRole('img', { name: /A board/ })

describe('Robot Path', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.clearAllMocks()
    window.scrollTo = vi.fn()
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('drives the robot to the goal, saves it, and pays stars once a day', () => {
    open(/First steps/)
    tap('Forward')
    tap('Forward')
    tap('Forward')
    run()
    expect(screen.getByText(/You did it/)).toBeTruthy()
    expect(board().dataset.x).toBe('3')
    expect(SubjectProgress.getBest(progressKey('first-steps'))?.pct).toBe(100)
    expect(h.addStars).toHaveBeenCalledWith(2)
    run()
    expect(h.addStars).toHaveBeenCalledTimes(1)
    tap(/Next mission/)
    expect(screen.getByRole('heading', { name: 'Turn the corner' })).toBeTruthy()
  })

  it('puts blocks inside a new loop, and after it once its end is tapped', () => {
    open(/Down the stairs/)
    tap('Repeat')
    tap('More: Repeat')
    for (const b of ['Forward', 'Turn right', 'Forward', 'Turn left']) tap(b)
    tap(/End of “Repeat”/)
    tap('Turn left')
    const rows = screen.getAllByRole('button', { name: /Add the next block after this/ }).map((b) => b.getAttribute('aria-label')!.split('.')[0])
    expect(rows).toEqual(['Repeat', 'Forward', 'Turn right', 'Forward', 'Turn left', 'End of “Repeat”', 'Turn left'])
    // The program is full, so no more can be added.
    expect((screen.getByRole('button', { name: 'Forward' }) as HTMLButtonElement).disabled).toBe(true)
    run()
    expect(screen.getByText(/You used 6 blocks. It can be done with 5/)).toBeTruthy()
    expect(h.addStars).toHaveBeenCalledWith(1)
  })

  it('marks the block that bumped, then offers a hint, then shows one way', () => {
    open(/Turn the corner/)
    for (let i = 0; i < 3; i++) tap('Forward')
    run()
    expect(screen.getByText(/Bump!/)).toBeTruthy()
    expect(screen.getByText(/look here/)).toBeTruthy()
    expect(screen.queryByText(/💡/)).toBeNull()
    run()
    expect(screen.getByText(/💡/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Show me one way' })).toBeNull()
    run()
    run()
    tap('Show me one way')
    run()
    expect(screen.getByText(/build it yourself/)).toBeTruthy()
    expect(SubjectProgress.getBest(progressKey('turn-the-corner'))?.pct).toBe(40)
  })

  it('Stop puts the robot back and nothing is scored later', () => {
    open(/First steps/)
    tap('Forward')
    tap('Forward')
    tap('▶ Run')
    act(() => {
      vi.advanceTimersByTime(700)
    })
    tap('⏹ Stop')
    act(() => {
      vi.advanceTimersByTime(20000)
    })
    expect(board().dataset.x).toBe('0')
    expect(screen.queryByText(/stopped before the goal/)).toBeNull()
  })

  it('a double tap on Run still runs the program', () => {
    open(/First steps/)
    for (let i = 0; i < 3; i++) tap('Forward')
    tap('▶ Run')
    tap('⏹ Stop')
    act(() => {
      vi.advanceTimersByTime(20000)
    })
    expect(screen.getByText(/You did it/)).toBeTruthy()
  })

  it('a shown answer is still a shown answer after Clear and Bring it back', () => {
    open(/First steps/)
    for (let i = 0; i < 4; i++) run()
    tap('Show me one way')
    tap('Clear my program')
    tap('Bring it back')
    run()
    expect(SubjectProgress.getBest(progressKey('first-steps'))?.pct).toBe(40)
    // Built by the child after clearing, it counts in full.
    tap('Clear my program')
    for (let i = 0; i < 3; i++) tap('Forward')
    run()
    expect(SubjectProgress.getBest(progressKey('first-steps'))?.pct).toBe(100)
  })

  it('a cleared program can be brought back', () => {
    open(/First steps/)
    tap('Forward')
    tap('Clear my program')
    expect(screen.queryByRole('button', { name: /Remove/ })).toBeNull()
    tap('Bring it back')
    expect(screen.getAllByRole('button', { name: /Remove/ })).toHaveLength(1)
  })
})
