import React, { useEffect, useState } from 'react'
import { useAudio } from '../../contexts/AudioContext'
import { HOME_LABS, homeLabKey, labDone, loadNotebook, setSeen, toggleStep } from '../../services/subjects/homeLabs'
import SubjectProgress from '../../services/subjects/SubjectProgress'
import { useRewardStore } from '../../stores/rewards/useRewardStore'
import sfx from '../../components/games/shared/sfx'
import BackLink from './BackLink'
import './Subjects.css'
import './RobotHomeLabs.css'

/** A finished lab is real work away from the screen, so it pays more than a mission. Once, ever. */
const LAB_STARS = 5

/** Home labs: real things to build in Scratch and on a micro:bit, one step at a time. */
const RobotHomeLabsPage: React.FC = () => {
  const { addStars } = useRewardStore()
  const { speak, stopSpeaking } = useAudio()
  const [active, setActive] = useState<string | null>(null)
  const [book, setBook] = useState(loadNotebook)
  const [earned, setEarned] = useState(0)
  const lab = HOME_LABS.find((l) => l.id === active)

  useEffect(() => {
    window.scrollTo?.({ top: 0 })
    setEarned(0)
    return () => stopSpeaking()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active])

  if (lab) {
    const rec = book[lab.id] ?? { steps: [] }
    const allTicked = rec.steps.length === lab.steps.length
    const tick = (i: number) => {
      sfx.tap()
      setBook(toggleStep(lab.id, i))
    }
    const sign = () => {
      const next = setSeen(lab.id, !rec.seen)
      setBook(next)
      // Paid the first time only, so signing off and on again isn't a star farm.
      if (labDone(lab, next) && !SubjectProgress.getBest(homeLabKey(lab.id))) {
        SubjectProgress.recordResult(homeLabKey(lab.id), 100, 100)
        addStars(LAB_STARS)
        setEarned(LAB_STARS)
        sfx.win()
        speak('Lab finished! Well done.')
      }
    }
    return (
      <div className="subjects-page robot-home-lab">
        <button type="button" className="sj-back" onClick={() => setActive(null)}>
          ← Home labs
        </button>
        <header className="sj-hero sj-tone-secondary">
          <h1>
            {lab.icon} {lab.name}
          </h1>
          <p>{lab.idea}</p>
        </header>

        <section className="rhl-card">
          <dl className="rhl-facts">
            <div>
              <dt>Built with</dt>
              <dd>{lab.tool}</dd>
            </div>
            <div>
              <dt>Time</dt>
              <dd>About {lab.minutes} minutes</dd>
            </div>
            <div>
              <dt>You need</dt>
              <dd>{lab.needs}</dd>
            </div>
          </dl>
          {lab.link && (
            <a className="rhl-open" href={lab.link.url} target="_blank" rel="noopener noreferrer">
              {lab.link.label} ↗
            </a>
          )}
          <p className="rhl-note">That opens another website. Ask a grown-up first.</p>
        </section>

        <section className="rhl-card">
          <h2>
            Steps <span className="rhl-count">{rec.steps.length} of {lab.steps.length}</span>
          </h2>
          <ol className="rhl-steps">
            {lab.steps.map((text, i) => {
              const done = rec.steps.includes(i)
              return (
                <li key={i} className={done ? 'rhl-step rhl-done' : 'rhl-step'}>
                  <button type="button" className="rhl-tick" role="checkbox" aria-checked={done} aria-label={`Step ${i + 1}`} onClick={() => tick(i)}>
                    {done ? '✓' : i + 1}
                  </button>
                  <span className="rhl-text">{text}</span>
                  <button type="button" className="rhl-say" aria-label={`Read step ${i + 1} aloud`} onClick={() => speak(text)}>
                    🔊
                  </button>
                </li>
              )
            })}
          </ol>
        </section>

        <section className="rhl-card">
          <h2>✅ What should happen</h2>
          <p>{lab.expect}</p>
          <h2>🤔 Think about it</h2>
          <ul>
            {lab.think.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
          <h2>🚀 Try next</h2>
          <ul>
            {lab.next.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </section>

        <section className="rhl-card rhl-sign">
          <h2>👀 Show a grown-up</h2>
          <p>{allTicked ? 'Show it working and explain how it works. Then a grown-up taps the button.' : 'Tick every step first. Then show a grown-up.'}</p>
          <button type="button" className="rhl-seen" aria-pressed={!!rec.seen} disabled={!allTicked && !rec.seen} onClick={sign}>
            {rec.seen ? '✓ A grown-up saw it work' : 'A grown-up saw it work'}
          </button>
          {earned > 0 && (
            <p className="rhl-stars" role="status">
              Lab finished! +{earned} ⭐
            </p>
          )}
        </section>
      </div>
    )
  }

  const count = HOME_LABS.filter((l) => labDone(l, book)).length
  return (
    <div className="subjects-page">
      <BackLink to="/subjects/robotics" label="Robotics" />
      <header className="sj-hero sj-tone-secondary">
        <h1>🏠 Home labs</h1>
        <p>Real things to build with your own hands. The first three need only a web browser.</p>
      </header>
      <section className="sj-section">
        <h2>🔬 {count} of {HOME_LABS.length} labs finished</h2>
        <p className="sj-lede">Do them in order. Tick each step as you go, then show a grown-up.</p>
        <div className="sj-list">
          {HOME_LABS.map((l, i) => {
            const rec = book[l.id]
            const done = labDone(l, book)
            return (
              <button key={l.id} type="button" className="sj-row" onClick={() => setActive(l.id)}>
                <span className="sj-row-main">
                  <span className="sj-name">
                    {l.icon} Lab {i + 1}: {l.name}
                  </span>
                  <span className="sj-blurb">
                    {l.tool} · about {l.minutes} minutes · {l.idea}
                  </span>
                </span>
                <span className="sj-best">{done ? '✅ Done' : rec?.steps.length ? `${rec.steps.length} of ${l.steps.length}` : 'New'}</span>
              </button>
            )
          })}
        </div>
      </section>
    </div>
  )
}

export default RobotHomeLabsPage
