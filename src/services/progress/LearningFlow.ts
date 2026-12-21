import { useUserStore } from '../../stores/userStore'
import ReviewSchedule from './ReviewSchedule'
import { noteReviewDone } from '../beePlan'

/** Local calendar day, YYYY-MM-DD — a week turns over at the child's midnight. */
const localDay = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** The Monday that starts the week containing `d`. */
export const weekOf = (d: Date): string =>
  localDay(new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7)))

/**
 * How many words a child still has to meet in the levels they learn from.
 * The word bank lives outside this module, so the app registers a way to ask
 * (App.tsx). Without one — tests, scripts — a goal is simply the goal.
 */
export type WordsLeftCounter = (
  levels: (1 | 2 | 3)[],
  learned: readonly string[],
  list: string | null,
  /** On a list, the Bee level the child starts at; easier words are skipped. */
  startLevel?: 1 | 2 | 3
) => number
let countWordsLeft: WordsLeftCounter | null = null
export const setWordsLeftCounter = (fn: WordsLeftCounter | null): void => {
  countWordsLeft = fn
}
/** Words left to meet in these levels, or null when nobody has said how to count. */
export const wordsLeftFor = (
  levels: (1 | 2 | 3)[],
  learned: readonly string[],
  list?: string | null,
  startLevel: 1 | 2 | 3 = 1
): number | null => (countWordsLeft ? countWordsLeft(levels, learned, list ?? null, startLevel) : null)

export interface LearningProgress {
  wordsLearnedToday: string[]
  wordsLearnedTotal: string[]
  wordsPracticedToday: string[]
  wordsSpelledToday: string[]
  wordsSpelledTotal: string[] // persistent: every word ever spelled (drives per-group gating)
  dailyGoal: number // Legacy for 'learn'
  dailyGoalSpell: number
  dailyGoalVocab: number
  spellQuizUnlocked: boolean
  vocabQuizUnlocked: boolean
  gamesUnlocked: boolean
  unlockedGames: string[]
  lockedModes: ('learn' | 'spell')[]
  currentStreak: number
  selectedGroup: number
  difficulty: 1 | 2 | 3 | undefined
  /** Which Bee levels today's words are drawn from. Empty or absent means all
   *  of them. More than one means the levels are blended. */
  wordLevels?: (1 | 2 | 3)[]
  /** A private word list (e.g. 'school-2026') chosen instead of the Bee levels. */
  wordList?: string
  /**
   * The Bee level a child starts at on each list (absent means One Bee). A
   * child who already knows the One Bee words starts at Two Bee: lessons skip
   * the easier words and the next level opens from there.
   */
  listStartLevels?: Record<string, 1 | 2 | 3>
  /**
   * The saved group for each learning stage. Early-reader mode learns from the
   * starter words, a different list, so each stage keeps its own place.
   */
  groupByStage?: Record<string, number>
  missedDays: string[] // Array of date strings "YYYY-MM-DD"
  lastGoalCheck: string | null // Last date goals were checked/reset
  lastReviewDate: string | null // Last date the "Review Time!" quiz was completed
  dailyQuizPassedDate: string | null // Date the daily all-words quiz was passed
  /** id -> local YYYY-MM-DD it was first learned; drives the weekly quiz */
  wordLearnedDates?: Record<string, string>
  /** the Monday (YYYY-MM-DD) of the week whose quiz was last passed */
  weeklyQuizPassedWeek?: string | null
}

/**
 * The only games playable without earning them. Everything else opens by
 * passing today's quiz over every word the child has learned.
 */
export const FREE_GAMES = ['word-builder', 'missing-letter', 'balloon-pop']

// How often the spaced-repetition review of already-learned words is offered.
export const REVIEW_INTERVAL_DAYS = 2

/** Largest daily goal we will ever load. Saved data from an older build could
 *  hold a goal that doubled on every missed day (hundreds of words), which
 *  makes the learn -> spell -> game chain impossible to finish. */
const MAX_SANE_GOAL = 20
const sane = (value: unknown, fallback: number): number =>
  typeof value === 'number' && value > 0 ? Math.min(value, MAX_SANE_GOAL) : fallback
// Need at least this many learned words before a review is worthwhile.
const MIN_WORDS_FOR_REVIEW = 5

export class LearningFlowController {
  private progress: LearningProgress

  constructor() {
    this.progress = this.loadProgress()
  }

  private loadProgress(): LearningProgress {
    const saved = localStorage.getItem('learningProgress')
    const user = useUserStore.getState().user
    // Kid-friendly daily goal: a short, winnable set of words per stage.
    const defaultGoal = user?.dailyGoal || 5

    // Base default state to ensure all properties are always present
    const baseDefault: LearningProgress = {
      wordsLearnedToday: [],
      wordsLearnedTotal: [],
      wordsPracticedToday: [],
      wordsSpelledToday: [],
      wordsSpelledTotal: [],
      dailyGoal: user?.dailyGoal || defaultGoal,
      dailyGoalSpell: user?.dailyGoal || defaultGoal,
      dailyGoalVocab: user?.dailyGoal || defaultGoal,
      spellQuizUnlocked: false,
      vocabQuizUnlocked: false,
      gamesUnlocked: false,
      unlockedGames: [],
      lockedModes: [],
      currentStreak: 0,
      selectedGroup: 0,
      // Start on the easiest tier so young kids meet approachable words first.
      difficulty: 1,
      missedDays: [],
      lastGoalCheck: null,
      lastReviewDate: null,
      dailyQuizPassedDate: null
    }

    if (saved) {
      const parsed = JSON.parse(saved)
      // Merge parsed state with baseDefault to ensure all properties exist
      return {
        ...baseDefault, // Start with all default properties
        ...parsed,     // Override with saved properties
        // Ensure arrays are initialized if they were null/undefined in parsed
        wordsLearnedToday: parsed.wordsLearnedToday || [],
        wordsLearnedTotal: parsed.wordsLearnedTotal || [],
        wordsPracticedToday: parsed.wordsPracticedToday || [],
        wordsSpelledToday: parsed.wordsSpelledToday || [],
        wordsSpelledTotal: parsed.wordsSpelledTotal || [],
        unlockedGames: parsed.unlockedGames || [],
        lockedModes: parsed.lockedModes || [],
        missedDays: parsed.missedDays || [],
        wordLearnedDates: parsed.wordLearnedDates && typeof parsed.wordLearnedDates === 'object' ? parsed.wordLearnedDates : {},
        // Handle boolean flags explicitly to avoid issues with undefined/null
        spellQuizUnlocked: !!parsed.spellQuizUnlocked,
        vocabQuizUnlocked: !!parsed.vocabQuizUnlocked,
        gamesUnlocked: !!parsed.gamesUnlocked,
        // Ensure numbers are numbers. Goals are also capped: an older build
        // doubled them on every missed day, so saved data can hold an
        // impossible goal (hundreds of words) that would block all progress.
        dailyGoal: sane(parsed.dailyGoal, baseDefault.dailyGoal),
        dailyGoalSpell: sane(parsed.dailyGoalSpell, baseDefault.dailyGoalSpell),
        dailyGoalVocab: sane(parsed.dailyGoalVocab, baseDefault.dailyGoalVocab),
        currentStreak: parsed.currentStreak !== undefined ? parsed.currentStreak : baseDefault.currentStreak,
        selectedGroup: parsed.selectedGroup !== undefined ? parsed.selectedGroup : baseDefault.selectedGroup,
      }
    }
    
    return baseDefault
  }

  private saveProgress() {
    localStorage.setItem('learningProgress', JSON.stringify(this.progress))
    // Trigger sync to Firebase if possible
    import('../persistence/FirebaseSync').then(m => m.default.syncToServer());
    // Dispatch event to notify listeners
    window.dispatchEvent(new Event('learningProgressUpdated'));
  }

  refreshProgress(): void {
    this.progress = this.loadProgress()
  }

  setSelectedGroup(group: number): void {
    this.progress.selectedGroup = group
    this.saveProgress()
  }

  getSelectedGroup(): number {
    return this.progress.selectedGroup || 0
  }

  /**
   * Moving between learning stages swaps the word list (early readers learn
   * the starter words), so the group number would point into the wrong list.
   * Keep the old stage's place and pick up the new stage's where it was left.
   */
  switchStage(from: string, to: string): void {
    if (from === to) return
    const groups = { ...(this.progress.groupByStage ?? {}) }
    groups[from] = this.getSelectedGroup()
    this.progress.groupByStage = groups
    this.progress.selectedGroup = groups[to] ?? 0
    this.saveProgress()
  }

  setDifficulty(difficulty: 1 | 2 | 3 | undefined): void {
    this.progress.difficulty = difficulty
    this.saveProgress()
  }

  /**
   * Which Bee levels this child's words come from. Empty means all of them.
   *
   * Older saved progress only had a single `difficulty`, so that is read as a
   * one-level set — a child mid-way through One Bee keeps exactly the words
   * they had.
   */
  getWordLevels(): (1 | 2 | 3)[] {
    const saved = this.progress.wordLevels
    if (Array.isArray(saved)) {
      const clean = [...new Set(saved)].filter((l): l is 1 | 2 | 3 => l === 1 || l === 2 || l === 3)
      if (clean.length > 0) return clean.sort()
    }
    const single = this.progress.difficulty
    return single ? [single] : []
  }

  /** The private word list this child learns from, or null for the Bee levels. */
  getWordList(): string | null {
    return this.progress.wordList || null
  }

  /** The Bee level this child starts at on a list: 1 unless a later one was chosen. */
  getListStartLevel(list: string | null = this.getWordList()): 1 | 2 | 3 {
    const level = list ? this.progress.listStartLevels?.[list] : undefined
    return level === 2 || level === 3 ? level : 1
  }

  /** Start a list at a later Bee level (or back at One Bee). The groups change, so back to the first. */
  setListStartLevel(list: string, level: 1 | 2 | 3): void {
    const levels = { ...(this.progress.listStartLevels ?? {}) }
    if (level === 1) delete levels[list]
    else levels[list] = level
    this.progress.listStartLevels = levels
    this.progress.selectedGroup = 0
    this.saveProgress()
  }

  /** Learn from a private list (null goes back to the Bee levels). Starts at its first group. */
  setWordList(list: string | null): void {
    this.progress.wordList = list || undefined
    this.progress.selectedGroup = 0
    this.saveProgress()
  }

  /** Set the levels today's words are drawn from; empty means all. Leaves any private list. */
  setWordLevels(levels: (1 | 2 | 3)[]): void {
    this.progress.wordList = undefined
    const clean = [...new Set(levels)].filter((l): l is 1 | 2 | 3 => l === 1 || l === 2 || l === 3).sort()
    this.progress.wordLevels = clean
    // Keep the old single field meaningful for anything still reading it: one
    // level is that level, a blend is "no single difficulty".
    this.progress.difficulty = clean.length === 1 ? clean[0] : undefined
    // The word order changes with the mix, so a saved group number would point
    // somewhere else entirely.
    this.progress.selectedGroup = 0
    this.saveProgress()
  }

  getDifficulty(): 1 | 2 | 3 | undefined {
    return this.progress.difficulty
  }

  completeWord(wordId: string): void {
    // Add to total learned words if not already there
    if (!this.progress.wordsLearnedTotal.includes(wordId)) {
      this.progress.wordsLearnedTotal.push(wordId)
    }
    // When it was first learned — the weekly quiz asks this week's words.
    const dates = (this.progress.wordLearnedDates ||= {})
    if (!dates[wordId]) dates[wordId] = localDay(new Date())

    // Mark as learned today as well (if needed for progress tracking)
    if (!this.progress.wordsLearnedToday.includes(wordId)) {
      this.progress.wordsLearnedToday.push(wordId)
    }

    // Keep track of words practiced today
    if (!this.progress.wordsPracticedToday.includes(wordId)) {
      this.progress.wordsPracticedToday.push(wordId)
    }

    // Viewing a word no longer counts towards daily progress
    // We just unlock spell quiz by default or different logic
    // For now, let's say spell quiz is always unlocked if you've reached the daily goal
    if (this.isDailyGoalReached()) {
      this.progress.spellQuizUnlocked = true
    }

    this.saveProgress()
  }

  completeSpellQuiz(wordIds: string[], remainingWrong: number): void {
    // Track words spelled correctly today
    wordIds.forEach(id => {
      if (!this.progress.wordsSpelledToday.includes(id)) {
        this.progress.wordsSpelledToday.push(id)
      }
      if (!this.progress.wordsSpelledTotal.includes(id)) {
        this.progress.wordsSpelledTotal.push(id)
      }
    })

    // Finishing the spelling stage always opens the next one, so kids can't
    // get permanently stuck on a single tricky word. (remainingWrong is still
    // reported for stars/feedback.)
    void remainingWrong
    this.progress.vocabQuizUnlocked = true
    this.saveProgress()
  }

  completeVocabQuiz(wordIds: string[], remainingWrong: number): void {
    // Completing the vocab stage unlocks games and moves on. Kept forgiving on
    // purpose so the flow always progresses. (remainingWrong drives star rewards.)
    void remainingWrong
    this.progress.gamesUnlocked = true

    // Advance to next word group
    this.progress.selectedGroup += 1

    // Also unlock the first non-default game by default when games are unlocked
    if (!this.progress.unlockedGames.includes('word-scramble')) {
      this.progress.unlockedGames.push('word-scramble')
    }

    // Words the quiz meets for the first time count as learned today. One
    // learned on an earlier day doesn't: it used to join today's list, which
    // met today's goal without a new word and put old words in today's quiz.
    wordIds.forEach(id => {
      if (this.progress.wordsLearnedTotal.includes(id)) return
      this.progress.wordsLearnedTotal.push(id)
      if (!this.progress.wordsLearnedToday.includes(id)) {
        this.progress.wordsLearnedToday.push(id)
      }
    })
    this.saveProgress()
  }

  isSpellQuizUnlocked(): boolean {
    return this.progress.spellQuizUnlocked
  }

  isVocabQuizUnlocked(): boolean {
    return this.progress.vocabQuizUnlocked
  }

  areGamesUnlocked(): boolean {
    return this.progress.gamesUnlocked
  }

  isGameUnlocked(gameId: string): boolean {
    // The three starter games open as soon as today's new words have been met,
    // so a first session still begins with learning rather than play. They
    // open early, never late: once every other game is open, so are they.
    if (FREE_GAMES.includes(gameId)) {
      return this.isDailyGoalReached('learn') || (this.isDailyQuizPassed() && this.isReviewSatisfiedToday())
    }
    // Everything else is earned by passing today's quiz AND clearing whatever
    // is waiting to be reviewed.
    return this.isDailyQuizPassed() && this.isReviewSatisfiedToday()
  }

  /** Are the starter games (the ones that open before the quiz) open right now? */
  areStarterGamesOpen(): boolean {
    return FREE_GAMES.some((id) => this.isGameUnlocked(id))
  }

  /**
   * Has the child dealt with what is waiting to be reviewed?
   *
   * Spaced repetition is the strongest thing in the app and it used to be
   * entirely optional — a child could pass a quiz on five brand-new words and
   * unlock forty games while never revisiting a word they had got wrong.
   * Now it is part of finishing the day.
   *
   * Only ever asks for one review session: with thirty words due, clearing
   * them all before playing would be a punishment, not a lesson.
   */
  isReviewSatisfiedToday(): boolean {
    if (!this.isReviewWaiting()) return true
    const last = this.progress.lastReviewDate
    return !!last && new Date(last).toDateString() === new Date().toDateString()
  }

  /** Something to review: words the scheduler has due, or the periodic sweep. */
  isReviewWaiting(): boolean {
    return ReviewSchedule.dueCount() > 0 || this.isReviewDue()
  }

  /** Why the games are shut, for a child who wants to play right now. */
  gamesLockedReason(): 'quiz' | 'review' | null {
    if (!this.isDailyQuizPassed()) return 'quiz'
    if (!this.isReviewSatisfiedToday()) return 'review'
    return null
  }

  gameAccessMessage(): string {
    const reason = this.gamesLockedReason()
    if (reason === null) return 'Today’s quiz and review are done. Your games are ready!'
    if (!this.areStarterGamesOpen()) return 'Meet today’s words to open starter games. The quiz and any due review open more games.'
    return reason === 'review'
      ? 'Starter games are ready. A short review opens more games.'
      : 'Starter games are ready. Today’s quiz and any due review open more games.'
  }

  /** True once today's all-words quiz has been passed (resets each day). */
  isDailyQuizPassed(): boolean {
    return this.progress.dailyQuizPassedDate === new Date().toDateString()
  }

  /** The local day (YYYY-MM-DD) each word was first learned, where known. */
  getWordLearnedDates(): Record<string, string> {
    return { ...(this.progress.wordLearnedDates || {}) }
  }

  /**
   * This week's words: everything first learned in the last seven days.
   *
   * The daily quiz is sized to the daily goal, so it only ever checks a day's
   * worth. This is where a week's worth gets checked together. Words learned
   * before dates were recorded have no date; for those, the most recent
   * week's-worth (seven days of the daily goal) stands in.
   */
  getWeeklyQuizWordIds(now: Date = new Date()): string[] {
    const dates = this.progress.wordLearnedDates || {}
    const since = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6)
    const sinceKey = localDay(since)
    let ids = this.progress.wordsLearnedTotal.filter((id) => dates[id] && dates[id] >= sinceKey)
    // Keep the legacy fallback even after the first dated word is learned.
    // Use the most recent week's-worth of history as the migration window;
    // dated additions gradually displace undated words from that window.
    const goal = Math.max(1, this.progress.dailyGoal || 5)
    const legacy = this.progress.wordsLearnedTotal.slice(-goal * 7).filter(id => !dates[id])
    ids = [...new Set([...ids, ...legacy])]
    ids = [...ids]
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[ids[i], ids[j]] = [ids[j], ids[i]]
    }
    return ids
  }

  isWeeklyQuizPassed(now: Date = new Date()): boolean {
    return this.progress.weeklyQuizPassedWeek === weekOf(now)
  }

  passWeeklyQuiz(now: Date = new Date()): void {
    this.progress.weeklyQuizPassedWeek = weekOf(now)
    this.saveProgress()
  }

  /** Record a successful daily quiz — this is what opens the games. */
  passDailyQuiz(): void {
    this.progress.dailyQuizPassedDate = new Date().toDateString()
    this.progress.gamesUnlocked = true
    this.saveProgress()
  }

  /**
   * The daily quiz set: as many words as the child's daily goal, shuffled.
   *
   * This used to be every word ever learned, so the gate grew without end — a
   * child on five words a day with 52 learned was asked to spell 52 in one
   * sitting before any game opened. Today's words come first, because they
   * are what the quiz is checking; if fewer were learned today, the most
   * recently learned fill the rest. Older words are the review's job.
   */
  getDailyQuizWordIds(): string[] {
    const goal = Math.max(1, this.progress.dailyGoal || 5)
    const today = this.progress.wordsLearnedToday
    const recent = [...this.progress.wordsLearnedTotal].reverse().filter((id) => !today.includes(id))
    const ids = [...new Set([...today, ...recent])].slice(0, goal)
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[ids[i], ids[j]] = [ids[j], ids[i]]
    }
    return ids
  }


  getLockedModes(): ('learn' | 'spell')[] {
    return this.progress.lockedModes
  }

  getWordsLearnedToday(): string[] {
    return [...this.progress.wordsLearnedToday]
  }

  isDailyGoalReached(mode: 'learn' | 'spell' | 'vocab' = 'learn'): boolean {
    if (mode === 'spell') return this.progress.wordsSpelledToday.length >= this.progress.dailyGoalSpell
    if (mode === 'vocab') return this.progress.gamesUnlocked // Games unlock upon vocab completion
    return this.progress.wordsLearnedToday.length >= this.getLearnGoalToday()
  }

  /**
   * Today's learn goal, shrunk to what is left at the end of a word list.
   * Words are grouped by the daily goal, so a level's last group is often
   * short — Three Bee's 211 words leave a group of one at goal 5 — and a goal
   * of five new words could never be met there, day after day. The group size
   * stays `getDailyGoal()`; only what counts as "today's words are done" moves.
   */
  getLearnGoalToday(): number {
    const goal = this.progress.dailyGoal
    const left = wordsLeftFor(this.getWordLevels(), this.progress.wordsLearnedTotal, this.getWordList(), this.getListStartLevel())
    return left === null ? goal : Math.min(goal, this.progress.wordsLearnedToday.length + left)
  }

  /** Every word in the child's levels has been met. */
  isLevelFinished(): boolean {
    return wordsLeftFor(this.getWordLevels(), this.progress.wordsLearnedTotal, this.getWordList(), this.getListStartLevel()) === 0
  }

  getWordsPracticedToday(): string[] {
    return [...this.progress.wordsPracticedToday]
  }

  getWordsSpelledToday(): string[] {
    return [...this.progress.wordsSpelledToday]
  }

  getWordsSpelledTotal(): string[] {
    return [...this.progress.wordsSpelledTotal]
  }

  // --- Per-group succession helpers ---
  // The learning journey is a strict chain per word group:
  //   learn every word in the group  ->  spelling unlocks
  //   spell every word in the group  ->  a game unlocks
  areWordsLearned(wordIds: string[]): boolean {
    return wordIds.length > 0 && wordIds.every(id => this.progress.wordsLearnedTotal.includes(id))
  }

  areWordsSpelled(wordIds: string[]): boolean {
    return wordIds.length > 0 && wordIds.every(id => this.progress.wordsSpelledTotal.includes(id))
  }

  /** Unlock games directly (used when a whole word group has been spelled). */
  unlockGames(): void {
    this.progress.gamesUnlocked = true
    if (!this.progress.unlockedGames.includes('word-scramble')) {
      this.progress.unlockedGames.push('word-scramble')
    }
    this.saveProgress()
  }

  /** Move on to the next word group (called when the kid chooses to continue). */
  /** Move on to the next group. `maxGroups` clamps so we can never land past
   *  the last group (which would leave the learner with an empty word set). */
  advanceToNextGroup(maxGroups?: number): void {
    const next = this.progress.selectedGroup + 1
    this.progress.selectedGroup =
      typeof maxGroups === 'number' && maxGroups > 0 ? Math.min(next, maxGroups - 1) : next
    this.saveProgress()
  }

  getWordsLearnedTotal(): string[] {
    return [...this.progress.wordsLearnedTotal]
  }

  getDailyGoal(mode: 'learn' | 'spell' | 'vocab' = 'learn'): number {
    if (mode === 'spell') return this.progress.dailyGoalSpell
    if (mode === 'vocab') return this.progress.dailyGoalVocab
    return this.progress.dailyGoal
  }

  setDailyGoal(goal: number, mode: 'learn' | 'spell' | 'vocab' = 'learn'): void {
    if (mode === 'spell') this.progress.dailyGoalSpell = goal
    else if (mode === 'vocab') this.progress.dailyGoalVocab = goal
    else this.progress.dailyGoal = goal
    this.saveProgress()
  }

  getMissedDays(): string[] {
    return this.progress.missedDays || []
  }

  resetDailyProgress(): void {
    this.progress.wordsLearnedToday = []
    this.progress.wordsPracticedToday = []
    this.progress.wordsSpelledToday = []
    this.progress.spellQuizUnlocked = false
    this.progress.vocabQuizUnlocked = false
    // NOTE: gamesUnlocked is deliberately NOT reset. Taking away games a child
    // already earned — just because the clock passed midnight — reads as
    // punishment. Today's learning still has its own goal to work toward.
    this.progress.lockedModes = []
    this.saveProgress()
  }

  incrementStreak(): void {
    this.progress.currentStreak += 1
    this.saveProgress()
  }

  getCurrentStreak(): number {
    return this.progress.currentStreak
  }

  resetStreak(): void {
    this.progress.currentStreak = 0
    this.saveProgress()
  }

  // --- Spaced-repetition review of already-learned words ---

  /** True when enough words have been learned and it's been REVIEW_INTERVAL_DAYS
   *  since the last review (or one has never been done). */
  isReviewDue(): boolean {
    if (this.progress.wordsLearnedTotal.length < MIN_WORDS_FOR_REVIEW) return false
    const last = this.progress.lastReviewDate
    if (!last) return true
    const days = (Date.now() - new Date(last).getTime()) / (1000 * 60 * 60 * 24)
    return days >= REVIEW_INTERVAL_DAYS
  }

  /** A random sample of previously-learned word IDs to quiz on. */
  getReviewWordIds(count = 8): string[] {
    const pool = [...this.progress.wordsLearnedTotal]
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[pool[i], pool[j]] = [pool[j], pool[i]]
    }
    return pool.slice(0, count)
  }

  /** Record that today's review was completed so it won't be offered again
   *  until the interval passes. */
  markReviewDone(): void {
    this.progress.lastReviewDate = new Date().toISOString()
    noteReviewDone()
    this.saveProgress()
  }

  getLastReviewDate(): string | null {
    return this.progress.lastReviewDate
  }
}
