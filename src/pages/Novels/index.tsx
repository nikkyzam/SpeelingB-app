import React, { useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useUser } from '../../contexts/UserContext'
import Button from '../../components/common/Button'
import {
  SERIES,
  chaptersRead,
  getNovelProgress,
  loadNovel,
  novelInfo,
  readerBadge,
  seriesBooks,
  seriesInfo,
  type NovelInfo,
  type NovelMeta,
  type SeriesId,
} from '../../services/novels'
import BookCover from './BookCover'
import BookReader from './BookReader'
import { useProgress, type Load } from './shared'
import './Novels.css'

/** The series a child last opened, so the shelf comes back to it. Kept for the visit only. */
let lastSeries: SeriesId | null = null

/** The series to show first: the one asked for, the last opened, else the one with the most reading. */
const firstSeries = (asked: string | null, progress: ReturnType<typeof getNovelProgress>): SeriesId => {
  if (asked && seriesInfo(asked)) return asked as SeriesId
  if (lastSeries) return lastSeries
  let best: SeriesId = SERIES[0].id
  let most = 0
  for (const sr of SERIES) {
    const n = seriesBooks(sr.id).reduce((sum, b) => sum + (progress[b.id]?.read.length ?? 0) + (progress[b.id]?.last ? 1 : 0), 0)
    if (n > most) [best, most] = [sr.id, n]
  }
  return best
}

/** The contents of a set of books, fetched as they're shown. */
const useBooks = (books: readonly NovelInfo[]) => {
  const [loaded, setLoaded] = useState<Record<string, Load<NovelMeta>>>({})
  const ids = books.map((b) => b.id).join(',')
  useEffect(() => {
    let live = true
    for (const id of ids.split(',').filter(Boolean)) {
      loadNovel(id)
        .then((meta) => live && setLoaded((all) => ({ ...all, [id]: meta ? { state: 'ready', data: meta } : { state: 'missing' } })))
        .catch(() => live && setLoaded((all) => ({ ...all, [id]: { state: 'error' } })))
    }
    return () => {
      live = false
    }
  }, [ids])
  return loaded
}

/** `/novels`: the bookshelf, one series at a time, books standing on a wooden shelf. */
const Bookshelf: React.FC = () => {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const progress = useProgress()
  const [series, setSeries] = useState<SeriesId>(() => firstSeries(params.get('series'), getNovelProgress()))
  const info = seriesInfo(series) ?? SERIES[0]
  const shelf = seriesBooks(series)
  const books = useBooks(shelf)
  const read = chaptersRead(progress).total
  const { badge, next } = readerBadge(read)

  const pick = (id: SeriesId) => {
    lastSeries = id
    setSeries(id)
    setParams({ series: id }, { replace: true })
  }

  return (
    <div className={`novels-page nv-library ${info.young ? 'is-young' : ''}`}>
      <h1>📚 Story Books</h1>
      <div className="nv-badge-row" aria-label="Your reading badge">
        {badge ? (
          <span className="nv-badge">
            <span aria-hidden>{badge.icon}</span> {badge.name}
          </span>
        ) : (
          <span className="nv-badge is-none">Read a chapter to earn your first badge</span>
        )}
        <span className="nv-badge-count">
          {read} {read === 1 ? 'chapter' : 'chapters'} read
          {next ? ` · ${next.at - read} more for ${next.icon} ${next.name}` : ''}
        </span>
      </div>
      <div className="nv-series" role="group" aria-label="Choose a series">
        {SERIES.map((sr) => (
          <button key={sr.id} type="button" className="nv-series-tab" aria-pressed={sr.id === series} onClick={() => pick(sr.id)}>
            <span aria-hidden>{sr.icon}</span> {sr.title}
          </button>
        ))}
      </div>
      <p className="nv-lead">{info.blurb}</p>

      <div className="nv-shelf">
        {shelf.map((b) => {
          const load = books[b.id] ?? { state: 'loading' }
          const mine = progress[b.id]
          const total = load.state === 'ready' ? load.data.chapters.length : b.chapters
          const done = mine?.read.length ?? 0
          return (
            <button key={b.id} type="button" className="nv-shelf-book" onClick={() => navigate(`/novels/${b.id}`)}>
              <BookCover book={b} cover={load.state === 'ready' ? load.data.cover : undefined} />
              <span className="nv-shelf-title">{b.title}</span>
              <span className="nv-shelf-meta">
                {load.state === 'missing'
                  ? 'Coming soon'
                  : load.state === 'error'
                    ? 'Couldn’t open'
                    : done >= total && done > 0
                      ? '🎉 Finished!'
                      : done || mine?.last
                        ? '📖 Keep reading'
                        : '✨ New story'}
              </span>
              {done > 0 && (
                <span className="nv-shelf-bar" aria-hidden>
                  <span style={{ width: `${Math.min(100, (done / total) * 100)}%` }} />
                </span>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** `/novels/:bookId`: the book's cover and its contents. */
const BookContents: React.FC<{ book: NovelInfo }> = ({ book }) => {
  const navigate = useNavigate()
  const progress = useProgress()
  const books = useBooks([book])
  const load = books[book.id] ?? { state: 'loading' }
  const mine = progress[book.id]
  const read = new Set(mine?.read ?? [])
  const total = load.state === 'ready' ? load.data.chapters.length : book.chapters
  const finished = read.size >= total
  // Where to pick up: the bookmark, else the first chapter not read yet.
  const firstUnread = Array.from({ length: total }, (_, i) => i + 1).find((c) => !read.has(c))
  const resume = finished ? undefined : (mine?.place?.n ?? mine?.last ?? (read.size ? firstUnread : undefined))

  return (
    <div className={`novels-page nv-contents ${seriesInfo(book.series)?.young ? 'is-young' : ''}`}>
      <button type="button" className="nv-back" onClick={() => navigate(`/novels?series=${book.series}`)}>
        ← Bookshelf
      </button>
      <div className="nv-contents-head">
        <BookCover book={book} cover={load.state === 'ready' ? load.data.cover : undefined} large />
        <div>
          <h1>{book.title}</h1>
          <p className="nv-sub">
            {seriesInfo(book.series)?.title} · {book.subtitle}
          </p>
          {load.state === 'ready' && (
            <>
              <p className="nv-progress">
                {finished
                  ? '🎉 You finished this book!'
                  : resume
                    ? `📖 Chapter ${resume} is waiting for you.`
                    : '✨ A new story is waiting for you.'}
              </p>
              <Button onClick={() => navigate(`/novels/${book.id}/${resume ?? 1}`)} icon="📖">
                {finished ? 'Read it again' : resume ? 'Keep reading' : 'Start reading'}
              </Button>
            </>
          )}
        </div>
      </div>
      {load.state === 'loading' && <p className="nv-note">Opening the book…</p>}
      {load.state === 'missing' && <p className="nv-note">This book isn’t on the shelf yet.</p>}
      {load.state === 'error' && <p className="nv-note">Couldn’t open this book. Check the internet and try again.</p>}
      {/* Only the chapters already read, tucked away, so a long book never looks like a long list of work. */}
      {load.state === 'ready' && read.size > 0 && (
        <details className="nv-again">
          <summary>Read a chapter again</summary>
          <ol className="nv-chapters">
            {load.data.chapters
              .filter((c) => read.has(c.n))
              .map((c) => (
                <li key={c.n}>
                  <button type="button" className="nv-chapter is-read" onClick={() => navigate(`/novels/${book.id}/${c.n}`)}>
                    <span className="nv-chapter-n">✓</span>
                    <span className="nv-chapter-title">{c.title.replace(/^Chapter \d+:\s*/, '')}</span>
                  </button>
                </li>
              ))}
          </ol>
        </details>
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
        <h1>📚 Story Books</h1>
        <p className="nv-note">Sign in to read the story books.</p>
        <Button onClick={() => navigate('/')}>Go home</Button>
      </div>
    )
  }
  const book = bookId ? novelInfo(bookId) : undefined
  if (bookId && !book) {
    return (
      <div className="novels-page">
        <p className="nv-note">We couldn’t find that book.</p>
        <Button onClick={() => navigate('/novels')}>📚 All books</Button>
      </div>
    )
  }
  const n = Number(chapter)
  if (book && chapter !== undefined && Number.isInteger(n) && n > 0) return <BookReader key={`${book.id}-${n}`} book={book} n={n} />
  if (book) return <BookContents book={book} />
  return <Bookshelf />
}

export default NovelsPage
