#!/usr/bin/env node
/**
 * Upload one of the Lydia Hart novels (see src/services/novels) to Firestore.
 *
 * The books bold every word of a copyrighted study list, so, like the list,
 * they live only in the gitignored private/ folder and in Firestore, where
 * signed-in users can read them:
 *   wordLists/novel-<bookId>        { title, version, chapters: [{ n, title, words }] }
 *   wordLists/novel-<bookId>--<n>   { n, title, text }
 *
 * Input: private/novels/<bookId>/ch-01.md, ch-02.md, … Each starts with
 * "# Chapter N: Title"; list words are in **bold**. Picture books also have
 * ch-01.svg, … (one picture per chapter) and cover.svg; they ride along in
 * the chapter (`picture`) and contents (`cover`) documents. More pictures
 * inside a chapter are listed in pictures.json, in reading order:
 *   { "1": [{ "file": "ch-01-2.svg", "before": "opening words of a paragraph" }] }
 * and go in the chapter as `pictures: [{ at: <paragraph>, svg }]`. An SVG must be
 * self-contained and inert (no scripts, images, links or event handlers). Every bold run must be a
 * word on the list (checked against private/word-lists/parts/<list>-*.json),
 * so a tap in the reader always finds a meaning.
 *
 * Usage (needs the gitignored serviceAccountKey.json, see set-admin.mjs):
 *   node scripts/upload-novel.mjs lydia-hart-1 champions-2027 --dry-run
 *   node scripts/upload-novel.mjs lydia-hart-1 champions-2027
 *
 * Every upload bumps `version`.
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve, join } from 'node:path'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const [, , bookId, listId, flag] = process.argv
const dryRun = flag === '--dry-run'
if (!bookId || !listId) {
  console.error('Usage: node scripts/upload-novel.mjs <bookId> <listId> [--dry-run]')
  process.exit(1)
}

const bookDir = join(ROOT, 'private', 'novels', bookId)
const files = existsSync(bookDir) ? readdirSync(bookDir).filter((f) => /^ch-\d+\.md$/.test(f)).sort() : []
if (!files.length) {
  console.error(`No chapters (ch-NN.md) in ${bookDir}`)
  process.exit(1)
}

const partsDir = join(ROOT, 'private', 'word-lists', 'parts')
const fold = (s) => s.toLowerCase().replace(/[’‘]/g, "'").trim()
const listWords = new Set(
  readdirSync(partsDir)
    .filter((f) => f.startsWith(`${listId}-`) && f.endsWith('.json'))
    .flatMap((f) => JSON.parse(readFileSync(join(partsDir, f), 'utf8')))
    .map((e) => fold(e.word))
)
if (!listWords.size) {
  console.error(`No words found for list ${listId}`)
  process.exit(1)
}

const problems = []
/** A picture, if there is one, checked to be a plain drawing: the app shows it as an image. */
const readSvg = (name) => {
  const path = join(bookDir, name)
  if (!existsSync(path)) return undefined
  const svg = readFileSync(path, 'utf8').trim()
  if (!svg.startsWith('<svg') || !svg.endsWith('</svg>')) problems.push(`${name}: not a single <svg> element`)
  if (/<script|<image|<foreignObject|\son\w+=|href=["'](?!#)|@import|url\((?!#)/i.test(svg)) problems.push(`${name}: scripts, images, handlers or outside links`)
  if (svg.length > 60000) problems.push(`${name}: ${svg.length} bytes is too big`)
  return svg
}
const cover = readSvg('cover.svg')
const picturesPath = join(bookDir, 'pictures.json')
const inside = existsSync(picturesPath) ? JSON.parse(readFileSync(picturesPath, 'utf8')) : {}
const bare = (s) => s.replace(/\*/g, '').replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim()
/** The pictures inside a chapter, each with the paragraph it belongs to (counted as parseChapterText in src/services/novels does). */
const picturesFor = (n, text) => {
  const paras = text.replace(/^\s*#[^\n]*\n/, '').split(/\n\s*\n/).filter((p) => p.trim()).map(bare)
  const found = (inside[n] ?? []).map(({ file, before }) => {
    const hits = paras.flatMap((p, k) => (p.startsWith(bare(before)) ? [k] : []))
    if (hits.length !== 1) problems.push(`${file}: "${before}" opens ${hits.length} paragraphs of chapter ${n}, not one`)
    const svg = readSvg(file)
    if (!svg) problems.push(`${file}: missing`)
    return { at: hits[0] ?? 0, svg }
  })
  if (found.some((p, k) => k && p.at < found[k - 1].at)) problems.push(`chapter ${n}: list its pictures in reading order`)
  return found
}
const chapters = files.map((f, i) => {
  const text = readFileSync(join(bookDir, f), 'utf8').trim()
  const n = i + 1
  const title = text.match(/^#\s*(.+)$/m)?.[1]?.trim()
  if (!title) problems.push(`${f}: first line must be "# Chapter ${n}: Title"`)
  const bold = [...text.matchAll(/\*\*(.+?)\*\*/g)].map((m) => m[1])
  for (const b of bold) if (!listWords.has(fold(b))) problems.push(`${f}: **${b}** is not on the ${listId} list`)
  const picture = readSvg(f.replace(/\.md$/, '.svg'))
  const pictures = picturesFor(n, text)
  return { n, title: title ?? `Chapter ${n}`, text, words: new Set(bold.map(fold)).size, ...(picture ? { picture } : {}), ...(pictures.length ? { pictures } : {}) }
})
if (problems.length) {
  console.error(`${problems.length} problem(s):\n` + problems.slice(0, 40).join('\n'))
  process.exit(1)
}
const total = chapters.reduce((s, c) => s + c.words, 0)
console.log(`${bookId}: ${chapters.length} chapters, ${total} list words in bold, ${chapters.reduce((s, c) => s + (c.picture ? 1 : 0) + (c.pictures?.length ?? 0), 0)} pictures${cover ? ', a cover' : ''}.`)
for (const c of chapters) {
  const bytes = Buffer.byteLength(JSON.stringify(c))
  if (bytes > 900_000) problems.push(`chapter ${c.n} is too big for one document (${bytes} bytes)`)
}
if (problems.length) {
  console.error(problems.join('\n'))
  process.exit(1)
}
if (dryRun) {
  console.log('Dry run: nothing uploaded.')
  process.exit(0)
}

const { initializeApp, cert } = await import('firebase-admin/app')
const { getFirestore, FieldValue } = await import('firebase-admin/firestore')
const keyPath = process.env.GOOGLE_APPLICATION_CREDENTIALS || join(ROOT, 'serviceAccountKey.json')
initializeApp({ credential: cert(JSON.parse(readFileSync(keyPath, 'utf8'))) })
const col = getFirestore().collection('wordLists')
const ref = col.doc(`novel-${bookId}`)
const prev = await ref.get()
const version = (prev.exists ? prev.data().version ?? 0 : 0) + 1
// Chapters first, so the contents never point at a chapter that isn't there.
for (const c of chapters) {
  await col.doc(`novel-${bookId}--${c.n}`).set({ n: c.n, title: c.title, text: c.text, version, ...(c.picture ? { picture: c.picture } : {}), ...(c.pictures ? { pictures: c.pictures } : {}) })
}
await ref.set({
  title: bookId,
  list: listId,
  version,
  chapters: chapters.map(({ n, title, words }) => ({ n, title, words })),
  ...(cover ? { cover } : {}),
  updatedAt: FieldValue.serverTimestamp(),
})
console.log(`Uploaded wordLists/novel-${bookId}, version ${version}.`)
