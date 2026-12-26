import React, { useEffect, useState } from 'react'
import RobotLab from '../../components/subjects/RobotLab'
import { FREE_KEY, LESSONS, lessonKey } from '../../services/subjects/robotLab'
import SubjectProgress from '../../services/subjects/SubjectProgress'
import { useRewardStore } from '../../stores/rewards/useRewardStore'
import { useAudio } from '../../contexts/AudioContext'
import BackLink from './BackLink'
import './Subjects.css'

const FREE = 'free'

/** Robot Lab: nine short lessons, one block each, and the child's own lab. Everything is open from the start. */
const RobotLabPage: React.FC = () => {
  const { addStars } = useRewardStore()
  const { stopSpeaking } = useAudio()
  const [active, setActive] = useState<string | null>(null)
  const index = LESSONS.findIndex((l) => l.id === active)
  const lesson = LESSONS[index]

  useEffect(() => {
    window.scrollTo?.({ top: 0 })
    return () => stopSpeaking()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active])

  if (active) {
    const next = LESSONS[index + 1]
    return (
      <div className="subjects-page">
        <button type="button" className="sj-back" onClick={() => setActive(null)}>
          ← Robot Lab
        </button>
        <RobotLab
          key={active}
          lesson={lesson}
          onSolved={() => {
            // Small steps, so one star each a day.
            const paid = SubjectProgress.recordResult(lesson ? lessonKey(lesson.id) : FREE_KEY, 100, 100).stars > 0
            if (paid) addStars(1)
            return paid ? 1 : 0
          }}
          onNext={() => setActive(next ? next.id : FREE)}
          nextLabel={next ? 'Next lesson' : 'Open my lab'}
          onLeave={() => setActive(null)}
        />
      </div>
    )
  }

  const done = LESSONS.map((l) => !!SubjectProgress.getBest(lessonKey(l.id)))
  const upNext = done.indexOf(false)

  const mine = (
    <section className="sj-section">
      <h2>🛠️ My lab</h2>
      <div className="sj-list">
        <button type="button" className="sj-row sj-row-star" onClick={() => setActive(FREE)}>
          <span className="sj-row-main">
            <span className="sj-name">🤖 Open my lab</span>
            <span className="sj-blurb">Your own board and every block. It’s saved for next time.</span>
          </span>
          <span className="sj-best">Free play</span>
        </button>
      </div>
    </section>
  )
  const learn = (
    <section className="sj-section">
      <h2>🎓 Learn the blocks</h2>
      <p className="sj-lede">Each one takes a minute: watch Rivet, then change one thing.</p>
      <div className="sj-list">
        {LESSONS.map((l, i) => (
          <button key={l.id} type="button" className={`sj-row${i === upNext ? ' sj-row-star' : ''}`} onClick={() => setActive(l.id)}>
            <span className="sj-row-main">
              <span className="sj-name">
                {l.icon} {i + 1}. {l.name}
              </span>
              <span className="sj-blurb">{l.idea}</span>
            </span>
            <span className="sj-best">{done[i] ? '✅ Done' : i === upNext ? (i === 0 ? 'Start here' : 'Up next') : 'New'}</span>
          </button>
        ))}
      </div>
    </section>
  )

  return (
    <div className="subjects-page">
      <BackLink to="/subjects/robotics" label="Robotics" />
      <header className="sj-hero sj-tone-secondary">
        <h1>🧪 Robot Lab</h1>
        <p>Learn one block at a time, then build your own board and try your ideas on Rivet.</p>
      </header>

      {/* A new child meets the blocks first; after that, their own lab is on top. */}
      {upNext === 0 ? (
        <>
          {learn}
          {mine}
        </>
      ) : (
        <>
          {mine}
          {learn}
        </>
      )}
    </div>
  )
}

export default RobotLabPage
