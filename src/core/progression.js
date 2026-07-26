import { BOND_MAX, normalizeBondState } from './bond-state.js'

const RULES = Object.freeze({
  touch: { points: 2, counter: 'touchPoints', increment: 2, limit: 30, total: 'touches', mood: 2, energy: 0 },
  feed: { points: 15, counter: 'feedCount', increment: 1, limit: 3, total: 'feeds', mood: 4, energy: 8 },
  task: { points: 5, counter: 'taskCount', increment: 1, limit: 5, total: 'tasks', mood: 1, energy: -2 }
})

function resetDailyIfNeeded(state, date) {
  if (state.daily.date === date) return state
  return {
    ...state,
    daily: { date, touchPoints: 0, feedCount: 0, taskCount: 0, firstInteraction: false }
  }
}

export function applyBondAction(input, action, date) {
  let state = resetDailyIfNeeded(normalizeBondState(input), date)
  const rule = RULES[action]
  if (!rule) return { state, gained: 0, capped: false }

  const current = state.daily[rule.counter]
  const capped = current >= rule.limit
  let points = capped ? 0 : rule.points
  const firstBonus = !state.daily.firstInteraction && !capped ? 5 : 0
  points += firstBonus

  state = normalizeBondState({
    ...state,
    trust: Math.min(BOND_MAX, state.trust + points),
    mood: state.mood + (capped ? 0 : rule.mood),
    energy: state.energy + (capped ? 0 : rule.energy),
    daily: {
      ...state.daily,
      firstInteraction: state.daily.firstInteraction || !capped,
      [rule.counter]: capped ? current : Math.min(rule.limit, current + rule.increment)
    },
    counters: {
      ...state.counters,
      [rule.total]: (state.counters[rule.total] || 0) + (capped ? 0 : 1)
    }
  })

  return { state, gained: points, capped }
}
