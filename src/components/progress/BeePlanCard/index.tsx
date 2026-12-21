import React from 'react'
import { useNavigate } from 'react-router-dom'
import useBeePlan from '../../../hooks/useBeePlan'
import { taskMet } from '../../../services/beePlan'
import './BeePlanCard.css'

/** The bee plan's countdown and today's progress, for the spelling home. Nothing without a plan. */
const BeePlanCard: React.FC = () => {
  const navigate = useNavigate()
  const state = useBeePlan()
  if (!state || state.day.phase === 'after') return null
  const { day } = state
  const done = day.tasks.filter(taskMet).length
  const title =
    day.phase === 'beeDay' ? 'Today is bee day!' : day.daysToGo === 1 ? 'The bee is tomorrow!' : `${day.daysToGo} days to the bee`
  const sub =
    day.phase === 'beeDay'
      ? 'Be strong and of a good courage. You’re ready!'
      : done === day.tasks.length
      ? '🍯 Today’s plan is all done!'
      : `Today’s plan: ${done} of ${day.tasks.length} done`
  return (
    <button type="button" className="bee-plan-card" onClick={() => navigate('/bee-plan')}>
      <span className="bee-plan-card-count" aria-hidden>{day.phase === 'beeDay' ? '🏆' : day.daysToGo}</span>
      <span className="bee-plan-card-text">
        <strong>🗓️ {title}</strong>
        <span>{sub}</span>
      </span>
      <span aria-hidden>→</span>
    </button>
  )
}

export default BeePlanCard
