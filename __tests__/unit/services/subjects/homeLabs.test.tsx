import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const h = vi.hoisted(() => ({ addStars: vi.fn(), speak: vi.fn(), stopSpeaking: vi.fn() }))
vi.mock('@/contexts/AudioContext', () => ({ useAudio: () => ({ speak: h.speak, stopSpeaking: h.stopSpeaking }) }))
vi.mock('@/stores/rewards/useRewardStore', () => ({ useRewardStore: () => ({ addStars: h.addStars }) }))
vi.mock('@/components/games/shared/sfx', () => ({ default: { tap: vi.fn(), win: vi.fn() } }))

import RobotHomeLabsPage from '@/pages/Subjects/RobotHomeLabsPage'
import RobotNotebookPage from '@/pages/Subjects/RobotNotebookPage'
import { HOME_LABS, labDone, loadNotebook, parseNotebook, setSeen, toggleStep } from '@/services/subjects/homeLabs'

const tap = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))

describe('robotics home labs', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.clearAllMocks()
    window.scrollTo = vi.fn()
  })

  it('every lab has steps, a check, and its own id', () => {
    expect(new Set(HOME_LABS.map((l) => l.id)).size).toBe(HOME_LABS.length)
    for (const l of HOME_LABS) {
      expect(l.steps.length, l.id).toBeGreaterThanOrEqual(6)
      expect(l.expect && l.think.length && l.next.length, l.id).toBeTruthy()
      if (l.link) expect(l.link.url).toMatch(/^https:\/\/(scratch\.mit\.edu|makecode\.microbit\.org)\//)
    }
  })

  it('ticks and unticks steps, and is done only when every step is ticked and a grown-up has seen it', () => {
    const lab = HOME_LABS[0]
    toggleStep(lab.id, 2)
    toggleStep(lab.id, 0)
    expect(loadNotebook()[lab.id].steps).toEqual([0, 2])
    toggleStep(lab.id, 2)
    expect(loadNotebook()[lab.id].steps).toEqual([0])
    setSeen(lab.id, true)
    expect(labDone(lab, loadNotebook())).toBe(false)
    lab.steps.forEach((_, i) => i && toggleStep(lab.id, i))
    expect(labDone(lab, loadNotebook())).toBe(true)
    expect(labDone(lab, setSeen(lab.id, false))).toBe(false)
  })

  it('ignores saved ticks that make no sense', () => {
    const id = HOME_LABS[0].id
    expect(parseNotebook('oops')).toEqual({})
    expect(parseNotebook(JSON.stringify({ nope: { steps: [1] }, [id]: { steps: [1, 1, 99, -1, 'x'], seen: 5 } }))).toEqual({ [id]: { steps: [1] } })
  })

  it('pays for a finished lab once, however often it is signed', () => {
    render(
      <MemoryRouter>
        <RobotHomeLabsPage />
      </MemoryRouter>
    )
    tap(/Lab 1: Drive a square/)
    const sign = screen.getByRole('button', { name: 'A grown-up saw it work' }) as HTMLButtonElement
    expect(sign.disabled).toBe(true)
    HOME_LABS[0].steps.forEach((_, i) => fireEvent.click(screen.getByRole('checkbox', { name: `Step ${i + 1}` })))
    tap('A grown-up saw it work')
    expect(h.addStars).toHaveBeenCalledWith(5)
    expect(screen.getByText(/Lab finished!/)).toBeTruthy()
    tap('✓ A grown-up saw it work')
    tap('A grown-up saw it work')
    expect(h.addStars).toHaveBeenCalledTimes(1)
  })

  it('the notebook counts what is done', () => {
    const lab = HOME_LABS[0]
    lab.steps.forEach((_, i) => toggleStep(lab.id, i))
    setSeen(lab.id, true)
    render(
      <MemoryRouter>
        <RobotNotebookPage />
      </MemoryRouter>
    )
    expect(screen.getByText(/1 of 7/)).toBeTruthy()
    expect(screen.getByText(/not tried yet/)).toBeTruthy()
  })
})
