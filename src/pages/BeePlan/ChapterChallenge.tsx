import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useAudio } from '../../contexts/AudioContext'
import { useProgress } from '../../contexts/ProgressContext'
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
import { chapterWords, findNovelWord, loadChapter, markChallenged, novelInfo } from '../../services/novels'
import { noteChallenge } from '../../services/beePlan'
import './BeePlan.css'

/** Questions in one challenge. */
export const CHALLENGE_SIZE = 6

export interface ChallengeQuestion {
  kind: 'meaning' | 'spell'
  word: Word
  /** The chapter's own sentence with the word blanked out. */
  sentence: string
  /** For a meaning question: the word and three others from the chapter, shuffled. */
  options: string[]
}

const shuffle = <T,>(items: T[], rand: () => number): T[] => {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/** Six of the chapter's words, taking turns: "which word means…?", then "hear it, spell it". */
export function buildChallenge(found: { word: Word; sentence: string }[], rand: () => number = Math.random): ChallengeQuestion[] {
  const picked = shuffle(found, rand).slice(0, CHALLENGE_SIZE)
  return picked.map((f, i) => {
    const others = shuffle(
      found.filter((o) => o.word.id !== f.word.id).map((o) => o.word.word),
      rand
    ).slice(0, 3)
    // A chapter with too few words for four choices asks for the spelling instead.
    const kind = i % 2 === 0 && others.length >= 2 ? 'meaning' : 'spell'
    return { kind, word: f.word, sentence: f.sentence, options: kind === 'meaning' ? shuffle([f.word.word, ...others], rand) : [] }
  })
}

type Load = { state: 'loading' } | { state: 'ready'; questions: ChallengeQuestion[] } | { state: 'error' }

/**
 * `/novels/:bookId/:chapter/challenge`: a quick game on the words a child has
 * just read. Meanings are matched from the chapter's own bold words; spellings
 * are heard, with the story's sentence as the clue. A miss always shows the
 * answer, and the chapter's stars are paid the first time only.
 */
const ChapterChallenge: React.FC = () => {
  const { bookId = '', chapter } = useParams()
  const n = Number(chapter)
  const navigate = useNavigate()
  const { speak } = useAudio()
  const { learningFlow } = useProgress()
  const { addStars } = useRewardStore()
  const cheer = useCheer()
  const book = novelInfo(bookId)
  const [load, setLoad] = useState<Load>({ state: 'loading' })
  const [index, setIndex] = useState(0)
  const [score, setScore] = useState(0)
  const [input, setInput] = useState('')
  const [answer, setAnswer] = useState<{ ok: boolean; picked?: string } | null>(null)
  const [line, setLine] = useState('')
  const [hits, setHits] = useState(0)
  const [done, setDone] = useState<{ stars: number } | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), [])

  const known = useMemo(() => new Set(learningFlow.getWordsLearnedTotal()), [learningFlow])

  useEffect(() => {
    let live = true
    loadChapter(bookId, n)
      .then((c) => {
        if (!live) return
        const found = c ? chapterWords(c.text, (bold) => findNovelWord(bold, book?.list)) : []
        setLoad(found.length >= 2 ? { state: 'ready', questions: buildChallenge(found) } : { state: 'error' })
      })
      .catch(() => live && setLoad({ state: 'error' }))
    return () => {
      live = false
    }
  }, [bookId, n, book?.list])

  const questions = load.state === 'ready' ? load.questions : []
  const q = questions[index]

  // A spelling question says its word as it appears.
  useEffect(() => {
    if (!q || done) return
    if (q.kind === 'spell') {
      speak(q.word.word)
      timers.current.push(window.setTimeout(() => inputRef.current?.focus(), 60))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q?.word.id, done])

  const settle = (ok: boolean, picked?: string) => {
    if (!q || answer) return
    setAnswer({ ok, picked })
    // Only a word the child has learned goes into their review schedule.
    if (known.has(q.word.id)) ReviewSchedule.record(q.word.id, ok)
    const scoreNow = score + (ok ? 1 : 0)
    if (ok) {
      setScore(scoreNow)
      setHits((h) => h + 1)
      setLine(cheer.hit())
    } else {
      setLine(cheer.miss({ say: q.kind === 'spell' ? `It's spelled ${spellOut(q.word.word)}.` : `It was ${q.word.word}.` }))
    }
    timers.current.push(
      window.setTimeout(() => {
        if (index + 1 < questions.length) {
          setIndex(index + 1)
          setInput('')
          setAnswer(null)
          return
        }
        const first = markChallenged(bookId, n)
        noteChallenge()
        const stars = first ? scoreNow : 0
        if (stars > 0) addStars(stars)
        sfx.win()
        if (scoreNow === questions.length) window.dispatchEvent(new Event('show-confetti'))
        setDone({ stars })
      }, ok ? 1300 : 2800)
    )
  }

  const back = () => navigate(`/novels/${bookId}/${n}`)

  return (
    <div className="bee-plan-page bp-challenge">
      <div className="bp-topbar">
        <Button variant="secondary" size="small" onClick={back}>← Chapter {Number.isFinite(n) ? n : ''}</Button>
        <h1>🔎 Chapter Challenge</h1>
      </div>

      {load.state === 'loading' && <p className="bp-note">Opening the chapter…</p>}
      {load.state === 'error' && (
        <section className="bp-card">
          <p className="bp-note">Couldn’t find this chapter’s words. Check the internet and try again.</p>
          <Button onClick={() => navigate('/novels')}>📚 All books</Button>
        </section>
      )}

      {q && !done && (
        <section className="bp-card bp-stage">
          <div className="bp-stage-tag">
            {book?.icon} Chapter {n} · {index + 1} of {questions.length}
          </div>

          {q.kind === 'meaning' ? (
            <>
              <h2>Which word from the chapter means…</h2>
              <p className="bp-clue">{maskClue(q.word.meaning, q.word.word)}</p>
              <div className="bp-options">
                {q.options.map((o) => (
                  <button
                    key={o}
                    type="button"
                    className={`bp-option ${answer && o === q.word.word ? 'is-right' : ''} ${answer?.picked === o && !answer.ok ? 'is-wrong' : ''}`}
                    disabled={!!answer}
                    onClick={() => settle(o === q.word.word, o)}
                  >
                    {o}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <h2>Hear it, spell it</h2>
              <p className="bp-clue">“{q.sentence}”</p>
              <Button variant="secondary" size="small" icon="🔊" onClick={() => speak(q.word.word)}>Hear it again</Button>
              <SpellingInput
                ref={inputRef}
                className={`bp-input ${answer ? (answer.ok ? 'right' : 'wrong') : ''}`}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && input.trim() && settle(input.trim().toLowerCase() === q.word.word.toLowerCase())}
                placeholder="Spell the word…"
                disabled={!!answer}
                aria-label="Spell the word"
              />
              {!answer && (
                <Button
                  variant="primary"
                  disabled={!input.trim()}
                  onClick={() => settle(input.trim().toLowerCase() === q.word.word.toLowerCase())}
                >
                  Check ✅
                </Button>
              )}
            </>
          )}

          {answer && (
            <div className={`bp-verdict ${answer.ok ? 'right' : 'wrong'}`} role="status">
              {answer.ok && <Burst trigger={hits} />}
              {answer.ok ? `🎉 ${line}` : `${line} The word is “${q.word.word}”.`}
            </div>
          )}
        </section>
      )}

      {done && (
        <section className="bp-card bp-stage-lobby">
          <div className="bp-mic" aria-hidden>{score === questions.length ? '🏆' : '🌟'}</div>
          <h2>{score} of {questions.length} right!</h2>
          <p>{score === questions.length ? 'You know this chapter’s words inside out.' : 'Every word you missed is shown — you’ll know it next time.'}</p>
          {done.stars > 0 && <p className="bp-cheer">⭐ +{done.stars} stars</p>}
          <div className="bp-actions">
            <Button variant="primary" onClick={() => navigate(book && n < book.chapters ? `/novels/${bookId}/${n + 1}` : '/novels')}>
              {book && n < book.chapters ? `Read chapter ${n + 1} →` : '📚 Back to the books'}
            </Button>
            <Button variant="secondary" onClick={() => navigate('/bee-plan')}>🗓️ My bee plan</Button>
          </div>
        </section>
      )}
    </div>
  )
}

export default ChapterChallenge
