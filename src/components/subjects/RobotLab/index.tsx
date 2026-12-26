import React, { useEffect, useRef, useState } from 'react'
import { useAudio } from '../../../contexts/AudioContext'
import { startOf, type Board as BoardData, type Command, type Run } from '../../../services/subjects/robotPath'
import {
  LAB_BOARDS,
  LAB_GOAL,
  LAB_LIMIT,
  LAB_PALETTE,
  loadLab,
  paint,
  saveLab,
  type LabLesson,
  type LabTool,
} from '../../../services/subjects/robotLab'
import Burst from '../../games/shared/Burst'
import sfx from '../../games/shared/sfx'
import ReadAloud from '../../common/ReadAloud'
import Board from '../RobotPath/Board'
import ProgramEditor from '../RobotPath/ProgramEditor'
import { BLOCKS, paletteItem } from '../RobotPath/blocks'
import useRobotRun from '../RobotPath/useRobotRun'
import '../RobotPath/RobotPath.css'
import './RobotLab.css'

interface RobotLabProps {
  /** One lesson, or nothing for the child's own lab. */
  lesson?: LabLesson
  /** Rivet reached the goal with the child's own work. Returns the stars it earned. */
  onSolved: () => number
  onNext: () => void
  nextLabel: string
  onLeave: () => void
}

const TOOLS: { id: LabTool; icon: string; label: string }[] = [
  { id: 'wall', icon: '🧱', label: 'Wall' },
  { id: 'goal', icon: LAB_GOAL, label: 'Goal' },
  { id: 'robot', icon: '🤖', label: 'Rivet' },
  { id: 'blue', icon: '🟦', label: 'Blue' },
  { id: 'orange', icon: '🟧', label: 'Orange' },
  { id: 'erase', icon: '🧽', label: 'Rub out' },
]

/** Misses before a lesson offers to show the answer. */
const SHOW_AFTER = 3

/**
 * The Robot Lab bench. A lesson starts with a program that nearly works: run
 * it, see what it does, change one thing. The child's own lab has every block
 * and a board they build themselves, and it is saved as they go.
 *
 * Nothing here can be failed. Step does one block at a time, and a line under
 * the board says what that block does while it happens.
 */
const RobotLab: React.FC<RobotLabProps> = ({ lesson, onSolved, onNext, nextLabel, onLeave }) => {
  const { speak } = useAudio()
  const [saved] = useState(() => (lesson ? null : loadLab()))
  const [board, setBoard] = useState<BoardData>(() => lesson ?? saved!.board)
  const [program, setProgram] = useState<Command[]>(() => lesson?.start ?? saved!.program)
  const [caret, setCaret] = useState(program.length)
  const [message, setMessage] = useState('')
  const [tries, setTries] = useState(0)
  const [shown, setShown] = useState(false)
  const [won, setWon] = useState<{ stars: number; wins: number } | null>(null)
  const [building, setBuilding] = useState(false)
  const [tool, setTool] = useState<LabTool>('wall')
  /** What the last clear or ready-made board replaced. */
  const [undo, setUndo] = useState<{ board: BoardData; program: Command[] } | null>(null)
  const wins = useRef(0)
  const wonCard = useRef<HTMLDivElement>(null)

  useEffect(() => {
    document.body.classList.add('playing-game')
    return () => document.body.classList.remove('playing-game')
  }, [])

  useEffect(() => {
    if (won) wonCard.current?.scrollIntoView?.({ block: 'nearest' })
  }, [won])

  const goal = lesson?.goal ?? LAB_GOAL
  const hasGoal = board.grid.some((r) => r.includes('G'))
  const untouched = !!lesson && program === lesson.start

  const lineFor = (run: Run): string => {
    if (untouched) return lesson!.saw
    switch (run.outcome) {
      case 'bump':
        return 'Bump! Something is in the way. Look at the marked block.'
      case 'passed':
        return 'So close! Rivet went past the goal. The program has to finish on it.'
      case 'unset':
        return 'The steps box is empty. Use “Set steps” first.'
      case 'nodef':
        return 'Rivet doesn’t know “My block” yet. Add “Make my block” and put some steps inside it.'
      case 'endless':
        return hasGoal
          ? 'Rivet kept going and going, so we stopped it. Try changing the blocks inside the loop.'
          : 'There is no goal on your board, so “Repeat until the goal” can never finish.'
      default:
        if (!program.length) return 'Rivet is waiting. Tap a block to add your first step.'
        return hasGoal ? 'Rivet did every block, but it isn’t on the goal yet. What comes next?' : 'Rivet did your whole program!'
    }
  }

  const finish = (run: Run) => {
    setTries((t) => t + 1)
    if (run.outcome === 'goal') {
      wins.current += 1
      setWon({ stars: shown ? 0 : onSolved(), wins: wins.current })
      sfx.win()
      speak('You did it! Rivet made it.')
      return
    }
    const line = lineFor(run)
    setMessage(line)
    // Trying things out isn't getting them wrong: no wrong sound for a first look or a goal-free board.
    if (untouched || !hasGoal) sfx.pop()
    else sfx.wrong()
    speak(lesson && untouched ? `${line} ${lesson.task}` : line)
  }

  const { frame, running, stepping, badRow, doingRow, ...run } = useRobotRun(board, program, finish)
  const robot = frame ?? { ...startOf(board), turns: board.facing, steps: null }
  const now = doingRow === null ? null : BLOCKS[paletteItem(program[doingRow])]

  const forget = () => {
    setWon(null)
    setMessage('')
  }
  const rewind = () => {
    run.reset()
    forget()
  }
  const play = () => {
    if (running) return
    forget()
    run.play()
  }
  const step = () => {
    if (!stepping) forget()
    run.step()
  }

  const change = (next: { board?: BoardData; program?: Command[] }, nextCaret = caret) => {
    rewind()
    setUndo(null)
    const lab = { board: next.board ?? board, program: next.program ?? program }
    setBoard(lab.board)
    setProgram(lab.program)
    setCaret(nextCaret)
    if (!lesson) saveLab(lab)
  }
  /** A change big enough to want back. */
  const replace = (next: { board?: BoardData; program?: Command[] }, nextCaret?: number) => {
    const old = { board, program }
    change(next, nextCaret)
    setUndo(old)
  }

  const startAgain = () => {
    change({ program: lesson!.start }, lesson!.start.length)
    setShown(false)
  }
  const showMe = () => {
    change({ program: lesson!.solution }, lesson!.solution.length)
    setShown(true)
    setMessage('Here it is. Press Run and watch. Then press “Start again” and do it yourself!')
  }

  const ready = lesson ? undefined : LAB_BOARDS.find((b) => b.grid.join() === board.grid.join())
  const tapHere = TOOLS.find((t) => t.id === tool)!

  return (
    <div className="robot-path robot-lab">
      {lesson ? (
        <header className="rp-head">
          <h1>
            {lesson.icon} {lesson.name}
          </h1>
          <p>{lesson.idea}</p>
          <ReadAloud text={`${lesson.idea} ${tries ? lesson.task : 'Press Run and watch what Rivet does.'}`} label="Hear it" />
        </header>
      ) : (
        <header className="rp-head">
          <h1>🧪 My Robot Lab</h1>
          <p>Build a board, make a program, press Run. Try anything: you can’t break Rivet!</p>
          <ReadAloud text="Build a board, make a program, press Run. Try anything: you can’t break Rivet!" label="Hear it" />
        </header>
      )}

      {lesson && !won && (
        <p className="rl-task">
          {shown ? (
            <>▶ Press Run and watch how it works.</>
          ) : tries === 0 && untouched ? (
            <>
              <strong>1. Watch</strong> A program is ready. Press Run and see what Rivet does.
            </>
          ) : (
            <>
              <strong>2. Your turn</strong> {lesson.task}
            </>
          )}
        </p>
      )}

      <div className="rp-play">
        <section className="rp-stage" aria-label="Board">
          {building && (
            <div className="rl-build">
              <h2>Build your board</h2>
              <div className="rl-tools" role="group" aria-label="What to put down">
                {TOOLS.map((t) => (
                  <button key={t.id} type="button" className="rl-tool" aria-pressed={tool === t.id} onClick={() => setTool(t.id)}>
                    <span aria-hidden>{t.icon}</span> {t.label}
                  </button>
                ))}
              </div>
              <p className="rp-note">
                {tool === 'robot' ? 'Tap a square to move Rivet there. Tap Rivet to turn it.' : `Now tap a square: ${tapHere.icon} ${tapHere.label}. ${tool === 'erase' ? '' : 'Tap it again to take it away.'}`}
              </p>
            </div>
          )}

          <Board
            board={board}
            goal={goal}
            robot={robot}
            snap={!frame}
            won={!!won}
            onSquare={
              building
                ? (x, y) => {
                    sfx.tap()
                    change({ board: paint(board, x, y, tool) })
                  }
                : undefined
            }
          />

          {(lesson ? lesson.palette.includes('set') : program.some((c) => c.op === 'set' || c.op === 'go' || c.op === 'change')) && (
            <p className="rp-box">
              📦 steps = <strong>{robot.steps ?? 'empty'}</strong>
            </p>
          )}

          {building ? (
            <>
              <h3 className="rp-palette-head">Or start from one of these</h3>
              <div className="rl-tools">
                {LAB_BOARDS.map((b) => (
                  <button key={b.id} type="button" className="rl-tool" onClick={() => replace({ board: { grid: b.grid, facing: b.facing } })}>
                    <span aria-hidden>{b.icon}</span> {b.name}
                  </button>
                ))}
              </div>
              <div className="rp-run">
                <button type="button" className="rp-btn" onClick={() => setBuilding(false)}>
                  ✓ Board is ready
                </button>
              </div>
            </>
          ) : (
            <div className="rp-run">
              {running ? (
                <button type="button" className="rp-btn rp-stop" onClick={run.stop}>
                  ⏹ Stop
                </button>
              ) : (
                <>
                  <button type="button" className="rp-btn" onClick={play}>
                    ▶ Run
                  </button>
                  <button type="button" className="rp-btn rp-quiet" onClick={step}>
                    👣 One step
                  </button>
                  {frame && !won && (
                    <button type="button" className="rp-btn rp-quiet" onClick={rewind}>
                      Back to start
                    </button>
                  )}
                </>
              )}
            </div>
          )}

          {now && (
            <p className="rl-now">
              <strong>
                <span aria-hidden>{now.icon}</span> {now.label}
              </strong>{' '}
              {now.does}
            </p>
          )}

          <div className="rp-say" role="status" aria-live="polite">
            {message && <p>{message}</p>}
          </div>
          {!building && !running && !stepping && !message && !won && ready && <p className="rl-idea">💡 {ready.tryThis}</p>}

          {lesson && !won && !running && tries >= SHOW_AFTER && !shown && (
            <button type="button" className="rp-btn rp-quiet" onClick={showMe}>
              Show me
            </button>
          )}
          {!lesson && !building && !running && (
            <button type="button" className="rp-btn rp-quiet" onClick={() => { rewind(); setBuilding(true) }}>
              ✏️ Change the board
            </button>
          )}
          {undo && (
            <button type="button" className="rp-link rl-undo" onClick={() => change(undo, undo.program.length)}>
              ↩ Undo that
            </button>
          )}

          {won && (
            <div className="rp-won" ref={wonCard}>
              <Burst trigger={won.wins} />
              <h2>{shown ? 'That’s how it works!' : 'You did it! 🎉'}</h2>
              <p>
                {shown
                  ? 'Now press “Start again” and do it yourself.'
                  : lesson
                    ? lesson.idea
                    : 'Your own program, on your own board. What will you change next?'}
              </p>
              {won.stars > 0 && <p className="rp-stars">+{won.stars} ⭐</p>}
              <div className="rp-run">
                {shown ? (
                  <button type="button" className="rp-btn" onClick={startAgain}>
                    Start again
                  </button>
                ) : (
                  lesson && (
                    <button type="button" className="rp-btn" onClick={onNext}>
                      {nextLabel} →
                    </button>
                  )
                )}
                <button type="button" className="rp-btn rp-quiet" onClick={onLeave}>
                  All lessons
                </button>
              </div>
            </div>
          )}
        </section>

        <ProgramEditor
          program={program}
          caret={caret}
          palette={lesson?.palette ?? LAB_PALETTE}
          limit={LAB_LIMIT}
          roomy
          running={running}
          doingRow={doingRow}
          badRow={badRow}
          onEdit={(next, at) => change({ program: next }, at)}
          onCaret={setCaret}
        >
          {lesson && !untouched && !running && !(won && shown) && (
            <button type="button" className="rp-link" onClick={startAgain}>
              Start again
            </button>
          )}
          {!lesson && program.length > 0 && !running && (
            <button type="button" className="rp-link" onClick={() => replace({ program: [] }, 0)}>
              Clear my program
            </button>
          )}
        </ProgramEditor>
      </div>
    </div>
  )
}

export default RobotLab
