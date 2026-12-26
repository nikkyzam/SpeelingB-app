import React, { useEffect, useState } from 'react'
import RobotPath from '../../components/subjects/RobotPath'
import { CHAPTERS, LEVELS, progressKey } from '../../services/subjects/robotPath'
import SubjectProgress from '../../services/subjects/SubjectProgress'
import { useRewardStore } from '../../stores/rewards/useRewardStore'
import { useAudio } from '../../contexts/AudioContext'
import BackLink from './BackLink'
import './Subjects.css'

/** 🥇 the shortest program, 🥈 any that works, 🥉 after being shown one. */
const medal = (pct: number) => (pct >= 100 ? '🥇' : pct >= 80 ? '🥈' : '🥉')

/** Robot Path: pick a mission. Every one is open, so nobody is ever stuck behind a hard one. */
const RobotPathPage: React.FC = () => {
  const { addStars } = useRewardStore()
  const { stopSpeaking } = useAudio()
  const [active, setActive] = useState<string | null>(null)
  const index = LEVELS.findIndex((l) => l.id === active)
  const level = LEVELS[index]
  const next = LEVELS[index + 1]

  useEffect(() => {
    window.scrollTo?.({ top: 0 })
    return () => stopSpeaking()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active])

  if (level) {
    return (
      <div className="subjects-page">
        <button type="button" className="sj-back" onClick={() => setActive(null)}>
          ← All missions
        </button>
        <RobotPath
          key={level.id}
          level={level}
          onSolved={(pct) => {
            // Twelve short missions: one star each a day, two for the shortest program.
            const paid = SubjectProgress.recordResult(progressKey(level.id), pct, 100).stars > 0
            const stars = paid ? (pct >= 100 ? 2 : 1) : 0
            if (stars) addStars(stars)
            return stars
          }}
          onNext={next && (() => setActive(next.id))}
          onLevels={() => setActive(null)}
        />
      </div>
    )
  }

  return (
    <div className="subjects-page">
      <BackLink to="/subjects/robotics" label="Robotics" />
      <header className="sj-hero sj-tone-secondary">
        <h1>🤖 Robot Path</h1>
        <p>Rivet the robot loves to help, but only does exactly what you say. Build a program and press Run!</p>
      </header>
      {CHAPTERS.map((c) => (
        <section key={c.id} className="sj-section">
          <h2>
            {c.icon} {c.name}
          </h2>
          <p className="sj-lede">{c.idea}</p>
          <div className="sj-list">
            {c.levels.map((l) => {
              const best = SubjectProgress.getBest(progressKey(l.id))
              return (
                <button key={l.id} type="button" className="sj-row" onClick={() => setActive(l.id)}>
                  <span className="sj-row-main">
                    <span className="sj-name">
                      {l.goal} {l.name}
                    </span>
                    <span className="sj-blurb">{l.story}</span>
                  </span>
                  <span className="sj-best">{best ? `${medal(best.pct)} Done` : 'New'}</span>
                </button>
              )
            })}
          </div>
        </section>
      ))}
    </div>
  )
}

export default RobotPathPage
