import { beforeEach, describe, expect, it } from 'vitest'
import {
  BEE_PLAN_KEY,
  addDays,
  daysBetween,
  freezeTargets,
  getBeePlan,
  isListTestDue,
  noteListTest,
  noteRehearsal,
  noteReviewDone,
  planCalendar,
  planDay,
  planStats,
  polishDays,
  startBeePlan,
  type BeePlan,
} from '@/services/beePlan'
import { chapterWords, chaptersRead, markChallenged, markChapterRead, getNovelProgress } from '@/services/novels'
import { pickRehearsalWords } from '@/pages/BeePlan/Rehearsal'
import { buildChallenge } from '@/pages/BeePlan/ChapterChallenge'
import { USER_KEYS } from '@/services/persistence/userKeys'
import type { Word } from '@/services/wordBank'

const plan = (over: Partial<BeePlan> = {}): BeePlan => ({
  beeDate: '2027-01-12',
  list: 'test-list',
  books: true,
  series: 'lydia-hart',
  createdOn: '2026-12-20',
  startWordsLeft: 200,
  startChaptersLeft: 40,
  days: {},
  ...over,
})

const facts = (over = {}) => ({ wordsLeft: 200, learnedToday: 0, chaptersLeft: 40, chaptersToday: 0, reviewDone: false, ...over })

const word = (id: string, text: string, difficulty: 1 | 2 | 3 = 1): Word => ({
  id,
  word: text,
  meaning: `the meaning of ${text}`,
  sentence: `A sentence with ${text}.`,
  difficulty,
  category: 'test',
})

beforeEach(() => localStorage.clear())

describe('bee plan days', () => {
  it('counts days and adds them across a month and a year', () => {
    expect(daysBetween('2026-12-20', '2027-01-12')).toBe(23)
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(daysBetween('2027-01-12', '2027-01-10')).toBe(-2)
  })

  it('keeps three days for polishing on a plan of ten days or more', () => {
    expect(polishDays({ createdOn: '2026-12-20', beeDate: '2027-01-12' })).toBe(3)
    expect(polishDays({ createdOn: '2027-01-06', beeDate: '2027-01-12' })).toBe(1)
    expect(polishDays({ createdOn: '2027-01-10', beeDate: '2027-01-12' })).toBe(0)
  })
})

describe('the plan for a day', () => {
  it('spreads the words and chapters over the learning days, keeping the polish days free', () => {
    // 23 days to go, 3 for polishing: 20 learning days.
    const day = planDay(plan(), facts(), '2026-12-20')
    expect(day.phase).toBe('learn')
    expect(day.daysToGo).toBe(23)
    expect(day.tasks.map((t) => [t.id, t.goal])).toEqual([
      ['learn', 10],
      ['read', 2],
      ['review', 1],
      ['test', 1],
      ['rehearse', 1],
    ])
    expect(day.pace).toBe('on-track')
  })

  it('does not shrink today’s goal as words are learned', () => {
    const day = planDay(plan(), facts({ wordsLeft: 194, learnedToday: 6 }), '2026-12-20')
    expect(day.tasks[0]).toEqual({ id: 'learn', done: 6, goal: 10 })
  })

  it('spreads a missed day over the days left and says the child is behind', () => {
    // Two days in, nothing learned: 200 words over 18 learning days.
    const day = planDay(plan(), facts(), '2026-12-22')
    expect(day.tasks[0].goal).toBe(12)
    expect(day.pace).toBe('behind')
    expect(day.behindBy).toBe(20)
  })

  it('says a child who did extra is ahead', () => {
    const day = planDay(plan(), facts({ wordsLeft: 150 }), '2026-12-22')
    expect(day.pace).toBe('ahead')
  })

  it('uses the target frozen for the day', () => {
    const day = planDay(plan({ days: { '2026-12-22': { words: 10, chapters: 2 } } }), facts(), '2026-12-22')
    expect(day.tasks[0].goal).toBe(10)
    expect(day.tasks[1].goal).toBe(2)
  })

  it('asks for two rehearsals and only the leftovers on the polishing days', () => {
    const done = planDay(plan(), facts({ wordsLeft: 0, chaptersLeft: 0 }), '2027-01-10')
    expect(done.phase).toBe('polish')
    expect(done.tasks.map((t) => [t.id, t.goal])).toEqual([
      ['review', 1],
      ['test', 1],
      ['rehearse', 2],
    ])
    const left = planDay(plan(), facts({ wordsLeft: 5, chaptersLeft: 0 }), '2027-01-10')
    expect(left.tasks[0]).toEqual({ id: 'learn', done: 0, goal: 3 })
  })

  it('leaves the books out when the plan doesn’t include them', () => {
    const day = planDay(plan({ books: false }), facts(), '2026-12-20')
    expect(day.tasks.map((t) => t.id)).toEqual(['learn', 'review', 'test', 'rehearse'])
  })

  it('has no tasks on bee day or after it', () => {
    expect(planDay(plan(), facts(), '2027-01-12')).toMatchObject({ phase: 'beeDay', tasks: [] })
    expect(planDay(plan(), facts(), '2027-01-13')).toMatchObject({ phase: 'after', tasks: [] })
  })

  it('flags a plan that needs a lot of words a day', () => {
    expect(planDay(plan({ startWordsLeft: 3000 }), facts({ wordsLeft: 3000 }), '2026-12-20').heavy).toBe(true)
  })

  it('counts a review as done when nothing was waiting', () => {
    expect(planDay(plan(), facts({ reviewDone: true }), '2026-12-20').tasks[2].done).toBe(1)
  })
})

describe('the plan calendar', () => {
  const history = {
    learnedOn: { '2026-12-20': 10, '2026-12-21': 4 },
    readOn: { '2026-12-20': 2 },
  }
  const logged = plan({
    days: {
      '2026-12-20': { words: 10, chapters: 2, review: true, rehearsals: 1 },
      '2026-12-21': { words: 10, chapters: 2 },
    },
  })

  it('marks each day from the plan’s first to the bee', () => {
    const cells = planCalendar(logged, history, '2026-12-23')
    expect(cells).toHaveLength(24)
    expect(cells.slice(0, 4).map((c) => c.state)).toEqual(['full', 'some', 'missed', 'today'])
    expect(cells[4].state).toBe('future')
    expect(cells[23]).toEqual({ day: '2027-01-12', state: 'bee' })
  })

  it('counts the days fully done and the days with some work', () => {
    const cells = planCalendar(logged, history, '2026-12-23')
    expect(planStats(cells, '2026-12-23')).toEqual({ daysGone: 3, fullDays: 1, workedDays: 2 })
  })
})

describe('the plan’s log', () => {
  it('is saved for the child, and synced with their other things', () => {
    expect(USER_KEYS).toContain(BEE_PLAN_KEY)
    startBeePlan({ beeDate: '2027-01-12', list: 'test-list', books: true, wordsLeft: 200, chaptersLeft: 40 }, '2026-12-20')
    expect(getBeePlan()).toMatchObject({ beeDate: '2027-01-12', createdOn: '2026-12-20', startWordsLeft: 200 })
  })

  it('moves a plan reading the old spy books over to Jude Mercer', () => {
    localStorage.setItem(BEE_PLAN_KEY, JSON.stringify({ beeDate: '2027-01-12', createdOn: '2026-12-20', list: 'champions-2027', series: 'micah-reed' }))
    expect(getBeePlan()?.series).toBe('jude-mercer')
  })

  it('freezes the day’s targets once, and notes reviews and rehearsals', () => {
    startBeePlan({ beeDate: '2027-01-12', list: 'test-list', books: true, wordsLeft: 200, chaptersLeft: 40 }, '2026-12-20')
    freezeTargets(10, 2, '2026-12-20')
    freezeTargets(8, 1, '2026-12-20')
    noteReviewDone('2026-12-20')
    noteRehearsal(7, '2026-12-20')
    noteRehearsal(5, '2026-12-20')
    expect(getBeePlan()!.days['2026-12-20']).toEqual({ words: 10, chapters: 2, review: true, tests: 0, rehearsals: 2 })
    expect(getBeePlan()!.bestRehearsal).toBe(7)
  })

  it('keeps the days gone by when the plan changes, but plans today afresh', () => {
    startBeePlan({ beeDate: '2027-01-12', list: 'test-list', books: true, wordsLeft: 200, chaptersLeft: 40 }, '2026-12-20')
    freezeTargets(10, 2, '2026-12-20')
    noteReviewDone('2026-12-20')
    startBeePlan({ beeDate: '2027-01-20', list: 'test-list', books: false, wordsLeft: 190, chaptersLeft: 40 }, '2026-12-20')
    const saved = getBeePlan()!
    expect(saved.days['2026-12-20']).toEqual({ review: true, tests: 0 })
    expect(saved.startChaptersLeft).toBe(0)
  })

  it('notes nothing without a plan', () => {
    noteReviewDone('2026-12-20')
    expect(localStorage.getItem(BEE_PLAN_KEY)).toBeNull()
  })
})

describe('a test on the learned words every day', () => {
  const start = () => startBeePlan({ beeDate: '2027-01-12', list: 'test-list', books: false, wordsLeft: 200, chaptersLeft: 0 }, '2026-12-20')
  const testTask = (on: string) => planDay(getBeePlan()!, facts(), on).tasks.find((t) => t.id === 'test')

  it('is asked for each day, and done once a test on the plan’s list is finished', () => {
    start()
    expect(testTask('2026-12-20')).toEqual({ id: 'test', done: 0, goal: 1 })
    noteListTest('another-list', '2026-12-20')
    expect(isListTestDue('test-list', '2026-12-20')).toBe(true)
    noteListTest('test-list', '2026-12-20')
    expect(testTask('2026-12-20')).toEqual({ id: 'test', done: 1, goal: 1 })
    expect(isListTestDue('test-list', '2026-12-20')).toBe(false)
    // The next day wants its own.
    expect(isListTestDue('test-list', '2026-12-21')).toBe(true)
    expect(testTask('2027-01-10')).toEqual({ id: 'test', done: 0, goal: 1 })
    expect(isListTestDue('test-list', '2027-01-12')).toBe(false)
  })

  it('needs the test for a day to be fully done, but leaves days from before the test was asked for as they were', () => {
    const done = { words: 10, chapters: 0, review: true, rehearsals: 1 }
    const p = plan({ books: false, days: { '2026-12-20': done, '2026-12-21': { ...done, tests: 0 }, '2026-12-22': { ...done, tests: 1 } } })
    const learnedOn = { '2026-12-20': 10, '2026-12-21': 10, '2026-12-22': 10 }
    const cells = planCalendar(p, { learnedOn, readOn: {} }, '2026-12-23')
    expect(cells.slice(0, 3).map((c) => c.state)).toEqual(['full', 'some', 'full'])
  })
})

describe('reading for the plan', () => {
  it('remembers the day each chapter was read', () => {
    markChapterRead('lydia-hart-1', 1)
    markChapterRead('lydia-hart-2', 3)
    const read = chaptersRead()
    expect(read.total).toBe(2)
    expect(Object.values(read.byDay)).toEqual([2])
  })

  it('pays a chapter challenge’s stars the first time only', () => {
    expect(markChallenged('lydia-hart-1', 4)).toBe(true)
    expect(markChallenged('lydia-hart-1', 4)).toBe(false)
    expect(getNovelProgress()['lydia-hart-1'].challenged).toEqual([4])
  })

  it('finds a chapter’s words once each, with the story’s sentence blanked', () => {
    const words = { zorple: word('t-1', 'zorple'), blim: word('t-2', 'blim') }
    const text = '# Chapter 1\n\nLydia saw a **zorple** on the porch. It was very **blim**!\n\nThen another **zorple** came.'
    const found = chapterWords(text, (bold) => words[bold.toLowerCase() as keyof typeof words])
    expect(found.map((f) => f.word.word)).toEqual(['zorple', 'blim'])
    expect(found[0].sentence).toBe('Lydia saw a _____ on the porch.')
    expect(found[1].sentence).toBe('It was very _____!')
  })
})

describe('the bee plan games', () => {
  const learned = Array.from({ length: 20 }, (_, i) => word(`t-${i}`, `wug${i}`, ((i % 3) + 1) as 1 | 2 | 3))

  it('rehearses twelve learned words, tricky ones first in, easiest to hardest', () => {
    const picked = pickRehearsalWords(learned, (id) => id === 't-5' || id === 't-7')
    expect(picked).toHaveLength(12)
    expect(picked.map((w) => w.id)).toEqual(expect.arrayContaining(['t-5', 't-7']))
    expect(picked.every((w) => learned.includes(w))).toBe(true)
    const levels = picked.map((w) => w.difficulty)
    expect(levels).toEqual([...levels].sort())
  })

  it('builds a chapter challenge that takes turns between meanings and spellings', () => {
    const found = learned.slice(0, 8).map((w) => ({ word: w, sentence: `A _____ here.` }))
    const qs = buildChallenge(found)
    expect(qs).toHaveLength(6)
    expect(qs.map((q) => q.kind)).toEqual(['meaning', 'spell', 'meaning', 'spell', 'meaning', 'spell'])
    for (const q of qs.filter((q) => q.kind === 'meaning')) {
      expect(q.options).toHaveLength(4)
      expect(q.options).toContain(q.word.word)
    }
  })

  it('asks only spellings when a chapter has too few words to choose from', () => {
    const qs = buildChallenge(learned.slice(0, 2).map((w) => ({ word: w, sentence: '_____' })))
    expect(qs.map((q) => q.kind)).toEqual(['spell', 'spell'])
  })
})
