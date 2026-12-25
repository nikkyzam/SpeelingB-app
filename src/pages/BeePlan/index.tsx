import React, { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useProgress } from '../../contexts/ProgressContext'
import Button from '../../components/common/Button'
import { wordBank } from '../../services/wordBank'
import { PRIVATE_LISTS } from '../../services/wordLists'
import { SERIES, chaptersRead, getNovelProgress, seriesInfo, totalChapters } from '../../services/novels'
import {
  DEFAULT_BEE_DATE,
  HEAVY_WORDS_A_DAY,
  addDays,
  daysBetween,
  getBeePlan,
  longDay,
  polishDays,
  startBeePlan,
  stopBeePlan,
  taskMet,
  today,
  type CalendarCell,
  type PlanTask,
} from '../../services/beePlan'
import { BIG_TEST_SET_SIZE } from '../../services/progress/bigTest'
import useBeePlan, { type BeePlanState } from '../../hooks/useBeePlan'
import './BeePlan.css'

const LEVELS = [
  { level: 1 as const, label: '🐝 One Bee' },
  { level: 2 as const, label: '🐝🐝 Two Bee' },
  { level: 3 as const, label: '🐝🐝🐝 Three Bee' },
]

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** The tips a pronouncer would want every speller to know. */
const BEE_TIPS = [
  'Listen to the whole word. Ask the pronouncer to say it again — that’s allowed!',
  'Ask for the definition and a sentence. They help you picture the right word.',
  'Say the word, spell it slowly, then say the word again.',
  'Picture the word written down before you start. You can’t change letters once you’ve said them.',
  'Breathe. Take your time — there’s no prize for spelling fast.',
]

// ----- setting the plan up -----

const PlanSetup: React.FC<{ onDone: () => void; onCancel?: () => void }> = ({ onDone, onCancel }) => {
  const { learningFlow } = useProgress()
  const existing = getBeePlan()
  const lists = PRIVATE_LISTS.filter((l) => wordBank.hasList(l.id))
  const chosen = learningFlow.getWordList()
  const [list, setList] = useState<string>(
    existing?.list && wordBank.hasList(existing.list)
      ? existing.list
      : chosen && wordBank.hasList(chosen)
      ? chosen
      : lists[lists.length - 1]?.id ?? ''
  )
  const [startLevel, setStartLevel] = useState<1 | 2 | 3>(() => learningFlow.getListStartLevel(list || null))
  const [beeDate, setBeeDate] = useState(existing?.beeDate ?? DEFAULT_BEE_DATE)
  // Which story series to read along: the plan's, else Lydia Hart; '' for none.
  const [series, setSeries] = useState<string>(existing ? (existing.books ? existing.series : '') : 'lydia-hart')
  const books = series !== ''
  const on = today()
  const tomorrow = addDays(on, 1)
  const dateOk = /^\d{4}-\d{2}-\d{2}$/.test(beeDate) && beeDate > on

  const preview = useMemo(() => {
    if (!list || !dateOk) return null
    const learned = new Set(learningFlow.getWordsLearnedTotal())
    const scope = wordBank.getLearningList([], list, startLevel)
    const wordsLeft = scope.filter((w) => !learned.has(w.id)).length
    const chaptersLeft = books ? Math.max(0, totalChapters(series) - chaptersRead(getNovelProgress(), series).total) : 0
    const polish = polishDays({ createdOn: on, beeDate })
    const learnDays = Math.max(1, daysBetween(on, beeDate) - polish)
    return {
      scope: scope.length,
      wordsLeft,
      chaptersLeft,
      polish,
      days: daysBetween(on, beeDate),
      words: Math.ceil(wordsLeft / learnDays),
      chapters: books ? Math.ceil(chaptersLeft / learnDays) : 0,
    }
  }, [list, startLevel, beeDate, books, series, dateOk, learningFlow, on])

  const pickList = (id: string) => {
    setList(id)
    setStartLevel(learningFlow.getListStartLevel(id))
  }

  const start = () => {
    if (!preview || !list) return
    // The plan teaches its own list, from the level it starts at.
    if (learningFlow.getWordList() !== list) learningFlow.setWordList(list)
    if (learningFlow.getListStartLevel(list) !== startLevel) learningFlow.setListStartLevel(list, startLevel)
    startBeePlan({ beeDate, list, books, series: books ? series : undefined, wordsLeft: preview.wordsLeft, chaptersLeft: preview.chaptersLeft })
    onDone()
  }

  if (lists.length === 0) {
    return (
      <section className="bp-card">
        <h2>Your study lists are on their way</h2>
        <p className="bp-note">The bee plan uses the 2026 School Bee or 2027 Champions list. They load once you’re signed in and online.</p>
      </section>
    )
  }

  return (
    <section className="bp-card bp-setup">
      <h2>{existing ? 'Change my plan' : 'Make my bee plan'}</h2>

      <label className="bp-field">
        <span>📅 When is the bee?</span>
        <input type="date" value={beeDate} min={tomorrow} onChange={(e) => setBeeDate(e.target.value)} />
      </label>
      {!dateOk && <p className="bp-warn">Pick a day after today.</p>}

      <fieldset className="bp-field">
        <legend>📝 Which words?</legend>
        <div className="bp-choices">
          {lists.map((l) => (
            <button key={l.id} type="button" className="bp-choice" aria-pressed={list === l.id} onClick={() => pickList(l.id)}>
              {l.icon} {l.title}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="bp-field">
        <legend>🚩 Start at</legend>
        <div className="bp-choices">
          {LEVELS.map((l) => (
            <button key={l.level} type="button" className="bp-choice" aria-pressed={startLevel === l.level} onClick={() => setStartLevel(l.level)}>
              {l.label}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="bp-field">
        <legend>📚 Read along with</legend>
        <div className="bp-choices">
          {SERIES.map((sr) => (
            <button key={sr.id} type="button" className="bp-choice" aria-pressed={series === sr.id} onClick={() => setSeries(sr.id)}>
              {sr.icon} {sr.title}
            </button>
          ))}
          <button type="button" className="bp-choice" aria-pressed={series === ''} onClick={() => setSeries('')}>
            No books
          </button>
        </div>
      </fieldset>

      {preview && (
        <div className="bp-preview" aria-live="polite">
          <p>
            <strong>{plural(preview.days, 'day')}</strong> to go and <strong>{plural(preview.wordsLeft, 'word')}</strong> left to learn
            {preview.wordsLeft < preview.scope ? ` (of ${preview.scope})` : ''}.
          </p>
          <p>
            That’s about <strong>{plural(preview.words, 'new word')}</strong>
            {books && preview.chaptersLeft > 0 && <> and <strong>{plural(preview.chapters, 'chapter')}</strong></>} a day
            {preview.polish > 0 ? `, with the last ${plural(preview.polish, 'day')} kept for polishing.` : '.'}
          </p>
          {preview.words > HEAVY_WORDS_A_DAY && (
            <p className="bp-warn">
              That’s a lot of words each day. A grown-up might start at a later Bee level, or the plan can cover as many as it can
              — every word learned still counts on bee day.
            </p>
          )}
        </div>
      )}

      <div className="bp-actions">
        <Button variant="primary" size="large" icon="🐝" disabled={!preview} onClick={start}>
          {existing ? 'Save my plan' : 'Start my plan'}
        </Button>
        {onCancel && (
          <Button variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </section>
  )
}

// ----- the plan, day by day -----

const TASK_TEXT: Record<PlanTask['id'], { icon: string; label: (t: PlanTask, series: string, testName: string) => string; go: string }> = {
  learn: { icon: '📖', label: (t) => `Learn ${plural(t.goal, 'new word')}`, go: 'Learn' },
  read: { icon: '📚', label: (t, series) => `Read ${plural(t.goal, 'chapter')} of ${seriesInfo(series)?.title ?? 'your books'}`, go: 'Read' },
  review: { icon: '🔁', label: () => 'Review your words', go: 'Review' },
  test: { icon: '🏅', label: (_t, _series, testName) => `Take today’s ${testName}`, go: 'Test' },
  rehearse: { icon: '🎤', label: (t) => (t.goal > 1 ? `Rehearse on the bee stage ${t.goal} times` : 'Rehearse on the bee stage'), go: 'Rehearse' },
}

const CELL_TEXT: Record<CalendarCell['state'], string> = {
  full: 'all done',
  some: 'some done',
  missed: 'missed',
  today: 'today',
  future: 'coming up',
  bee: 'bee day',
}

const Honeycomb: React.FC<{ cells: CalendarCell[] }> = ({ cells }) => (
  <div className="bp-comb" role="list" aria-label="My plan, day by day">
    {cells.map((c) => {
      const date = new Date(`${c.day}T12:00:00`)
      return (
        <div
          key={c.day}
          role="listitem"
          className={`bp-cell is-${c.state}`}
          aria-label={`${date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}: ${CELL_TEXT[c.state]}`}
          title={c.of ? `${c.met} of ${c.of} done` : CELL_TEXT[c.state]}
        >
          <span className="bp-cell-day">{c.state === 'bee' ? '🏆' : date.getDate()}</span>
        </div>
      )
    })}
  </div>
)

const PlanDashboard: React.FC<{ state: BeePlanState; onEdit: () => void }> = ({ state, onEdit }) => {
  const navigate = useNavigate()
  const { plan, day, stats } = state
  const planList = PRIVATE_LISTS.find((l) => l.id === plan.list)
  const testName = planList?.testName ?? 'Big Test'
  const listTitle = planList?.title ?? 'study list'
  const done = day.tasks.filter(taskMet).length
  const honey = day.tasks.length ? Math.round((done / day.tasks.length) * 100) : 100

  const go = (id: PlanTask['id']) => {
    if (id === 'learn') navigate('/learn')
    else if (id === 'read') navigate(state.nextChapter ? `/novels/${state.nextChapter.bookId}/${state.nextChapter.n}` : '/novels')
    else if (id === 'review') navigate('/review')
    else if (id === 'test') navigate(`/big-test?list=${plan.list}`)
    else navigate('/bee-plan/rehearsal')
  }

  return (
    <>
      <section className={`bp-card bp-hero phase-${day.phase}`}>
        {day.phase === 'beeDay' ? (
          <>
            <div className="bp-count">🏆</div>
            <h2>Today is bee day!</h2>
            <p className="bp-verse">
              “Be strong and of a good courage; be not afraid, neither be thou dismayed: for the LORD thy God is with thee whithersoever
              thou goest.” <cite>Joshua 1:9</cite>
            </p>
            <p className="bp-note">Eat a good breakfast, take a deep breath, and remember every word you’ve worked for. We’re proud of you!</p>
          </>
        ) : day.phase === 'after' ? (
          <>
            <div className="bp-count">🎉</div>
            <h2>The bee was {longDay(plan.beeDate)}</h2>
            <p className="bp-note">
              You learned {plural(state.learned.length, 'word')} and read {plural(state.chaptersDone, 'chapter')}. Every one of them is
              still yours. Got another bee coming up?
            </p>
            <Button variant="primary" icon="📅" onClick={onEdit}>Plan the next bee</Button>
          </>
        ) : (
          <>
            <div className="bp-count" aria-hidden>{day.daysToGo}</div>
            <h2>{day.daysToGo === 1 ? 'The bee is tomorrow!' : `${day.daysToGo} days to the bee`}</h2>
            <p className="bp-sub">{longDay(plan.beeDate)} · {listTitle}</p>
            {day.phase === 'polish' && (
              <p className="bp-phase">✨ Polishing days: sharpen the words you know, rehearse, and rest well.</p>
            )}
          </>
        )}
      </section>

      {day.tasks.length > 0 && (
        <section className="bp-card">
          <div className="bp-today-head">
            <h2>Today’s plan</h2>
            <div className="bp-jar" aria-label={`${done} of ${day.tasks.length} done today`}>
              <div className="bp-jar-honey" style={{ height: `${honey}%` }} />
              <span>{done}/{day.tasks.length}</span>
            </div>
          </div>
          {!state.listReady && <p className="bp-note">Loading your words…</p>}
          <ul className="bp-tasks">
            {day.tasks.map((t) => {
              const text = TASK_TEXT[t.id]
              const met = taskMet(t)
              return (
                <li key={t.id} className={`bp-task ${met ? 'is-done' : ''}`}>
                  <span className="bp-task-icon" aria-hidden>{met ? '✅' : text.icon}</span>
                  <span className="bp-task-text">
                    {text.label(t, plan.series, testName)}
                    {t.goal > 1 && (
                      <span className="bp-bar" aria-hidden>
                        <span style={{ width: `${Math.min(100, (t.done / t.goal) * 100)}%` }} />
                      </span>
                    )}
                    <span className="bp-task-count">
                      {met ? 'Done!' : t.goal > 1 ? `${Math.min(t.done, t.goal)} of ${t.goal}` : 'To do'}
                    </span>
                  </span>
                  <Button size="small" variant={met ? 'secondary' : 'primary'} onClick={() => go(t.id)}>
                    {met ? 'More' : text.go}
                  </Button>
                </li>
              )
            })}
          </ul>
          {done === day.tasks.length && <p className="bp-cheer">🍯 Your honey jar is full today. Well done!</p>}
          {day.heavy && (
            <p className="bp-warn">
              That’s a big day of words. Do what you can — the plan spreads the rest over the days that are left.
            </p>
          )}
        </section>
      )}

      {day.phase !== 'after' && (
        <section className="bp-card">
          <h2>How it’s going</h2>
          <div className="bp-stats">
            <div>
              <strong>{state.learned.length}</strong>
              <span>of {state.scope.length || '…'} words learned</span>
            </div>
            {plan.books && (
              <div>
                {/* Counts up only: a total like "of 40" makes the books feel like a mountain. */}
                <strong>{state.chaptersDone}</strong>
                <span>{state.chaptersDone === 1 ? 'chapter' : 'chapters'} read so far</span>
              </div>
            )}
            {stats.daysGone > 0 && (
              <div>
                <strong>{stats.fullDays}</strong>
                <span>of {plural(stats.daysGone, 'day')} fully done</span>
              </div>
            )}
          </div>
          {state.listReady && state.wordsLeft > 0 && (
            <p className={`bp-pace is-${day.pace}`}>
              {day.pace === 'ahead'
                ? `🚀 You’re ahead of your plan by ${plural(-day.behindBy, 'word')}!`
                : day.pace === 'behind'
                ? `🐢 ${plural(day.behindBy, 'word')} to catch up — the plan has spread them over the days left. You can do it!`
                : '🎯 Right on track. Keep going!'}
            </p>
          )}
          {state.listReady && state.wordsLeft === 0 && <p className="bp-pace is-ahead">🌟 Every word on your plan is learned!</p>}
          <Honeycomb cells={state.calendar} />
          <p className="bp-legend">
            <span className="bp-key is-full" /> all done <span className="bp-key is-some" /> some done <span className="bp-key is-missed" /> missed
          </p>
        </section>
      )}

      <section className="bp-card">
        <h2>🎮 Bee practice games</h2>
        <div className="bp-games">
          <button type="button" className="bp-game" onClick={() => navigate('/bee-plan/rehearsal')}>
            <span className="bp-game-icon">🎤</span>
            <strong>Bee Stage Rehearsal</strong>
            <span>Ask for the definition and a sentence, just like the real bee{plan.bestRehearsal ? ` · best ${plan.bestRehearsal}` : ''}</span>
          </button>
          <button
            type="button"
            className="bp-game"
            onClick={() => navigate(state.nextChapter ? `/novels/${state.nextChapter.bookId}/${state.nextChapter.n}` : '/novels')}
          >
            <span className="bp-game-icon">🔎</span>
            <strong>Chapter Challenge</strong>
            <span>Finish a chapter, then spell and match its bold words</span>
          </button>
          <button type="button" className="bp-game" onClick={() => navigate('/tournament')}>
            <span className="bp-game-icon">🏆</span>
            <strong>Grand Bee</strong>
            <span>Five rounds, two wings, a cup to win</span>
          </button>
          <button type="button" className="bp-game" onClick={() => go('test')}>
            <span className="bp-game-icon">🎓</span>
            <strong>{testName}</strong>
            <span>Every word you’ve learned so far, in sets of {BIG_TEST_SET_SIZE}</span>
          </button>
        </div>
      </section>

      <section className="bp-card">
        <h2>💡 Bee-day tips</h2>
        <ul className="bp-tips">
          {BEE_TIPS.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </section>

      <div className="bp-actions">
        <Button variant="secondary" icon="✏️" onClick={onEdit}>Change my plan</Button>
      </div>
    </>
  )
}

/** `/bee-plan`: a plan for a real spelling bee on a set day, and how it's going. */
const BeePlanPage: React.FC = () => {
  const navigate = useNavigate()
  const state = useBeePlan()
  const [editing, setEditing] = useState(false)

  return (
    <div className="bee-plan-page">
      <div className="bp-topbar">
        <Button variant="secondary" size="small" onClick={() => navigate('/spelling')}>← Spelling</Button>
        <h1>🗓️ My Bee Plan</h1>
      </div>
      {/* Signed out there are no study lists, and the setup says so. */}
      {!state || editing ? (
        <>
          {!state && (
            <p className="bp-lead">
              Got a spelling bee coming up? Tell us the day, and every day we’ll show you how many words to learn, which chapters to
              read and when to practise — so you’re ready to shine.
            </p>
          )}
          <PlanSetup onDone={() => setEditing(false)} onCancel={state ? () => setEditing(false) : undefined} />
          {state && editing && (
            <div className="bp-actions">
              <Button
                variant="secondary"
                onClick={() => {
                  if (window.confirm('Stop this bee plan? The words and chapters you finished stay learned.')) {
                    stopBeePlan()
                    setEditing(false)
                  }
                }}
              >
                Stop my plan
              </Button>
            </div>
          )}
        </>
      ) : (
        <PlanDashboard state={state} onEdit={() => setEditing(true)} />
      )}
    </div>
  )
}

export default BeePlanPage
