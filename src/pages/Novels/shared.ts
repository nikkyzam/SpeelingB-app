import { useEffect, useState } from 'react'
import { NOVEL_PROGRESS_EVENT, getNovelProgress } from '../../services/novels'

export type Load<T> = { state: 'loading' } | { state: 'ready'; data: T } | { state: 'missing' } | { state: 'error' }

/** The child's reading progress, kept fresh. */
export const useProgress = () => {
  const [progress, setProgress] = useState(getNovelProgress)
  useEffect(() => {
    const update = () => setProgress(getNovelProgress())
    window.addEventListener(NOVEL_PROGRESS_EVENT, update)
    return () => window.removeEventListener(NOVEL_PROGRESS_EVENT, update)
  }, [])
  return progress
}

/** A drawing's own <title>, to describe it to a screen reader. */
export const pictureTitle = (svg: string) => svg.match(/<title>([^<]+)<\/title>/)?.[1]?.trim()

/** True when the screen asks for little or no motion (or can't say). */
export const prefersLessMotion = () => {
  try {
    return !window.matchMedia || window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return true
  }
}
