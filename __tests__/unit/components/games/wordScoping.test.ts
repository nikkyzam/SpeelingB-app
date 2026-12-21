import { describe, it, expect } from 'vitest'
import fs from 'fs'
import path from 'path'

const SRC = path.resolve(__dirname, '../../../../src')
const GAMES_DIR = path.join(SRC, 'components/games')
const PAGES_DIR = path.join(SRC, 'pages')

/**
 * A child should only ever meet words they are actually learning. It is very
 * easy to "fix" a short game by topping it up from the whole word bank, so this
 * test guards the rule at the source: games receive their words as a prop.
 *
 * WordChef is the one exception, and only for checking whether something the
 * child spelled is a real word — it never draws game words from the bank.
 */
const ALLOWED = new Set(['WordChef'])

const gameFiles = fs
  .readdirSync(GAMES_DIR, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => ({ name: d.name, file: path.join(GAMES_DIR, d.name, 'index.tsx') }))
  .filter((g) => fs.existsSync(g.file))

/**
 * Playful pages outside src/components/games play with the child's words too —
 * Silly Sentences and Word Hunt both shipped padding from the whole bank
 * because this test only looked at the games folder.
 */
const playPages = fs
  .readdirSync(PAGES_DIR, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => ({ name: d.name, file: path.join(PAGES_DIR, d.name, 'index.tsx') }))
  .filter((p) => fs.existsSync(p.file))
  // Pages that legitimately present the whole bank: the hub is where words are
  // chosen in the first place, and Review/DailyQuiz work off the same list.
  // BigTest covers the child's chosen study list whole; it and BeePlan have their own checks below.
  .filter((p) => !['LearningHub', 'Review', 'DailyQuiz', 'GameCenter', 'BigTest', 'BeePlan'].includes(p.name))

/**
 * The learn/quiz components are where the day's words are actually taught, and
 * they were outside this guard entirely. QuizMode fell back to the whole bank
 * whenever it was handed no words — which, because of a collapsed panel, was
 * the default — so a child was tested on words nobody had taught them.
 */
const LEARNING_DIR = path.join(SRC, 'components/learning')
const learningFiles = fs
  .readdirSync(LEARNING_DIR, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => ({ name: d.name, file: path.join(LEARNING_DIR, d.name, 'index.tsx') }))
  .filter((p) => fs.existsSync(p.file))
  // The whole point of a word of the day is that it is a word they have not
  // met — it is offered to be learned, never used to test them.
  .filter((p) => p.name !== 'WordOfTheDay')

describe('the learning flow only uses the words a child is learning', () => {
  it('finds the learning components to check', () => {
    expect(learningFiles.length).toBeGreaterThan(2)
  })

  it.each(learningFiles.map((f) => f.name))(
    '%s never draws its own words from the whole bank',
    (name) => {
      const file = learningFiles.find((f) => f.name === name)!.file
      const src = fs.readFileSync(file, 'utf-8')
      // Reading every *meaning* to build wrong answers is fine — a distractor
      // is not a word the child is asked to spell.
      const offending = [...src.matchAll(/wordBank\.(getRandomWords|getAllWords|getWordsByDifficulty)\(\)?/g)]
        .filter((m) => !src.slice(m.index, m.index + 90).includes('.meaning'))
        .map((m) => m[0])
      expect(
        offending,
        `${name} picks words out of the bank. The words a child is tested on ` +
          `must be the ones they were given to learn.`
      ).toEqual([])
    }
  )
})

describe('games only use the words a child is learning', () => {
  it('finds the games to check', () => {
    expect(gameFiles.length).toBeGreaterThan(20)
  })

  gameFiles
    .filter((g) => !ALLOWED.has(g.name))
    .forEach(({ name, file }) => {
      it(`${name} never pulls words from the shared bank`, () => {
        const src = fs.readFileSync(file, 'utf-8')
        const leaks = src.match(/wordBank\.(getRandomWords?|getAllWords|getWordsByDifficulty|getWordsForLevels|getLearningList|getWordsForList|getUnlearnedWords|getWordsByCategory|searchWords)\b/g)
        expect(leaks, `${name} sources words outside the child's own list`).toBeNull()
      })
    })

  playPages.forEach(({ name, file }) => {
    it(`page ${name} never pads from the shared bank`, () => {
      const src = fs.readFileSync(file, 'utf-8')
      const leaks = src.match(/wordBank\.(getRandomWords?|getAllWords|getWordsByDifficulty|getWordsForLevels|getLearningList|getWordsForList|getUnlearnedWords|getWordsByCategory|searchWords)\b/g)
      expect(leaks, `${name} sources words outside the child's own list`).toBeNull()
    })
  })

  it('the Big Test page takes only the child\'s learned words and their study list, nothing else from the bank', () => {
    const src = fs.readFileSync(path.join(PAGES_DIR, 'BigTest/index.tsx'), 'utf-8')
    const uses = [...new Set(src.match(/wordBank\.(\w+)/g) || [])]
    expect(uses.sort()).toEqual(['wordBank.getWordById', 'wordBank.getWordsForList', 'wordBank.hasList'])
  })

  it('the bee plan counts its list to plan the days, and its games use no bank at all', () => {
    // Setting the plan up counts the words left on the chosen list; that is planning, not play.
    const setup = fs.readFileSync(path.join(PAGES_DIR, 'BeePlan/index.tsx'), 'utf-8')
    expect([...new Set(setup.match(/wordBank\.(\w+)/g) || [])].sort()).toEqual(['wordBank.getLearningList', 'wordBank.hasList'])
    // The rehearsal plays the plan's learned words (useBeePlan); the challenge plays the chapter's own words.
    for (const game of ['Rehearsal.tsx', 'ChapterChallenge.tsx']) {
      const src = fs.readFileSync(path.join(PAGES_DIR, 'BeePlan', game), 'utf-8')
      expect(src.match(/wordBank\.\w+/g), game).toBeNull()
    }
  })

  it('WordChef uses the bank only to check spelling, never to pick words', () => {
    const src = fs.readFileSync(path.join(GAMES_DIR, 'WordChef/index.tsx'), 'utf-8')
    expect(src).not.toMatch(/wordBank\.getRandomWords/)
    // The only allowed uses are dictionary lookups: is this a real word?
    const uses = src.match(/wordBank\.(\w+)/g) || []
    expect(uses.sort()).toEqual(['wordBank.getAllWords', 'wordBank.getWordByWord'])
  })
})
