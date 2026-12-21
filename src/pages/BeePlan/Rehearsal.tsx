import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAudio } from '../../contexts/AudioContext'
import { useRewardStore } from '../../stores/rewards/useRewardStore'
import Button from '../../components/common/Button'
import SpellingInput from '../../components/common/SpellingInput'
import Burst from '../../components/games/shared/Burst'
import sfx from '../../components/games/shared/sfx'
import useCheer from '../../components/games/shared/useCheer'
import { maskClue } from '../../components/games/shared/clues'
import { spellOut } from '../../services/words/praise'
import ReviewSchedule from '../../services/progress/ReviewSchedule'
import type { Word } from '../../services/wordBank'
import { getBeePlan, noteRehearsal, today } from '../../services/beePlan'
import useBeePlan from '../../hooks/useBeePlan'
import './BeePlan.css'

/** Words in one rehearsal. */
export const REHEARSAL_WORDS = 12
/** Misses before the rehearsal ends. A real bee rings the bell at one; practice is kinder. */
export const BELLS = 3
/** Seconds the stage clock counts down. When it runs out nothing is lost — it only says "time to spell". */
export const CLOCK_SECONDS = 60
/** Stars for the first rehearsal of the day: one a word, at most this many. */
export const MAX_STARS = 10

/**
 * The rehearsal's words: tricky ones first (up to a third), the rest at
 * random, then easiest to hardest so it builds like a real bee.
 */
export function pickRehearsalWords(learned: Word[], isTricky: (id: string) => boolean, rand: () => number = Math.random): Word[] {
  const shuffled = [...learned]
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]
  }
  const tricky = shuffled.filter((w) => isTricky(w.id)).slice(0, Math.ceil(REHEARSAL_WORDS / 3))
  const rest = shuffled.filter((w) => !tricky.includes(w)).slice(0, REHEARSAL_WORDS - tricky.length)
  return [...tricky, ...rest].sort((a, b) => (a.difficulty ?? 1) - (b.difficulty ?? 1))
}

type Phase = 'lobby' | 'asking' | 'judged' | 'over'

/**
 * `/bee-plan/rehearsal`: practice for the real thing. The pronouncer says the
 * word; the speller may ask for it again, its definition and a sentence —
 * exactly what they may ask on bee day — then spells it. A soft clock shows
 * how long a turn on stage lasts, but running out costs nothing. Three bells
 * end it; every miss shows and spells the word, so nothing is left unknown.
 */
const Rehearsal: React.FC = () => {
  const navigate = useNavigate()
  const { speak } = useAudio()
  const { addStars } = useRewardStore()
  const cheer = useCheer()
  const state = useBeePlan()
  const [phase, setPhase] = useState<Phase>('lobby')
  const [words, setWords] = useState<Word[]>([])
  const [index, setIndex] = useState(0)
  const [bells, setBells] = useState(BELLS)
  const [spelled, setSpelled] = useState(0)
  const [input, setInput] = useState('')
  const [right, setRight] = useState<boolean | null>(null)
  const [line, setLine] = useState('')
  const [shown, setShown] = useState<{ definition?: boolean; sentence?: boolean }>({})
  const [clock, setClock] = useState(CLOCK_SECONDS)
  const [hits, setHits] = useState(0)
  const [result, setResult] = useState<{ spelled: number; of: number; stars: number; best: boolean } | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const settled = useRef(false)
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), [])

  const learned = useMemo(() => state?.learned ?? [], [state])
  const word = words[index]

  // The stage clock: ticks while a word is being asked, never ends the turn.
  useEffect(() => {
    if (phase !== 'asking') return
    const t = window.setInterval(() => setClock((s) => Math.max(0, s - 1)), 1000)
    return () => window.clearInterval(t)
  }, [phase, index])

  const ask = (w: Word) => {
    setShown({})
    setClock(CLOCK_SECONDS)
    speak(`Your word is ${w.word}.`, { queue: false })
    timers.current.push(window.setTimeout(() => inputRef.current?.focus(), 60))
  }

  const start = () => {
    const picked = pickRehearsalWords(learned, (id) => ReviewSchedule.isTricky(id))
    setWords(picked)
    setIndex(0)
    setBells(BELLS)
    setSpelled(0)
    setInput('')
    setRight(null)
    setResult(null)
    settled.current = false
    setPhase('asking')
    sfx.applause()
    if (picked[0]) ask(picked[0])
  }

  const finish = (spelledNow: number, of: number) => {
    const plan = getBeePlan()
    const firstToday = !(plan?.days[today()]?.rehearsals)
    const best = spelledNow > (plan?.bestRehearsal ?? 0)
    const stars = firstToday ? Math.min(MAX_STARS, spelledNow) : 0
    if (stars > 0) addStars(stars)
    noteRehearsal(spelledNow)
    if (best) {
      sfx.fanfare()
      window.dispatchEvent(new Event('show-confetti'))
    } else sfx.win()
    setResult({ spelled: spelledNow, of, stars, best })
    setPhase('over')
  }

  const submit = () => {
    if (!word || settled.current || !input.trim()) return
    settled.current = true
    const ok = input.trim().toLowerCase() === word.word.toLowerCase()
    ReviewSchedule.record(word.id, ok)
    const spelledNow = spelled + (ok ? 1 : 0)
    const bellsLeft = ok ? bells : bells - 1
    setRight(ok)
    setPhase('judged')
    if (ok) {
      setSpelled(spelledNow)
      setHits((h) => h + 1)
      setLine(cheer.hit())
    } else {
      setBells(bellsLeft)
      setLine(cheer.miss({ say: `The word was ${word.word}. ${spellOut(word.word)}.` }))
    }
    const t = window.setTimeout(() => {
      const last = index + 1 >= words.length
      if (bellsLeft <= 0 || last) {
        finish(spelledNow, index + 1)
        return
      }
      settled.current = false
      setIndex(index + 1)
      setInput('')
      setRight(null)
      setPhase('asking')
      ask(words[index + 1])
    }, ok ? 1500 : 3200)
    timers.current.push(t)
  }

  const askFor = (what: 'again' | 'definition' | 'sentence') => {
    if (!word) return
    if (what === 'again') speak(word.word)
    else if (what === 'definition') {
      setShown((s) => ({ ...s, definition: true }))
      speak(word.meaning)
    } else {
      setShown((s) => ({ ...s, sentence: true }))
      speak(word.sentence || `${word.word}.`)
    }
    inputRef.current?.focus()
  }

  const header = (
    <div className="bp-topbar">
      <Button variant="secondary" size="small" onClick={() => navigate('/bee-plan')}>← My plan</Button>
      <h1>🎤 Bee Stage Rehearsal</h1>
      {(phase === 'asking' || phase === 'judged') && (
        <span className="bp-bells" aria-label={`${bells} bells left`}>
          {'🔔'.repeat(Math.max(bells, 0))}
          <span className="bp-bell-gone" aria-hidden>{'🔕'.repeat(Math.max(BELLS - bells, 0))}</span>
        </span>
      )}
    </div>
  )

  if (!state) {
    return (
      <div className="bee-plan-page">
        {header}
        <section className="bp-card">
          <p className="bp-note">Make a bee plan first, then come and rehearse.</p>
          <Button variant="primary" onClick={() => navigate('/bee-plan')}>Make my plan</Button>
        </section>
      </div>
    )
  }

  if (learned.length < 5) {
    return (
      <div className="bee-plan-page">
        {header}
        <section className="bp-card">
          <p className="bp-note">
            The stage uses words you’ve learned from your plan. Learn {5 - learned.length} more, then step up to the microphone!
          </p>
          <Button variant="primary" icon="📖" onClick={() => navigate('/learn')}>Learn words</Button>
        </section>
      </div>
    )
  }

  return (
    <div className="bee-plan-page bp-rehearsal">
      {header}

      {phase === 'lobby' && (
        <section className="bp-card bp-stage-lobby">
          <div className="bp-mic" aria-hidden>🎤</div>
          <h2>Step up to the microphone</h2>
          <p>
            You’ll hear {Math.min(REHEARSAL_WORDS, learned.length)} words from your plan, easiest first. Just like the real bee, you can ask
            to hear the word again, for its definition and for a sentence.
          </p>
          <p>You have <strong>three bells</strong>. Miss a word and one rings — but you’ll see how it’s spelled.</p>
          {state.plan.bestRehearsal ? <p className="bp-sub">Your best: {plural(state.plan.bestRehearsal)}</p> : null}
          <Button variant="primary" size="large" icon="🎤" onClick={start}>Start rehearsal</Button>
        </section>
      )}

      {(phase === 'asking' || phase === 'judged') && word && (
        <section className="bp-card bp-stage">
          <div className="bp-stage-tag">Word {index + 1} of {words.length}</div>
          <div
            className={`bp-clock ${clock === 0 ? 'is-up' : ''}`}
            role="timer"
            aria-label={clock === 0 ? 'Time to spell' : `${clock} seconds`}
            style={{ ['--clock' as string]: `${(clock / CLOCK_SECONDS) * 360}deg` }}
          >
            <span>{clock === 0 ? '⏰' : clock}</span>
          </div>
          {clock === 0 && phase === 'asking' && <p className="bp-sub">On bee day you’d start spelling now. Here, take your time.</p>}

          <div className="bp-asks">
            <Button variant="secondary" size="small" icon="🔁" onClick={() => askFor('again')}>Say it again, please</Button>
            <Button variant="secondary" size="small" icon="📖" onClick={() => askFor('definition')}>Definition, please</Button>
            <Button variant="secondary" size="small" icon="💬" onClick={() => askFor('sentence')}>A sentence, please</Button>
          </div>
          {shown.definition && <p className="bp-clue">📖 {maskClue(word.meaning, word.word)}</p>}
          {shown.sentence && word.sentence && <p className="bp-clue">💬 {maskClue(word.sentence, word.word)}</p>}

          <SpellingInput
            ref={inputRef}
            className={`bp-input ${right === true ? 'right' : right === false ? 'wrong' : ''}`}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
            placeholder="Spell the word…"
            disabled={phase === 'judged'}
            aria-label="Spell the word"
          />
          {phase === 'asking' ? (
            <Button variant="primary" size="large" disabled={!input.trim()} onClick={submit}>Spell it! ✅</Button>
          ) : (
            <div className={`bp-verdict ${right ? 'right' : 'wrong'}`} role="status">
              {right && <Burst trigger={hits} />}
              {right ? `🎉 ${line}` : `${line} It’s spelled “${word.word}”.`}
            </div>
          )}
          <div className="bp-sub">Spelled right: <strong>{spelled}</strong></div>
        </section>
      )}

      {phase === 'over' && result && (
        <section className="bp-card bp-stage-lobby">
          <div className="bp-mic" aria-hidden>{result.best ? '🏆' : '🌟'}</div>
          <h2>You spelled {plural(result.spelled)} on stage!</h2>
          {result.best && <p>That’s your best rehearsal yet!</p>}
          <p>
            {result.spelled === result.of
              ? 'Every word you were asked — just what bee day needs.'
              : 'Every word you missed is in your review now, so you’ll see it again soon.'}
          </p>
          {result.stars > 0 && <p className="bp-cheer">⭐ +{result.stars} stars</p>}
          <div className="bp-actions">
            <Button variant="primary" icon="🎤" onClick={start}>Rehearse again</Button>
            <Button variant="secondary" onClick={() => navigate('/bee-plan')}>Back to my plan</Button>
          </div>
        </section>
      )}
    </div>
  )
}

const plural = (n: number) => `${n} ${n === 1 ? 'word' : 'words'}`

export default Rehearsal
