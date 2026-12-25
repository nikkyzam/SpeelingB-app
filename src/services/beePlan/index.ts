/**
 * A child's plan for a real spelling bee on a set date: learn every word on
 * their study list, read a series of story books, review, and rehearse on stage,
 * a little every day, with the last few days kept for polishing.
 *
 * The plan is kept honest without the child having to tick anything:
 * - words learned each day come from `learningProgress.wordLearnedDates`
 * - chapters read each day come from `novel_progress` `readOn`
 * - reviews, tests, rehearsals and chapter challenges are noted here as they happen.
 *
 * Today's targets are worked out again each day from what is left, so a missed
 * day spreads over the days that remain instead of piling up on one. The
 * target a day started with is frozen in the log, so the calendar judges each
 * past day by what was asked of it.
 */
import { localDay } from '../progress/ReviewSchedule'

export const BEE_PLAN_KEY = 'bee_plan'
export const BEE_PLAN_EVENT = 'beePlanUpdated'
/** The bee this plan was first made for: 12 January 2027. */
export const DEFAULT_BEE_DATE = '2027-01-12'
/** More new words a day than this is a lot for a child; the plan says so. */
export const HEAVY_WORDS_A_DAY = 40

export type Day = string // local YYYY-MM-DD

export interface PlanDayLog {
  /** The day's targets, frozen the first time the day was planned. */
  words?: number
  chapters?: number
  review?: boolean
  /** Tests taken on the list's learned words. Set (to 0) once a day asks for one: days before the test was part of the plan have none. */
  tests?: number
  rehearsals?: number
  challenges?: number
}

export interface BeePlan {
  beeDate: Day
  list: string
  books: boolean
  /** The story series read along (see services/novels SERIES). */
  series: string
  createdOn: Day
  /** Words and chapters left when the plan was made: the even pace is measured from these. */
  startWordsLeft: number
  startChaptersLeft: number
  /** Best rehearsal: words spelled in one go. */
  bestRehearsal?: number
  days: Record<Day, PlanDayLog>
}

// ----- days -----

const toUtc = (day: Day): number => {
  const [y, m, d] = day.split('-').map(Number)
  return Date.UTC(y, (m || 1) - 1, d || 1)
}

/** Whole days from `a` to `b` (negative when `b` is earlier). */
export const daysBetween = (a: Day, b: Day): number => Math.round((toUtc(b) - toUtc(a)) / 86_400_000)

export const addDays = (day: Day, n: number): Day => {
  const d = new Date(toUtc(day) + n * 86_400_000)
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`
}

export const isDay = (s: unknown): s is Day => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s)

export const today = (): Day => localDay(new Date())

/** "Tuesday, 12 January" — how the plan names the bee day. */
export const longDay = (day: Day): string =>
  new Date(toUtc(day)).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })

// ----- storage -----

export function getBeePlan(): BeePlan | null {
  try {
    const saved = JSON.parse(localStorage.getItem(BEE_PLAN_KEY) || 'null')
    if (!saved || typeof saved !== 'object' || !isDay(saved.beeDate) || !isDay(saved.createdOn) || typeof saved.list !== 'string') {
      return null
    }
    return {
      beeDate: saved.beeDate,
      list: saved.list,
      books: saved.books !== false,
      // Plans made before there was a choice read the Lydia Hart books.
      // Plans saved before the spy books were rewritten named the old series.
      series: saved.series === 'micah-reed' ? 'jude-mercer' : typeof saved.series === 'string' && saved.series ? saved.series : 'lydia-hart',
      createdOn: saved.createdOn,
      startWordsLeft: Math.max(0, Number(saved.startWordsLeft) || 0),
      startChaptersLeft: Math.max(0, Number(saved.startChaptersLeft) || 0),
      bestRehearsal: Number(saved.bestRehearsal) || 0,
      days: saved.days && typeof saved.days === 'object' && !Array.isArray(saved.days) ? saved.days : {},
    }
  } catch {
    return null
  }
}

const save = (plan: BeePlan | null) => {
  try {
    if (plan) localStorage.setItem(BEE_PLAN_KEY, JSON.stringify(plan))
    else localStorage.removeItem(BEE_PLAN_KEY)
    window.dispatchEvent(new Event(BEE_PLAN_EVENT))
  } catch {
    // Storage full or blocked: the plan still shows for this visit.
  }
}

export interface NewPlan {
  beeDate: Day
  list: string
  books: boolean
  series?: string
  wordsLeft: number
  chaptersLeft: number
}

/** Start a plan (or start again with new settings). The log carries over, so past days still count. */
export function startBeePlan(p: NewPlan, on: Day = today()): BeePlan {
  const old = getBeePlan()
  const plan: BeePlan = {
    beeDate: p.beeDate,
    list: p.list,
    books: p.books,
    series: p.series ?? 'lydia-hart',
    createdOn: on,
    startWordsLeft: p.wordsLeft,
    startChaptersLeft: p.books ? p.chaptersLeft : 0,
    bestRehearsal: old?.bestRehearsal ?? 0,
    // Today's frozen targets belong to the old settings.
    days: old ? { ...old.days, [on]: { ...old.days[on], words: undefined, chapters: undefined } } : {},
  }
  save(plan)
  return plan
}

export const stopBeePlan = () => save(null)

const updateDay = (fn: (log: PlanDayLog, plan: BeePlan) => PlanDayLog, on: Day = today()): void => {
  const plan = getBeePlan()
  if (!plan) return
  save({ ...plan, days: { ...plan.days, [on]: fn({ ...plan.days[on] }, plan) } })
}

/** The day's targets, kept the first time they are worked out. */
export function freezeTargets(words: number, chapters: number, on: Day = today()): void {
  const plan = getBeePlan()
  if (!plan) return
  const log = plan.days[on]
  if (log?.words !== undefined && log?.chapters !== undefined && log?.tests !== undefined) return
  updateDay((l) => ({ ...l, words: l.words ?? words, chapters: l.chapters ?? chapters, tests: l.tests ?? 0 }), on)
}

/** The review was done today (called by LearningFlow.markReviewDone). */
export function noteReviewDone(on: Day = today()): void {
  const plan = getBeePlan()
  if (!plan || plan.days[on]?.review) return
  updateDay((l) => ({ ...l, review: true }), on)
}

/** A test on `list`'s learned words was finished (a set of them, or all so far). Another list's test is not the plan's. */
export function noteListTest(list: string, on: Day = today()): void {
  if (getBeePlan()?.list !== list) return
  updateDay((l) => ({ ...l, tests: (l.tests ?? 0) + 1 }), on)
}

/** The plan still wants a test on `list`'s learned words today. */
export function isListTestDue(list: string, on: Day = today()): boolean {
  const plan = getBeePlan()
  return !!plan && plan.list === list && on < plan.beeDate && !plan.days[on]?.tests
}

/** A rehearsal finished; `spelled` words were right. */
export function noteRehearsal(spelled: number, on: Day = today()): void {
  const plan = getBeePlan()
  if (!plan) return
  save({
    ...plan,
    bestRehearsal: Math.max(plan.bestRehearsal ?? 0, spelled),
    days: { ...plan.days, [on]: { ...plan.days[on], rehearsals: (plan.days[on]?.rehearsals ?? 0) + 1 } },
  })
}

/** A chapter challenge finished. */
export function noteChallenge(on: Day = today()): void {
  updateDay((l) => ({ ...l, challenges: (l.challenges ?? 0) + 1 }), on)
}

// ----- the plan for a day -----

export type Phase = 'learn' | 'polish' | 'beeDay' | 'after'
export type TaskId = 'learn' | 'read' | 'review' | 'test' | 'rehearse'

export interface PlanTask {
  id: TaskId
  done: number
  goal: number
}

export interface PlanDay {
  phase: Phase
  /** Days until the bee (0 on the day itself). */
  daysToGo: number
  /** Study days left, today included. */
  studyDaysLeft: number
  tasks: PlanTask[]
  /** How far ahead (negative) or behind (positive) the even pace the words are. */
  behindBy: number
  pace: 'ahead' | 'on-track' | 'behind'
  /** The words a day it takes is a lot. */
  heavy: boolean
}

/** Days at the end kept for review and rehearsal, no new words: three on a plan of ten days or more. */
export const polishDays = (plan: Pick<BeePlan, 'createdOn' | 'beeDate'>): number => {
  const length = daysBetween(plan.createdOn, plan.beeDate)
  return length >= 10 ? 3 : length >= 4 ? 1 : 0
}

export interface DayFacts {
  /** Words in the plan's scope not learned yet. */
  wordsLeft: number
  /** Of those learned, how many were learned today. */
  learnedToday: number
  chaptersLeft: number
  chaptersToday: number
  /** The review is done (or nothing waits) today. */
  reviewDone: boolean
}

const spread = (left: number, days: number) => (left <= 0 ? 0 : Math.ceil(left / Math.max(1, days)))

export function planDay(plan: BeePlan, facts: DayFacts, on: Day = today()): PlanDay {
  const daysToGo = daysBetween(on, plan.beeDate)
  const polish = polishDays(plan)
  const studyDaysLeft = Math.max(0, daysToGo)
  const learnDaysLeft = Math.max(1, studyDaysLeft - polish)
  const phase: Phase = daysToGo < 0 ? 'after' : daysToGo === 0 ? 'beeDay' : studyDaysLeft <= polish ? 'polish' : 'learn'
  const log = plan.days[on] ?? {}

  // Targets count what was done today, so they don't shrink as the child works.
  const wordsAtStart = facts.wordsLeft + facts.learnedToday
  const chaptersAtStart = facts.chaptersLeft + facts.chaptersToday
  const days = phase === 'polish' ? studyDaysLeft : learnDaysLeft
  const wordGoal = log.words ?? spread(wordsAtStart, days)
  const chapterGoal = plan.books ? log.chapters ?? spread(chaptersAtStart, days) : 0

  const tasks: PlanTask[] = []
  if (phase === 'learn' || phase === 'polish') {
    if (wordGoal > 0) tasks.push({ id: 'learn', done: facts.learnedToday, goal: wordGoal })
    if (chapterGoal > 0) tasks.push({ id: 'read', done: facts.chaptersToday, goal: chapterGoal })
    tasks.push({ id: 'review', done: facts.reviewDone || log.review ? 1 : 0, goal: 1 })
    // One set of the learned words a day; the sets take turns (see nextSet), so every word comes round.
    tasks.push({ id: 'test', done: log.tests ?? 0, goal: 1 })
    tasks.push({ id: 'rehearse', done: log.rehearsals ?? 0, goal: phase === 'polish' ? 2 : 1 })
  }

  // The even pace: the words left at the start, spread over the learning days.
  const learnDays = Math.max(1, daysBetween(plan.createdOn, plan.beeDate) - polish)
  const perDay = plan.startWordsLeft / learnDays
  const elapsed = Math.min(learnDays, Math.max(0, daysBetween(plan.createdOn, on)))
  const expectedLeft = Math.max(0, plan.startWordsLeft - perDay * elapsed)
  const behindBy = Math.round(wordsAtStart - expectedLeft)
  const slack = Math.max(1, perDay)
  const pace = behindBy > slack ? 'behind' : behindBy < -slack ? 'ahead' : 'on-track'

  return { phase, daysToGo, studyDaysLeft, tasks, behindBy, pace, heavy: wordGoal > HEAVY_WORDS_A_DAY }
}

export const taskMet = (t: PlanTask) => t.done >= t.goal

// ----- the calendar -----

export type CellState = 'full' | 'some' | 'missed' | 'today' | 'future' | 'bee'

export interface CalendarCell {
  day: Day
  state: CellState
  /** For a day gone by or today: how many of its tasks were met, of how many. */
  met?: number
  of?: number
}

export interface History {
  learnedOn: Record<Day, number>
  readOn: Record<Day, number>
}

/** Whether a past day did what it asked: words, chapters, review, a test, a rehearsal. */
export function dayScore(plan: BeePlan, day: Day, history: History): { met: number; of: number; any: boolean } {
  const log = plan.days[day] ?? {}
  const learnDays = Math.max(1, daysBetween(plan.createdOn, plan.beeDate) - polishDays(plan))
  const wordGoal = log.words ?? Math.ceil(plan.startWordsLeft / learnDays)
  const chapterGoal = plan.books ? log.chapters ?? Math.ceil(plan.startChaptersLeft / learnDays) : 0
  const learned = history.learnedOn[day] ?? 0
  const read = history.readOn[day] ?? 0
  const checks = [
    wordGoal > 0 ? learned >= wordGoal : null,
    chapterGoal > 0 ? read >= chapterGoal : null,
    !!log.review,
    log.tests !== undefined ? log.tests > 0 : null,
    (log.rehearsals ?? 0) > 0,
  ].filter((c): c is boolean => c !== null)
  const any = learned > 0 || read > 0 || !!log.review || (log.tests ?? 0) > 0 || (log.rehearsals ?? 0) > 0 || (log.challenges ?? 0) > 0
  return { met: checks.filter(Boolean).length, of: checks.length, any }
}

/** Every day from the plan's first to the bee. */
export function planCalendar(plan: BeePlan, history: History, on: Day = today()): CalendarCell[] {
  const cells: CalendarCell[] = []
  const length = Math.max(0, daysBetween(plan.createdOn, plan.beeDate))
  for (let i = 0; i <= length; i++) {
    const day = addDays(plan.createdOn, i)
    if (day === plan.beeDate) cells.push({ day, state: 'bee' })
    else if (day > on) cells.push({ day, state: 'future' })
    else {
      const s = dayScore(plan, day, history)
      const state: CellState = s.met === s.of ? 'full' : day === on ? 'today' : s.any ? 'some' : 'missed'
      cells.push({ day, state, met: s.met, of: s.of })
    }
  }
  return cells
}

/** How the plan has gone so far: days fully done and days with some work, of the days gone by. */
export function planStats(cells: CalendarCell[], on: Day = today()) {
  const past = cells.filter((c) => c.day < on && c.state !== 'bee')
  return {
    daysGone: past.length,
    fullDays: past.filter((c) => c.state === 'full').length,
    workedDays: past.filter((c) => c.state === 'full' || c.state === 'some').length,
  }
}

/** Count ids by the day in `dates` they fall on, keeping only `keep`. */
export function countByDay(ids: Iterable<string>, dates: Record<string, string>): Record<Day, number> {
  const out: Record<Day, number> = {}
  for (const id of ids) {
    const d = dates[id]
    if (d) out[d] = (out[d] ?? 0) + 1
  }
  return out
}
