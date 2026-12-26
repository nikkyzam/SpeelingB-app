import type { Command, PaletteItem } from '../../../services/subjects/robotPath'

/** How each block looks, and what it does in one plain sentence. */
export const BLOCKS: Record<PaletteItem, { icon: string; label: string; tone: string; does: string }> = {
  forward: { icon: '⬆️', label: 'Forward', tone: 'move', does: 'Rivet drives one square, the way it is facing.' },
  left: { icon: '↩️', label: 'Turn left', tone: 'move', does: 'Rivet turns to its own left. It stays on the same square.' },
  right: { icon: '↪️', label: 'Turn right', tone: 'move', does: 'Rivet turns to its own right. It stays on the same square.' },
  repeat: { icon: '🔁', label: 'Repeat', tone: 'loop', does: 'Does the blocks inside again and again, as many times as the number says.' },
  until: { icon: '🏁', label: 'Repeat until the goal', tone: 'loop', does: 'Does the blocks inside again and again, until Rivet is on the goal.' },
  'if-wall': { icon: '🧱', label: 'If wall ahead', tone: 'if', does: 'Rivet looks in front. If a wall is there, it does the blocks inside. If not, it skips them.' },
  'if-blue': { icon: '🟦', label: 'If on blue', tone: 'if', does: 'If Rivet is on a blue square, it does the blocks inside. If not, it skips them.' },
  'if-orange': { icon: '🟧', label: 'If on orange', tone: 'if', does: 'If Rivet is on an orange square, it does the blocks inside. If not, it skips them.' },
  'ifelse-wall': { icon: '🧱', label: 'If wall ahead / else', tone: 'if', does: 'If a wall is in front, Rivet does the blocks above “Else”. If not, it does the blocks below “Else”.' },
  'ifelse-blue': { icon: '🟦', label: 'If on blue / else', tone: 'if', does: 'On a blue square, Rivet does the blocks above “Else”. Anywhere else, it does the blocks below “Else”.' },
  'ifelse-orange': { icon: '🟧', label: 'If on orange / else', tone: 'if', does: 'On an orange square, Rivet does the blocks above “Else”. Anywhere else, it does the blocks below “Else”.' },
  set: { icon: '📦', label: 'Set steps', tone: 'var', does: 'Puts a number in the box called steps.' },
  go: { icon: '⏫', label: 'Forward by steps', tone: 'var', does: 'Rivet looks in the steps box and drives that many squares.' },
  define: { icon: '🧩', label: 'Make my block', tone: 'fn', does: 'Teaches Rivet a new move. The blocks inside are remembered, and done each time you use “My block”.' },
  call: { icon: '✨', label: 'My block', tone: 'fn', does: 'Does all the blocks inside “Make my block”.' },
  change: { icon: '➕', label: 'Change steps', tone: 'var', does: 'Adds to the number in the steps box. A minus number takes away.' },
}

export const paletteItem = (c: Command): PaletteItem => (c.op === 'if' ? `if-${c.when}` : (c.op as PaletteItem))
