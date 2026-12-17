/**
 * Words from the bundled competition lists that are about magic, the occult
 * or spirits. BrightHive is a Christian learning app, so they are never
 * taught, quizzed, played or offered as a quiz distractor. They stay in the
 * data (word ids are positional — see src/data/CLAUDE.md), so any saved
 * progress on them still resolves through getWordById.
 *
 * Ordinary words that only used magic as an example (astonish, wand…) were
 * rewritten in the data instead of being hidden.
 */
export const HIDDEN_LIST = 'hidden'

export const HIDDEN_WORDS: ReadonlySet<string> = new Set([
  'alchemy', 'amulet', 'augury', 'bewitched', 'bruja', 'clairvoyance', 'conjure', 'druid',
  'elixir', 'ensorcell', 'fang shih', 'golem', 'haunted', 'magician', 'merlin', 'oracle',
  'phantasmagoria', 'phantasmal', 'revenant', 'shaman', 'shazam', 'soothsayer', 'spectral',
  'sprite', 'talisman', 'warlock', 'wiccan', 'zombielike',
  // From the 2027 champions list (a private list): divination, spirits and spells.
  'anito', 'apotropaic', 'asura', 'dryad', 'faun', 'fravashi', 'hexenbesen', 'korrigan',
  'nomancy', 'numerology', 'querent', 'sortileger', 'telepathic', 'theosophy', 'wabeno', 'witch of agnesi', 'zemi',
])

export const isHiddenWord = (word: string): boolean => HIDDEN_WORDS.has(word.toLowerCase().trim())
