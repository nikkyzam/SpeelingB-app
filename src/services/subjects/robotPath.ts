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
  /** Splits an `if` group: the rows after it run when the answer is no. */
  | { op: 'else' }
  /** A group that teaches Rivet a move; `call` does it. */
  | { op: 'define' }
  | { op: 'call' }
  | { op: 'end' }

/** What a child can add. `if` comes once per condition. */
export type PaletteItem =
  | 'forward' | 'left' | 'right' | 'repeat' | 'until'
  | 'if-wall' | 'if-blue' | 'if-orange'
  | 'ifelse-wall' | 'ifelse-blue' | 'ifelse-orange'
  | 'set' | 'go' | 'change' | 'define' | 'call'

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
  /** A program that is already there when the mission opens (the fix-the-bug missions). */
  starter?: Command[]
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
const ELSE: Command = { op: 'else' }
const DEFINE: Command = { op: 'define' }
const CALL: Command = { op: 'call' }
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
      {
        id: 'there-and-back',
        name: 'There and back',
        story: 'The baby’s toy fell onto the path below. Go around the hedge to fetch it.',
        goal: '🧸',
        grid: ['S..', '##.', 'G..'],
        facing: 1,
        palette: MOVES,
        limit: 10,
        hint: 'Two turns the same way make Rivet face back the way it came.',
        solution: [F, F, R, F, F, R, F, F],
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
      {
        id: 'wide-stairs',
        name: 'Wide steps',
        story: 'Take the flowers down the wide garden steps to the front door.',
        goal: '🌷',
        grid: ['S..####', '##...##', '####...', '######G'],
        facing: 1,
        palette: [...MOVES, 'repeat'],
        limit: 7,
        hint: 'One step here is: forward, forward, turn, forward, turn back. Build one, then repeat it.',
        solution: [repeat(3), F, F, R, F, L, END],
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
  {
    id: 'bugs',
    name: 'Fix the bug',
    icon: '🐞',
    idea: 'These programs are nearly right. Run them, find the block that goes wrong, and change just that.',
    levels: [
      {
        id: 'bug-wrong-turn',
        name: 'Up the wrong way',
        story: 'Rivet is taking a letter up the steps, but it keeps bumping. Fix its program.',
        goal: '📮',
        grid: ['###G', '##..', '#..#', 'S.##'],
        facing: 1,
        palette: [...MOVES, 'repeat'],
        limit: 6,
        hint: 'Watch the very first turn. These steps go up, so which way should Rivet turn?',
        starter: [repeat(3), F, R, F, L, END],
        solution: [repeat(3), F, L, F, R, END],
      },
      {
        id: 'bug-one-short',
        name: 'One short',
        story: 'Rivet turns too soon on the way to the well. One number is wrong.',
        goal: '🪣',
        grid: ['S...', '###.', '###.', 'G...'],
        facing: 1,
        palette: [...MOVES, 'repeat'],
        limit: 5,
        hint: 'Count the squares along one side. Does the inside Repeat have that number?',
        starter: [repeat(3), repeat(2), F, END, R, END],
        solution: [repeat(3), repeat(3), F, END, R, END],
      },
      {
        id: 'bug-wrong-order',
        name: 'Look before you go',
        story: 'Rivet bumps before it even gets going. All the right blocks are here, but in the wrong order.',
        goal: '🐕',
        grid: ['S....', '####.', 'G....'],
        facing: 0,
        palette: [...MOVES, 'until', 'if-wall'],
        limit: 5,
        hint: 'Rivet should check for a wall first and go forward after. Take “Forward” out and put it after the “If”.',
        starter: [UNTIL, F, when('wall'), R, END, END],
        solution: [UNTIL, when('wall'), R, END, F, END],
      },
      {
        id: 'bug-wrong-change',
        name: 'Getting longer?',
        story: 'Each path to the bench is shorter than the last, but Rivet’s steps keep getting longer.',
        goal: '🪑',
        grid: ['S....', '####.', '####.', '##G..'],
        facing: 1,
        palette: ['left', 'right', 'repeat', 'set', 'go', 'change'],
        limit: 6,
        hint: 'Watch the steps box. The paths are 4, 3 and 2 squares long, so the number should go down.',
        starter: [set(4), repeat(3), GO, R, change(1), END],
        solution: [set(4), repeat(3), GO, R, change(-1), END],
      },
      {
        id: 'bug-two-bugs',
        name: 'Two bugs',
        story: 'This one has two mistakes. Fix one, run it again, then find the other.',
        goal: '🔧',
        grid: ['S.###', '#.###', '#..##', '##.##', '##..#', '###.#', '###G#'],
        facing: 1,
        palette: [...MOVES, 'repeat'],
        limit: 7,
        hint: 'Each step goes down two squares, and there are three steps. Fix one thing at a time.',
        starter: [repeat(2), F, R, F, L, END],
        solution: [repeat(3), F, R, F, F, L, END],
      },
    ],
  },
  {
    id: 'else',
    name: 'If / else',
    icon: '⚖️',
    idea: 'With “else”, Rivet does one thing when the answer is yes, and a different thing when it is no.',
    levels: [
      {
        id: 'else-wall',
        name: 'Turn or go',
        story: 'Bring the lantern to the gate. At a wall, turn. If there is no wall, go.',
        goal: '🏮',
        grid: ['S...', '###.', '###G'],
        facing: 1,
        palette: [...MOVES, 'until', 'ifelse-wall'],
        limit: 5,
        hint: 'Inside “Repeat until the goal”: if a wall is ahead, turn right. Else, go forward.',
        solution: [UNTIL, when('wall'), R, ELSE, F, END, END],
      },
      {
        id: 'else-blue',
        name: 'Blue or not',
        story: 'Climb to the bird’s nest. On blue, turn one way. On any other square, turn the other way.',
        goal: '🐦',
        grid: ['###G', '##.b', '#.b#', 'Sb##'],
        facing: 0,
        palette: [...MOVES, 'until', 'ifelse-blue'],
        limit: 6,
        hint: 'On blue Rivet turns left, else it turns right. After the “If”, it always goes forward.',
        solution: [UNTIL, when('blue'), L, ELSE, R, END, F, END],
      },
      {
        id: 'else-inside',
        name: 'A choice inside a choice',
        story: 'Deliver the cake. At a wall on blue, turn right. At any other wall, turn left. No wall? Keep going.',
        goal: '🎂',
        grid: ['###b.G', '###.##', 'S...##'],
        facing: 1,
        palette: [...MOVES, 'until', 'ifelse-wall', 'ifelse-blue'],
        limit: 7,
        hint: 'Put “If on blue / else” inside the top part of “If wall ahead / else”. “Forward” goes under the last “Else”.',
        solution: [UNTIL, when('wall'), when('blue'), R, ELSE, L, END, ELSE, F, END, END],
      },
    ],
  },
  {
    id: 'my-block',
    name: 'My own block',
    icon: '🧩',
    idea: 'Teach Rivet a new move. Put steps inside “Make my block”, then use “My block” as often as you like.',
    levels: [
      {
        id: 'block-stair',
        name: 'Teach a move',
        story: 'There is no Repeat block today! Teach Rivet one stair, then use it four times to reach the apples.',
        goal: '🍎',
        grid: ['S.###', '#..##', '##..#', '###..', '####G'],
        facing: 1,
        palette: [...MOVES, 'define', 'call'],
        limit: 10,
        hint: 'Inside “Make my block” put one stair: forward, turn right, forward, turn left. Then add “My block” four times.',
        solution: [DEFINE, F, R, F, L, END, CALL, CALL, CALL, CALL],
      },
      {
        id: 'block-twice',
        name: 'Same move, two places',
        story: 'Stairs, then a hall, then more stairs. Your block works in both places on the way to the picnic.',
        goal: '🥪',
        grid: ['S.#####', '#..####', '##....#', '#####..', '######G'],
        facing: 1,
        palette: [...MOVES, 'repeat', 'define', 'call'],
        limit: 12,
        hint: 'Make a block for one stair. Use it twice, go forward twice along the hall, then use it twice more.',
        solution: [DEFINE, F, R, F, L, END, CALL, CALL, F, F, CALL, CALL],
      },
      {
        id: 'block-zigzag',
        name: 'Big zigzag',
        story: 'Carry the water along the long zigzag path to the garden.',
        goal: '🌱',
        grid: ['S...###', '###.###', '###.###', '###....', '######.', '######.', '######G'],
        facing: 1,
        palette: [...MOVES, 'define', 'call'],
        limit: 12,
        hint: 'Every straight part is three squares. Make a block that goes forward three times, and turn between each use.',
        solution: [DEFINE, F, F, F, END, CALL, R, CALL, L, CALL, R, CALL],
      },
    ],
  },
  {
    id: 'challenge',
    name: 'Challenges',
    icon: '🏆',
    idea: 'Use everything you know. There is more than one way to do each of these!',
    levels: [
      {
        id: 'challenge-middle',
        name: 'Into the middle',
        story: 'A kitten is stuck in the middle of the hedge maze. Let Rivet’s sensor find the way in.',
        goal: '🐈',
        grid: ['S....', '####.', '..G#.', '.###.', '.....'],
        facing: 1,
        palette: [...MOVES, 'until', 'if-wall', 'ifelse-wall'],
        limit: 5,
        hint: 'Rivet only ever needs to turn right here, and only at a wall.',
        solution: [UNTIL, when('wall'), R, END, F, END],
      },
      {
        id: 'challenge-valley',
        name: 'The valley',
        story: 'Take the bread down into the valley and up the other side to the neighbors.',
        goal: '🥖',
        grid: ['S.####G', '#..##..', '##....#', '###..##'],
        facing: 1,
        palette: [...MOVES, 'repeat', 'define', 'call'],
        limit: 11,
        hint: 'Going down, each stair turns right then left. Going up, it turns left then right. That is two loops.',
        solution: [repeat(3), F, R, F, L, END, repeat(3), F, L, F, R, END],
      },
      {
        id: 'challenge-growing',
        name: 'Longer every time',
        story: 'The path to the lighthouse gets one square longer after every corner.',
        goal: '🗼',
        grid: ['S.###', '#.###', '#....', '####.', '####.', '####.', '####G'],
        facing: 1,
        palette: ['left', 'right', 'repeat', 'set', 'go', 'change'],
        limit: 9,
        hint: 'The paths are 1, 2, 3 and 4 squares long. Change steps by 1 after each one, and turn right, then left.',
        solution: [set(1), repeat(2), GO, R, change(1), GO, L, change(1), END],
      },
      {
        id: 'challenge-snake',
        name: 'The snake path',
        story: 'The path to the barn winds back and forth. It is long, but it is the same pattern twice.',
        goal: '🐄',
        grid: ['S...', '###.', '....', '.###', '....', '###.', '....', '.###', 'G###'],
        facing: 1,
        palette: [...MOVES, 'repeat', 'define', 'call'],
        limit: 14,
        hint: 'One pattern is: across 3, turn right, down 2, turn right, across 3, turn left, down 2, turn left. Do it twice.',
        solution: [repeat(2), repeat(3), F, END, R, F, F, R, repeat(3), F, END, L, F, F, L, END],
      },
    ],
  },
]

export const LEVELS: RobotLevel[] = CHAPTERS.flatMap((c) => c.levels)

/** Blocks a child has used. A group and its closing row are one block. */
export const countBlocks = (program: Command[]): number => program.filter((c) => c.op !== 'end' && c.op !== 'else').length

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
    case 'ifelse-wall':
      return [when('wall'), ELSE, END]
    case 'ifelse-blue':
      return [when('blue'), ELSE, END]
    case 'ifelse-orange':
      return [when('orange'), ELSE, END]
    case 'define':
      return [DEFINE, END]
    case 'set':
      return [set(1)]
    case 'change':
      return [change(1)]
    default:
      return [{ op: item }]
  }
}

export const opensGroup = (c: Command): boolean => c.op === 'repeat' || c.op === 'until' || c.op === 'if' || c.op === 'define'

/** The row that closes the group opened at `i`. */
export const endOf = (program: Command[], i: number): number => {
  let depth = 0
  for (let j = i; j < program.length; j++) {
    if (opensGroup(program[j])) depth++
    else if (program[j].op === 'end' && --depth === 0) return j
  }
  return program.length
}

/** The `else` row of the `if` opened at `i`, or -1 when it has none. */
export const elseOf = (program: Command[], i: number): number => {
  let depth = 0
  for (let j = i; j < program.length; j++) {
    const c = program[j]
    if (opensGroup(c)) depth++
    else if (c.op === 'end' && --depth === 0) return -1
    else if (c.op === 'else' && depth === 1 && program[i].op === 'if') return j
  }
  return -1
}

/** How far each row is indented. */
export const depths = (program: Command[]): number[] => {
  let depth = 0
  return program.map((c) => {
    if (c.op === 'end') return --depth
    if (c.op === 'else') return depth - 1
    return opensGroup(c) ? depth++ : depth
  })
}

/** Take out one block. Removing a group keeps the blocks that were inside it. */
export const removeBlock = (program: Command[], i: number): Command[] => {
  const end = opensGroup(program[i]) ? endOf(program, i) : -1
  const mid = elseOf(program, i)
  return program.filter((_, j) => j !== i && j !== end && j !== mid)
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
 * - nodef: used “My block” with no “Make my block” to say what it is
 */
export type Outcome = 'goal' | 'bump' | 'passed' | 'short' | 'endless' | 'unset' | 'nodef'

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
  let calls = 0
  const defAt = program.findIndex((c) => c.op === 'define')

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
          const mid = elseOf(program, i)
          const yes = c.when === 'wall' ? wallAhead() : at(x, y) === (c.when === 'blue' ? 'b' : 'o')
          mark(i)
          if (yes) run(i + 1, mid < 0 ? end : mid)
          else if (mid >= 0) run(mid + 1, end)
          i = end
          break
        }
        case 'define':
          // Only remembered here; `call` is what does it.
          i = endOf(program, i)
          break
        case 'call':
          if (defAt < 0) throw new Halt('nodef', i)
          mark(i)
          // A block that uses itself would never finish.
          if (++calls > 40) throw new Halt('endless', i)
          run(defAt + 1, endOf(program, defAt))
          calls--
          break
        case 'else':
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
