import React from 'react'
import { useNavigate } from 'react-router-dom'
import { CHAPTERS, LEVELS, progressKey } from '../../services/subjects/robotPath'
import { LESSONS, lessonKey } from '../../services/subjects/robotLab'
import { HOME_LABS, labDone, loadNotebook } from '../../services/subjects/homeLabs'
import SubjectProgress from '../../services/subjects/SubjectProgress'
import BackLink from './BackLink'
import './Subjects.css'
import './RobotHomeLabs.css'

const TEST = 'think-like-a-robot'
/** The score on the Step 1 Test that shows the ideas have stuck. */
const PASS = 80

/** My lab notebook: everything done in robotics step 1, and what is left before the robot car. */
const RobotNotebookPage: React.FC = () => {
  const navigate = useNavigate()
  const book = loadNotebook()
  const lessons = LESSONS.filter((l) => SubjectProgress.getBest(lessonKey(l.id))).length
  const missions = LEVELS.filter((l) => SubjectProgress.getBest(progressKey(l.id))).length
  const gold = LEVELS.filter((l) => (SubjectProgress.getBest(progressKey(l.id))?.pct ?? 0) >= 100).length
  const labs = HOME_LABS.filter((l) => labDone(l, book)).length
  const test = SubjectProgress.getBest(`test:${TEST}:T`)

  const parts = [
    { name: '🧪 Lab lessons', have: lessons, of: LESSONS.length, to: '/subjects/robotics/lab' },
    { name: '🤖 Robot Path missions', have: missions, of: LEVELS.length, to: '/subjects/robotics/robot-path' },
    { name: '🏠 Home labs', have: labs, of: HOME_LABS.length, to: '/subjects/robotics/home-labs' },
  ]
  const passed = (test?.pct ?? 0) >= PASS
  const ready = parts.every((p) => p.have === p.of) && passed
  const total = parts.reduce((n, p) => n + p.of, 1)
  const have = parts.reduce((n, p) => n + p.have, passed ? 1 : 0)

  return (
    <div className="subjects-page">
      <BackLink to="/subjects/robotics" label="Robotics" />
      <header className="sj-hero sj-tone-secondary">
        <h1>📓 My lab notebook</h1>
        <p>Everything you have done in Step 1: Think like a robot.</p>
      </header>

      <section className={`rhl-card${ready ? ' rnb-ready' : ''}`}>
        <h2>{ready ? '🎉 Step 1 finished! You are ready for a robot car.' : `Step 1: ${have} of ${total} done`}</h2>
        <div className="rnb-bar" role="img" aria-label={`${have} of ${total} done`}>
          <span style={{ width: `${Math.round((100 * have) / total)}%` }} />
        </div>
        {parts.map((p) => (
          <div key={p.name} className="rnb-row">
            <span>
              <strong>{p.name}</strong> · {p.have} of {p.of} {p.have === p.of ? '✅' : ''}
            </span>
            <button type="button" className="sj-best" onClick={() => navigate(p.to)}>
              {p.have === p.of ? 'Open' : 'Keep going'} →
            </button>
          </div>
        ))}
        <div className="rnb-row">
          <span>
            <strong>📝 Step 1 Test</strong> · {test ? `best ${test.pct}%` : 'not tried yet'} {passed ? '✅' : `(aim for ${PASS}%)`}
          </span>
          <button type="button" className="sj-best" onClick={() => navigate(`/subjects/robotics/tests/${TEST}`)}>
            {passed ? 'Open' : 'Go'} →
          </button>
        </div>
      </section>

      <section className="rhl-card">
        <h2>🏅 Mission medals</h2>
        <p>
          {gold} gold out of {LEVELS.length}. Gold means your program was as short as our best.
        </p>
        {CHAPTERS.map((c) => (
          <div key={c.id} className="rnb-row">
            <span>
              <strong>
                {c.icon} {c.name}
              </strong>
            </span>
            <span aria-label={`${c.levels.filter((l) => SubjectProgress.getBest(progressKey(l.id))).length} of ${c.levels.length} done`}>
              {c.levels.map((l) => {
                const pct = SubjectProgress.getBest(progressKey(l.id))?.pct
                return pct === undefined ? '▫️' : pct >= 100 ? '🥇' : pct >= 80 ? '🥈' : '🥉'
              })}
            </span>
          </div>
        ))}
      </section>

      <section className="rhl-card">
        <h2>🔬 Labs a grown-up has seen</h2>
        {HOME_LABS.map((l) => (
          <div key={l.id} className="rnb-row">
            <span>
              <strong>
                {l.icon} {l.name}
              </strong>
            </span>
            <span>{labDone(l, book) ? `✅ ${book[l.id].seen}` : `${book[l.id]?.steps.length ?? 0} of ${l.steps.length} steps`}</span>
          </div>
        ))}
      </section>
    </div>
  )
}

export default RobotNotebookPage
