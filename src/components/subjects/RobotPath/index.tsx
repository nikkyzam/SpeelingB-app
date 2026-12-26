import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useAudio } from '../../../contexts/AudioContext'
import { countBlocks, scoreFor, startOf, type Command, type RobotLevel, type Run } from '../../../services/subjects/robotPath'
import Burst from '../../games/shared/Burst'
import sfx from '../../games/shared/sfx'
import ReadAloud from '../../common/ReadAloud'
import Board from './Board'
import ProgramEditor from './ProgramEditor'
import useRobotRun from './useRobotRun'
import './RobotPath.css'

/**
 * One Robot Path mission: a board, a program to build by tapping, and Run.
 * There is no clock and no losing. A program that goes wrong stops where it
 * went wrong with the block marked, the hint comes after two tries, and
 * after four the child can ask to be shown.
 */
interface RobotPathProps {
  level: RobotLevel
  /** Called each time a program works. Returns the stars it earned (0 if already paid today). */
  onSolved: (pct: number) => number
  onNext?: () => void
  onLevels: () => void
}

const failLine = (run: Run, program: Command[]): string => {
  switch (run.outcome) {
    case 'bump':
      return 'Bump! Something is in the way. Look at the marked block: what should Rivet do there instead?'
    case 'passed':
      return 'So close! Rivet went past the goal. The program has to finish on it.'
    case 'endless':
      return 'Rivet would go around like that forever! Something inside the loop needs to change.'
    case 'unset':
      return 'The steps box is empty. Set steps to a number first.'
    case 'nodef':
      return 'Rivet doesn’t know “My block” yet. Add “Make my block” and put some steps inside it.'
    default:
      return program.length ? 'Good start! Rivet stopped before the goal. What should come next?' : 'Rivet is waiting. Tap a block to add your first step.'
  }
}

const RobotPath: React.FC<RobotPathProps> = ({ level, onSolved, onNext, onLevels }) => {
  const { speak } = useAudio()
  const [program, setProgram] = useState<Command[]>(level.starter ?? [])
  const [caret, setCaret] = useState(program.length)
  /** What Clear took away, and whether it was the shown answer, so bringing it back doesn't hide that. */
  const [cleared, setCleared] = useState<{ program: Command[]; shown: boolean } | null>(null)
  const [message, setMessage] = useState('')
  const [tries, setTries] = useState(0)
  const [shown, setShown] = useState(false)
  const [won, setWon] = useState<{ blocks: number; stars: number; wins: number } | null>(null)
  const wins = useRef(0)
  const wonCard = useRef<HTMLDivElement>(null)

  // Hide the bottom menu during a mission, like the Game Zone does.
  useEffect(() => {
    document.body.classList.add('playing-game')
    return () => document.body.classList.remove('playing-game')
  }, [])

  // On a small screen the good news can land below the fold.
  useEffect(() => {
    if (won) wonCard.current?.scrollIntoView?.({ block: 'nearest' })
  }, [won])

  const start = useMemo(() => startOf(level), [level])
  const used = countBlocks(program)
  const target = countBlocks(level.solution)

  const finish = (result: Run) => {
    if (result.outcome === 'goal') {
      const stars = onSolved(scoreFor(level, program, shown))
      wins.current += 1
      setWon({ blocks: used, stars, wins: wins.current })
      sfx.win()
      speak('You did it! Rivet made it.')
      return
    }
    setTries((t) => t + 1)
    const line = failLine(result, program)
    setMessage(line)
    sfx.wrong()
    speak(line)
  }

  const { frame, running, badRow, doingRow, ...run } = useRobotRun(level, program, finish)
  const robot = frame ?? { ...start, turns: level.facing, steps: null }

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

  const edit = (next: Command[], nextCaret: number) => {
    rewind()
    setCleared(null)
    setProgram(next)
    setCaret(nextCaret)
  }

  const clear = () => {
    const old = { program, shown }
    edit([], 0)
    setShown(false)
    setCleared(old)
  }

  const bringBack = () => {
    if (!cleared) return
    edit(cleared.program, cleared.program.length)
    setShown(cleared.shown)
  }

  const showMe = () => {
    edit(level.solution, level.solution.length)
    setShown(true)
    setMessage('Here is one way. Press Run and watch each block. Then clear it and build it yourself!')
  }

  return (
    <div className="robot-path">
      <header className="rp-head">
        <h1>{level.name}</h1>
        <p>{level.story}</p>
        <ReadAloud text={level.story} label="Hear the mission" />
      </header>

      <div className="rp-play">
        <section className="rp-stage" aria-label="Board">
          <Board board={level} goal={level.goal} robot={robot} snap={!frame} won={!!won} />
          {level.palette.includes('set') && (
            <p className="rp-box">
              📦 steps = <strong>{robot.steps ?? 'empty'}</strong>
            </p>
          )}
          <div className="rp-run">
            {running ? (
              <button type="button" className="rp-btn rp-stop" onClick={run.stop}>
                ⏹ Stop
              </button>
            ) : (
              <button type="button" className="rp-btn" onClick={play}>
                ▶ Run
              </button>
            )}
            {!running && frame && !won && (
              <button type="button" className="rp-btn rp-quiet" onClick={rewind}>
                Back to start
              </button>
            )}
          </div>

          <div className="rp-say" role="status" aria-live="polite">
            {message && <p>{message}</p>}
            {!won && tries >= 2 && !shown && <p className="rp-hint">💡 {level.hint}</p>}
          </div>
          {!won && !running && tries >= 4 && !shown && (
            <button type="button" className="rp-btn rp-quiet" onClick={showMe}>
              Show me one way
            </button>
          )}

          {won && (
            <div className="rp-won" ref={wonCard}>
              <Burst trigger={won.wins} />
              <h2>You did it! 🎉</h2>
              <p>
                {shown
                  ? 'That’s how it works. Clear it and build it yourself for more medals.'
                  : won.blocks <= target
                    ? `Only ${won.blocks} ${won.blocks === 1 ? 'block' : 'blocks'}. That’s as short as our best!`
                    : `You used ${won.blocks} blocks. It can be done with ${target}. Want to try?`}
              </p>
              {won.stars > 0 && <p className="rp-stars">+{won.stars} ⭐</p>}
              <div className="rp-run">
                {onNext && (
                  <button type="button" className="rp-btn" onClick={onNext}>
                    Next mission →
                  </button>
                )}
                <button type="button" className={onNext ? 'rp-btn rp-quiet' : 'rp-btn'} onClick={onLevels}>
                  All missions
                </button>
              </div>
            </div>
          )}
        </section>

        <ProgramEditor
          program={program}
          caret={caret}
          palette={level.palette}
          limit={level.limit}
          running={running}
          doingRow={doingRow}
          badRow={badRow}
          onEdit={edit}
          onCaret={setCaret}
        >
          {program.length > 0 && !running && (
            <button type="button" className="rp-link" onClick={clear}>
              Clear my program
            </button>
          )}
          {level.starter && program !== level.starter && !running && (
            <button type="button" className="rp-link" onClick={() => { edit(level.starter!, level.starter!.length); setShown(false) }}>
              Start again
            </button>
          )}
          {cleared && program.length === 0 && (
            <button type="button" className="rp-link" onClick={bringBack}>
              Bring it back
            </button>
          )}
        </ProgramEditor>
      </div>
    </div>
  )
}

export default RobotPath
