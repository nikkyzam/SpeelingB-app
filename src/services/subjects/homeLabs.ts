/**
 * Robotics home labs: real things to build away from this app, in Scratch
 * (free, in a web browser) and then on a micro:bit. Each lab is a list of
 * steps to tick off, what should happen, and what to try next.
 *
 * The micro:bit labs can be done first on MakeCode's on-screen micro:bit, so a
 * child can start before the family owns one.
 */
export interface HomeLab {
  id: string
  name: string
  icon: string
  /** What it is built with. */
  tool: 'Scratch' | 'micro:bit' | 'Your choice'
  /** What must be on the table. */
  needs: string
  /** Rough time, for planning an afternoon. */
  minutes: number
  /** The idea from the lessons that this lab uses. */
  idea: string
  /** Where to build it. */
  link?: { label: string; url: string }
  steps: string[]
  /** How the child knows it worked. */
  expect: string
  think: string[]
  next: string[]
}

const SCRATCH = { label: 'Open Scratch', url: 'https://scratch.mit.edu/projects/editor/' }
const MAKECODE = { label: 'Open MakeCode', url: 'https://makecode.microbit.org/' }
const BROWSER = 'A computer or tablet with a web browser'
const MICROBIT = `${BROWSER}. A micro:bit, its USB cable and battery pack for the last steps`

export const HOME_LABS: HomeLab[] = [
  {
    id: 'drive-a-square',
    name: 'Drive a square',
    icon: '⬜',
    tool: 'Scratch',
    needs: BROWSER,
    minutes: 20,
    idea: 'Steps in order, then a loop',
    link: SCRATCH,
    steps: [
      'Open Scratch and start a new project. You will see a cat. Today the cat is your robot.',
      'From Events (yellow), drag “when green flag clicked” into the middle.',
      'From Motion (blue), add “move 10 steps” under it. Change the 10 to 100.',
      'Add “turn ↻ 15 degrees”. Change the 15 to 90.',
      'From Control (orange), add “wait 1 seconds”, so you can watch each move.',
      'Add move, turn and wait three more times. Click the green flag. The cat should walk a square.',
      'Now make it shorter. Keep one move, one turn and one wait, and put them inside a “repeat 4” block from Control.',
      'Click the green flag again. It is the same square, with far fewer blocks!',
    ],
    expect: 'The cat walks along four sides and ends where it began, facing the same way.',
    think: ['Why 90 degrees? What do four turns of 90 add up to?', 'What happens if you change “repeat 4” to “repeat 3”?'],
    next: ['Draw the square: add the Pen blocks (the button at the bottom left), and put “pen down” first.', 'Make a triangle with “repeat 3” and a turn of 120.'],
  },
  {
    id: 'maze',
    name: 'Make a maze',
    icon: '🌀',
    tool: 'Scratch',
    needs: BROWSER,
    minutes: 40,
    idea: 'If / then, with a sensor',
    link: SCRATCH,
    steps: [
      'Start a new project. Click the backdrop at the bottom right and paint thick walls in one color, such as blue, with a path between them.',
      'Make the cat small: set its Size to 30. Drag it to the start of your path.',
      'Add “when green flag clicked”, then “go to x: y:” from Motion, so the cat always starts in the same place.',
      'Under that, add a “forever” loop from Control.',
      'Inside the loop, add an “if then” block. In its gap, put “key right arrow pressed?” from Sensing. Inside it, put “change x by 5”.',
      'Do the same for the left arrow (change x by −5), the up arrow (change y by 5) and the down arrow (change y by −5).',
      'Still inside “forever”, add one more “if then” with “touching color ?” from Sensing. Click the color, then the dropper, and pick your wall color.',
      'Inside that “if”, put another “go to x: y:” with the same numbers as the start. Now touching a wall sends the cat back.',
      'Click the green flag and steer through your maze with the arrow keys.',
    ],
    expect: 'The arrow keys move the cat. Touching a wall sends it back to the start.',
    think: ['Which block is the sensor here?', 'Why must the “if” blocks be inside the “forever” loop?'],
    next: ['Add a goal sprite, and say “You made it!” when the cat touches it.', 'Ask someone else to try your maze. Was it too easy or too hard?'],
  },
  {
    id: 'keep-score',
    name: 'Keep score',
    icon: '🔢',
    tool: 'Scratch',
    needs: BROWSER,
    minutes: 30,
    idea: 'Variables',
    link: SCRATCH,
    steps: [
      'Open your maze, or start a new project where the cat moves with the arrow keys.',
      'Go to Variables (dark orange) and click “Make a Variable”. Call it score.',
      'Under “when green flag clicked”, add “set score to 0”.',
      'Add a new sprite to collect, such as an apple, with the “Choose a Sprite” button.',
      'Click the apple. Give it “when green flag clicked” with a “forever” loop under it.',
      'Inside the loop, add “if then” with “touching Sprite1?” from Sensing. Inside that, put “change score by 1” and “go to random position”.',
      'Click the green flag and collect apples. Watch the score at the top left.',
      'Make a bug on purpose: swap “change score by 1” for “set score to 1”. See what happens, then put it back.',
    ],
    expect: 'The score starts at 0 and goes up by 1 for every apple.',
    think: ['Why do we set the score to 0 at the start?', 'What is the difference between “set” and “change”?'],
    next: ['Take a point away when the cat touches a wall.', 'Add a second variable called time that counts down from 30.'],
  },
  {
    id: 'name-badge',
    name: 'Name badge',
    icon: '📛',
    tool: 'micro:bit',
    needs: MICROBIT,
    minutes: 20,
    idea: 'A loop that runs forever, and a button',
    link: MAKECODE,
    steps: [
      'Open MakeCode and choose New Project. On the left is a pretend micro:bit. It runs your code, so you can do most of this lab before you own one.',
      'From Basic, drag “show string” into the “forever” block. Type your name in it.',
      'Watch the pretend micro:bit. Your name scrolls across its lights.',
      'Add “show icon” under your name and choose a heart.',
      'From Input, drag out “on button A pressed”. Put a “show string” inside it with a short message, like “Hi!”.',
      'Click button A on the pretend micro:bit and see your message.',
      'With a real micro:bit: plug it in with the USB cable, press Download, and follow the steps on the screen.',
      'Unplug it, clip on the battery pack, and wear your badge!',
    ],
    expect: 'Your name scrolls past again and again. Pressing A shows your message.',
    think: ['Which of the four ideas is “forever”?', 'Is a button a sensor or an action? What about the lights?'],
    next: ['Make button B show something different.', 'Use “show number” to show your age.'],
  },
  {
    id: 'step-counter',
    name: 'Step counter',
    icon: '👟',
    tool: 'micro:bit',
    needs: `${MICROBIT}, and a sock or hair band to hold it on your ankle`,
    minutes: 30,
    idea: 'A variable that counts',
    link: MAKECODE,
    steps: [
      'Start a new project in MakeCode. In Variables, make a variable called steps.',
      'Put “set steps to 0” inside “on start”.',
      'From Input, drag out “on shake”. Inside it, put “change steps by 1”.',
      'Inside “forever”, put “show number” from Basic, and drop your steps variable into it.',
      'Click SHAKE on the pretend micro:bit. The number should go up by 1 each time.',
      'Add “on button A pressed” with “set steps to 0” inside, so you can start again.',
      'With a real micro:bit: download your program and clip on the battery pack.',
      'Strap it to your ankle and walk 20 steps, counting out loud. Does it say 20?',
    ],
    expect: 'Each shake, or each step, adds 1 to the number on the lights.',
    think: ['If it shows more or fewer steps than you took, why might that be?', 'What would happen if you used “set steps to 1” in place of “change steps by 1”?'],
    next: ['Show a smiley face when you reach 100 steps.', 'Count jumps, or laps around the yard.'],
  },
  {
    id: 'lunch-box-alarm',
    name: 'Lunch-box alarm',
    icon: '🚨',
    tool: 'micro:bit',
    needs: `${MICROBIT}, and a lunch box`,
    minutes: 40,
    idea: 'If / then with a sensor and a variable',
    link: MAKECODE,
    steps: [
      'Start a new project. Make a variable called armed. In “on start”, set armed to 0 and show a calm icon.',
      'Add “on button A pressed”: set armed to 1, and show a different icon so you know the alarm is on.',
      'Add “on button B pressed”: set armed to 0, and show the calm icon again.',
      'Add “on shake”. Inside it, put an “if then” from Logic. In its gap, build “armed = 1” with a comparison block.',
      'Inside the “if”, show an angry face and play a sound from Music.',
      'Test it on the pretend micro:bit: press A, then SHAKE. You should get the alarm.',
      'Now press B, then SHAKE. It should stay quiet.',
      'With a real micro:bit: download it, clip on the battery pack, press A, and hide it in your lunch box. (A newer micro:bit has a speaker built in.)',
    ],
    expect: 'When the alarm is on, moving the box sets it off. When it is off, nothing happens.',
    think: ['Which part senses, which part thinks, and which part acts?', 'Why does this need the variable called armed?'],
    next: ['Make the alarm sound three times with a repeat block.', 'Use the light sensor: sound the alarm when the box is opened and it gets bright.'],
  },
  {
    id: 'my-invention',
    name: 'My own invention',
    icon: '💡',
    tool: 'Your choice',
    needs: 'Scratch or a micro:bit, and an idea',
    minutes: 90,
    idea: 'Everything from step 1: the final project',
    steps: [
      'Choose something useful or fun to make for someone at home. Ideas: dice for a board game, a reaction game, a night light, a plant-watering reminder, a counter for feeding a pet.',
      'Write your plan in three lines: what it senses, what it decides, and what it does.',
      'Build the smallest piece first, and test it.',
      'Add one piece at a time. Test after each one.',
      'Use at least one loop, one if / then and one variable.',
      'Find and fix at least one bug. Write down what it was and how you found it.',
      'Show it to a grown-up and explain what every block does.',
    ],
    expect: 'It works, and you can explain every block in it.',
    think: ['What was the hardest bug, and how did you find it?', 'What would you add if you had a motor and wheels?'],
    next: ['Teach someone else to build it.', 'You are ready for step 2: a robot car!'],
  },
]

export const homeLabKey = (id: string): string => `game:robot-homelab:${id}`

/* --- the lab notebook: which steps are ticked, and which labs a grown-up has seen --- */

export const ROBOT_NOTEBOOK_KEY = 'robot_notebook'
export const ROBOT_NOTEBOOK_EVENT = 'robotNotebookUpdated'

export interface LabRecord {
  /** Step numbers that are ticked. */
  steps: number[]
  /** The local day a grown-up saw it work. */
  seen?: string
}
export type Notebook = Record<string, LabRecord>

export const parseNotebook = (raw: string | null): Notebook => {
  try {
    const data = raw ? JSON.parse(raw) : {}
    const out: Notebook = {}
    for (const lab of HOME_LABS) {
      const r = data?.[lab.id]
      if (!r || !Array.isArray(r.steps)) continue
      const steps = [...new Set(r.steps as unknown[])].filter((n): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) < lab.steps.length)
      out[lab.id] = { steps: steps.sort((a, b) => a - b), ...(typeof r.seen === 'string' ? { seen: r.seen } : {}) }
    }
    return out
  } catch {
    return {}
  }
}

export const loadNotebook = (): Notebook => {
  try {
    return parseNotebook(localStorage.getItem(ROBOT_NOTEBOOK_KEY))
  } catch {
    return {}
  }
}

const save = (book: Notebook): Notebook => {
  try {
    localStorage.setItem(ROBOT_NOTEBOOK_KEY, JSON.stringify(book))
  } catch {
    // storage full or blocked — the ticks just aren't kept
  }
  window.dispatchEvent(new Event(ROBOT_NOTEBOOK_EVENT))
  return book
}

const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Tick or untick one step. */
export const toggleStep = (labId: string, step: number): Notebook => {
  const book = loadNotebook()
  const rec = book[labId] ?? { steps: [] }
  const steps = rec.steps.includes(step) ? rec.steps.filter((s) => s !== step) : [...rec.steps, step].sort((a, b) => a - b)
  return save({ ...book, [labId]: { ...rec, steps } })
}

/** A grown-up saw it work (or takes that back). */
export const setSeen = (labId: string, seen: boolean): Notebook => {
  const book = loadNotebook()
  const { seen: _old, ...rec } = book[labId] ?? { steps: [] }
  return save({ ...book, [labId]: seen ? { ...rec, seen: today() } : rec })
}

export const labDone = (lab: HomeLab, book: Notebook): boolean => !!book[lab.id]?.seen && book[lab.id].steps.length === lab.steps.length
