import React from 'react'
import type { Board as BoardData, Frame } from '../../../services/subjects/robotPath'

const TILE_NAMES: Record<string, string> = { '#': 'wall', b: 'blue square', o: 'orange square', G: 'goal' }
const TILE_CLASS: Record<string, string> = { '#': ' rp-wall', b: ' rp-blue', o: ' rp-orange', S: ' rp-start' }
const FACING = ['up', 'right', 'down', 'left']

/** Seen from above, facing up at 0 turns. The lights are at the front. */
const Rivet: React.FC = () => (
  <svg viewBox="0 0 64 64" aria-hidden="true">
    <rect x="5" y="16" width="10" height="34" rx="5" fill="#37474f" />
    <rect x="49" y="16" width="10" height="34" rx="5" fill="#37474f" />
    <rect x="12" y="10" width="40" height="46" rx="14" fill="#29b6f6" stroke="#01579b" strokeWidth="3" />
    <circle cx="22" cy="17" r="5" fill="#fff59d" stroke="#01579b" strokeWidth="2" />
    <circle cx="42" cy="17" r="5" fill="#fff59d" stroke="#01579b" strokeWidth="2" />
    <path d="M32 25 L43 40 H36 V49 H28 V40 H21 Z" fill="#fff" stroke="#01579b" strokeWidth="2" strokeLinejoin="round" />
  </svg>
)

interface BoardProps {
  board: BoardData
  /** What stands on the goal square. */
  goal: string
  robot: Pick<Frame, 'x' | 'y' | 'turns'>
  /** Back at the start: jump there, don't drive. */
  snap: boolean
  won: boolean
  /** Makes every square a button, for a child building their own board. */
  onSquare?: (x: number, y: number) => void
}

/** The squares, the goal and Rivet, seen from above. */
const Board: React.FC<BoardProps> = ({ board, goal, robot, snap, won, onSquare }) => {
  const cols = board.grid[0].length
  const rows = board.grid.length
  // A tall board gets smaller squares, so Run stays in sight on a phone.
  const facing = FACING[((robot.turns % 4) + 4) % 4]
  return (
    <div
      className={`rp-board${onSquare ? ' rp-editing' : ''}`}
      role={onSquare ? 'group' : 'img'}
      aria-label={`A board ${cols} squares wide and ${rows} tall. Rivet is at column ${robot.x + 1}, row ${robot.y + 1}, facing ${facing}.`}
      data-x={robot.x}
      data-y={robot.y}
      style={{ gridTemplateColumns: `repeat(${cols}, 1fr)`, maxWidth: `${cols * Math.min(72, Math.floor(480 / rows))}px` }}
    >
      {board.grid.flatMap((line, y) =>
        [...line].map((cell, x) => {
          const className = `rp-cell${TILE_CLASS[cell] ?? ''}`
          const inside = cell === 'G' && <span className={won ? 'rp-goal rp-goal-won' : 'rp-goal'}>{goal}</span>
          if (!onSquare) {
            return (
              <span key={`${x},${y}`} className={className} title={TILE_NAMES[cell]}>
                {inside}
              </span>
            )
          }
          const name = cell === 'S' ? `Rivet, facing ${facing}` : TILE_NAMES[cell] ?? 'empty'
          return (
            <button key={`${x},${y}`} type="button" className={className} aria-label={`Column ${x + 1}, row ${y + 1}: ${name}`} onClick={() => onSquare(x, y)}>
              {inside}
            </button>
          )
        })
      )}
      <span
        className={`rp-robot${snap ? ' rp-snap' : ''}`}
        style={{
          width: `${100 / cols}%`,
          height: `${100 / rows}%`,
          transform: `translate(${robot.x * 100}%, ${robot.y * 100}%)`,
        }}
      >
        <span className="rp-robot-turn" style={{ transform: `rotate(${robot.turns * 90}deg)` }}>
          <Rivet />
        </span>
      </span>
    </div>
  )
}

export default Board
