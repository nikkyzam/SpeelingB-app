import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAudio } from '../../contexts/AudioContext'
import Button from '../../components/common/Button'
import type { Word } from '../../services/wordBank'
import { WORD_LISTS_EVENT } from '../../services/wordLists'
import { useRewardStore } from '../../stores/rewards/useRewardStore'
import {
  claimChapterStars,
  findNovelWord,
  loadChapter,
  loadNovel,
  markChapterRead,
  markWordFound,
  paginate,
  parseChapterText,
  seriesBooks,
  seriesInfo,
  setPlace,
  svgSource,
  wordsFound,
  type NovelChapter,
  type NovelInfo,
  type NovelMeta,
  type NovelPage,
  type NovelPiece,
} from '../../services/novels'
import { pictureTitle, prefersLessMotion, useProgress, type Load } from './shared'

/** Stars for reading a chapter to the end (once per chapter). */
export const READ_STARS = 3
/** Faster than this a page wasn't read, so a chapter flipped through earns no stars. */
const SECONDS_A_PAGE = 4
/** About how many words fit on a page: one page on a phone or tablet held tall, two side by side on a wide screen. */
const WORDS_A_PAGE = { single: { normal: 115, big: 70 }, spread: { normal: 135, big: 100 } }
const TURN_MS = 260

type Turn = { dir: 1 | -1; to: number; phase: 1 | 2 }
type Leaf = { side: 'left' | 'right' | 'only'; page: number; anim: string }

const useWide = () => {
  const query = '(min-width: 960px)'
  const get = () => {
    try {
      return !!window.matchMedia?.(query).matches
    } catch {
      return false
    }
  }
  const [wide, setWide] = useState(get)
  useEffect(() => {
    const mq = window.matchMedia?.(query)
    if (!mq?.addEventListener) return
    const update = () => setWide(mq.matches)
    mq.addEventListener('change', update)
    return () => mq.removeEventListener('change', update)
  }, [])
  return wide
}

const plain = (pieces: NovelPiece[][]) => pieces.filter((p) => !p[0]?.rule).map((p) => p.map((x) => x.text).join('')).join('\n\n')
const chapterName = (title: string) => title.replace(/^Chapter \d+:\s*/, '')

/** `/novels/:bookId/:chapter`: the chapter as a book whose pages turn. Bold words open a card with the word's meaning. */
const BookReader: React.FC<{ book: NovelInfo; n: number }> = ({ book, n }) => {
  const navigate = useNavigate()
  const { speak, stopSpeaking } = useAudio()
  const { addStars } = useRewardStore()
  const progress = useProgress()
  const young = !!seriesInfo(book.series)?.young
  const wide = useWide()
  const per = wide ? 2 : 1

  const [meta, setMeta] = useState<NovelMeta | null>(null)
  const [chapter, setChapter] = useState<Load<NovelChapter>>({ state: 'loading' })
  // Younger readers start with big text; anyone can switch.
  const [big, setBig] = useState(young)
  const [at, setAt] = useState(0)
  const [turn, setTurn] = useState<Turn | null>(null)
  const [picked, setPicked] = useState<{ text: string; word?: Word } | null>(null)
  const [pop, setPop] = useState(0)
  const [reading, setReading] = useState(false)
  const [ending, setEnding] = useState<{ stars: number; tooFast: boolean } | null>(null)
  // The list may still be downloading when a chapter opens; look words up again when it lands.
  const [, setListTick] = useState(0)
  const topPara = useRef<number | null>(null)
  const opened = useRef(Date.now())
  const timers = useRef<number[]>([])
  const touch = useRef<{ x: number; y: number } | null>(null)
  const swiped = useRef(false)

  useEffect(() => {
    const bump = () => setListTick((t) => t + 1)
    window.addEventListener(WORD_LISTS_EVENT, bump)
    return () => window.removeEventListener(WORD_LISTS_EVENT, bump)
  }, [])

  useEffect(() => {
    let live = true
    document.scrollingElement?.scrollTo?.(0, 0)
    loadNovel(book.id).then((m) => live && setMeta(m)).catch(() => undefined)
    loadChapter(book.id, n)
      .then((c) => live && setChapter(c ? { state: 'ready', data: c } : { state: 'missing' }))
      .catch(() => live && setChapter({ state: 'error' }))
    return () => {
      live = false
      timers.current.forEach((t) => window.clearTimeout(t))
      stopSpeaking()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book.id, n])

  const data = chapter.state === 'ready' ? chapter.data : null
  const paragraphs = useMemo(() => (data ? parseChapterText(data.text) : []), [data])
  const perPage = WORDS_A_PAGE[wide ? 'spread' : 'single'][big ? 'big' : 'normal']
  const pages: NovelPage[] = useMemo(() => paginate(paragraphs, perPage, !!data?.picture, data?.pictures?.map((p) => p.at)), [paragraphs, perPage, data])
  // The text pages, then "The End" of the chapter.
  const endPage = pages.length
  const pageCount = pages.length + 1
  const align = useCallback((i: number) => Math.max(0, i - (i % per)), [per])
  const count = meta?.chapters.length ?? book.chapters
  const boldWords = useMemo(() => paragraphs.flatMap((p) => p.filter((x) => x.word).map((x) => x.text)), [paragraphs])
  const found = wordsFound(progress, book.id, boldWords)
  const jarTotal = new Set(boldWords.map((w) => w.toLowerCase())).size

  // Open at the bookmark (or the start); after the text size or screen changes, stay on the same paragraph.
  useEffect(() => {
    if (!data) return
    if (topPara.current === null) {
      const place = progress[book.id]?.place
      topPara.current = place?.n === n ? place.para : 0
    }
    const want = topPara.current
    let i = 0
    // The first page of that paragraph: a long paragraph runs on over pages that share its start.
    pages.forEach((p, k) => {
      if (p.start <= want && (k === 0 || pages[k - 1].start < p.start)) i = k
    })
    setAt(align(i))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pages, align, data])

  // Remember the page; at "The End", count the chapter read and pay its stars.
  useEffect(() => {
    if (!data || turn) return
    const top = pages[at]
    if (top) {
      topPara.current = top.start
      setPlace(book.id, n, top.start)
    }
    if (at + per > endPage && !ending) {
      markChapterRead(book.id, n)
      const tooFast = (Date.now() - opened.current) / 1000 < pages.length * SECONDS_A_PAGE
      const due = !tooFast && claimChapterStars(book.id, n)
      if (due) addStars(READ_STARS)
      setEnding({ stars: due ? READ_STARS : 0, tooFast })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at, turn, data])

  const settle = (to: number) => {
    setAt(to)
    setTurn(null)
  }

  const flip = (dir: 1 | -1) => {
    if (turn) return
    const to = at + dir * per
    if (to < 0 || to > endPage) return
    stopSpeaking()
    setReading(false)
    setPicked(null)
    if (prefersLessMotion()) return settle(to)
    setTurn({ dir, to, phase: 1 })
    if (per === 2) {
      timers.current.push(window.setTimeout(() => setTurn({ dir, to, phase: 2 }), TURN_MS))
      timers.current.push(window.setTimeout(() => settle(to), TURN_MS * 2))
    } else {
      timers.current.push(window.setTimeout(() => settle(to), TURN_MS * 1.8))
    }
  }

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && /INPUT|TEXTAREA/.test(e.target.tagName)) return
      if (e.key === 'ArrowRight' || e.key === 'PageDown') flip(1)
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') flip(-1)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })

  const tap = (text: string) => {
    const word = findNovelWord(text, book.list)
    setPicked({ text, word })
    speak(word?.word ?? text)
    if (markWordFound(book.id, text)) setPop((p) => p + 1)
  }

  const readAloud = async () => {
    if (reading) {
      stopSpeaking()
      setReading(false)
      return
    }
    const shown = [at, at + 1].slice(0, per).filter((i) => i < endPage)
    const text = shown.map((i) => plain(pages[i].paras)).join('\n\n')
    if (!text) return
    setReading(true)
    try {
      await speak(text)
    } finally {
      setReading(false)
    }
  }

  // What each side shows, and the leaf in mid-turn.
  let left = at
  let right = at + 1
  let leaf: Leaf | null = null
  if (turn && per === 2) {
    if (turn.dir === 1) {
      right = turn.to + 1
      leaf = turn.phase === 1 ? { side: 'right', page: at + 1, anim: 'fold-left' } : { side: 'left', page: turn.to, anim: 'unfold-left' }
    } else {
      left = turn.to
      leaf = turn.phase === 1 ? { side: 'left', page: at, anim: 'fold-right' } : { side: 'right', page: turn.to + 1, anim: 'unfold-right' }
    }
  } else if (turn) {
    left = turn.dir === 1 ? turn.to : at
    leaf = turn.dir === 1 ? { side: 'only', page: at, anim: 'lift' } : { side: 'only', page: turn.to, anim: 'lay' }
  }

  const nextBook = (() => {
    const books = seriesBooks(book.series)
    return books[books.findIndex((b) => b.id === book.id) + 1]
  })()

  const renderPage = (i: number, side: 'left' | 'right' | 'only') => {
    if (!data) return null
    if (i > endPage) return <div className={`nv-paper is-${side} is-blank`} aria-hidden />
    if (i === endPage) {
      const last = n >= count
      return (
        <div className={`nv-paper is-${side} nv-endpage`}>
          <div className="nv-burst" aria-hidden>
            {['⭐', '✨', '🌟', '⭐', '✨', '🌟', '⭐', '✨'].map((s, k) => (
              <span key={k} style={{ '--k': k } as React.CSSProperties}>
                {s}
              </span>
            ))}
          </div>
          <p className="nv-end-mark">❦ The End of Chapter {n} ❦</p>
          <h2>{last ? `🏆 You finished the whole book!` : `🎉 You finished Chapter ${n}!`}</h2>
          {ending && ending.stars > 0 && <p className="nv-end-stars">⭐ +{ending.stars} stars for reading</p>}
          {ending?.tooFast && !progress[book.id]?.starred?.includes(n) && (
            <p className="nv-end-hint">Read every page to earn this chapter’s ⭐ stars — no rush!</p>
          )}
          <p className="nv-end-jar">
            🍯 You found <strong>{found}</strong> of {jarTotal} bee words in this chapter.
            {found < jarTotal && ' Turn back and tap the bold words to fill your jar!'}
          </p>
          <div className="nv-end-actions">
            {!last && meta?.chapters[n] && (
              <div className="nv-teaser">
                <span className="nv-teaser-label">Coming up…</span>
                <span className="nv-teaser-title">
                  Chapter {n + 1}: {chapterName(meta.chapters[n].title)}
                </span>
                <Button onClick={() => navigate(`/novels/${book.id}/${n + 1}`)}>Turn to Chapter {n + 1} →</Button>
              </div>
            )}
            {last && nextBook && (
              <div className="nv-teaser">
                <span className="nv-teaser-label">The story goes on in…</span>
                <span className="nv-teaser-title">{nextBook.title}</span>
                <Button onClick={() => navigate(`/novels/${nextBook.id}`)}>Open the next book →</Button>
              </div>
            )}
            <Button variant="secondary" icon="🔎" onClick={() => navigate(`/novels/${book.id}/${n}/challenge`)}>
              Chapter Challenge
            </Button>
            <Button variant="secondary" onClick={() => navigate(`/novels/${book.id}`)}>
              📚 Back to the book
            </Button>
          </div>
        </div>
      )
    }
    const page = pages[i]
    const drawing = page.picture === undefined ? undefined : data.pictures?.[page.picture]?.svg
    // A slanted opening line ("Friday, 5:00 a.m.") is a time stamp: the big first letter goes on the story after it.
    const stamped = page.first && page.paras.length > 1 && page.paras[0].every((p) => p.italic)
    const opening = stamped ? 1 : 0
    return (
      <div className={`nv-paper is-${side}`}>
        <div className="nv-running" aria-hidden>
          {i % 2 ? chapterName(data.title) : book.title}
        </div>
        {page.first && (
          <header className="nv-chapter-head">
            <span className="nv-chapter-label">Chapter {n}</span>
            <h1>{chapterName(data.title)}</h1>
            {data.picture ? (
              <img className="nv-picture" src={svgSource(data.picture)} alt={pictureTitle(data.picture) ?? `A picture for ${data.title}`} />
            ) : (
              <span className="nv-flourish" aria-hidden>
                ❧
              </span>
            )}
          </header>
        )}
        {drawing && <img className="nv-picture is-inside" src={svgSource(drawing)} alt={pictureTitle(drawing) ?? `A picture for ${data.title}`} />}
        <div className="nv-text">
          {page.paras.map((pieces, k) => (
            <p key={k} className={pieces[0]?.rule ? 'nv-break' : stamped && k === 0 ? 'nv-stamp' : page.first && k === opening ? 'nv-dropcap' : page.cont?.includes(k) ? 'nv-cont' : ''}>
              {pieces.map((piece, j) =>
                piece.word ? (
                  <button
                    key={j}
                    type="button"
                    className={`nv-word ${progress[book.id]?.found?.includes(piece.text.toLowerCase().replace(/[’‘]/g, "'")) ? 'is-found' : ''}`}
                    onClick={() => tap(piece.text)}
                  >
                    {piece.text}
                  </button>
                ) : piece.italic ? (
                  <em key={j}>{piece.text}</em>
                ) : (
                  <React.Fragment key={j}>{piece.text}</React.Fragment>
                )
              )}
            </p>
          ))}
        </div>
        <div className="nv-folio" aria-hidden>
          {i + 1}
        </div>
      </div>
    )
  }

  const shownTo = Math.min(at + per, pageCount)

  return (
    <div className={`novels-page nv-reader ${big ? 'is-big' : ''} ${young ? 'is-young' : ''} series-${book.series}`}>
      <div className="nv-topbar">
        <button type="button" className="nv-back" onClick={() => navigate(`/novels/${book.id}`)}>
          ← Book
        </button>
        <span className="nv-where">Chapter {n}</span>
        <span className="nv-tools">
          <span className="nv-jar" aria-label={`${found} of ${jarTotal} bee words found`} title="Bee words you found">
            🍯 {found}/{jarTotal}
            {pop > 0 && (
              <span key={pop} className="nv-jar-pop" aria-hidden>
                +1
              </span>
            )}
          </span>
          <button type="button" className="nv-tool" aria-pressed={reading} onClick={readAloud} aria-label={reading ? 'Stop reading' : 'Read this page to me'}>
            {reading ? '⏹' : '🔊'}
          </button>
          <button type="button" className="nv-tool" aria-pressed={big} onClick={() => setBig((b) => !b)} aria-label={big ? 'Smaller text' : 'Bigger text'}>
            {big ? 'A−' : 'A+'}
          </button>
        </span>
      </div>

      {chapter.state === 'loading' && <p className="nv-note">Opening the book…</p>}
      {chapter.state === 'missing' && <p className="nv-note">This chapter isn’t here yet.</p>}
      {chapter.state === 'error' && <p className="nv-note">Couldn’t open this chapter. Check the internet and try again.</p>}
      {data && (
        <>
          <div className="nv-progressbar" aria-hidden>
            <span style={{ width: `${(shownTo / pageCount) * 100}%` }} />
          </div>
          <div
            className={`nv-book ${per === 2 ? 'is-spread' : 'is-single'}`}
            onPointerDown={(e) => {
              touch.current = { x: e.clientX, y: e.clientY }
            }}
            onPointerUp={(e) => {
              const start = touch.current
              touch.current = null
              if (!start) return
              const dx = e.clientX - start.x
              const dy = e.clientY - start.y
              if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.3) {
                swiped.current = true
                flip(dx < 0 ? 1 : -1)
              }
            }}
            onClick={(e) => {
              // A swipe already turned the page; a tap on a word or button does its own thing.
              if (swiped.current) {
                swiped.current = false
                return
              }
              if ((e.target as HTMLElement).closest('button, a, input')) return
              // The first tap after a word card just closes it.
              if (picked) {
                setPicked(null)
                return
              }
              // Tap the right of the page to go on, the left to go back (on two pages, the left page goes back).
              const box = e.currentTarget.getBoundingClientRect()
              const x = box.width ? (e.clientX - box.left) / box.width : 1
              flip(x < (per === 2 ? 0.5 : 0.3) ? -1 : 1)
            }}
          >
            {per === 2 ? (
              <>
                <div className="nv-half is-left">{renderPage(left, 'left')}</div>
                <div className="nv-half is-right">{renderPage(right, 'right')}</div>
                <div className="nv-gutter" aria-hidden />
              </>
            ) : (
              <div className="nv-half is-only">{renderPage(left, 'only')}</div>
            )}
            {leaf && (
              <div key={`${leaf.page}-${leaf.anim}`} className={`nv-leaf is-${leaf.side} anim-${leaf.anim}`} aria-hidden>
                {renderPage(leaf.page, leaf.side)}
                <span className="nv-leaf-shade" />
              </div>
            )}
          </div>
          <nav className="nv-pager" aria-label="Turn the page">
            <button type="button" className="nv-turn" onClick={() => flip(-1)} disabled={at === 0} aria-label="Previous page">
              ‹
            </button>
            <span className="nv-pageno">
              {at + per > endPage ? 'The End' : per === 2 ? `Pages ${at + 1}–${at + 2}` : `Page ${at + 1}`}
            </span>
            <button type="button" className="nv-turn is-next" onClick={() => flip(1)} disabled={at + per > endPage} aria-label="Next page">
              ›
            </button>
          </nav>
        </>
      )}

      {picked && (
        <div className="nv-card" role="dialog" aria-label={`The word ${picked.word?.word ?? picked.text}`}>
          <button type="button" className="nv-card-close" aria-label="Close" onClick={() => setPicked(null)}>
            ×
          </button>
          <div className="nv-card-word">
            {picked.word?.word ?? picked.text}
            <button type="button" className="nv-card-say" aria-label="Hear it again" onClick={() => speak(picked.word?.word ?? picked.text)}>
              🔊
            </button>
          </div>
          {picked.word ? (
            <p className="nv-card-meaning">{picked.word.meaning}</p>
          ) : (
            <p className="nv-card-meaning">This word’s meaning comes with the 2027 Champions list — it loads after you sign in.</p>
          )}
          <p className="nv-card-jar">🍯 In your word jar</p>
        </div>
      )}
    </div>
  )
}

export default BookReader
