import React, { useMemo } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useProgress } from '../../contexts/ProgressContext'
import { Word, wordBank } from '../../services/wordBank'
import { HIDDEN_LIST } from '../../services/words/hiddenWords'
import Button from '../../components/common/Button'
import BigTest, { ALL_LEARNED, BigTestList } from '../../components/learning/BigTest'
import { BIG_TEST_MODES, BigTestMode } from '../../services/progress/bigTest'
import { PRIVATE_LISTS } from '../../services/wordLists'

/**
 * `/big-test`: the Big Test. A child studying a word list (the 2026 School
 * Bee list) is tested on that whole list; otherwise on every word they have
 * learned so far. They can switch between the two. Never the whole bank.
 * `?type=spelling|vocabulary|mixed` opens one test; `?list=<id>` starts on that list.
 */
const BigTestPage: React.FC = () => {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const asked = params.get('type')
  const initialMode = BIG_TEST_MODES.some((m) => m.mode === asked) ? (asked as BigTestMode) : undefined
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

  // Lists loaded on this device (they arrive after sign-in), each covered whole.
  const lists = useMemo<BigTestList[]>(
    () =>
      PRIVATE_LISTS.filter((l) => wordBank.hasList(l.id)).map((l) => ({
        id: l.id,
        title: l.title,
        icon: l.icon,
        testName: l.testName,
        words: wordBank.getWordsForList(l.id).filter((w) => w.list !== HIDDEN_LIST && !!w.word),
        startLevel: learningFlow.getListStartLevel(l.id),
      })),
    []
  )
  // `?list=` names the words (the bee plan's); otherwise the list being studied.
  const studying = params.get('list') ?? learningFlow.getWordList()
  const initialScope = lists.some((l) => l.id === studying) ? (studying as string) : ALL_LEARNED

  return (
    <div className="learning-mode-container big-test-page">
      <div className="mode-header">
        <Button onClick={() => navigate('/spelling')} variant="secondary" size="small">
          ← Spelling
        </Button>
      </div>
      {/* Keyed on the test asked for, so following a link to the other test starts it fresh. */}
      <BigTest
        key={initialMode ?? 'choose'}
        words={words}
        initialMode={initialMode}
        lists={lists}
        initialScope={initialScope}
      />
    </div>
  )
}

export default BigTestPage
