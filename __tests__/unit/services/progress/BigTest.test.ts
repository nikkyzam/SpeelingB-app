import { describe, it, expect, beforeEach, vi } from 'vitest'
import {
  BIG_TEST_EVENT,
  BIG_TEST_KEY,
  bestBigTest,
  bigTestLevelGroups,
  bigTestLevelKey,
  bigTestSets,
  bestSetResult,
  nextSet,
  bigTestMedal,
  buildBigTest,
  getBigTestHistory,
  meaningChoices,
  recordMode,
  saveBigTestResult,
  wordsForMode,
  scoreBigTest,
} from '@/services/progress/bigTest'
import { USER_KEYS } from '@/services/persistence/userKeys'

// Made-up words only.
const word = (n: number, meaning = `meaning number ${n}`) => ({
  id: `t-${n}`,
  word: `blorp${n}`,
  meaning,
  sentence: `Sentence ${n} has blorp${n} in it.`,
  difficulty: 1 as const,
  category: 'test',
})
const WORDS = Array.from({ length: 12 }, (_, i) => word(i + 1))

/** A repeatable random number source. */
const seeded = (seed = 7) => () => {
  seed = (seed * 9301 + 49297) % 233280
  return seed / 233280
}

describe('the big test picks its questions from the words a child has learned', () => {
  it('asks each word at most once, and no more questions than asked for', () => {
    const qs = buildBigTest(WORDS, 10, [], seeded())
    expect(qs).toHaveLength(10)
    expect(new Set(qs.map((q) => q.word.id)).size).toBe(10)
    for (const q of qs) expect(WORDS).toContainEqual(q.word)
  })

  it('is as long as the words allow when there are fewer words than asked for', () => {
    expect(buildBigTest(WORDS.slice(0, 5), 20, [], seeded())).toHaveLength(5)
  })

  it('is half spelling and half meanings', () => {
    const qs = buildBigTest(WORDS, 10, [], seeded())
    const meanings = qs.filter((q) => q.kind === 'meaning').length
    expect(meanings).toBe(5)
  })

  it('only spells a word that has no meaning', () => {
    const bare = WORDS.map((w) => ({ ...w, meaning: '' }))
    const qs = buildBigTest(bare, 8, [], seeded())
    expect(qs.every((q) => q.kind === 'spell')).toBe(true)
  })

  it('gives a meaning question four different choices, one of them right', () => {
    const qs = buildBigTest(WORDS, 12, [], seeded())
    for (const q of qs.filter((x) => x.kind === 'meaning')) {
      expect(q.choices).toHaveLength(4)
      expect(new Set(q.choices).size).toBe(4)
      expect(q.choices).toContain(q.word.meaning)
    }
  })
})

describe('meaning choices', () => {
  it('uses the meanings of other learned words first', () => {
    const choices = meaningChoices(WORDS[0], WORDS, ['a bank meaning'], seeded())
    expect(choices).not.toContain('a bank meaning')
    for (const c of choices) expect(WORDS.map((w) => w.meaning)).toContain(c)
  })

  it('fills in from the bank when the child knows too few words', () => {
    const choices = meaningChoices(WORDS[0], WORDS.slice(0, 2), ['bank one', 'bank two', 'bank three'], seeded())
    expect(choices).toHaveLength(4)
    expect(choices).toContain(WORDS[0].meaning)
    expect(choices).toContain(WORDS[1].meaning)
  })

  it('never repeats a meaning or offers the right one twice', () => {
    const same = [WORDS[0], { ...WORDS[1], meaning: WORDS[0].meaning }, WORDS[2]]
    const choices = meaningChoices(WORDS[0], same, ['x', 'x', 'y', 'z'], seeded())
    expect(new Set(choices).size).toBe(choices.length)
    expect(choices.filter((c) => c === WORDS[0].meaning)).toHaveLength(1)
  })
})

describe('scoring and medals', () => {
  it('counts spelling and meanings separately', () => {
    const score = scoreBigTest([
      { wordId: 'a', kind: 'spell', correct: true },
      { wordId: 'b', kind: 'spell', correct: false },
      { wordId: 'c', kind: 'meaning', correct: true },
    ])
    expect(score).toEqual({ correct: 2, total: 3, spell: { correct: 1, total: 2 }, meaning: { correct: 1, total: 1 } })
  })

  it('gives gold, silver and bronze at 90, 80 and 70 percent', () => {
    expect(bigTestMedal({ correct: 9, total: 10 })?.name).toBe('Gold')
    expect(bigTestMedal({ correct: 8, total: 10 })?.name).toBe('Silver')
    expect(bigTestMedal({ correct: 7, total: 10 })?.name).toBe('Bronze')
    expect(bigTestMedal({ correct: 6, total: 10 })).toBeNull()
    expect(bigTestMedal({ correct: 0, total: 0 })).toBeNull()
  })
})

describe('past results', () => {
  beforeEach(() => localStorage.clear())

  it('belongs to the child, so it never carries over to a sibling', () => {
    expect(USER_KEYS).toContain(BIG_TEST_KEY)
  })

  it('keeps results newest first and announces each one so it syncs', () => {
    const heard = vi.fn()
    window.addEventListener(BIG_TEST_EVENT, heard)
    saveBigTestResult(scoreBigTest([{ wordId: 'a', kind: 'spell', correct: true }]), new Date('2026-11-01'))
    saveBigTestResult(scoreBigTest([{ wordId: 'a', kind: 'spell', correct: false }]), new Date('2026-11-02'))
    window.removeEventListener(BIG_TEST_EVENT, heard)

    const history = getBigTestHistory()
    expect(history.map((r) => r.correct)).toEqual([0, 1])
    expect(heard).toHaveBeenCalledTimes(2)
  })

  it('keeps only the last 150, enough for every level and set of a long list', () => {
    for (let i = 0; i < 155; i++) saveBigTestResult(scoreBigTest([{ wordId: 'a', kind: 'spell', correct: true }]))
    expect(getBigTestHistory()).toHaveLength(150)
  })

  it('reads nothing broken as no history', () => {
    localStorage.setItem(BIG_TEST_KEY, '{oops')
    expect(getBigTestHistory()).toEqual([])
  })

  it('finds the best score by share right, the longer test winning a tie', () => {
    const r = (correct: number, total: number) => ({ ...scoreBigTest([]), correct, total, at: '' })
    expect(bestBigTest([r(8, 10), r(18, 20), r(9, 10)])).toEqual(r(18, 20))
    expect(bestBigTest([r(5, 10), r(10, 20)])?.total).toBe(20)
    expect(bestBigTest([])).toBeNull()
  })
})

describe('a spelling test and a vocabulary test, as well as both mixed', () => {
  it('a spelling test only asks for spellings', () => {
    const qs = buildBigTest(WORDS, 10, [], seeded(), 'spelling')
    expect(qs).toHaveLength(10)
    expect(qs.every((q) => q.kind === 'spell' && !q.choices)).toBe(true)
  })

  it('a vocabulary test only asks meanings, each with four choices', () => {
    const qs = buildBigTest(WORDS, 10, [], seeded(), 'vocabulary')
    expect(qs).toHaveLength(10)
    for (const q of qs) {
      expect(q.kind).toBe('meaning')
      expect(q.choices).toHaveLength(4)
      expect(q.choices).toContain(q.word.meaning)
    }
  })

  it('a vocabulary test leaves out words with no meaning', () => {
    const mixed = [...WORDS.slice(0, 4), word(50, ''), word(51, '   ')]
    expect(wordsForMode(mixed, 'vocabulary')).toHaveLength(4)
    expect(wordsForMode(mixed, 'spelling')).toHaveLength(6)
    const qs = buildBigTest(mixed, 10, [], seeded(), 'vocabulary')
    expect(qs.map((q) => q.word.id).sort()).toEqual(['t-1', 't-2', 't-3', 't-4'])
  })

  it('remembers which test each result came from', () => {
    localStorage.clear()
    saveBigTestResult(scoreBigTest([{ wordId: 't-1', kind: 'spell', correct: true }]), new Date(), 'spelling')
    expect(getBigTestHistory()[0].mode).toBe('spelling')
  })

  it('treats results saved before the split as mixed', () => {
    expect(recordMode({})).toBe('mixed')
    expect(recordMode({ mode: 'vocabulary' })).toBe('vocabulary')
  })
})

describe('tests by Bee level', () => {
  const at = (n: number, level: 1 | 2 | 3) => ({ ...word(n), difficulty: level })
  const MIXED = [...[1, 2, 3, 4, 5].map((n) => at(n, 1)), ...[6, 7, 8, 9].map((n) => at(n, 2)), ...[10, 11, 12, 13, 14, 15].map((n) => at(n, 3))]

  it('splits the words into One Bee, Two Bee and Three Bee, easiest first', () => {
    const groups = bigTestLevelGroups(MIXED)
    expect(groups.map((g) => [g.name, g.tag, g.words.length])).toEqual([
      ['One Bee', 'Easier', 5],
      ['Two Bee', 'Harder', 4],
      ['Three Bee', 'Hardest', 6],
    ])
    expect(groups[2].words.every((w) => w.difficulty === 3)).toBe(true)
  })

  it('leaves out a level with too few words, and does not split one level', () => {
    expect(bigTestLevelGroups([...MIXED.slice(0, 5), at(20, 2), ...MIXED.slice(9)]).map((g) => g.level)).toEqual([1, 3])
    expect(bigTestLevelGroups(WORDS)).toEqual([])
  })

  it('saves which level a result was for, so each level keeps its own best', () => {
    const key = bigTestLevelKey('school', 3)
    saveBigTestResult(scoreBigTest([{ wordId: 'a', kind: 'spell', correct: true }]), new Date(), 'spelling', key)
    expect(getBigTestHistory()[0]).toMatchObject({ mode: 'spelling', group: 'school:level-3' })
  })
})

describe('learned words, 150 at a time', () => {
  const learned = (n: number) => Array.from({ length: n }, (_, i) => word(i + 1))
  const shape = (n: number) => bigTestSets(learned(n)).map((s) => [s.n, s.from, s.to, s.words.length])

  it('splits them in the order they were learned, the last set taking what is left', () => {
    expect(shape(350)).toEqual([[1, 1, 150, 150], [2, 151, 300, 150], [3, 301, 350, 50]])
    expect(shape(150)).toEqual([[1, 1, 150, 150]])
  })

  it('keeps a full set the same as more words are learned', () => {
    expect(bigTestSets(learned(440))[0].words).toEqual(bigTestSets(learned(170))[0].words)
  })

  it('adds one, two or three words over to the last set, so none is left out', () => {
    expect(shape(303)).toEqual([[1, 1, 150, 150], [2, 151, 303, 153]])
    expect(shape(304)).toEqual([[1, 1, 150, 150], [2, 151, 300, 150], [3, 301, 304, 4]])
    expect(shape(3)).toEqual([])
  })

  it('counts a set as done only when all of its words so far were tested', () => {
    const r = (correct: number, total: number) => ({ ...scoreBigTest([]), correct, total, at: '', group: 'k' })
    expect(bestSetResult([r(40, 40)], 'k', 100)).toEqual({ best: r(40, 40), done: false })
    expect(bestSetResult([r(90, 100), r(40, 40)], 'k', 100)).toEqual({ best: r(90, 100), done: true })
    expect(bestSetResult([r(90, 100)], 'other', 100)).toEqual({ best: null, done: false })
  })

  it('takes the sets in turn: one never tested, then the one tested longest ago', () => {
    const sets = bigTestSets(learned(400))
    const r = (group: string, day: number) => ({ ...scoreBigTest([]), correct: 1, total: 1, at: `2026-12-0${day}T09:00:00.000Z`, group })
    expect(nextSet(sets, 'cup', [])?.n).toBe(1)
    expect(nextSet(sets, 'cup', [r('cup:set-1', 1)])?.n).toBe(2)
    const round = [r('cup:set-3', 3), r('cup:set-2', 2), r('cup:set-1', 1)]
    expect(nextSet(sets, 'cup', round)?.n).toBe(1)
    expect(nextSet(sets, 'cup', [r('cup:set-1', 4), ...round])?.n).toBe(2)
    expect(nextSet(sets, 'cup', [r('school:set-1', 1)])?.n).toBe(1)
    expect(nextSet([], 'cup', [])).toBeNull()
  })
})
