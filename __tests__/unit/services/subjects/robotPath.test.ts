import { describe, it, expect } from 'vitest'
import {
  CHAPTERS,
  LEVELS,
  countBlocks,
  depths,
  newBlock,
  nudge,
  removeBlock,
  runProgram,
  scoreFor,
  startOf,
  type Command,
  type RobotLevel,
} from '@/services/subjects/robotPath'

const F: Command = { op: 'forward' }
const L: Command = { op: 'left' }
const R: Command = { op: 'right' }
const END: Command = { op: 'end' }
const level = (id: string) => LEVELS.find((l) => l.id === id)!

/** Fewest plain forward/left/right steps to the goal, or Infinity. */
const plainSteps = (l: RobotLevel): number => {
  const s = startOf(l)
  const seen = new Set([`${s.x},${s.y},${l.facing}`])
  let edge = [{ ...s, d: l.facing as number }]
  for (let n = 0; edge.length; n++) {
    if (edge.some((p) => l.grid[p.y][p.x] === 'G')) return n
    edge = edge
      .flatMap(({ x, y, d }) => [
        { x: x + [0, 1, 0, -1][d], y: y + [-1, 0, 1, 0][d], d },
        { x, y, d: (d + 1) % 4 },
        { x, y, d: (d + 3) % 4 },
      ])
      .filter((p) => (l.grid[p.y]?.[p.x] ?? '#') !== '#')
      .filter((p) => {
        const k = `${p.x},${p.y},${p.d}`
        return seen.has(k) ? false : !!seen.add(k)
      })
  }
  return Infinity
}

describe('every Robot Path mission', () => {
  it.each(LEVELS.map((l) => [l.id, l] as const))('%s can be solved with the blocks it offers', (_id, l) => {
    expect(new Set(l.grid.map((r) => r.length)).size, 'rows the same length').toBe(1)
    expect(l.grid.join('').match(/S/g)).toHaveLength(1)
    expect(l.grid.join('').match(/G/g)).toHaveLength(1)
    expect(l.grid.join('')).toMatch(/^[SG.#bo]+$/)
    expect(runProgram(l, l.solution).outcome).toBe('goal')
    expect(countBlocks(l.solution)).toBeLessThanOrEqual(l.limit)
    for (const c of l.solution) {
      if (c.op === 'end' || c.op === 'else') continue
      if (c.op === 'if') expect(l.palette.some((p) => p === `if-${c.when}` || p === `ifelse-${c.when}`)).toBe(true)
      else expect(l.palette).toContain(c.op)
    }
    if (l.starter) {
      expect(runProgram(l, l.starter).outcome, 'the starter has a bug').not.toBe('goal')
      expect(countBlocks(l.starter)).toBeLessThanOrEqual(l.limit)
    }
  })

  it('needs the idea it teaches: after chapter 1, plain steps never fit', () => {
    for (const c of CHAPTERS.slice(1)) for (const l of c.levels) expect(plainSteps(l), l.id).toBeGreaterThan(l.limit)
  })

  it('has no shorter plain answer than ours in chapter 1', () => {
    for (const l of CHAPTERS[0].levels) expect(plainSteps(l), l.id).toBe(countBlocks(l.solution))
  })

  it('has its own id', () => {
    expect(new Set(LEVELS.map((l) => l.id)).size).toBe(LEVELS.length)
  })
})

describe('running a program', () => {
  it('stops at a wall and says which block drove into it', () => {
    const run = runProgram(level('turn-the-corner'), [F, F, F, R])
    expect(run).toMatchObject({ outcome: 'bump', row: 2 })
    expect(run.frames[run.frames.length - 1]).toMatchObject({ x: 2, y: 0 })
  })

  it('must finish on the goal, not just drive over it', () => {
    const open: RobotLevel = { ...level('first-steps'), grid: ['S.G.'] }
    expect(runProgram(open, [F, F, F]).outcome).toBe('passed')
    expect(runProgram(open, [F]).outcome).toBe('short')
    expect(runProgram(open, []).outcome).toBe('short')
  })

  it('spots a loop that would never end, even an empty one', () => {
    const l = level('feel-the-wall')
    expect(runProgram(l, [{ op: 'until' }, END]).outcome).toBe('endless')
    expect(runProgram(l, [{ op: 'until' }, R, END]).outcome).toBe('endless')
    const nest = Array<Command>(7).fill({ op: 'repeat', n: 9 })
    expect(runProgram(l, [...nest, ...nest.map(() => END)]).outcome).toBe('endless')
  })

  it('asks for a number before the steps box is used', () => {
    expect(runProgram(level('name-a-number'), [{ op: 'go' }])).toMatchObject({ outcome: 'unset', row: 0 })
  })

  it('checks blue before the wall on Two sensors, as the hint says', () => {
    const swapped: Command[] = [{ op: 'until' }, { op: 'if', when: 'wall' }, R, END, { op: 'if', when: 'blue' }, L, END, F, END]
    expect(runProgram(level('mixed-signals'), swapped).outcome).not.toBe('goal')
  })
})

describe('else and my own block', () => {
  const open: RobotLevel = { ...level('first-steps'), grid: ['S..G', '####'] }
  const ELSE: Command = { op: 'else' }
  const IF_WALL: Command = { op: 'if', when: 'wall' }

  it('does the top part for yes and the bottom part for no', () => {
    const turnOrGo: Command[] = [IF_WALL, R, ELSE, F, END]
    expect(runProgram(open, turnOrGo).frames.slice(-1)[0]).toMatchObject({ x: 1, y: 0 })
    expect(runProgram({ ...open, facing: 0 }, turnOrGo).frames.slice(-1)[0]).toMatchObject({ x: 0, turns: 1 })
    expect(runProgram(open, [{ op: 'until' }, ...turnOrGo, END]).outcome).toBe('goal')
  })

  it('counts an if with an else as one block, and removing it keeps both parts', () => {
    const p: Command[] = [IF_WALL, R, ELSE, F, END, L]
    expect(countBlocks(p)).toBe(4)
    expect(depths(p)).toEqual([0, 1, 0, 1, 0, 0])
    expect(removeBlock(p, 0)).toEqual([R, F, L])
    expect(newBlock('ifelse-blue')).toEqual([{ op: 'if', when: 'blue' }, ELSE, END])
  })

  it('my block is remembered, not done, until it is used', () => {
    const define: Command[] = [{ op: 'define' }, F, END]
    expect(runProgram(open, define).frames).toHaveLength(0)
    expect(runProgram(open, [...define, { op: 'call' }, { op: 'call' }, { op: 'call' }]).outcome).toBe('goal')
    // It can be made after it is used, like in Scratch.
    expect(runProgram(open, [{ op: 'call' }, ...define]).frames.slice(-1)[0]).toMatchObject({ x: 1 })
  })

  it('says so when my block was never made, and stops a block that uses itself', () => {
    expect(runProgram(open, [{ op: 'call' }])).toMatchObject({ outcome: 'nodef', row: 0 })
    expect(runProgram(open, [{ op: 'define' }, L, { op: 'call' }, END, { op: 'call' }]).outcome).toBe('endless')
  })
})

describe('editing a program', () => {
  it('removing a loop keeps the blocks inside it', () => {
    const p: Command[] = [F, { op: 'repeat', n: 3 }, L, { op: 'repeat', n: 2 }, R, END, END, F]
    expect(removeBlock(p, 1)).toEqual([F, L, { op: 'repeat', n: 2 }, R, END, F])
    expect(removeBlock(p, 4)).toHaveLength(7)
    expect(depths(p)).toEqual([0, 0, 1, 1, 2, 1, 0, 0])
  })

  it('counts a loop and its end as one block', () => {
    expect(countBlocks([...newBlock('repeat'), F])).toBe(2)
  })

  it('keeps numbers in range, and never lets change be 0', () => {
    expect(nudge({ op: 'repeat', n: 2 }, -1)).toEqual({ op: 'repeat', n: 2 })
    expect(nudge({ op: 'set', n: 9 }, 1)).toEqual({ op: 'set', n: 9 })
    expect(nudge({ op: 'change', n: 1 }, -1)).toEqual({ op: 'change', n: -1 })
    expect(nudge({ op: 'change', n: -1 }, 1)).toEqual({ op: 'change', n: 1 })
  })

  it('scores the shortest program highest and a shown one lowest', () => {
    const l = level('stairs')
    expect(scoreFor(l, l.solution, false)).toBe(100)
    expect(scoreFor(l, [...l.solution, R], false)).toBe(80)
    expect(scoreFor(l, l.solution, true)).toBe(40)
  })
})
