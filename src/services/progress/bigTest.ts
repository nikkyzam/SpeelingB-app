import type { Word } from '../wordBank'

/**
 * "My Big Test": everything a child has learned so far. A child picks a
 * Spelling test (spell each word they hear), a Vocabulary test (what does
 * each word mean?) or both mixed, half and half.
 * This module is the pure part (choosing questions, scoring) plus the small
 * saved history of past scores.
 */

export type BigTestKind = 'spell' | 'meaning'

/** Which test: spelling only, vocabulary (meanings) only, or both mixed. */
export type BigTestMode = 'spelling' | 'vocabulary' | 'mixed'

export const BIG_TEST_MODES: readonly { mode: BigTestMode; icon: string; title: string; blurb: string }[] = [
  { mode: 'spelling', icon: '✏️', title: 'Spelling test', blurb: 'Hear each word and spell it' },
  { mode: 'vocabulary', icon: '💬', title: 'Vocabulary test', blurb: 'Pick what each word means' },
  { mode: 'mixed', icon: '🎓', title: 'Both mixed', blurb: 'Half spelling, half meanings' },
]

export const bigTestModeInfo = (mode: BigTestMode) => BIG_TEST_MODES.find((m) => m.mode === mode)!

export interface BigTestQuestion {
  word: Word
  kind: BigTestKind
  /** Meaning questions only: the right meaning and three others, mixed. */
  choices?: string[]
}

export interface BigTestAnswer {
  wordId: string
  kind: BigTestKind
  correct: boolean
}

export interface BigTestScore {
  correct: number
  total: number
  spell: { correct: number; total: number }
  meaning: { correct: number; total: number }
}

export interface BigTestRecord extends BigTestScore {
  /** ISO time the test was finished. */
  at: string
  /** Which test it was. Results saved before the split have none: they were mixed. */
  mode?: BigTestMode
  /** Which level or set, from bigTestLevelKey or bigTestSetKey, when the test was only that. */
  group?: string
}

/** The test a saved result came from. */
export const recordMode = (r: Pick<BigTestRecord, 'mode'>): BigTestMode => r.mode ?? 'mixed'

/** How long a test can be. A child picks one that fits their words. */
export const BIG_TEST_LENGTHS = [10, 20, 40] as const
/** Fewer learned words than this and there is nothing worth testing yet. */
export const BIG_TEST_MIN_WORDS = 4

/** The Bee levels, easiest first. Every word carries one (its `difficulty`). */
export const BIG_TEST_LEVELS = [
  { level: 1, name: 'One Bee', icon: '🐝', tag: 'Easier' },
  { level: 2, name: 'Two Bee', icon: '🐝🐝', tag: 'Harder' },
  { level: 3, name: 'Three Bee', icon: '🐝🐝🐝', tag: 'Hardest' },
] as const

export type BigTestLevel = (typeof BIG_TEST_LEVELS)[number]['level']

/** One level's words, for a test of just that level. */
export interface BigTestLevelGroup {
  level: BigTestLevel
  name: string
  icon: string
  /** Easier, Harder, Hardest. */
  tag: string
  words: Word[]
}

/**
 * The words split by Bee level, easiest first, so a child can take the
 * harder words on their own. A level with too few words to test is left out
 * (those words are still in "All"), and with only one level there is
 * nothing to split: the whole test is that level.
 */
export function bigTestLevelGroups(words: readonly Word[]): BigTestLevelGroup[] {
  const groups = BIG_TEST_LEVELS.map((l) => ({ ...l, words: words.filter((w) => w.difficulty === l.level) })).filter(
    (g) => g.words.length >= BIG_TEST_MIN_WORDS
  )
  return groups.length > 1 ? groups : []
}

/** Saved with a result, so each level keeps its own best. `scope` tells a list from all words learned. */
export const bigTestLevelKey = (scope: string, level: BigTestLevel) => `${scope}:level-${level}`

/** Learned words are also offered in sets this size. */
export const BIG_TEST_SET_SIZE = 150

/** One set of learned words: the first 150 learned, the next 150, and so on. */
export interface BigTestSet {
  /** 1 for the first set. */
  n: number
  /** Where its words fall among those learned, counting from 1. */
  from: number
  to: number
  words: Word[]
}

/**
 * Learned words in sets of 150, in the order they were learned, so a full set
 * keeps its words as the child learns more. One, two or three words over join
 * the last set: too few to test on their own.
 */
export function bigTestSets(learned: readonly Word[], size: number = BIG_TEST_SET_SIZE): BigTestSet[] {
  const sets: BigTestSet[] = []
  for (let i = 0; i < learned.length; i += size) {
    const words = learned.slice(i, i + size)
    const last = sets[sets.length - 1]
    if (words.length >= BIG_TEST_MIN_WORDS) sets.push({ n: sets.length + 1, from: i + 1, to: i + words.length, words })
    else if (last) sets[sets.length - 1] = { ...last, to: i + words.length, words: [...last.words, ...words] }
  }
  return sets
}

/** Saved with a result, so each set keeps its own best. */
export const bigTestSetKey = (scope: string, n: number) => `${scope}:set-${n}`

/** Saved with a result on every learned word of a list. */
export const bigTestLearnedKey = (scope: string) => `${scope}:learned`

/** A set's best score. The newest set grows, so results on all of its words so far come before shorter ones. */
export function bestSetResult(history: readonly BigTestRecord[], key: string, size: number) {
  const mine = history.filter((r) => r.group === key)
  const whole = mine.filter((r) => r.total >= size)
  return { best: bestBigTest(whole.length ? whole : mine), done: whole.length > 0 }
}

/**
 * The set to test next: one never tested, else the one tested longest ago (on
 * its own or with all of them), so taking one a day comes round to every word.
 */
export function nextSet(sets: readonly BigTestSet[], scope: string, history: readonly BigTestRecord[]): BigTestSet | null {
  const lastAt = (s: BigTestSet) =>
    history
      .filter((r) => r.group === bigTestSetKey(scope, s.n) || r.group === bigTestLearnedKey(scope))
      .reduce((latest, r) => (r.at > latest ? r.at : latest), '')
  return sets.reduce<BigTestSet | null>((pick, s) => (pick && lastAt(pick) <= lastAt(s) ? pick : s), null)
}

export const BIG_TEST_KEY = 'big_test_history'
export const BIG_TEST_EVENT = 'bigTestUpdated'
/** Only the most recent results are kept: enough for every level and set of a long list. */
const HISTORY_LIMIT = 150

const shuffle = <T,>(items: readonly T[], rand: () => number): T[] => {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

export const hasMeaning = (w: Word) => !!w.meaning && w.meaning.trim().length > 0

/** The words a test can ask about: a vocabulary test needs words with a meaning. */
export const wordsForMode = (learned: readonly Word[], mode: BigTestMode): Word[] =>
  mode === 'vocabulary' ? learned.filter(hasMeaning) : [...learned]

/**
 * Four meanings for a word: its own and three others. Other words the child
 * has learned come first, so the choices are words they know; the bank's
 * meanings only fill in when they have learned too few.
 */
export function meaningChoices(word: Word, learned: readonly Word[], bankMeanings: readonly string[], rand: () => number = Math.random): string[] {
  const own = shuffle(learned.filter((w) => w.id !== word.id).map((w) => w.meaning), rand)
  const extra = shuffle(bankMeanings, rand)
  const decoys: string[] = []
  for (const m of [...own, ...extra]) {
    if (decoys.length === 3) break
    if (m && m.trim() && m !== word.meaning && !decoys.includes(m)) decoys.push(m)
  }
  return shuffle([word.meaning, ...decoys], rand)
}

/**
 * Pick the questions. Each word is asked once at most. A spelling test only
 * spells and a vocabulary test only asks meanings (of words that have one).
 * Mixed alternates the two, so it is half and half; a word with no meaning is
 * only ever spelled. With fewer words than the length asked for, the test is
 * as long as the words allow.
 */
export function buildBigTest(
  learned: readonly Word[],
  length: number,
  bankMeanings: readonly string[] = [],
  rand: () => number = Math.random,
  mode: BigTestMode = 'mixed'
): BigTestQuestion[] {
  const picked = shuffle(wordsForMode(learned, mode), rand).slice(0, Math.max(0, length))
  const meaningQuestion = (word: Word): BigTestQuestion => ({
    word,
    kind: 'meaning',
    choices: meaningChoices(word, learned, bankMeanings, rand),
  })
  if (mode === 'spelling') return picked.map((word) => ({ word, kind: 'spell' as const }))
  if (mode === 'vocabulary') return picked.map(meaningQuestion)
  // Words with a meaning are shared out to meaning questions first, every other one.
  let wantMeaning = rand() < 0.5
  return picked.map((word) => {
    const kind: BigTestKind = wantMeaning && hasMeaning(word) ? 'meaning' : 'spell'
    if (hasMeaning(word)) wantMeaning = !wantMeaning
    return kind === 'meaning' ? meaningQuestion(word) : { word, kind }
  })
}

export function scoreBigTest(answers: readonly BigTestAnswer[]): BigTestScore {
  const part = (kind: BigTestKind) => {
    const mine = answers.filter((a) => a.kind === kind)
    return { correct: mine.filter((a) => a.correct).length, total: mine.length }
  }
  return {
    correct: answers.filter((a) => a.correct).length,
    total: answers.length,
    spell: part('spell'),
    meaning: part('meaning'),
  }
}

/** Gold from 90%, silver from 80%, bronze from 70%. */
export function bigTestMedal(score: Pick<BigTestScore, 'correct' | 'total'>): { emoji: string; name: string } | null {
  if (!score.total) return null
  const pct = score.correct / score.total
  if (pct >= 0.9) return { emoji: '🥇', name: 'Gold' }
  if (pct >= 0.8) return { emoji: '🥈', name: 'Silver' }
  if (pct >= 0.7) return { emoji: '🥉', name: 'Bronze' }
  return null
}

/** Past results, newest first. */
export function getBigTestHistory(): BigTestRecord[] {
  try {
    const saved = JSON.parse(localStorage.getItem(BIG_TEST_KEY) || '[]')
    return Array.isArray(saved) ? saved : []
  } catch {
    return []
  }
}

export function saveBigTestResult(
  score: BigTestScore,
  now: Date = new Date(),
  mode: BigTestMode = 'mixed',
  group?: string
): BigTestRecord {
  const record: BigTestRecord = { ...score, at: now.toISOString(), mode, ...(group ? { group } : {}) }
  try {
    const history = [record, ...getBigTestHistory()].slice(0, HISTORY_LIMIT)
    localStorage.setItem(BIG_TEST_KEY, JSON.stringify(history))
    window.dispatchEvent(new Event(BIG_TEST_EVENT))
  } catch {
    // Storage full or blocked: the result still shows on screen.
  }
  return record
}

/** The best result so far, by share right (more questions wins a tie). */
export function bestBigTest(history: readonly BigTestRecord[]): BigTestRecord | null {
  let best: BigTestRecord | null = null
  for (const r of history) {
    if (!r.total) continue
    const pct = r.correct / r.total
    const bestPct = best ? best.correct / best.total : -1
    if (pct > bestPct || (pct === bestPct && best && r.total > best.total)) best = r
  }
  return best
}
