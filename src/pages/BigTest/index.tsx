import React, { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useProgress } from '../../contexts/ProgressContext'
import { Word, wordBank } from '../../services/wordBank'
import { HIDDEN_LIST } from '../../services/words/hiddenWords'
import Button from '../../components/common/Button'
import BigTest from '../../components/learning/BigTest'

/**
 * `/big-test`: the Big Test over every word this child has learned so far,
 * from every level and list. Only words they have met — never the whole bank.
 */
const BigTestPage: React.FC = () => {
  const navigate = useNavigate()
  const { learningFlow } = useProgress()
  const learnedIds = learningFlow.getWordsLearnedTotal()
  const key = learnedIds.join('|')

  const words = useMemo(
    () =>
      [...new Set(learnedIds)]
        .map((id) => wordBank.getWordById(id))
        .filter((w): w is Word => !!w && w.list !== HIDDEN_LIST && !!w.word),
    // Recompute only when the learned list itself changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key]
  )

  return (
    <div className="learning-mode-container big-test-page">
      <div className="mode-header">
        <Button onClick={() => navigate('/spelling')} variant="secondary" size="small">
          ← Spelling
        </Button>
      </div>
      <BigTest words={words} />
    </div>
  )
}

export default BigTestPage
