import { describe, it, expect } from 'vitest'
import { wordBank } from '@/services/wordBank'
import { HIDDEN_WORDS, HIDDEN_LIST } from '@/services/words/hiddenWords'
import { WORLDS } from '@/theme/worlds'
import { RANKS } from '@/services/progress/WordMastery'
import { WARDROBE } from '@/services/buddy/wardrobe'
import { getAllSeasonalWords } from '@/services/seasonal'
import { VERSES, verseOfTheDay } from '@/services/faith/verses'

/** Magic and occult themes have no place in a Christian children's app. */
const MAGIC = /\b(magic(al)?|magician|wizard|witch(craft)?|sorcer(er|ess|y)|potion|wand|enchant(ed)?|fairy|fairies|spooky|haunt(ed)?|ghost|cauldron|unicorn|mermaid)\b/i

describe('clean, Christian content', () => {
  it('never teaches or plays an occult word, though saved ids still resolve', () => {
    const playable = wordBank.getAllWords()
    for (const w of playable) expect(HIDDEN_WORDS.has(w.word.toLowerCase()), w.word).toBe(false)
    for (const level of [1, 2, 3]) {
      expect(wordBank.getWordsForLevels([level]).some((w) => w.list === HIDDEN_LIST)).toBe(false)
    }
    const warlock = wordBank.getWordByWord('warlock')
    expect(warlock?.list).toBe(HIDDEN_LIST)
    expect(wordBank.getWordById(warlock!.id)).toBeDefined()
  })

  it('no playable word teaches magic in its meaning, sentence or question', () => {
    const offenders = wordBank
      .getAllWords()
      .filter((w) => !w.list)
      .filter((w) => {
        // A word may name itself in its own sentence (wand, mermaid); look at the rest.
        const text = [w.meaning, w.vocabulary_question ?? '', ...(w.sentences ?? [w.sentence])].join(' ')
        return MAGIC.test(text.replace(new RegExp(`\\b${w.word}\\b`, 'gi'), ''))
      })
      .map((w) => `${w.word}: ${w.sentences?.[0] ?? w.sentence}`)
    expect(offenders).toEqual([])
  })

  it('worlds, ranks, buddy items and seasonal words are free of magic themes', () => {
    for (const w of Object.values(WORLDS)) expect(`${w.name} ${w.tagline} ${w.mascot}`, w.id).not.toMatch(MAGIC)
    for (const w of Object.values(WORLDS)) expect(w.mascot).not.toMatch(/🦄|🧜|🧙|🧚|👻|🪄/u)
    for (const r of RANKS) expect(`${r.title} ${r.icon}`).not.toMatch(/wizard|🧙/i)
    for (const i of WARDROBE) expect(`${i.name} ${i.blurb} ${i.emoji}`, i.id).not.toMatch(/magic|spell|🪄/i)
    for (const w of getAllSeasonalWords()) expect(`${w.word} ${w.meaning} ${w.sentence}`, w.id).not.toMatch(MAGIC)
  })

  it('shows a Bible verse every day', () => {
    expect(VERSES.length).toBeGreaterThan(7)
    expect(VERSES.every((v) => v.text && v.ref)).toBe(true)
    expect(verseOfTheDay(new Date(2026, 0, 1))).not.toEqual(verseOfTheDay(new Date(2026, 0, 2)))
  })
})
