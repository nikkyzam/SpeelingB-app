import type { Word } from '../wordBank'

/**
 * "My Big Test": everything a child has learned so far, in one test. Half the
 * questions ask them to spell a word they hear, half ask what a word means.
 * This module is the pure part (choosing questions, scoring) plus the small
 * saved history of past scores.
 */

export type BigTestKind = 'spell' | 'meaning'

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
}

/** How long a test can be. A child picks one that fits their words. */
export const BIG_TEST_LENGTHS = [10, 20, 40] as const
/** Fewer learned words than this and there is nothing worth testing yet. */
export const BIG_TEST_MIN_WORDS = 4

export const BIG_TEST_KEY = 'big_test_history'
export const BIG_TEST_EVENT = 'bigTestUpdated'
/** Only the most recent results are kept. */
const HISTORY_LIMIT = 20

const shuffle = <T,>(items: readonly T[], rand: () => number): T[] => {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

const hasMeaning = (w: Word) => !!w.meaning && w.meaning.trim().length > 0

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
 * Pick the questions. Each word is asked once at most. Meaning and spelling
 * alternate, so the test is half and half; a word with no meaning is only ever
 * spelled. With fewer words than the length asked for, the test is as long
 * as the words allow.
 */
export function buildBigTest(
  learned: readonly Word[],
  length: number,
  bankMeanings: readonly string[] = [],
  rand: () => number = Math.random
): BigTestQuestion[] {
  const picked = shuffle(learned, rand).slice(0, Math.max(0, length))
  // Words with a meaning are shared out to meaning questions first, every other one.
  let wantMeaning = rand() < 0.5
  return picked.map((word) => {
    const kind: BigTestKind = wantMeaning && hasMeaning(word) ? 'meaning' : 'spell'
    if (hasMeaning(word)) wantMeaning = !wantMeaning
    return kind === 'meaning'
      ? { word, kind, choices: meaningChoices(word, learned, bankMeanings, rand) }
      : { word, kind }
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

export function saveBigTestResult(score: BigTestScore, now: Date = new Date()): BigTestRecord {
  const record: BigTestRecord = { ...score, at: now.toISOString() }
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
