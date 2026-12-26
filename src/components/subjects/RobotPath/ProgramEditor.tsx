import React from 'react'
import { useAudio } from '../../../contexts/AudioContext'
import { countBlocks, depths, elseOf, endOf, newBlock, nudge, opensGroup, removeBlock, type Command, type PaletteItem } from '../../../services/subjects/robotPath'
import sfx from '../../games/shared/sfx'
import { BLOCKS, paletteItem } from './blocks'

interface ProgramEditorProps {
  program: Command[]
  /** Where the next block goes: before this row. */
  caret: number
  palette: PaletteItem[]
  limit: number
  /** The limit is only there to stop runaway programs, so don't mention it until it is reached. */
  roomy?: boolean
  running: boolean
  doingRow: number | null
  badRow: number | null
  onEdit: (program: Command[], caret: number) => void
  onCaret: (caret: number) => void
  /** Extra buttons under the program. */
  children?: React.ReactNode
}

/** The blocks to tap, and the program they build. */
const ProgramEditor: React.FC<ProgramEditorProps> = ({ program, caret, palette, limit, roomy, running, doingRow, badRow, onEdit, onCaret, children }) => {
  const { speak } = useAudio()
  const used = countBlocks(program)
  const full = used >= limit
  const indent = depths(program)

  const add = (item: PaletteItem) => {
    if (running || full) return
    sfx.tap()
    // A new group leaves the arrow inside it, which is where the next block belongs.
    onEdit([...program.slice(0, caret), ...newBlock(item), ...program.slice(caret)], caret + 1)
  }

  const remove = (i: number) => {
    sfx.tap()
    const next = removeBlock(program, i)
    const rows = [i, opensGroup(program[i]) ? endOf(program, i) : -1, elseOf(program, i)]
    const gone = rows.filter((r) => r >= 0 && r < caret).length
    onEdit(next, caret - gone)
  }

  const caretMark = (
    <li className="rp-caret" aria-hidden key="caret">
      <span>➜ next block goes here</span>
    </li>
  )

  return (
    <section className="rp-code" aria-label="Your program">
      <div className="rp-code-head">
        <h2>Your program</h2>
        <span className={`rp-count${full ? ' rp-full' : ''}`}>
          {roomy && !full ? `${used} ${used === 1 ? 'block' : 'blocks'}` : `${used} of ${limit} blocks`}
        </span>
      </div>

      <h3 className="rp-palette-head">Tap a block to add it</h3>
      <div className="rp-palette">
        {palette.map((item) => (
          <button key={item} type="button" className={`rp-block rp-${BLOCKS[item].tone}`} disabled={running || full} onClick={() => add(item)}>
            <span aria-hidden>{BLOCKS[item].icon}</span> {BLOCKS[item].label}
          </button>
        ))}
      </div>
      {full && <p className="rp-note">That’s all the blocks that fit. Take one out with ✕ to change your plan.</p>}

      <details className="rp-help">
        <summary>❓ What do the blocks do?</summary>
        <ul>
          {palette.map((item) => (
            <li key={item}>
              <span>
                <strong>
                  <span aria-hidden>{BLOCKS[item].icon}</span> {BLOCKS[item].label}
                </strong>
                {BLOCKS[item].does}
              </span>
              <button type="button" aria-label={`Hear about ${BLOCKS[item].label}`} onClick={() => speak(`${BLOCKS[item].label}. ${BLOCKS[item].does}`)}>
                🔊
              </button>
            </li>
          ))}
        </ul>
      </details>
      <ol className="rp-rows">
        <li className="rp-row rp-row-start">
          <button type="button" className="rp-row-main" disabled={running} onClick={() => onCaret(0)}>
            ▶ When Run is pressed
          </button>
        </li>
        {!running && caret === 0 && caretMark}
        {program.map((c, i) => {
          const isElse = c.op === 'else'
          const closing = c.op === 'end' || isElse
          const item = closing ? null : BLOCKS[paletteItem(c)]
          const opener = closing ? program.findIndex((p, j) => opensGroup(p) && (isElse ? elseOf(program, j) : endOf(program, j)) === i) : -1
          const tone = item?.tone ?? BLOCKS[paletteItem(program[opener])].tone
          const name = item ? item.label : isElse ? 'Else (if not)' : `End of “${BLOCKS[paletteItem(program[opener])].label}”`
          const doing = doingRow === i
          return (
            <React.Fragment key={i}>
              <li
                className={`rp-row rp-${tone}${closing ? ' rp-end' : ''}${isElse ? ' rp-else' : ''}${doing ? ' rp-doing' : ''}${badRow === i ? ' rp-bad' : ''}`}
                style={{ marginLeft: `${indent[i] * 18}px` }}
              >
                <button
                  type="button"
                  className="rp-row-main"
                  disabled={running}
                  aria-label={`${name}. Add the next block after this`}
                  onClick={() => onCaret(i + 1)}
                >
                  {item && <span aria-hidden>{item.icon}</span>} {name}
                  {badRow === i && <span className="rp-look"> 👀 look here</span>}
                </button>
                {'n' in c && (
                  <span className="rp-number">
                    <button type="button" disabled={running} aria-label={`Less: ${name}`} onClick={() => onEdit(program.map((p, j) => (j === i ? nudge(p, -1) : p)), caret)}>
                      −
                    </button>
                    <strong>{c.op === 'change' && c.n > 0 ? `+${c.n}` : String(c.n).replace('-', '−')}</strong>
                    <button type="button" disabled={running} aria-label={`More: ${name}`} onClick={() => onEdit(program.map((p, j) => (j === i ? nudge(p, 1) : p)), caret)}>
                      +
                    </button>
                  </span>
                )}
                {!closing && (
                  <button type="button" className="rp-x" disabled={running} aria-label={`Remove ${name}`} onClick={() => remove(i)}>
                    ✕
                  </button>
                )}
              </li>
              {!running && caret === i + 1 && caretMark}
            </React.Fragment>
          )
        })}
      </ol>

      <p className="rp-note">New blocks go at the ➜ arrow. Tap any row to move the arrow below it.</p>
      {children}
    </section>
  )
}

export default ProgramEditor
