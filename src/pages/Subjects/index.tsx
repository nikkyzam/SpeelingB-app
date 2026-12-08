import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useUser } from '../../contexts/UserContext'
import { useTheme } from '../../contexts/ThemeContext'
import { useRewardStore } from '../../stores/rewards/useRewardStore'
import { useStreak } from '../../hooks/useStreak'
import { SUBJECTS, gradeTag } from '../../services/subjects/catalogue'
import Button from '../../components/common/Button'
import AuthModal from '../../components/auth/AuthModal'
import MysteryBox from '../../components/rewards/MysteryBox'
import { verseOfTheDay } from '../../services/faith/verses'
import './Subjects.css'
import GrownUpGate from '../../components/common/GrownUpGate'
import { usePreferences } from '../../hooks/usePreferences'
import ReadAloud from '../../components/common/ReadAloud'
import sfx from '../../components/games/shared/sfx'

/** Good morning / afternoon / evening, with a little picture for each. */
const greeting = (hour = new Date().getHours()) =>
  hour < 12 ? { word: 'Good morning', icon: '☀️' } : hour < 17 ? { word: 'Good afternoon', icon: '🌤️' } : { word: 'Good evening', icon: '🌙' }

/** Spelling, reading and Bible have their own homes; they sit beside the other subjects here. */
const CARDS: { path: string; icon: string; name: string; blurb: string; tone: string; tag?: string }[] = [
  { path: '/spelling', icon: '🐝', name: 'Spelling', blurb: 'Learn new words and spell them', tone: 'success', tag: 'Every age' },
  ...SUBJECTS.map((s) => ({ path: `/subjects/${s.id}`, icon: s.icon, name: s.name, blurb: s.blurb, tone: s.tone, tag: gradeTag(s.id) })),
  { path: '/reading', icon: '📚', name: 'Reading', blurb: 'Books to read and words to find', tone: 'secondary', tag: 'Every age' },
  { path: '/bible', icon: '⛪', name: 'Bible', blurb: 'Verses, stories and trivia', tone: 'primary', tag: 'Every age' },
]

const EXTRAS = [
  { path: '/games', icon: '🎮', name: 'Games' },
  { path: '/rewards', icon: '🏆', name: 'Prizes' },
]

/**
 * The front door. It belongs to no subject: who is here, what they have
 * earned, and a choice of what to learn — nothing is picked for them.
 */
const Subjects: React.FC = () => {
  const navigate = useNavigate()
  const [preferences] = usePreferences()
  const { user, logout } = useUser()
  const { world } = useTheme()
  const { heavenlyStars } = useRewardStore()
  // The streak counts days the child came to learn anything, so it is kept here.
  const { streakData, updateStreak, freezeUsed } = useStreak()
  const [authOpen, setAuthOpen] = useState(false)
  const [switching, setSwitching] = useState(false)

  useEffect(() => {
    updateStreak()
  }, [])

  const name = user?.name || 'friend'
  const verse = verseOfTheDay()
  const hello = greeting()

  return (
    <div className="subjects-page">
      <header className="sj-welcome">
        <span className="sj-sparkles" aria-hidden>
          <i>✦</i><i>✧</i><i>✦</i><i>✧</i><i>✦</i>
        </span>
        <div className="sj-welcome-mascot" aria-hidden>
          {world.mascot}
        </div>
        <div className="sj-welcome-text">
          <p className="sj-hello">
            <span aria-hidden>{hello.icon}</span> {hello.word}
          </p>
          <h1>Hi {name}!</h1>
          <p>What would you like to learn today?</p><ReadAloud text="Choose a subject. Tap a picture to start." />
          <div className="sj-welcome-chips">
            <span className="sj-welcome-chip">
              🔥 <strong>{streakData.currentStreak}</strong> day streak
            </span>
            <span className="sj-welcome-chip sj-chip-gold">
              ⭐ <strong>{heavenlyStars}</strong> stars
            </span>
          </div>
        </div>
        <div className="sj-welcome-auth">
          {user?.isGuest ? (
            <GrownUpGate label="Save progress"><Button onClick={() => setAuthOpen(true)}>Save family progress</Button></GrownUpGate>
          ) : switching ? (
            <div className="sj-switch-ask" role="group" aria-label="Switch child">
              <p>Let someone else sign in?</p>
              <Button size="small" onClick={logout}>Yes, switch</Button>
              <Button variant="secondary" size="small" onClick={() => setSwitching(false)}>Stay as {name}</Button>
            </div>
          ) : (
            <div className="sj-auth-buttons">
              <Button variant="secondary" size="small" onClick={() => setSwitching(true)}>👋 Switch child</Button>
              <Button variant="secondary" size="small" onClick={() => navigate('/settings')}>My settings</Button>
            </div>
          )}
        </div>
      </header>

      {/* A missed day was forgiven — tell the child their streak survived. */}
      {freezeUsed && (
        <p className="sj-streak-saved pop-in">
          ❄️ We saved your <strong>{streakData.currentStreak}-day streak</strong>! Welcome back!
        </p>
      )}

      {/* God's word first, every day. */}
      <section className="sj-verse" aria-label="Verse of the day">
        <span className="sj-verse-ribbon" aria-hidden>✝</span>
        <h2>📖 Verse of the day</h2>
        <blockquote>
          <p>“{verse.text}”</p>
          <cite>{verse.ref}</cite>
        </blockquote>
        <ReadAloud text={`${verse.text} ${verse.ref}`} label="Hear the verse" />
      </section>

      <section aria-labelledby="sj-choose">
        <h2 id="sj-choose" className="sj-choose-title">
          Choose a subject
        </h2>
        <div className="sj-grid">
          {CARDS.filter(c => preferences.stage !== 'early' || ['/spelling', '/subjects/math', '/reading', '/bible'].includes(c.path)).map((c, i) => (
            <button
              key={c.path}
              type="button"
              className={`sj-card sj-card-lux sj-tone-${c.tone}`}
              style={{ '--i': i } as React.CSSProperties}
              onClick={() => {
                sfx.tap()
                navigate(c.path)
              }}
            >
              <span className="sj-icon sj-medallion" aria-hidden>
                {c.icon}
              </span>
              <span className="sj-name">{c.name}</span>
              <span className="sj-blurb">{c.blurb}</span>
              {c.tag && <span className="sj-tag">{c.tag}</span>}
            </button>
          ))}
        </div>
      </section>

      {/* One free surprise a day, whatever they study. */}
      <details className="daily-gift"><summary>A little gift 🎁</summary><MysteryBox /></details>

      <nav className="sj-extras" aria-label="More">
        {EXTRAS.map((x) => (
          <button key={x.path} type="button" className="sj-chip" onClick={() => navigate(x.path)}>
            {x.icon}
            <span className="sj-chip-sub">{x.name}</span>
          </button>
        ))}
      </nav>

      <AuthModal isOpen={authOpen} onClose={() => setAuthOpen(false)} />
    </div>
  )
}

export default Subjects
