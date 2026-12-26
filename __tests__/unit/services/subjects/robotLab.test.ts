import { describe, it, expect, beforeEach } from 'vitest'
import { LAB_BOARDS, LAB_PALETTE, LAB_SIZE, LESSONS, loadLab, newLab, paint, parseLab, saveLab } from '@/services/subjects/robotLab'
import { runProgram, type Command } from '@/services/subjects/robotPath'

const F: Command = { op: 'forward' }
const L: Command = { op: 'left' }
const R: Command = { op: 'right' }
const END: Command = { op: 'end' }

describe('every Robot Lab lesson', () => {
  it.each(LESSONS.map((l) => [l.id, l] as const))('%s starts not quite working, and one change fixes it', (_id, l) => {
    expect(new Set(l.grid.map((r) => r.length)).size).toBe(1)
    expect(runProgram(l, l.start).outcome).not.toBe('goal')
    expect(runProgram(l, l.solution).outcome).toBe('goal')
    for (const c of [...l.start, ...l.solution]) {
      if (c.op === 'end' || c.op === 'else') continue
      if (c.op === 'if') expect(l.palette.some((p) => p === `if-${c.when}` || p === `ifelse-${c.when}`)).toBe(true)
      else expect(l.palette).toContain(c.op)
    }
  })

  it('what the lesson says the first run shows is what it does', () => {
    const outcome = (id: string) => {
      const l = LESSONS.find((x) => x.id === id)!
      return runProgram(l, l.start).outcome
    }
    for (const id of ['turn', 'if-wall', 'if-blue', 'variable']) expect(outcome(id), id).toBe('bump')
    const until = LESSONS.find((l) => l.id === 'until')!
    expect(runProgram(until, until.start).frames).toHaveLength(0)
  })

  it('has its own id', () => {
    expect(new Set(LESSONS.map((l) => l.id)).size).toBe(LESSONS.length)
  })
})

describe('ready-made boards', () => {
  const answers: Record<string, Command[]> = {
    field: [F, F, F, F, F, R, F, F, F, F, F],
    stairs: [{ op: 'repeat', n: 5 }, F, R, F, L, END],
    winding: [{ op: 'until' }, { op: 'if', when: 'wall' }, R, END, F, END],
    colors: [{ op: 'until' }, { op: 'if', when: 'blue' }, L, END, { op: 'if', when: 'orange' }, R, END, F, END],
  }
  it.each(LAB_BOARDS.map((b) => [b.id, b] as const))('%s can be solved the way it suggests', (id, b) => {
    expect(b.grid.map((r) => r.length)).toEqual(Array(LAB_SIZE).fill(LAB_SIZE))
    expect(runProgram(b, answers[id]).outcome).toBe('goal')
    // It survives being saved and read back.
    expect(parseLab(JSON.stringify({ board: { grid: b.grid, facing: b.facing }, program: answers[id] })).program).toEqual(answers[id])
  })
})

describe('building a board', () => {
  const board = newLab().board
  const count = (grid: string[], c: string) => grid.join('').split(c).length - 1

  it('puts a tile down, and takes it away on a second tap', () => {
    const one = paint(board, 2, 2, 'wall')
    expect(one.grid[2][2]).toBe('#')
    expect(paint(one, 2, 2, 'wall').grid[2][2]).toBe('.')
    expect(paint(one, 2, 2, 'blue').grid[2][2]).toBe('b')
  })

  it('keeps one goal and one Rivet', () => {
    const moved = paint(paint(board, 1, 1, 'goal'), 3, 3, 'robot')
    expect(count(moved.grid, 'G')).toBe(1)
    expect(count(moved.grid, 'S')).toBe(1)
    expect(moved.grid[3][3]).toBe('S')
  })

  it('never paints over Rivet, and turns it when tapped with its own tool', () => {
    for (const tool of ['wall', 'goal', 'blue', 'erase'] as const) expect(paint(board, 0, 0, tool)).toBe(board)
    let b = board
    for (let i = 0; i < 4; i++) b = paint(b, 0, 0, 'robot')
    expect(b).toEqual(board)
    expect(paint(board, 0, 0, 'robot').facing).toBe(2)
  })
})

describe('the saved lab', () => {
  beforeEach(() => localStorage.clear())

  it('comes back as it was left', () => {
    const lab = { board: paint(newLab().board, 2, 0, 'wall'), program: [{ op: 'repeat', n: 3 }, F, END] as Command[] }
    saveLab(lab)
    expect(loadLab()).toEqual(lab)
  })

  it('opens fresh when there is nothing, or nothing sensible, saved', () => {
    const fresh = newLab()
    const { grid } = fresh.board
    for (const raw of [null, '', 'oops', 'null', '[]', '{}', JSON.stringify({ board: { grid: ['S'], facing: 1 }, program: [END] })]) expect(parseLab(raw)).toEqual(fresh)
    for (const program of [[{ op: 'else' }], [{ op: 'repeat', n: 2 }, { op: 'else' }, END], [{ op: 'if', when: 'wall' }, { op: 'else' }, { op: 'else' }, END], [{ op: 'repeat', n: 3 }], [{ op: 'repeat', n: 9999 }, END], [{ op: 'dance' }], [null], 'x']) {
      expect(parseLab(JSON.stringify({ board: { grid, facing: 1 }, program })).program).toEqual([])
    }
    expect(parseLab(JSON.stringify({ board: { grid: grid.map((r) => r.replace('S', '.')), facing: 1 }, program: [F] }))).toEqual({ ...fresh, program: [F] })
  })

  it('offers every block', () => {
    expect(new Set(LAB_PALETTE).size).toBe(16)
    const kept: Command[] = [{ op: 'define' }, { op: 'if', when: 'blue' }, L, { op: 'else' }, R, END, END, { op: 'call' }]
    expect(parseLab(JSON.stringify({ board: newLab().board, program: kept })).program).toEqual(kept)
  })
})
