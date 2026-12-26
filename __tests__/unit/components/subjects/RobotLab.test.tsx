import React from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const h = vi.hoisted(() => ({ addStars: vi.fn(), speak: vi.fn(), stopSpeaking: vi.fn() }))
vi.mock('@/contexts/AudioContext', () => ({ useAudio: () => ({ speak: h.speak, stopSpeaking: h.stopSpeaking }) }))
vi.mock('@/stores/rewards/useRewardStore', () => ({ useRewardStore: () => ({ addStars: h.addStars }) }))
vi.mock('@/components/games/shared/sfx', () => ({ default: { tap: vi.fn(), win: vi.fn(), wrong: vi.fn(), pop: vi.fn() } }))

import RobotLabPage from '@/pages/Subjects/RobotLabPage'
import SubjectProgress from '@/services/subjects/SubjectProgress'
import { lessonKey, loadLab } from '@/services/subjects/robotLab'

const tap = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const run = () => {
  tap('▶ Run')
  act(() => {
    vi.advanceTimersByTime(40000)
  })
}
const open = (name: RegExp) => {
  render(
    <MemoryRouter>
      <RobotLabPage />
    </MemoryRouter>
  )
  tap(name)
}
const robotAt = () => (document.querySelector('.rp-board') as HTMLElement).dataset

describe('Robot Lab', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.clearAllMocks()
    window.scrollTo = vi.fn()
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('a lesson says what the first run showed, then what to change', () => {
    open(/1\. Go forward/)
    expect(screen.getByText('1. Watch')).toBeTruthy()
    run()
    expect(screen.getByText(/there is only one block/)).toBeTruthy()
    expect(screen.getByText('2. Your turn')).toBeTruthy()
    tap('Forward')
    tap('Forward')
    run()
    expect(screen.getByText(/You did it/)).toBeTruthy()
    expect(h.addStars).toHaveBeenCalledWith(1)
    expect(SubjectProgress.getBest(lessonKey('forward'))?.pct).toBe(100)
    tap(/Next lesson/)
    expect(screen.getByRole('heading', { name: /Turn$/ })).toBeTruthy()
  })

  it('being shown a lesson does not tick it off, doing it after does', () => {
    open(/1\. Go forward/)
    for (let i = 0; i < 3; i++) run()
    tap('Show me')
    run()
    expect(h.addStars).not.toHaveBeenCalled()
    expect(SubjectProgress.getBest(lessonKey('forward'))).toBeNull()
    tap('Start again')
    tap('Forward')
    tap('Forward')
    run()
    expect(h.addStars).toHaveBeenCalledTimes(1)
  })

  it('One step does one block at a time and says what it does', () => {
    open(/2\. Turn/)
    tap('👣 One step')
    expect(robotAt().x).toBe('1')
    expect(document.querySelector('.rl-now')!.textContent).toMatch(/drives one square/)
    tap('👣 One step')
    expect(screen.getByText(/Bump! Rivet kept going straight/)).toBeTruthy()
    // The next step starts over from the beginning.
    tap('👣 One step')
    expect(robotAt().x).toBe('1')
    expect(screen.queryByText(/Bump!/)).toBeNull()
  })

  it('a child builds a board, runs their own program, and finds it all there next time', () => {
    open(/Open my lab/)
    tap('✏️ Change the board')
    tap('Goal')
    tap('Column 3, row 1: empty')
    tap('Wall')
    tap('Column 4, row 1: empty')
    tap('✓ Board is ready')
    tap('Forward')
    tap('Forward')
    run()
    expect(screen.getByText(/Your own program/)).toBeTruthy()
    expect(h.addStars).toHaveBeenCalledWith(1)
    expect(loadLab().board.grid[0]).toBe('S.G#..')
    cleanup()
    open(/Open my lab/)
    expect(screen.getAllByRole('button', { name: /^Remove/ })).toHaveLength(2)
  })

  it('a ready-made board can be undone, and so can clearing the program', () => {
    open(/Open my lab/)
    tap('Forward')
    tap('✏️ Change the board')
    tap('Stairs')
    expect(loadLab().board.grid[0]).toBe('S.####')
    tap('↩ Undo that')
    expect(loadLab().board.grid[0]).toBe('S.....')
    tap('✓ Board is ready')
    tap('Clear my program')
    expect(loadLab().program).toEqual([])
    tap('↩ Undo that')
    expect(loadLab().program).toEqual([{ op: 'forward' }])
  })

  it('says why Repeat until the goal cannot finish when there is no goal', () => {
    open(/Open my lab/)
    tap('✏️ Change the board')
    tap('Goal')
    tap('Column 6, row 6: goal')
    tap('✓ Board is ready')
    tap('Repeat until the goal')
    tap('Turn left')
    run()
    expect(screen.getByText(/There is no goal on your board/)).toBeTruthy()
  })
})
