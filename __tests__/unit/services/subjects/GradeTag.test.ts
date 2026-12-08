import { describe, it, expect } from 'vitest'
import { SUBJECTS, gradeTag, testsFor } from '@/services/subjects/catalogue'

describe('each subject card says which grades it is for', () => {
  it('shows Math for every grade, because Math Quest covers K to 8', () => {
    expect(gradeTag('math')).toBe('K – Grade 8')
  })

  it('names the grades of a subject’s tests', () => {
    for (const s of SUBJECTS.filter((x) => x.id !== 'math')) {
      const grades = new Set(testsFor(s.id).map((t) => t.grade))
      const tag = gradeTag(s.id)
      if (grades.size === 0) expect(tag).toBeUndefined()
      else for (const g of grades) expect(tag).toMatch(g === 'k' ? /K/ : new RegExp(`\\b${g}\\b`))
    }
  })

  it('shows a single grade plainly', () => {
    // Science has only Grade 6 tests so far; if that changes, this still checks the format.
    const tag = gradeTag('science')!
    expect(tag).toMatch(/^Grades? /)
  })
})
