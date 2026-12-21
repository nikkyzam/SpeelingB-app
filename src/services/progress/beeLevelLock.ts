import type { Word } from '../wordBank'

/**
 * Bee levels open in order on a study list (the School Bee and Champions
 * lists): Two Bee words open once every One Bee word on the list is learned,
 * and Three Bee once every Two Bee word is. Learning is what counts, not a
 * test score, so a child is never held back by one bad test day.
 *
 * Only for private study lists, which are already in level order. The bundled
 * Bee levels can be blended on purpose, and a lock there would shut most of a
 * blend away for a year.
 */

const beeLevel = (w: Word): 1 | 2 | 3 | null =>
  w.difficulty === 1 || w.difficulty === 2 || w.difficulty === 3 ? w.difficulty : null

/**
 * The highest Bee level open on this list: the lowest level that still has a
 * word to learn. With every word learned, everything is open. Levels below
 * `startLevel` are skipped (a child who starts the list at Two Bee).
 */
export function openBeeLevel(words: readonly Word[], learnedIds: ReadonlySet<string>, startLevel = 1): 1 | 2 | 3 {
  let open: 1 | 2 | 3 = 3
  for (const w of words) {
    const level = beeLevel(w)
    if (level !== null && level >= startLevel && level < open && !learnedIds.has(w.id)) open = level
  }
  return open
}

/** Whether a Bee level is still shut on this list. */
export const isBeeLevelLocked = (level: number, open: number) => level > open

/**
 * Whether a word group is shut. A group is shut only when all of it is in a
 * later level: a group that runs across the edge (three One Bee words, two Two
 * Bee words) stays open, or those last One Bee words could never be learned.
 */
export function isGroupLocked(group: readonly Word[], open: number): boolean {
  const levels = group.map(beeLevel).filter((l): l is 1 | 2 | 3 => l !== null)
  return levels.length > 0 && Math.min(...levels) > open
}

/**
 * Where to send a child who reaches for a shut group: the first group that
 * still has a word to learn in the open level (or below). Null when there is
 * none, which cannot happen while any level is shut.
 */
export function firstOpenGroup(
  words: readonly Word[],
  groupSize: number,
  learnedIds: ReadonlySet<string>,
  open: number
): number | null {
  const size = Math.max(1, groupSize)
  for (let i = 0; i < words.length; i++) {
    const w = words[i]
    const level = beeLevel(w)
    if (level !== null && level <= open && !learnedIds.has(w.id)) return Math.floor(i / size)
  }
  return null
}

const LEVEL_NAMES = { 1: 'One Bee', 2: 'Two Bee', 3: 'Three Bee' } as const

/** "Two Bee words open once you've learned every One Bee word." */
export function beeLockNote(level: number): string {
  const before = LEVEL_NAMES[(level - 1) as 1 | 2] ?? 'easier'
  const name = LEVEL_NAMES[level as 1 | 2 | 3] ?? 'These'
  return `${name} words open once you’ve learned every ${before} word.`
}
