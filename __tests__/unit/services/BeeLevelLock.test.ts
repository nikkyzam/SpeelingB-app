import { describe, it, expect } from 'vitest'
import type { Word } from '@/services/wordBank'
import { beeLockNote, firstOpenGroup, isBeeLevelLocked, isGroupLocked, openBeeLevel } from '@/services/progress/beeLevelLock'

// Made-up words: 1–6 One Bee, 7–10 Two Bee, 11–12 Three Bee.
const level = (n: number) => (n <= 6 ? 1 : n <= 10 ? 2 : 3) as 1 | 2 | 3
const WORDS = Array.from({ length: 12 }, (_, i) => ({
  id: `z-${i + 1}`,
  word: `zibble${i + 1}`,
  meaning: 'a made-up word',
  sentence: 'A zibble.',
  difficulty: level(i + 1),
  category: 'test',
  list: 'pretend',
})) as Word[]
const learned = (n: number) => new Set(WORDS.slice(0, n).map((w) => w.id))

describe('Bee levels opening in order', () => {
  it('opens only One Bee until every One Bee word is learned', () => {
    expect(openBeeLevel(WORDS, learned(0))).toBe(1)
    expect(openBeeLevel(WORDS, learned(5))).toBe(1)
    expect(openBeeLevel(WORDS, learned(6))).toBe(2)
    expect(openBeeLevel(WORDS, learned(10))).toBe(3)
    expect(openBeeLevel(WORDS, learned(12))).toBe(3)
  })

  it('goes by the earliest word not learned, even one skipped near the start', () => {
    const allButFirst = new Set(WORDS.slice(1, 10).map((w) => w.id))
    expect(openBeeLevel(WORDS, allButFirst)).toBe(1)
  })

  it('counts the levels below where a child starts as open', () => {
    expect(openBeeLevel(WORDS, learned(0), 2)).toBe(2)
    expect(openBeeLevel(WORDS, new Set(WORDS.slice(6, 10).map((w) => w.id)), 2)).toBe(3)
    expect(openBeeLevel(WORDS, learned(0), 3)).toBe(3)
  })

  it('shuts a level above the open one', () => {
    expect(isBeeLevelLocked(1, 1)).toBe(false)
    expect(isBeeLevelLocked(2, 1)).toBe(true)
    expect(isBeeLevelLocked(3, 2)).toBe(true)
    expect(isBeeLevelLocked(3, 3)).toBe(false)
  })

  it('keeps a group that runs across the edge open, so its One Bee words can be learned', () => {
    // Groups of 4: [1-4] One, [5-8] One+Two, [9-12] Two+Three.
    const group = (i: number) => WORDS.slice(i * 4, i * 4 + 4)
    expect(isGroupLocked(group(0), 1)).toBe(false)
    expect(isGroupLocked(group(1), 1)).toBe(false)
    expect(isGroupLocked(group(2), 1)).toBe(true)
    expect(isGroupLocked(group(2), 2)).toBe(false)
  })

  it('sends a child to the first group with a word still to learn', () => {
    expect(firstOpenGroup(WORDS, 4, learned(0), 1)).toBe(0)
    expect(firstOpenGroup(WORDS, 4, learned(5), 1)).toBe(1)
    const skippedOne = new Set([...learned(6)].filter((id) => id !== 'z-2'))
    expect(firstOpenGroup(WORDS, 4, skippedOne, 1)).toBe(0)
  })

  it('tells the child what opens the next level', () => {
    expect(beeLockNote(2)).toBe('Two Bee words open once you’ve learned every One Bee word.')
    expect(beeLockNote(3)).toBe('Three Bee words open once you’ve learned every Two Bee word.')
  })
})
