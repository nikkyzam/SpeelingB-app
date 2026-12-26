import React from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { gradeLabel, subjectById, testsFor, QUEST_GRADES } from '../../services/subjects/catalogue'
import { LEVELS, progressKey } from '../../services/subjects/robotPath'
import { LESSONS, lessonKey } from '../../services/subjects/robotLab'
import { HOME_LABS, labDone, loadNotebook } from '../../services/subjects/homeLabs'
import SubjectProgress from '../../services/subjects/SubjectProgress'
import BackLink from './BackLink'
import './Subjects.css'
import { usePreferences } from '../../hooks/usePreferences'

const MATH_EXTRAS = [
  { path: '/subjects/math/arcade', icon: '🕹️', name: 'Math Arcade', blurb: 'Quick number games' },
  { path: '/subjects/math/puzzles', icon: '🧩', name: 'Puzzle Box', blurb: 'Brain-stretchers with hints' },
  { path: '/subjects/math/proofs', icon: '🔍', name: 'Proof Trainer', blurb: 'Show why it works, step by step' },
]

/** One subject: its practice tests by grade, and for math, Math Quest and friends. */
const SubjectPage: React.FC = () => {
  const { subjectId = '' } = useParams()
  const navigate = useNavigate()
  const [preferences] = usePreferences()
  const subject = subjectById(subjectId)
  if (!subject) return <Navigate to="/" replace />

  const tests = testsFor(subject.id).filter(t => preferences.stage !== 'early' || t.grade === 'k' || Number(t.grade) <= 2)
  const grades = [...new Set(tests.map((t) => t.grade))].sort((a, b) => b.localeCompare(a))

  return (
    <div className="subjects-page">
      <BackLink to="/" label="All subjects" />
      <header className={`sj-hero sj-tone-${subject.tone}`}>
        <h1>
          {subject.icon} {subject.name}
        </h1>
        <p>{subject.blurb}</p>
      </header>

      {subject.id === 'math' && (
        <section className="sj-section">
          <h2>🗺️ Math Quest</h2>
          <p className="sj-lede">Pick your grade, then a topic. Every topic has Practice, Challenge and Boss rounds.</p>
          <div className="sj-chips">
            {QUEST_GRADES.filter(g => preferences.stage !== 'early' || g.grade === 'k' || g.grade === '1').map((g) => (
              <button key={g.grade} type="button" className="sj-chip" onClick={() => navigate(`/subjects/math/quest/${g.grade}`)}>
                {g.grade === 'k' ? 'K' : g.grade}
                <span className="sj-chip-sub">{g.label}</span>
              </button>
            ))}
          </div>
          <div className="sj-grid sj-grid-small">
            {MATH_EXTRAS.filter(x => preferences.stage !== 'early' || x.path.endsWith('/arcade')).map((x) => (
              <button key={x.path} type="button" className="sj-card sj-tone-accent" onClick={() => navigate(x.path)}>
                <span className="sj-icon" aria-hidden>{x.icon}</span>
                <span className="sj-name">{x.name}</span>
                <span className="sj-blurb">{x.blurb}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {subject.id === 'robotics' && (
        <section className="sj-section">
          <h2>🕹️ Program a robot</h2>
          <div className="sj-list">
            <button type="button" className="sj-row sj-row-star" onClick={() => navigate('/subjects/robotics/lab')}>
              <span className="sj-row-main">
                <span className="sj-name">🧪 Robot Lab</span>
                <span className="sj-blurb">Start here: learn each block, then build your own board and try anything</span>
              </span>
              <span className="sj-best">
                {LESSONS.filter((l) => SubjectProgress.getBest(lessonKey(l.id))).length} of {LESSONS.length}
              </span>
            </button>
            <button type="button" className="sj-row sj-row-star" onClick={() => navigate('/subjects/robotics/robot-path')}>
              <span className="sj-row-main">
                <span className="sj-name">🤖 Robot Path</span>
                <span className="sj-blurb">Build a program from blocks to help Rivet reach the goal · {LEVELS.length} missions</span>
              </span>
              <span className="sj-best">
                {LEVELS.filter((l) => SubjectProgress.getBest(progressKey(l.id))).length} of {LEVELS.length}
              </span>
            </button>
            <button type="button" className="sj-row sj-row-star" onClick={() => navigate('/subjects/robotics/home-labs')}>
              <span className="sj-row-main">
                <span className="sj-name">🏠 Home labs</span>
                <span className="sj-blurb">Real projects to build in Scratch and on a micro:bit, one step at a time</span>
              </span>
              <span className="sj-best">
                {HOME_LABS.filter((l) => labDone(l, loadNotebook())).length} of {HOME_LABS.length}
              </span>
            </button>
            <button type="button" className="sj-row" onClick={() => navigate('/subjects/robotics/notebook')}>
              <span className="sj-row-main">
                <span className="sj-name">📓 My lab notebook</span>
                <span className="sj-blurb">See everything you have done, and what is left before the robot car</span>
              </span>
              <span className="sj-best">Open</span>
            </button>
          </div>
        </section>
      )}

      {grades.map((grade) => (
        <section key={grade} className="sj-section">
          <h2>📝 {gradeLabel(grade)} practice tests</h2>
          <div className="sj-list">
            {tests
              .filter((t) => t.grade === grade)
              .map((t) => {
                const bests = Object.values(SubjectProgress.bestsFor(`test:${t.id}:`))
                const top = bests.reduce((m, b) => Math.max(m, b.pct), -1)
                return (
                  <button
                    key={t.id}
                    type="button"
                    className="sj-row"
                    onClick={() => navigate(`/subjects/${subject.id}/tests/${t.id}`)}
                  >
                    <span className="sj-row-main">
                      <span className="sj-name">{t.name}</span>
                      <span className="sj-blurb">{t.desc}</span>
                    </span>
                    <span className="sj-best">{top >= 0 ? `Best ${top}%` : 'New'}</span>
                  </button>
                )
              })}
          </div>
        </section>
      ))}
    </div>
  )
}

export default SubjectPage
