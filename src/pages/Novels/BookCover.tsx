import React from 'react'
import { seriesInfo, svgSource, type NovelInfo } from '../../services/novels'

/**
 * A book standing up: its cover (the drawing, if the book has one, else a
 * cloth cover in the series' colours) with a spine and page edges.
 */
const BookCover: React.FC<{ book: NovelInfo; cover?: string; large?: boolean }> = ({ book, cover, large }) => (
  <span className={`nv-bookcover series-${book.series} ${large ? 'is-large' : ''}`} aria-hidden>
    <span className="nv-bookcover-spine" />
    {cover ? (
      <img className="nv-bookcover-art" src={svgSource(cover)} alt="" />
    ) : (
      <span className="nv-bookcover-cloth">
        <span className="nv-bookcover-series">{seriesInfo(book.series)?.title}</span>
        <span className="nv-bookcover-icon">{book.icon}</span>
        <span className="nv-bookcover-title">{book.title}</span>
        <span className="nv-bookcover-sub">{book.subtitle.split('·')[0].trim()}</span>
      </span>
    )}
    <span className="nv-bookcover-shine" />
  </span>
)

export default BookCover
