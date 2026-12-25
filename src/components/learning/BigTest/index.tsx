import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import SpellingInput from '../../common/SpellingInput'
import Button from '../../common/Button'
import { useAudio } from '../../../contexts/AudioContext'
import { useTheme } from '../../../contexts/ThemeContext'
import { useRewardStore } from '../../../stores/rewards/useRewardStore'
import { Word, wordBank } from '../../../services/wordBank'
import { HIDDEN_LIST } from '../../../services/words/hiddenWords'
import { sameSpelling, escapeForRegExp } from '../../../services/words/spelling'
import { praise, nearly, spellOut, sayPrompt, isStreakMilestone } from '../../../services/words/praise'
import ReviewSchedule from '../../../services/progress/ReviewSchedule'
import {
  BIG_TEST_LENGTHS,
  BIG_TEST_MIN_WORDS,
  BIG_TEST_MODES,
  BigTestLevelGroup,
  BigTestMode,
  bigTestLevelGroups,
  BIG_TEST_SET_SIZE,
  bigTestLearnedKey,
  bigTestLevelKey,
  bigTestSetKey,
  bigTestSets,
  bestSetResult,
  nextSet,
  bigTestModeInfo,
  recordMode,
  wordsForMode,
  BigTestAnswer,
  BigTestQuestion,
  BigTestRecord,
  bestBigTest,
  bigTestMedal,
  buildBigTest,
  getBigTestHistory,
  saveBigTestResult,
  scoreBigTest,
} from '../../../services/progress/bigTest'
import sfx from '../../games/shared/sfx'
import useLater from '../../games/shared/useLater'
import Burst from '../../games/shared/Burst'
import WordTrail, { TrailCount } from '../WordTrail'
import { spellOutPause } from '../spellOutPause'
import '../TestAll/TestAll.css'
import { isListTestDue, noteListTest } from '../../../services/beePlan'
import { beeLockNote, isBeeLevelLocked, openBeeLevel } from '../../../services/progress/beeLevelLock'
import './BigTest.css'

/** A word list the Big Test can cover whole, such as the 2026 School Bee list. */
export interface BigTestList {
  id: string
  title: string
  icon: string
  /** What the test on its learned words is called, such as Championship Test. */
  testName: string
  /** Every word on the list. Must be referentially stable. */
  words: Word[]
  /** The Bee level the child starts this list at; easier levels count as open. */
  startLevel?: number
}

/** The Big Test's "which words" choice: a list's id, or every word learned. */
export const ALL_LEARNED = 'learned'

/** Part of the words, tested on its own: a Bee level or a set of learned words. */
interface TestPart {
  name: string
  /** Saved with the result, so the part keeps its own best. */
  key: string
  words: Word[]
  /** Tests learned words of a study list: what a bee plan asks for each day. */
  list?: string
}

interface BigTestProps {
  /** Every word the child has learned so far. Must be referentially stable. */
  words: Word[]
  /** Open straight on one test (from a link such as /big-test?type=spelling). */
  initialMode?: BigTestMode
  /**
   * Lists the test can cover instead of everything learned. A child studying
   * the School Bee list wants a test on exactly that list, not on words
   * picked up elsewhere.
   */
  lists?: BigTestList[]
  /** Which words to start on: a list id from `lists`, or ALL_LEARNED (the default). */
  initialScope?: string
}

const dayLabel = (iso: string) => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

/**
 * "My Big Test": everything the child has learned, as a Spelling test, a
 * Vocabulary (meanings) test, or both mixed. No hints. Each answer moves the word's review box, so a missed
 * word comes back in review; one star per right answer; the score is kept so
 * the child (and a grown-up) can see it grow.
 */
const BigTest: React.FC<BigTestProps> = ({ words: learned, initialMode, lists = [], initialScope = ALL_LEARNED }) => {
  const navigate = useNavigate()
  const { speak } = useAudio()
  const { world } = useTheme()
  const { addStars } = useRewardStore()
  const later = useLater()

  const [phase, setPhase] = useState<'intro' | 'testing' | 'done'>('intro')
  // Which test the child chose; null shows the choice.
  const [mode, setMode] = useState<BigTestMode | null>(initialMode ?? null)
  // Which words: one list, or everything learned.
  const [scope, setScope] = useState(() => (lists.some((l) => l.id === initialScope) ? initialScope : ALL_LEARNED))
  const scopeList = lists.find((l) => l.id === scope) ?? null
  const words = scopeList ? scopeList.words : learned
  // Only words the child was taught go into their review boxes: a list test
  // can ask about words not learned yet, and those must not land in review.
  const learnedIds = useMemo(() => new Set(learned.map((w) => w.id)), [learned])
  const [questions, setQuestions] = useState<BigTestQuestion[]>([])
  // The Bee level or set being tested, when the child picked one.
  const [part, setPart] = useState<TestPart | null>(null)
  const [index, setIndex] = useState(0)
  const [typed, setTyped] = useState('')
  const [answers, setAnswers] = useState<BigTestAnswer[]>([])
  const [flash, setFlash] = useState<{ ok: boolean; line: string; picked?: string } | null>(null)
  const [streak, setStreak] = useState(0)
  const [stars, setStars] = useState(0)
  const [burst, setBurst] = useState(0)
  const [history, setHistory] = useState<BigTestRecord[]>(() => getBigTestHistory())
  const [result, setResult] = useState<BigTestRecord | null>(null)
  const advanceTimer = useRef<number | null>(null)
  // One star per right word while this screen is open; a second test is practice.
  const paid = useRef(new Set<string>())

  // Wrong meanings to choose from, when the child's own words run short.
  // Hidden words' meanings are never shown.
  const bankMeanings = useMemo(
    () => wordBank.getAllWords().filter((w) => w.list !== HIDDEN_LIST).map((w) => w.meaning),
    []
  )

  const clearAdvance = () => {
    if (advanceTimer.current) {
      window.clearTimeout(advanceTimer.current)
      advanceTimer.current = null
    }
  }
  useEffect(() => clearAdvance, [])

  const count = words.length
  /** How many words each test can ask about (a vocabulary test needs meanings). */
  const countFor = (m: BigTestMode) => wordsForMode(words, m).length
  const modeCount = mode ? countFor(mode) : count
  // One Bee, Two Bee and Three Bee on their own, so the harder words can be tested apart.
  const groups = useMemo(() => bigTestLevelGroups(mode ? wordsForMode(words, mode) : words), [words, mode])
  const groupKey = (g: BigTestLevelGroup) => bigTestLevelKey(scope, g.level)
  // On a study list the levels open in order, as lessons do: Two Bee once every
  // One Bee word is learned, Three Bee once every Two Bee word is.
  const openLevel = useMemo(() => (scopeList ? openBeeLevel(scopeList.words, learnedIds, scopeList.startLevel) : 3), [scopeList, learnedIds])
  // The words learned so far, 150 at a time. On a study list these are that
  // list's words only, so school and championship words never mix; that is also
  // why "All my words" has no sets when there are lists to pick from.
  const learnedHere = useMemo(() => {
    if (!scopeList) return lists.length > 0 ? [] : learned
    const onList = new Set(scopeList.words.map((w) => w.id))
    return learned.filter((w) => onList.has(w.id))
  }, [scopeList, lists.length, learned])
  const sets = useMemo(() => {
    const all = bigTestSets(learnedHere)
    // Off a list, one set would be the same test as "All".
    return !scopeList && all.length === 1 ? [] : all
  }, [learnedHere, scopeList])
  // Shorter tests for a quick go, and always one on every word learned so far,
  // however many that is: that is what the Big Test is for.
  const lengths = useMemo(() => {
    const options: number[] = BIG_TEST_LENGTHS.filter((l) => l < modeCount)
    options.push(modeCount)
    return options
  }, [modeCount])
  const historyFor = (m: BigTestMode) => history.filter((r) => recordMode(r) === m)
  const modeHistory = mode ? historyFor(mode) : history
  const best = bestBigTest(modeHistory)
  const last = modeHistory[0]

  const ask = (q: BigTestQuestion | undefined, queue = false) => {
    if (!q) return
    const line = q.kind === 'spell' ? sayPrompt(q.word.word, q.word.sentence) : `What does ${q.word.word} mean?`
    speak(line, queue ? { queue: true } : undefined)
  }

  const start = (length: number, only: TestPart | null = null) => {
    const pool = only ? only.words : words
    const qs = buildBigTest(pool, only ? pool.length : length, bankMeanings, Math.random, mode ?? 'mixed')
    clearAdvance()
    setPart(only)
    setQuestions(qs)
    setIndex(0)
    setTyped('')
    setAnswers([])
    setFlash(null)
    setStreak(0)
    setStars(0)
    setResult(null)
    setPhase('testing')
    ask(qs[0])
  }

  const finish = (all: BigTestAnswer[]) => {
    const score = scoreBigTest(all)
    const record = saveBigTestResult(score, new Date(), mode ?? 'mixed', part?.key)
    setResult(record)
    setHistory(getBigTestHistory())
    if (part?.list) noteListTest(part.list)
    setPhase('done')
    if (score.total && score.correct / score.total >= 0.8) {
      sfx.fanfare()
      window.dispatchEvent(new Event('show-confetti'))
    } else {
      sfx.win()
    }
  }

  const next = (queuePrompt = false, all = answers) => {
    clearAdvance()
    setFlash(null)
    setTyped('')
    if (index < questions.length - 1) {
      setIndex(index + 1)
      ask(questions[index + 1], queuePrompt)
    } else {
      finish(all)
    }
  }

  /** The one answer for the question on screen. `picked` is a meaning; otherwise the typed spelling. */
  const answer = (how: 'check' | 'stuck', picked?: string) => {
    const q = questions[index]
    if (phase !== 'testing' || flash || !q) return
    const ok =
      how === 'stuck' ? false : q.kind === 'spell' ? sameSpelling(typed.trim(), q.word.word) : picked === q.word.meaning
    const all = [...answers, { wordId: q.word.id, kind: q.kind, correct: ok }]
    setAnswers(all)
    if (learnedIds.has(q.word.id)) ReviewSchedule.record(q.word.id, ok)

    if (ok) {
      const run = streak + 1
      const cheer = praise(run)
      setStreak(run)
      setBurst((b) => b + 1)
      sfx.correct()
      if (isStreakMilestone(run)) later(() => sfx.star(), 180)
      speak(cheer)
      if (!paid.current.has(q.word.id)) {
        paid.current.add(q.word.id)
        addStars(1)
        setStars((s) => s + 1)
      }
      setFlash({ ok: true, line: cheer, picked })
    } else {
      const soft = how === 'stuck' ? 'Here it is!' : nearly()
      setStreak(0)
      sfx.wrong()
      speak(
        q.kind === 'spell'
          ? `${soft} ${q.word.word} is spelled ${spellOut(q.word.word)}.`
          : `${soft} ${q.word.word} means ${q.word.meaning}`
      )
      setFlash({ ok: false, line: soft, picked })
    }

    clearAdvance()
    const wait = ok ? 1200 : q.kind === 'spell' ? spellOutPause(q.word.word, 2800) : 4000
    advanceTimer.current = window.setTimeout(() => {
      advanceTimer.current = null
      next(!ok, all)
    }, wait)
  }

  // "Which words?" — only when there is a list to choose.
  const scopeSwitch = lists.length > 0 && (
    <div className="bt-scope" role="group" aria-label="Which words?">
      <span className="bt-scope-label">Which words?</span>
      {lists.map((l) => (
        <button
          key={l.id}
          type="button"
          className={`bt-scope-btn ${scope === l.id ? 'is-on' : ''}`}
          aria-pressed={scope === l.id}
          onClick={() => setScope(l.id)}
        >
          {l.icon} {l.title} · {l.words.length}
        </button>
      ))}
      <button
        type="button"
        className={`bt-scope-btn ${scope === ALL_LEARNED ? 'is-on' : ''}`}
        aria-pressed={scope === ALL_LEARNED}
        onClick={() => setScope(ALL_LEARNED)}
      >
        ⭐ All my words · {learned.length}
      </button>
    </div>
  )

  // ----- intro -----
  if (phase === 'intro') {
    if (count < BIG_TEST_MIN_WORDS) {
      return (
        <div className="test-all-intro big-test-intro">
          <div className="ta-intro-mascot" aria-hidden>{world.mascot}</div>
          <h1>🎓 My Big Test</h1>
          {scopeSwitch}
          <p>
            Learn {BIG_TEST_MIN_WORDS - count} more {BIG_TEST_MIN_WORDS - count === 1 ? 'word' : 'words'} and your Big
            Test opens. It checks everything you’ve learned!
          </p>
          <Button onClick={() => navigate('/learn')} variant="primary" icon="📖">Learn words</Button>
        </div>
      )
    }
    // First: which test?
    if (!mode) {
      return (
        <div className="test-all-intro big-test-intro">
          <div className="ta-intro-mascot" aria-hidden>{world.mascot}</div>
          <h1>🎓 My Big Test</h1>
          {scopeSwitch}
          <p className="bt-lead">
            {scopeList ? (
              <>All <strong>{count}</strong> words on the {scopeList.title} list! You’ve learned <strong>{learnedHere.length}</strong> so far. Which test would you like?</>
            ) : (
              <>You’ve learned <strong>{count}</strong> words! Which test would you like?</>
            )}
          </p>
          <div className="bt-modes">
            {BIG_TEST_MODES.map((m) => {
              const n = countFor(m.mode)
              const ready = n >= BIG_TEST_MIN_WORDS
              const top = bestBigTest(historyFor(m.mode))
              return (
                <button
                  key={m.mode}
                  type="button"
                  className={`bt-mode bt-mode-${m.mode}`}
                  disabled={!ready}
                  onClick={() => {
                    sfx.tap()
                    setMode(m.mode)
                  }}
                >
                  <span className="bt-mode-icon" aria-hidden>{m.icon}</span>
                  <span className="bt-mode-title">{m.title}</span>
                  <span className="bt-mode-blurb">{ready ? m.blurb : 'Learn a few more words with meanings first'}</span>
                  {top && (
                    <span className="bt-mode-best">
                      Best {top.correct}/{top.total} {bigTestMedal(top)?.emoji ?? ''}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </div>
      )
    }

    // Then: how long?
    const info = bigTestModeInfo(mode)
    // The bee plan asks for one set a day: point at the one whose turn it is.
    const dueSet = scopeList && isListTestDue(scopeList.id) ? nextSet(sets, scope, history)?.n : undefined
    const partButton = (part: TestPart, tag: string, due = false) => {
      const askable = wordsForMode(part.words, mode)
      if (askable.length < BIG_TEST_MIN_WORDS) return null
      const { best: top, done } = bestSetResult(modeHistory, part.key, askable.length)
      return (
        <button
          key={part.key}
          type="button"
          className={`bt-group ${done ? 'is-done' : ''} ${due ? 'is-due' : ''}`}
          onClick={() => start(askable.length, part)}
        >
          {due && <span className="bt-group-due">⭐ Today’s set</span>}
          <span className="bt-group-label">{part.name}</span>
          <span className="bt-group-tag">{tag}</span>
          {top && (
            <span className="bt-group-best">
              Best {top.correct}/{top.total} {bigTestMedal(top)?.emoji ?? ''}
            </span>
          )}
        </button>
      )
    }
    const setPicker = (scopeList || sets.length > 0) && (
      <section className="bt-sets" aria-label={scopeList ? scopeList.testName : 'My words in sets'}>
        {scopeList ? (
          <>
            <h2>{scopeList.icon} {scopeList.testName}</h2>
            <div className="bt-sets-progress">
              <span>
                <strong>{learnedHere.length}</strong> of {count} {scopeList.title} words learned so far
              </span>
              <span className="bt-sets-bar" aria-hidden>
                <span style={{ width: `${Math.min(100, (learnedHere.length / count) * 100)}%` }} />
              </span>
            </div>
            {learnedHere.length < BIG_TEST_MIN_WORDS && (
              <p className="bt-choose">Learn {BIG_TEST_MIN_WORDS} words from this list and your test opens!</p>
            )}
          </>
        ) : (
          <p className="bt-choose">Or test your words {BIG_TEST_SET_SIZE} at a time:</p>
        )}
        {sets.length > 0 && (
          <div className="bt-groups">
            {sets.map((s) =>
              partButton(
                { name: `Set ${s.n}`, key: bigTestSetKey(scope, s.n), words: s.words, list: scopeList?.id },
                `Words ${s.from}–${s.to}`,
                s.n === dueSet
              )
            )}
            {scopeList && sets.length > 1 &&
              partButton({ name: 'All so far', key: bigTestLearnedKey(scope), words: learnedHere, list: scopeList.id }, `${learnedHere.length} words`)}
          </div>
        )}
      </section>
    )
    return (
      <div className="test-all-intro big-test-intro">
        <div className="ta-intro-mascot" aria-hidden>{world.mascot}</div>
        <h1>{info.icon} {info.title}</h1>
        {scopeSwitch}
        <p className="bt-lead">
          {mode === 'spelling'
            ? <>Spell your <strong>{modeCount}</strong> words — listen, then type. Just you, no help.</>
            : mode === 'vocabulary'
            ? <>What do your <strong>{modeCount}</strong> words mean? Pick the right meaning — just you, no help.</>
            : <>Spell your <strong>{modeCount}</strong> words and tell what they mean — just you, no help.</>}
        </p>
        {(best || last) && (
          <div className="bt-history">
            {last && <span>Last time: <strong>{last.correct}/{last.total}</strong> ({dayLabel(last.at)})</span>}
            {best && best !== last && <span>Best: <strong>{best.correct}/{best.total}</strong> {bigTestMedal(best)?.emoji ?? ''}</span>}
          </div>
        )}
        {/* On a study list, the words learned so far come first; the whole list is below. */}
        {scopeList && setPicker}
        {scopeList && <h2 className="bt-whole">The whole list</h2>}
        {groups.length > 0 ? (
          <>
            <p className="bt-choose">Pick a level — the harder words are on their own — or <strong>All {modeCount}</strong>.</p>
            <div className="bt-groups">
              {groups.map((g) => {
                const top = bestBigTest(modeHistory.filter((r) => r.group === groupKey(g)))
                const shut = isBeeLevelLocked(g.level, openLevel)
                return (
                  <button
                    key={g.level}
                    type="button"
                    className={`bt-group bt-level-${g.level} ${top ? 'is-done' : ''} ${shut ? 'is-locked' : ''}`}
                    onClick={() => start(g.words.length, { name: g.name, key: groupKey(g), words: g.words })}
                    disabled={shut}
                  >
                    <span className="bt-group-icon" aria-hidden>{shut ? '🔒' : g.icon}</span>
                    <span className="bt-group-label">{g.name}</span>
                    <span className="bt-group-tag">
                      {shut ? beeLockNote(g.level) : `${g.tag} · ${g.words.length} words`}
                    </span>
                    {!shut && top && (
                      <span className="bt-group-best">
                        Best {top.correct}/{top.total} {bigTestMedal(top)?.emoji ?? ''}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
            <div className="bt-lengths">
              <Button onClick={() => start(modeCount)} variant="primary" size="large">
                All {modeCount}
              </Button>
            </div>
            {!scopeList && setPicker}
            <p className="bt-choose bt-quick-label">Or a quick test:</p>
            <div className="bt-lengths">
              {lengths
                .filter((l) => l !== modeCount)
                .map((l) => (
                  <Button key={l} onClick={() => start(l)} variant="secondary">
                    {l}
                  </Button>
                ))}
            </div>
          </>
        ) : (
          <>
            <p className="bt-choose">How many questions? Pick <strong>All {modeCount}</strong> to test every word.</p>
            <div className="bt-lengths">
              {lengths.map((l) => (
                <Button key={l} onClick={() => start(l)} variant={l === modeCount ? 'primary' : 'secondary'} size="large">
                  {l === modeCount ? `All ${l}` : l}
                </Button>
              ))}
            </div>
            {!scopeList && setPicker}
          </>
        )}
        <button type="button" className="bt-other" onClick={() => setMode(null)}>
          ← Pick a different test
        </button>
      </div>
    )
  }

  // ----- results -----
  if (phase === 'done' && result) {
    const medal = bigTestMedal(result)
    const missed = questions.filter((q) => answers.some((a) => a.wordId === q.word.id && !a.correct))
    const pct = result.total ? Math.round((result.correct / result.total) * 100) : 0
    return (
      <div className="test-completed big-test-done">
        <div className="ta-done-mascot" aria-hidden>{world.mascot}</div>
        <h1>
          🎉 {mode ? bigTestModeInfo(mode).title : 'Big Test'}
          {part ? ` · ${part.name}` : ''} done!
        </h1>
        <div className={`bt-score ${medal ? `bt-${medal.name.toLowerCase()}` : ''}`}>
          {medal && <span className="bt-medal" aria-hidden>{medal.emoji}</span>}
          <span className="bt-score-num">{result.correct}<small>/{result.total}</small></span>
          <span className="bt-score-pct">{pct}%{medal ? ` · ${medal.name}` : ''}</span>
        </div>
        <div className="bt-parts">
          {result.spell.total > 0 && <span>✏️ Spelling <strong>{result.spell.correct}/{result.spell.total}</strong></span>}
          {result.meaning.total > 0 && <span>💬 Meanings <strong>{result.meaning.correct}/{result.meaning.total}</strong></span>}
          {stars > 0 && <span>⭐ +{stars} {stars === 1 ? 'star' : 'stars'}</span>}
        </div>
        <p className="ta-done-line">
          {missed.length === 0
            ? 'Every one right — you know all your words! 🌟'
            : pct >= 70
            ? 'Wonderful work! A few words to practise, and they’ll stick. 💪'
            : 'Brave try! Every test helps the words stick. 💪'}
        </p>

        {missed.length > 0 && (
          <div className="ta-practise">
            <h3>🌱 Words to practise</h3>
            <div className="ta-chips">
              {missed.map((q, i) => (
                <button
                  key={`${q.word.id}-${i}`}
                  className="ta-chip"
                  onClick={() =>
                    speak(q.kind === 'spell' ? `${q.word.word} is spelled ${spellOut(q.word.word)}.` : `${q.word.word} means ${q.word.meaning}`)
                  }
                >
                  {q.word.word} {q.kind === 'meaning' ? '💬' : '✏️'} 🔊
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="test-actions">
          {missed.length > 0 && (
            <Button
              onClick={() => navigate('/review', { state: { missed: missed.map((q) => q.word.id) } })}
              variant="primary"
              icon="🧠"
            >
              Practise the ones I missed
            </Button>
          )}
          <Button onClick={() => setPhase('intro')} variant="secondary">Take it again</Button>
          <Button
            onClick={() => {
              setMode(null)
              setPhase('intro')
            }}
            variant="secondary"
          >
            Try a different test
          </Button>
        </div>
      </div>
    )
  }

  // ----- a question -----
  const q = questions[index]
  if (!q) return null
  const solved = answers.map((a, i) => (a.correct ? i : -1)).filter((i) => i >= 0)

  return (
    <div className="test-all big-test">
      <WordTrail
        total={questions.length}
        current={index}
        solved={solved}
        mascot={world.mascot}
        streak={streak}
        stars={stars}
        unit="Question"
        hideCount
      />

      <div className="test-content">
        <div className="ta-card">
          <Burst trigger={burst} />
          <div className="card-count">
            <TrailCount total={questions.length} current={index} unit="Question" />
          </div>
          <div className="bt-kind">{q.kind === 'spell' ? '✏️ Spell the word' : '💬 What does it mean?'}</div>
          {q.kind === 'spell' ? (
            <>
              <div className="sentence-text">
                {q.word.sentence.replace(new RegExp(escapeForRegExp(q.word.word), 'gi'), '_______')}
              </div>
              <Button onClick={() => ask(q)} variant="secondary" size="small" icon="🔊">Hear it again</Button>
            </>
          ) : (
            <>
              <div className="bt-word">{q.word.word}</div>
              <Button onClick={() => ask(q)} variant="secondary" size="small" icon="🔊">Hear it</Button>
            </>
          )}
        </div>

        {q.kind === 'spell' ? (
          <div className="input-section">
            <SpellingInput
              type="text"
              value={typed}
              onChange={(e) => { if (!flash) setTyped(e.target.value) }}
              onKeyPress={(e) => e.key === 'Enter' && typed.trim() && answer('check')}
              className={`test-input ${flash ? (flash.ok ? 'is-right' : 'is-shown') : ''}`}
              placeholder="Type the missing word..."
              autoFocus
            />
          </div>
        ) : (
          <div className="bt-choices">
            {q.choices?.map((m) => {
              const state = !flash ? '' : m === q.word.meaning ? 'is-right' : m === flash.picked ? 'is-picked' : 'is-dim'
              return (
                <div key={m} className={`bt-choice-row ${state}`}>
                  <button className="bt-choice" disabled={!!flash} onClick={() => answer('check', m)}>
                    {m}
                  </button>
                  {/* Pre-readers choose by ear: every meaning can be heard. */}
                  <button className="bt-hear" aria-label={`Hear: ${m}`} onClick={() => speak(m)}>🔊</button>
                </div>
              )
            })}
          </div>
        )}

        {flash && (
          <div className={`ta-flash ${flash.ok ? 'ok' : 'soft'}`} role="status">
            {flash.ok ? (
              <>{flash.line} ⭐</>
            ) : q.kind === 'spell' ? (
              <>
                <div>{flash.line} It’s <strong>{q.word.word}</strong>.</div>
                <div className="ta-letters" aria-hidden>
                  {[...q.word.word].map((c, i) => (
                    <span key={i} className="ta-letter" style={{ animationDelay: `${i * 0.12}s` }}>{c}</span>
                  ))}
                </div>
              </>
            ) : (
              <div>{flash.line} <strong>{q.word.word}</strong> means: {q.word.meaning}</div>
            )}
          </div>
        )}

        <div className="test-controls">
          {flash ? (
            <Button onClick={() => next()} variant="primary" size="large">Next →</Button>
          ) : (
            <>
              {q.kind === 'spell' && (
                <Button onClick={() => answer('check')} variant="primary" size="large" disabled={!typed.trim()}>
                  Check it! →
                </Button>
              )}
              <Button onClick={() => answer('stuck')} variant="secondary" icon="🤔">Stuck?</Button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

export default BigTest
