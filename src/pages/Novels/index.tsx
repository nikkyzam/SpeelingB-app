import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useUser } from '../../contexts/UserContext'
import { useAudio } from '../../contexts/AudioContext'
import Button from '../../components/common/Button'
import type { Word } from '../../services/wordBank'
import { WORD_LISTS_EVENT } from '../../services/wordLists'
import {
  NOVELS,
  NOVEL_PROGRESS_EVENT,
  findNovelWord,
  getNovelProgress,
  loadChapter,
  loadNovel,
  markChapterRead,
  novelInfo,
  parseChapterText,
  setLastChapter,
  type NovelChapter,
  type NovelMeta,
} from '../../services/novels'
import './Novels.css'

type Load<T> = { state: 'loading' } | { state: 'ready'; data: T } | { state: 'missing' } | { state: 'error' }

const useProgress = () => {
  const [progress, setProgress] = useState(getNovelProgress)
  useEffect(() => {
    const update = () => setProgress(getNovelProgress())
    window.addEventListener(NOVEL_PROGRESS_EVENT, update)
    return () => window.removeEventListener(NOVEL_PROGRESS_EVENT, update)
  }, [])
  return progress
}

/** `/novels`: the bookshelf. Each book lists its chapters; a tick marks the ones read. */
const Bookshelf: React.FC = () => {
  const navigate = useNavigate()
  const progress = useProgress()
  const [books, setBooks] = useState<Record<string, Load<NovelMeta>>>({})

  useEffect(() => {
    let live = true
    for (const b of NOVELS) {
      loadNovel(b.id)
        .then((meta) => live && setBooks((all) => ({ ...all, [b.id]: meta ? { state: 'ready', data: meta } : { state: 'missing' } })))
        .catch(() => live && setBooks((all) => ({ ...all, [b.id]: { state: 'error' } })))
    }
    return () => {
      live = false
    }
  }, [])

  return (
    <div className="novels-page">
      <h1>📚 Lydia Hart Books</h1>
      <p className="nv-lead">
        Two stories about Lydia, a sixth grader on her way to the National Spelling Bee. Every word from the 2027 champions
        list is in them — tap a <strong className="nv-sample">bold word</strong> to hear it and see what it means.
      </p>
      {NOVELS.map((b) => {
        const load = books[b.id] ?? { state: 'loading' }
        const mine = progress[b.id]
        const read = new Set(mine?.read ?? [])
        return (
          <section key={b.id} className="nv-book">
            <div className="nv-book-head">
              <span className="nv-book-icon" aria-hidden>{b.icon}</span>
              <div>
                <h2>{b.title}</h2>
                <p className="nv-sub">{b.subtitle}</p>
              </div>
            </div>
            {load.state === 'loading' && <p className="nv-note">Opening the book…</p>}
            {load.state === 'missing' && <p className="nv-note">This book isn’t on the shelf yet.</p>}
            {load.state === 'error' && <p className="nv-note">Couldn’t open this book. Check the internet and try again.</p>}
            {load.state === 'ready' && (
              <>
                <div className="nv-progress">
                  {read.size} of {load.data.chapters.length} chapters read
                  {mine?.last && (
                    <Button size="small" onClick={() => navigate(`/novels/${b.id}/${mine.last}`)}>
                      Keep reading · Chapter {mine.last}
                    </Button>
                  )}
                </div>
                <ol className="nv-chapters">
                  {load.data.chapters.map((c) => (
                    <li key={c.n}>
                      <button
                        type="button"
                        className={`nv-chapter ${read.has(c.n) ? 'is-read' : ''}`}
                        onClick={() => navigate(`/novels/${b.id}/${c.n}`)}
                      >
                        <span className="nv-chapter-n">{read.has(c.n) ? '✓' : c.n}</span>
                        <span className="nv-chapter-title">{c.title}</span>
                        <span className="nv-chapter-words">{c.words} words</span>
                      </button>
                    </li>
                  ))}
                </ol>
              </>
            )}
          </section>
        )
      })}
    </div>
  )
}

/** `/novels/:bookId/:chapter`: one chapter. Bold words open a card with the word's meaning. */
const ChapterReader: React.FC<{ bookId: string; n: number }> = ({ bookId, n }) => {
  const navigate = useNavigate()
  const { speak } = useAudio()
  const book = novelInfo(bookId)
  const [meta, setMeta] = useState<NovelMeta | null>(null)
  const [chapter, setChapter] = useState<Load<NovelChapter>>({ state: 'loading' })
  const [picked, setPicked] = useState<{ text: string; word?: Word } | null>(null)
  const [big, setBig] = useState(false)
  // The list may still be downloading when a chapter opens; look words up again when it lands.
  const [, setListTick] = useState(0)

  useEffect(() => {
    const bump = () => setListTick((t) => t + 1)
    window.addEventListener(WORD_LISTS_EVENT, bump)
    return () => window.removeEventListener(WORD_LISTS_EVENT, bump)
  }, [])

  useEffect(() => {
    let live = true
    setChapter({ state: 'loading' })
    setPicked(null)
    document.scrollingElement?.scrollTo?.(0, 0)
    loadNovel(bookId).then((m) => live && setMeta(m)).catch(() => undefined)
    loadChapter(bookId, n)
      .then((c) => {
        if (!live) return
        setChapter(c ? { state: 'ready', data: c } : { state: 'missing' })
        if (c) setLastChapter(bookId, n)
      })
      .catch(() => live && setChapter({ state: 'error' }))
    return () => {
      live = false
    }
  }, [bookId, n])

  const paragraphs = useMemo(() => (chapter.state === 'ready' ? parseChapterText(chapter.data.text) : []), [chapter])
  const count = meta?.chapters.length ?? 0
  const go = (to: number) => navigate(`/novels/${bookId}/${to}`)

  const tap = (text: string) => {
    const word = findNovelWord(text, book?.list)
    setPicked({ text, word })
    speak(word?.word ?? text)
  }

  const finish = () => {
    markChapterRead(bookId, n)
    if (n < count) go(n + 1)
    else navigate('/novels')
  }

  if (!book) {
    return (
      <div className="novels-page">
        <p className="nv-note">We couldn’t find that book.</p>
        <Button onClick={() => navigate('/novels')}>📚 All books</Button>
      </div>
    )
  }

  return (
    <div className={`novels-page nv-reader ${big ? 'is-big' : ''}`}>
      <div className="nv-topbar">
        <button type="button" className="nv-back" onClick={() => navigate('/novels')}>
          ← Books
        </button>
        <span className="nv-where">
          {book.icon} Chapter {n}
          {count ? ` of ${count}` : ''}
        </span>
        <button type="button" className="nv-size" aria-pressed={big} onClick={() => setBig((b) => !b)}>
          {big ? 'A−' : 'A+'}
        </button>
      </div>

      {chapter.state === 'loading' && <p className="nv-note">Turning the page…</p>}
      {chapter.state === 'missing' && <p className="nv-note">This chapter isn’t here yet.</p>}
      {chapter.state === 'error' && <p className="nv-note">Couldn’t open this chapter. Check the internet and try again.</p>}
      {chapter.state === 'ready' && (
        <article className="nv-text">
          <h1>{chapter.data.title}</h1>
          {paragraphs.map((pieces, i) => (
            <p key={i}>
              {pieces.map((piece, j) =>
                piece.word ? (
                  <button key={j} type="button" className="nv-word" onClick={() => tap(piece.text)}>
                    {piece.text}
                  </button>
                ) : (
                  <React.Fragment key={j}>{piece.text}</React.Fragment>
                )
              )}
            </p>
          ))}
          <div className="nv-end">
            {n > 1 && (
              <Button variant="secondary" onClick={() => go(n - 1)}>
                ← Chapter {n - 1}
              </Button>
            )}
            <Button onClick={finish}>{n < count ? `Next: Chapter ${n + 1} →` : '🎉 The end — back to the books'}</Button>
          </div>
          <div className="nv-challenge">
            <p>Ready for a quick game on this chapter’s bold words?</p>
            <Button
              variant="secondary"
              icon="🔎"
              onClick={() => {
                markChapterRead(bookId, n)
                navigate(`/novels/${bookId}/${n}/challenge`)
              }}
            >
              Chapter Challenge
            </Button>
          </div>
        </article>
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
        </div>
      )}
    </div>
  )
}

const NovelsPage: React.FC = () => {
  const { bookId, chapter } = useParams()
  const { user } = useUser()
  const navigate = useNavigate()

  if (!user || user.isGuest) {
    return (
      <div className="novels-page">
        <h1>📚 Lydia Hart Books</h1>
        <p className="nv-note">Sign in to read the Lydia Hart books.</p>
        <Button onClick={() => navigate('/')}>Go home</Button>
      </div>
    )
  }
  const n = Number(chapter)
  if (bookId && Number.isInteger(n) && n > 0) return <ChapterReader bookId={bookId} n={n} />
  return <Bookshelf />
}

export default NovelsPage
