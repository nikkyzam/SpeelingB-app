import { useRef, useState } from 'react'
import { runProgram, type Board, type Command, type Frame, type Run } from '../../../services/subjects/robotPath'
import { useLater } from '../../games/shared/useLater'

/** Run turns into Stop under the child's finger, so a double tap would stop the robot at once. */
const STOP_AFTER_MS = 600

/** Long programs move a little faster, so watching never drags. */
const paceFor = (frames: number) => (frames > 100 ? 120 : frames > 24 ? 240 : 400)

/**
 * Plays a program on a board: all at once (`play`) or one block per press
 * (`step`). `onFinish` is told how it ended. Call `reset` on every edit.
 */
export const useRobotRun = (board: Board, program: Command[], onFinish: (run: Run) => void) => {
  const later = useLater()
  const [frame, setFrame] = useState<Frame | null>(null)
  const [running, setRunning] = useState(false)
  const [badRow, setBadRow] = useState<number | null>(null)
  /** A run being stepped through, and the frame that comes next. */
  const [stepping, setStepping] = useState<{ run: Run; next: number } | null>(null)
  // Each run has a number; Stop or an edit moves it on, and old timers do nothing.
  const runId = useRef(0)
  const startedAt = useRef(0)

  /** Back to the start square, ready to edit. */
  const reset = () => {
    runId.current += 1
    setRunning(false)
    setStepping(null)
    setFrame(null)
    setBadRow(null)
  }

  const finish = (run: Run) => {
    setRunning(false)
    setStepping(null)
    if (run.outcome !== 'goal') setBadRow(run.row ?? null)
    onFinish(run)
  }

  const play = () => {
    if (running) return
    reset()
    const id = runId.current
    const run = runProgram(board, program)
    setRunning(true)
    startedAt.current = Date.now()
    const pace = paceFor(run.frames.length)
    const show = (i: number) => {
      if (runId.current !== id) return
      if (i >= run.frames.length) return finish(run)
      setFrame(run.frames[i])
      later(() => show(i + 1), pace)
    }
    later(() => show(0), 150)
  }

  const step = () => {
    if (running) return
    if (!stepping) reset()
    const { run, next } = stepping ?? { run: runProgram(board, program), next: 0 }
    if (next < run.frames.length) setFrame(run.frames[next])
    if (next + 1 >= run.frames.length) finish(run)
    else setStepping({ run, next: next + 1 })
  }

  /** True when it did stop. */
  const stop = (): boolean => {
    if (Date.now() - startedAt.current < STOP_AFTER_MS) return false
    reset()
    return true
  }

  return {
    frame,
    running,
    stepping: stepping !== null,
    badRow,
    /** The row being done right now. */
    doingRow: running || stepping ? frame?.row ?? null : null,
    play,
    step,
    stop,
    reset,
  }
}

export default useRobotRun
