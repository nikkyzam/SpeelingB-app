import { useEffect, useMemo, useState } from 'react'
import { useProgress } from '../contexts/ProgressContext'
import { wordBank, type Word } from '../services/wordBank'
import { WORD_LISTS_EVENT } from '../services/wordLists'
import { NOVELS, NOVEL_PROGRESS_EVENT, chaptersRead, getNovelProgress, seriesBooks, totalChapters } from '../services/novels'
import {
  BEE_PLAN_EVENT,
  countByDay,
  freezeTargets,
  getBeePlan,
  noteReviewDone,
  planCalendar,
  planDay,
  planStats,
  today,
  type BeePlan,
  type CalendarCell,
  type PlanDay,
} from '../services/beePlan'

export interface BeePlanState {
  plan: BeePlan
  /** The list's words are on this device; without them nothing about words can be judged. */
  listReady: boolean
  /** The plan's words: the list from the child's start level. */
  scope: Word[]
  learned: Word[]
  wordsLeft: number
  chaptersDone: number
  chaptersTotal: number
  /** Where "keep reading" goes: the next chapter not yet read. */
  nextChapter: { bookId: string; n: number } | null
  day: PlanDay
  calendar: CalendarCell[]
  stats: { daysGone: number; fullDays: number; workedDays: number }
}

/** The next chapter to read in a series (or any book): the first not read, book by book. */
export const nextUnreadChapter = (progress = getNovelProgress(), series?: string): { bookId: string; n: number } | null => {
  for (const b of series ? seriesBooks(series) : NOVELS) {
    const read = new Set(progress[b.id]?.read ?? [])
    for (let n = 1; n <= b.chapters; n++) if (!read.has(n)) return { bookId: b.id, n }
  }
  return null
}

/** Everything the bee plan screens show, kept fresh as the child learns, reads and practises. */
export function useBeePlan(): BeePlanState | null {
  const { learningFlow } = useProgress()
  const [tick, setTick] = useState(0)

  useEffect(() => {
    const bump = () => setTick((t) => t + 1)
    const events = [BEE_PLAN_EVENT, NOVEL_PROGRESS_EVENT, WORD_LISTS_EVENT, 'learningProgressUpdated', 'reviewScheduleUpdated']
    events.forEach((e) => window.addEventListener(e, bump))
    return () => events.forEach((e) => window.removeEventListener(e, bump))
  }, [])

  const state = useMemo<BeePlanState | null>(() => {
    const plan = getBeePlan()
    if (!plan) return null
    const on = today()
    const listReady = wordBank.hasList(plan.list)
    const scope = listReady ? wordBank.getLearningList([], plan.list, learningFlow.getListStartLevel(plan.list)) : []
    const learnedIds = new Set(learningFlow.getWordsLearnedTotal())
    const learned = scope.filter((w) => learnedIds.has(w.id))
    const learnedOn = countByDay(
      learned.map((w) => w.id),
      learningFlow.getWordLearnedDates()
    )
    const novels = chaptersRead(getNovelProgress(), plan.series)
    const chaptersTotal = totalChapters(plan.series)
    const day = planDay(plan, {
      // A list still downloading has nothing left to judge; the learn task waits for it.
      wordsLeft: listReady ? scope.length - learned.length : 0,
      learnedToday: learnedOn[on] ?? 0,
      chaptersLeft: Math.max(0, chaptersTotal - novels.total),
      chaptersToday: novels.byDay[on] ?? 0,
      reviewDone: learningFlow.isReviewSatisfiedToday(),
    }, on)
    const calendar = planCalendar(plan, { learnedOn, readOn: novels.byDay }, on)
    return {
      plan,
      listReady,
      scope,
      learned,
      wordsLeft: scope.length - learned.length,
      chaptersDone: novels.total,
      chaptersTotal,
      nextChapter: nextUnreadChapter(getNovelProgress(), plan.series),
      day,
      calendar,
      stats: planStats(calendar, on),
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [learningFlow, tick])

  // Keep today's targets, and a review nothing waited for, in the log the calendar reads.
  const learnGoal = state?.day.tasks.find((t) => t.id === 'learn')?.goal ?? 0
  const readGoal = state?.day.tasks.find((t) => t.id === 'read')?.goal ?? 0
  const reviewDone = !!state?.day.tasks.find((t) => t.id === 'review' && t.done >= 1)
  const planning = !!state && state.listReady && (state.day.phase === 'learn' || state.day.phase === 'polish')
  useEffect(() => {
    if (!planning) return
    freezeTargets(learnGoal, readGoal)
    if (reviewDone) noteReviewDone()
  }, [planning, learnGoal, readGoal, reviewDone])

  return state
}

export default useBeePlan
