/**
 * Robot Path: the child gives a robot step-by-step commands to reach a goal.
 *
 * Pure rules only — the levels, and `runProgram`, which plays a program out
 * frame by frame. The screen (components/subjects/RobotPath) just shows the
 * frames, so what a child sees is always exactly what the program did.
 *
 * A program is a flat list of rows. `repeat`, `until` and `if` open a group and
 * an `end` row closes it, so adding a block is only ever inserting into a list.
 */

/** 0 up, 1 right, 2 down, 3 left. */
export type Dir = 0 | 1 | 2 | 3

export type Condition = 'wall' | 'blue' | 'orange'

export type Command =
  | { op: 'forward' }
  | { op: 'left' }
  | { op: 'right' }
  | { op: 'repeat'; n: number }
  | { op: 'until' }
  | { op: 'if'; when: Condition }
  | { op: 'set'; n: number }
  | { op: 'go' }
  | { op: 'change'; n: number }
  | { op: 'end' }

/** What a child can add. `if` comes once per condition. */
export type PaletteItem = 'forward' | 'left' | 'right' | 'repeat' | 'until' | 'if-wall' | 'if-blue' | 'if-orange' | 'set' | 'go' | 'change'

/** Where a program runs. */
export interface Board {
  /** S start · G goal · . floor · # block · b blue tile · o orange tile */
  grid: string[]
  facing: Dir
}

export interface RobotLevel extends Board {
  id: string
  name: string
  /** Who the robot is helping, and what to do. */
  story: string
  /** What stands on the goal square. */
  goal: string
  palette: PaletteItem[]
  /** The most blocks that fit. Small enough that the chapter's idea is needed. */
  limit: number
  hint: string
  /** One way to do it, shown to a child who is stuck. Its length is the target. */
  solution: Command[]
}

export interface RobotChapter {
  id: string
  name: string
  icon: string
  idea: string
  levels: RobotLevel[]
}

const F: Command = { op: 'forward' }
const L: Command = { op: 'left' }
const R: Command = { op: 'right' }
const END: Command = { op: 'end' }
const GO: Command = { op: 'go' }
const UNTIL: Command = { op: 'until' }
const repeat = (n: number): Command => ({ op: 'repeat', n })
const when = (c: Condition): Command => ({ op: 'if', when: c })
const set = (n: number): Command => ({ op: 'set', n })
const change = (n: number): Command => ({ op: 'change', n })

const MOVES: PaletteItem[] = ['forward', 'left', 'right']

export const CHAPTERS: RobotChapter[] = [
  {
    id: 'steps',
    name: 'Steps in order',
    icon: '👣',
    idea: 'A robot does each step, one at a time, exactly as you say it.',
    levels: [
      {
        id: 'first-steps',
        name: 'First steps',
        story: 'A plant is thirsty. Help Rivet carry the water to it.',
        goal: '🪴',
        grid: ['#####', 'S..G#', '#####'],
        facing: 1,
        palette: MOVES,
        limit: 6,
        hint: 'Count the squares from Rivet to the plant. Each “Forward” is one square.',
        solution: [F, F, F],
      },
      {
        id: 'turn-the-corner',
        name: 'Turn the corner',
        story: 'A neighbor is feeling sick. Take the warm soup around the corner.',
        goal: '🏠',
        grid: ['S..#', '##.#', '##G#'],
        facing: 1,
        palette: MOVES,
        limit: 8,
        hint: 'Turning doesn’t move Rivet. After a turn, you still need “Forward”.',
        solution: [F, F, R, F, F],
      },
      {
        id: 'around-the-rocks',
        name: 'Around the rocks',
        story: 'Grandma has dropped her glasses. Find a way around the rocks to bring them back.',
        goal: '👵',
        grid: ['S.#..', '#.#.G', '#...#'],
        facing: 1,
        palette: MOVES,
        limit: 14,
        hint: 'Pretend you are Rivet, and turn your own body at each corner. Rivet’s left may not be your left!',
        solution: [F, R, F, F, L, F, F, L, F, R, F],
      },
    ],
  },
  {
    id: 'loops',
    name: 'Loops',
    icon: '🔁',
    idea: 'Put the steps that happen again and again inside a Repeat block.',
    levels: [
      {
        id: 'long-hall',
        name: 'The long hall',
        story: 'The library is at the end of a very long hall. Return the books — but only a few blocks will fit.',
        goal: '📚',
        grid: ['########', 'S......G', '########'],
        facing: 1,
        palette: [...MOVES, 'repeat'],
        limit: 4,
        hint: 'Put one “Forward” inside a Repeat. Then count the squares to choose the number.',
        solution: [repeat(7), F, END],
      },
      {
        id: 'stairs',
        name: 'Down the stairs',
        story: 'Carry the fresh bread down the stairs to the kitchen.',
        goal: '🍞',
        grid: ['S.##', '#..#', '##..', '###G'],
        facing: 1,
        palette: [...MOVES, 'repeat'],
        limit: 6,
        hint: 'Work out just one stair first: across, turn, down, turn back. Then repeat it.',
        solution: [repeat(3), F, R, F, L, END],
      },
      {
        id: 'around-the-pond',
        name: 'Around the pond',
        story: 'The ducks are hungry! Go the long way around the pond to feed them.',
        goal: '🦆',
        grid: ['S....', '####.', '####.', '####.', 'G....'],
        facing: 1,
        palette: [...MOVES, 'repeat'],
        limit: 5,
        hint: 'A loop can go inside a loop. The small loop drives one side. The big loop does it for every side.',
        solution: [repeat(3), repeat(4), F, END, R, END],
      },
    ],
  },
  {
    id: 'choices',
    name: 'If / then',
    icon: '🔀',
    idea: 'Rivet’s sensors notice walls and colored tiles. Your “if” blocks decide what to do.',
    levels: [
      {
        id: 'feel-the-wall',
        name: 'Sense the wall',
        story: 'It’s dark, and a lost lamb is waiting. Let Rivet’s wall sensor find the way.',
        goal: '🐑',
        grid: ['S...', '###.', 'G...'],
        facing: 1,
        palette: [...MOVES, 'until', 'if-wall'],
        limit: 5,
        hint: 'Inside “Repeat until the goal”, check for a wall first and turn if there is one. Then go forward.',
        solution: [UNTIL, when('wall'), R, END, F, END],
      },
      {
        id: 'color-signs',
        name: 'Color signs',
        story: 'Follow the colored tiles to take the medicine to the doctor.',
        goal: '🏥',
        grid: ['##o.o#', '##.#.#', 'S.b#bG'],
        facing: 1,
        palette: [...MOVES, 'until', 'if-wall', 'if-blue', 'if-orange'],
        limit: 7,
        hint: 'Trace the path with your finger. Which way does Rivet turn on blue? And on orange?',
        solution: [UNTIL, when('blue'), L, END, when('orange'), R, END, F, END],
      },
      {
        id: 'mixed-signals',
        name: 'Two sensors',
        story: 'Bring a blanket to the camp. Rivet will need the wall sensor and the color sensor.',
        goal: '⛺',
        grid: ['S...##', '###.##', '###b..', '#####.', '##G...'],
        facing: 1,
        palette: [...MOVES, 'until', 'if-wall', 'if-blue', 'if-orange'],
        limit: 7,
        hint: 'Rivet turns right at every wall, but left on blue. Check the blue tile before you check for a wall.',
        solution: [UNTIL, when('blue'), L, END, when('wall'), R, END, F, END],
      },
    ],
  },
  {
    id: 'variables',
    name: 'Variables',
    icon: '📦',
    idea: 'A box called “steps” remembers a number. Rivet can use it, and you can change it.',
    levels: [
      {
        id: 'name-a-number',
        name: 'Remember a number',
        story: 'Deliver the letter. Both halls are the same length, so let Rivet remember it.',
        goal: '📬',
        grid: ['S.....', '#####.', '#####.', '#####.', '#####.', '#####G'],
        facing: 1,
        palette: ['left', 'right', 'repeat', 'set', 'go', 'change'],
        limit: 5,
        hint: 'Set steps to the length of one hall. Then “Forward by steps” works for both.',
        solution: [set(5), GO, R, GO],
      },
      {
        id: 'spiral-garden',
        name: 'Spiral garden',
        story: 'There’s a birthday picnic in the middle of the garden. Each path is one square shorter than the last.',
        goal: '🧺',
        grid: ['S.....', '#####.', '##G##.', '##.##.', '##....'],
        facing: 1,
        palette: ['left', 'right', 'repeat', 'set', 'go', 'change'],
        limit: 6,
        hint: 'The paths are 5, 4, 3 and 2 squares long. After each one, change steps by −1.',
        solution: [set(5), repeat(4), GO, R, change(-1), END],
      },
      {
        id: 'growing-stairs',
        name: 'Growing stairs',
        story: 'Bring the last stone to the chapel builders. Every stair is bigger than the one before!',
        goal: '⛪',
        grid: ['S.#####', '#...###', '###.###', '###....', '######.', '######.', '######G'],
        facing: 1,
        palette: ['left', 'right', 'repeat', 'set', 'go', 'change'],
        limit: 8,
        hint: 'The first stair is 1 across and 1 down, the next is 2 and 2, then 3 and 3.',
        solution: [set(1), repeat(3), GO, R, GO, L, change(1), END],
      },
    ],
  },
]

export const LEVELS: RobotLevel[] = CHAPTERS.flatMap((c) => c.levels)

/** Blocks a child has used. A group and its closing row are one block. */
export const countBlocks = (program: Command[]): number => program.filter((c) => c.op !== 'end').length

/** The block a palette button adds, with its closing row when it opens a group. */
export const newBlock = (item: PaletteItem): Command[] => {
  switch (item) {
    case 'repeat':
      return [repeat(2), END]
    case 'until':
      return [UNTIL, END]
    case 'if-wall':
      return [when('wall'), END]
    case 'if-blue':
      return [when('blue'), END]
    case 'if-orange':
      return [when('orange'), END]
    case 'set':
      return [set(1)]
    case 'change':
      return [change(1)]
    default:
      return [{ op: item }]
  }
}

export const opensGroup = (c: Command): boolean => c.op === 'repeat' || c.op === 'until' || c.op === 'if'

/** The row that closes the group opened at `i`. */
export const endOf = (program: Command[], i: number): number => {
  let depth = 0
  for (let j = i; j < program.length; j++) {
    if (opensGroup(program[j])) depth++
    else if (program[j].op === 'end' && --depth === 0) return j
  }
  return program.length
}

/** How far each row is indented. */
export const depths = (program: Command[]): number[] => {
  let depth = 0
  return program.map((c) => {
    if (c.op === 'end') return --depth
    return opensGroup(c) ? depth++ : depth
  })
}

/** Take out one block. Removing a group keeps the blocks that were inside it. */
export const removeBlock = (program: Command[], i: number): Command[] => {
  const end = opensGroup(program[i]) ? endOf(program, i) : -1
  return program.filter((_, j) => j !== i && j !== end)
}

/** Numbers a child can choose: 2–9 loops, 1–9 steps, and −3 to 3 (never 0) for change. */
export const nudge = (c: Command, by: 1 | -1): Command => {
  if (c.op === 'repeat') return repeat(Math.min(9, Math.max(2, c.n + by)))
  if (c.op === 'set') return set(Math.min(9, Math.max(1, c.n + by)))
  if (c.op === 'change') return change(Math.min(3, Math.max(-3, c.n + by === 0 ? by : c.n + by)))
  return c
}

export interface Frame {
  /** The program row being done. */
  row: number
  x: number
  y: number
  /** Quarter turns, never wrapped, so a turn always animates the short way. */
  turns: number
  /** What the box holds, or null before it is first set. */
  steps: number | null
}

/**
 * - goal: finished on the goal
 * - bump: drove at a wall and stopped (`row` says which block)
 * - passed: went over the goal but didn't finish there
 * - short: finished somewhere else
 * - endless: a loop that would never finish
 * - unset: used the steps box before putting anything in it
 */
export type Outcome = 'goal' | 'bump' | 'passed' | 'short' | 'endless' | 'unset'

export interface Run {
  frames: Frame[]
  outcome: Outcome
  /** The row that caused a bump, an endless loop or an empty box. */
  row?: number
}

export const startOf = (level: Pick<Board, 'grid'>): { x: number; y: number } => {
  const y = level.grid.findIndex((r) => r.includes('S'))
  return { x: level.grid[y].indexOf('S'), y }
}

const DX = [0, 1, 0, -1]
const DY = [-1, 0, 1, 0]

/** Longer than any sensible program; a backstop behind the endless-loop check. */
const MAX_FRAMES = 300

class Halt {
  constructor(readonly outcome: Outcome, readonly row: number) {}
}

/** Play a program from the start square and record every step. */
export const runProgram = (level: Board, program: Command[]): Run => {
  const frames: Frame[] = []
  let { x, y } = startOf(level)
  let turns: number = level.facing
  let steps: number | null = null
  let touchedGoal = false
  let work = 0

  const at = (cx: number, cy: number) => level.grid[cy]?.[cx] ?? '#'
  const dir = () => ((turns % 4) + 4) % 4
  const wallAhead = () => at(x + DX[dir()], y + DY[dir()]) === '#'

  const mark = (row: number) => {
    if (frames.length >= MAX_FRAMES) throw new Halt('endless', row)
    frames.push({ row, x, y, turns, steps })
  }
  const forward = (row: number) => {
    if (wallAhead()) {
      mark(row)
      throw new Halt('bump', row)
    }
    x += DX[dir()]
    y += DY[dir()]
    if (at(x, y) === 'G') touchedGoal = true
    mark(row)
  }

  const run = (from: number, to: number) => {
    for (let i = from; i < to; i++) {
      // Loops of loops with nothing in them make no frames, so count work too.
      if (++work > 5000) throw new Halt('endless', i)
      const c = program[i]
      switch (c.op) {
        case 'forward':
          forward(i)
          break
        case 'left':
          turns -= 1
          mark(i)
          break
        case 'right':
          turns += 1
          mark(i)
          break
        case 'set':
          steps = c.n
          mark(i)
          break
        case 'change':
          if (steps === null) throw new Halt('unset', i)
          steps += c.n
          mark(i)
          break
        case 'go':
          if (steps === null) throw new Halt('unset', i)
          for (let n = steps; n > 0; n--) forward(i)
          break
        case 'repeat': {
          const end = endOf(program, i)
          for (let n = 0; n < c.n; n++) run(i + 1, end)
          i = end
          break
        }
        case 'until': {
          const end = endOf(program, i)
          // Back in the same place, facing the same way, with the same number:
          // it will go round like this for ever.
          const seen = new Set<string>()
          while (at(x, y) !== 'G') {
            const state = `${x},${y},${dir()},${steps}`
            if (seen.has(state)) throw new Halt('endless', i)
            seen.add(state)
            run(i + 1, end)
          }
          i = end
          break
        }
        case 'if': {
          const end = endOf(program, i)
          const yes = c.when === 'wall' ? wallAhead() : at(x, y) === (c.when === 'blue' ? 'b' : 'o')
          mark(i)
          if (yes) run(i + 1, end)
          i = end
          break
        }
        case 'end':
          break
      }
    }
  }

  try {
    run(0, program.length)
  } catch (e) {
    if (e instanceof Halt) return { frames, outcome: e.outcome, row: e.row }
    throw e
  }
  if (at(x, y) === 'G') return { frames, outcome: 'goal' }
  return { frames, outcome: touchedGoal ? 'passed' : 'short' }
}

/** 100 for the shortest program, 80 for any that works, 40 when it was shown. */
export const scoreFor = (level: RobotLevel, program: Command[], shown: boolean): number =>
  shown ? 40 : countBlocks(program) <= countBlocks(level.solution) ? 100 : 80

export const progressKey = (levelId: string): string => `game:robot-path:${levelId}`
