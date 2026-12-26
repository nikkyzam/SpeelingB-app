/**
 * Robot Lab: the place to try things out with Rivet.
 *
 * Two parts, both pure data and rules (the screen is components/subjects/RobotLab):
 *   - LESSONS: one idea each. A short program is already there and nearly works.
 *     The child runs it, sees what it does, and changes one thing.
 *   - the child's own lab: a board they build and a program with every block,
 *     kept in localStorage under `robot_lab` so it is there next time.
 */
import {
  opensGroup,
  type Board,
  type Command,
  type Dir,
  type PaletteItem,
} from './robotPath'

export interface LabLesson extends Board {
  id: string
  name: string
  icon: string
  /** The new block or idea, in a sentence or two. */
  idea: string
  /** What the first run showed, said when the untouched program stops. */
  saw: string
  /** The one thing to change. */
  task: string
  goal: string
  palette: PaletteItem[]
  /** The program that is already there. It must not reach the goal. */
  start: Command[]
  solution: Command[]
}

const F: Command = { op: 'forward' }
const L: Command = { op: 'left' }
const R: Command = { op: 'right' }
const END: Command = { op: 'end' }
const GO: Command = { op: 'go' }
const UNTIL: Command = { op: 'until' }
const IF_WALL: Command = { op: 'if', when: 'wall' }
const IF_BLUE: Command = { op: 'if', when: 'blue' }
const ELSE: Command = { op: 'else' }
const DEFINE: Command = { op: 'define' }
const CALL: Command = { op: 'call' }
const repeat = (n: number): Command => ({ op: 'repeat', n })
const set = (n: number): Command => ({ op: 'set', n })
const change = (n: number): Command => ({ op: 'change', n })

export const LESSONS: LabLesson[] = [
  {
    id: 'forward',
    name: 'Go forward',
    icon: '⬆️',
    idea: 'One “Forward” block drives Rivet one square.',
    saw: 'Rivet drove one square and stopped, because there is only one block.',
    task: 'Tap “Forward” to add more, until Rivet can reach the flower.',
    goal: '🌻',
    grid: ['S..G'],
    facing: 1,
    palette: ['forward'],
    start: [F],
    solution: [F, F, F],
  },
  {
    id: 'turn',
    name: 'Turn',
    icon: '↪️',
    idea: '“Turn right” spins Rivet on the spot. It does not drive anywhere.',
    saw: 'Bump! Rivet kept going straight. It needs to turn at the corner.',
    task: 'Tap the first “Forward” row. The ➜ arrow moves under it. Now add “Turn right” there.',
    goal: '🏠',
    grid: ['S.#', '#.#', '#G#'],
    facing: 1,
    palette: ['forward', 'left', 'right'],
    start: [F, F, F],
    solution: [F, R, F, F],
  },
  {
    id: 'repeat',
    name: 'Repeat',
    icon: '🔁',
    idea: '“Repeat” does the blocks inside it again and again. That is a loop.',
    saw: 'The loop went around 2 times, so Rivet drove 2 squares.',
    task: 'How many squares is it to the bread? Tap + on the Repeat block until the number is right.',
    goal: '🍞',
    grid: ['S.....G'],
    facing: 1,
    palette: ['forward', 'repeat'],
    start: [repeat(2), F, END],
    solution: [repeat(6), F, END],
  },
  {
    id: 'pattern',
    name: 'Repeat a pattern',
    icon: '👣',
    idea: 'A loop can hold more than one block. Here it holds the steps for one stair.',
    saw: 'The first stair was good! But at the end of it, Rivet was still facing down.',
    task: 'Tap the last “Forward” inside the loop, then add “Turn left” so Rivet is ready for the next stair.',
    goal: '🧺',
    grid: ['S.##', '#..#', '##..', '###G'],
    facing: 1,
    palette: ['forward', 'left', 'right', 'repeat'],
    start: [repeat(3), F, R, F, END],
    solution: [repeat(3), F, R, F, L, END],
  },
  {
    id: 'until',
    name: 'Repeat until the goal',
    icon: '🏁',
    idea: 'This loop needs no number. It keeps going until Rivet is on the goal.',
    saw: 'Nothing moved, because the loop is empty.',
    task: 'Tap the “Repeat until the goal” row, then add “Forward”. No counting needed!',
    goal: '📬',
    grid: ['S.....G'],
    facing: 1,
    palette: ['forward', 'until'],
    start: [UNTIL, END],
    solution: [UNTIL, F, END],
  },
  {
    id: 'if-wall',
    name: 'If wall ahead',
    icon: '🧱',
    idea: '“If” lets Rivet choose. The blocks inside it happen only when a wall is in front.',
    saw: 'Rivet noticed the wall, but the “If” block is empty, so it drove on. Bump!',
    task: 'Tap the “If wall ahead” row, then add “Turn right”. That is what Rivet should do at a wall.',
    goal: '🐑',
    grid: ['S..', '##.', 'G..'],
    facing: 1,
    palette: ['forward', 'left', 'right', 'until', 'if-wall'],
    start: [UNTIL, IF_WALL, END, F, END],
    solution: [UNTIL, IF_WALL, R, END, F, END],
  },
  {
    id: 'if-blue',
    name: 'If on blue',
    icon: '🟦',
    idea: 'Rivet can see colors too. A blue square can be a sign that says “turn here”.',
    saw: 'Rivet drove over the blue square, but the “If” block is empty. Bump!',
    task: 'Which way is the path from the blue square? Tap the “If on blue” row, then add “Turn left” or “Turn right”.',
    goal: '🏥',
    grid: ['##G', '##.', 'S.b'],
    facing: 1,
    palette: ['forward', 'left', 'right', 'until', 'if-blue'],
    start: [UNTIL, IF_BLUE, END, F, END],
    solution: [UNTIL, IF_BLUE, L, END, F, END],
  },
  {
    id: 'variable',
    name: 'The steps box',
    icon: '📦',
    idea: 'A variable is a box that remembers a number. Rivet’s box is called “steps”.',
    saw: 'The box held 2, so Rivet drove 2 squares, turned, and tried 2 more. Bump!',
    task: 'Both paths are the same length. Tap + on “Set steps” once to fix both at the same time.',
    goal: '📚',
    grid: ['S...', '###.', '###.', '###G'],
    facing: 1,
    palette: ['left', 'right', 'set', 'go'],
    start: [set(2), GO, R, GO],
    solution: [set(3), GO, R, GO],
  },
  {
    id: 'change',
    name: 'Change the number',
    icon: '➕',
    idea: '“Change steps” adds to the box while the program runs. Adding −1 makes it smaller.',
    saw: 'Rivet went 3 squares, then tried 3 again. But each path is one square shorter than the last!',
    task: 'Tap the “Turn right” row and add “Change steps”. Then tap − until it says −1.',
    goal: '🌳',
    grid: ['S...', '###.', '##G.'],
    facing: 1,
    palette: ['left', 'right', 'repeat', 'set', 'go', 'change'],
    start: [set(3), repeat(3), GO, R, END],
    solution: [set(3), repeat(3), GO, R, change(-1), END],
  },
  {
    id: 'else',
    name: 'If / else',
    icon: '⚖️',
    idea: '“Else” means “if not”. Rivet does the top part when the answer is yes, and the bottom part when it is no.',
    saw: 'Rivet drove to the wall and then had nothing to do: the top part of the “If” is empty.',
    task: 'Tap the “If wall ahead” row, then add “Turn right”. Now there is something to do for yes and for no.',
    goal: '🏮',
    grid: ['S..', '##.', '##G'],
    facing: 1,
    palette: ['forward', 'left', 'right', 'until', 'ifelse-wall'],
    start: [UNTIL, IF_WALL, ELSE, F, END, END],
    solution: [UNTIL, IF_WALL, R, ELSE, F, END, END],
  },
  {
    id: 'my-block',
    name: 'My own block',
    icon: '🧩',
    idea: 'You can teach Rivet a new move. The steps go inside “Make my block”. “My block” does them all.',
    saw: 'Rivet did “My block” once, which is one stair. There are two stairs.',
    task: 'Tap “My block” to use your move a second time.',
    goal: '🍎',
    grid: ['S.#', '#..', '##G'],
    facing: 1,
    palette: ['forward', 'left', 'right', 'define', 'call'],
    start: [DEFINE, F, R, F, L, END, CALL],
    solution: [DEFINE, F, R, F, L, END, CALL, CALL],
  },
]

export const lessonKey = (id: string): string => `game:robot-lab:${id}`
/** The daily star for a program of the child's own that reaches the goal. */
export const FREE_KEY = lessonKey('free')

/* --- the child's own lab --------------------------------------------------- */

export const LAB_SIZE = 6
export const LAB_GOAL = '🚩'
/** Plenty for any idea, and still quick to scroll. */
export const LAB_LIMIT = 40
export const LAB_PALETTE: PaletteItem[] = [
  'forward', 'left', 'right', 'repeat', 'until',
  'if-wall', 'if-blue', 'if-orange', 'ifelse-wall', 'ifelse-blue', 'ifelse-orange',
  'set', 'go', 'change', 'define', 'call',
]

export type LabTool = 'robot' | 'goal' | 'wall' | 'blue' | 'orange' | 'erase'
const TOOL_TILE: Record<Exclude<LabTool, 'robot'>, string> = { goal: 'G', wall: '#', blue: 'b', orange: 'o', erase: '.' }

/**
 * Tap one square with a tool. The same tile twice clears it, there is only
 * ever one goal and one Rivet, and tapping Rivet with its own tool turns it.
 */
export const paint = (board: Board, x: number, y: number, tool: LabTool): Board => {
  const here = board.grid[y][x]
  if (here === 'S') return tool === 'robot' ? { ...board, facing: ((board.facing + 1) % 4) as Dir } : board
  const tile = tool === 'robot' ? 'S' : TOOL_TILE[tool]
  const only = tile === 'S' || tile === 'G'
  const grid = board.grid.map((row, j) =>
    [...row].map((c, i) => (i === x && j === y ? (c === tile ? '.' : tile) : only && c === tile ? '.' : c)).join('')
  )
  return { ...board, grid }
}

export interface LabBoard extends Board {
  id: string
  name: string
  icon: string
  /** Something to try on it. */
  tryThis: string
}

/** Boards to start from. The first is what a new lab opens with. */
export const LAB_BOARDS: LabBoard[] = [
  {
    id: 'field',
    name: 'Open field',
    icon: '🌾',
    tryThis: 'There is more than one way to the flag. How many can you find?',
    grid: ['S.....', '......', '......', '......', '......', '.....G'],
    facing: 1,
  },
  {
    id: 'stairs',
    name: 'Stairs',
    icon: '👣',
    tryThis: 'Can one Repeat block take Rivet all the way down?',
    grid: ['S.####', '#..###', '##..##', '###..#', '####..', '#####G'],
    facing: 1,
  },
  {
    id: 'winding',
    name: 'Winding path',
    icon: '🌀',
    tryThis: 'Try “Repeat until the goal” with “If wall ahead” inside it.',
    grid: ['S.....', '#####.', '....#.', '.##G#.', '.####.', '......'],
    facing: 1,
  },
  {
    id: 'colors',
    name: 'Color trail',
    icon: '🎨',
    tryThis: 'Blue means one turn and orange means the other. Can you work out which?',
    grid: ['####G#', '####.#', '####.#', '##o.b#', '##.###', 'S.b###'],
    facing: 1,
  },
]

export interface Lab {
  board: Board
  program: Command[]
}

export const newLab = (): Lab => ({ board: { grid: LAB_BOARDS[0].grid, facing: LAB_BOARDS[0].facing }, program: [] })

const RANGES: Partial<Record<Command['op'], [number, number]>> = { repeat: [2, 9], set: [1, 9], change: [-3, 3] }

const okCommand = (c: any): c is Command => {
  if (!c || typeof c !== 'object') return false
  const range = RANGES[c.op as Command['op']]
  if (range) return Number.isInteger(c.n) && c.n >= range[0] && c.n <= range[1] && (c.op !== 'change' || c.n !== 0)
  if (c.op === 'if') return ['wall', 'blue', 'orange'].includes(c.when)
  return ['forward', 'left', 'right', 'until', 'go', 'end', 'else', 'define', 'call'].includes(c.op)
}

/** Every group closed, nothing closed that wasn't open, and `else` only inside an `if`, once. */
const balanced = (program: Command[]): boolean => {
  // Open groups, and whether each is an `if` that can still take an `else`.
  const open: boolean[] = []
  for (const c of program) {
    if (opensGroup(c)) open.push(c.op === 'if')
    else if (c.op === 'end') {
      if (!open.length) return false
      open.pop()
    } else if (c.op === 'else') {
      if (!open[open.length - 1]) return false
      open[open.length - 1] = false
    }
  }
  return open.length === 0
}

/** Read a saved lab. Anything that doesn't make sense becomes a fresh one, never a broken screen. */
export const parseLab = (raw: string | null): Lab => {
  const fresh = newLab()
  if (!raw) return fresh
  try {
    const { board, program } = JSON.parse(raw)
    const grid: unknown = board?.grid
    const okGrid =
      Array.isArray(grid) &&
      grid.length === LAB_SIZE &&
      grid.every((r) => typeof r === 'string' && r.length === LAB_SIZE && /^[SG.#bo]+$/.test(r)) &&
      grid.join('').split('S').length === 2 &&
      grid.join('').split('G').length <= 2 &&
      [0, 1, 2, 3].includes(board.facing)
    const okProgram = Array.isArray(program) && program.every(okCommand) && balanced(program)
    return {
      board: okGrid ? { grid: grid as string[], facing: board.facing } : fresh.board,
      program: okProgram ? program : fresh.program,
    }
  } catch {
    return fresh
  }
}

export const ROBOT_LAB_KEY = 'robot_lab'
export const ROBOT_LAB_EVENT = 'robotLabUpdated'

export const loadLab = (): Lab => {
  try {
    return parseLab(localStorage.getItem(ROBOT_LAB_KEY))
  } catch {
    return newLab()
  }
}

export const saveLab = (lab: Lab): void => {
  try {
    localStorage.setItem(ROBOT_LAB_KEY, JSON.stringify(lab))
  } catch {
    // storage full or blocked — the lab just isn't kept
  }
  window.dispatchEvent(new Event(ROBOT_LAB_EVENT))
}
